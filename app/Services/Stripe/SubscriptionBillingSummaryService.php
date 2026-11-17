<?php

namespace App\Services\Stripe;

use App\Models\Package;
use Illuminate\Support\Facades\Log;
use Stripe\Invoice;
use Stripe\StripeClient;
use Stripe\Subscription as StripeSubscription;

/**
 * Builds verified payment summaries from Stripe subscription + invoice objects.
 * Never trusts frontend-calculated prices.
 */
class SubscriptionBillingSummaryService
{
    public function __construct(protected StripeClient $client)
    {
    }

    /**
     * @return array<string, mixed>
     */
    public function fromSubscription(
        StripeSubscription $subscription,
        ?Package $package = null,
    ): array {
        $invoice = $this->resolveLatestInvoice($subscription);
        $price = $subscription->items->data[0]->price ?? null;
        $unitAmount = (int) ($price->unit_amount ?? ($package->price_cents ?? 0));
        $interval = $this->normalizeInterval(
            $price->recurring->interval ?? $package->interval ?? 'month'
        );

        $originalCents = $unitAmount;
        if ($invoice && isset($invoice->lines->data[0])) {
            $line = $invoice->lines->data[0];
            $lineAmount = (int) ($line->amount ?? 0);
            // Prefer pre-discount line amount when available.
            if ($lineAmount > 0 && empty($invoice->total_discount_amounts)) {
                // amount may already be discounted on some API shapes; fall back to price
            }
            if (isset($line->price->unit_amount)) {
                $originalCents = (int) $line->price->unit_amount;
            } elseif ($package) {
                $originalCents = (int) ($package->price_cents ?? $unitAmount);
            }
        } elseif ($package) {
            $originalCents = (int) ($package->price_cents ?? $unitAmount);
        }

        $amountPaidCents = 0;
        $currency = 'usd';
        $invoiceId = null;
        $paymentIntentId = null;
        $invoiceStatus = null;
        $paymentStatus = null;

        if ($invoice) {
            $invoiceId = $invoice->id;
            $invoiceStatus = $invoice->status;
            $currency = (string) ($invoice->currency ?? 'usd');
            $amountPaidCents = (int) ($invoice->amount_paid ?? $invoice->total ?? 0);
            $pi = $invoice->payment_intent ?? null;
            if (is_object($pi)) {
                $paymentIntentId = $pi->id ?? null;
                $paymentStatus = $pi->status ?? null;
            } elseif (is_string($pi)) {
                $paymentIntentId = $pi;
            }
        }

        $discountLines = $this->extractDiscountLines($invoice, $subscription, $originalCents, $amountPaidCents);
        $discountTotal = collect($discountLines)->sum('amount_off_cents');

        if ($amountPaidCents <= 0 && $originalCents > 0 && $discountTotal > 0) {
            $amountPaidCents = max(0, $originalCents - $discountTotal);
        }

        $next = $this->resolveNextBilling($subscription, $package, $originalCents, $amountPaidCents, $discountLines);

        return [
            'verified' => $invoice !== null,
            'currency' => strtoupper($currency),
            'interval' => $interval,
            'interval_label' => $interval === 'year' ? 'yearly' : 'monthly',
            'original_cents' => $originalCents,
            'discount_lines' => $discountLines,
            'discount_total_cents' => (int) $discountTotal,
            'amount_paid_cents' => $amountPaidCents,
            'next_billing_cents' => $next['amount_cents'],
            'next_billing_at' => $subscription->current_period_end ?? null,
            'next_billing_note' => $next['note'],
            'invoice_id' => $invoiceId,
            'invoice_status' => $invoiceStatus,
            'payment_intent_id' => $paymentIntentId,
            'payment_status' => $paymentStatus,
            'subscription_status' => $subscription->status,
            'local_coupon_code' => $subscription->metadata->local_coupon_code
                ?? $subscription->metadata->discount_code
                ?? null,
            'started_at' => $subscription->current_period_start ?? null,
            'payment_verified' => $this->isPaymentVerified($subscription, $invoice, $paymentStatus),
        ];
    }

    protected function resolveLatestInvoice(StripeSubscription $subscription): ?object
    {
        $invoice = $subscription->latest_invoice ?? null;

        if (is_string($invoice) && str_starts_with($invoice, 'in_')) {
            try {
                return $this->client->invoices->retrieve($invoice, [
                    'expand' => ['payment_intent', 'discount', 'discounts'],
                ]);
            } catch (\Throwable $e) {
                Log::warning('Failed to retrieve subscription invoice for billing summary', [
                    'invoice' => $invoice,
                    'message' => $e->getMessage(),
                ]);

                return null;
            }
        }

        return is_object($invoice) ? $invoice : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    protected function extractDiscountLines(
        ?object $invoice,
        StripeSubscription $subscription,
        int $originalCents,
        int $amountPaidCents,
    ): array {
        $lines = [];

        $totalDiscountAmounts = $invoice->total_discount_amounts ?? null;
        if (is_iterable($totalDiscountAmounts)) {
            foreach ($totalDiscountAmounts as $entry) {
                $amount = (int) ($entry->amount ?? 0);
                $discount = $entry->discount ?? null;
                $coupon = is_object($discount) ? ($discount->coupon ?? null) : null;
                $percent = is_object($coupon) ? ($coupon->percent_off ?? null) : null;
                $name = is_object($coupon)
                    ? ($coupon->name ?? $coupon->id ?? 'Discount')
                    : 'Discount';
                $duration = is_object($coupon) ? ($coupon->duration ?? null) : null;
                $durationMonths = is_object($coupon) ? ($coupon->duration_in_months ?? null) : null;

                $lines[] = [
                    'label' => $name,
                    'percent' => $percent !== null ? (float) $percent : null,
                    'amount_off_cents' => $amount,
                    'duration' => $duration,
                    'duration_in_months' => $durationMonths,
                    'source' => $this->classifyDiscountSource($subscription, $coupon),
                ];
            }
        }

        if ($lines === [] && $invoice && $originalCents > 0 && $amountPaidCents > 0 && $amountPaidCents < $originalCents) {
            $amountOff = $originalCents - $amountPaidCents;
            $metaCode = $subscription->metadata->local_coupon_code
                ?? $subscription->metadata->discount_code
                ?? null;
            $percent = $originalCents > 0 ? round(($amountOff / $originalCents) * 100, 2) : null;
            $lines[] = [
                'label' => $metaCode ? 'Promo '.$metaCode : 'Applied discount',
                'percent' => $percent,
                'amount_off_cents' => $amountOff,
                'duration' => $metaCode ? 'once' : null,
                'duration_in_months' => null,
                'source' => $metaCode ? 'promo' : 'unknown',
            ];
        }

        return $lines;
    }

    protected function classifyDiscountSource(StripeSubscription $subscription, $coupon): string
    {
        $localCode = $subscription->metadata->local_coupon_code
            ?? $subscription->metadata->discount_code
            ?? '';

        if ($localCode !== '') {
            return 'promo';
        }

        $stripeCouponId = $subscription->metadata->stripe_coupon_id ?? '';
        if ($stripeCouponId !== '' && is_object($coupon) && ($coupon->id ?? null) === $stripeCouponId) {
            return 'package';
        }

        return is_object($coupon) && ! empty($coupon->id) ? 'stripe' : 'unknown';
    }

    /**
     * @param  array<int, array<string, mixed>>  $discountLines
     * @return array{amount_cents:int, note:string}
     */
    protected function resolveNextBilling(
        StripeSubscription $subscription,
        ?Package $package,
        int $originalCents,
        int $amountPaidCents,
        array $discountLines,
    ): array {
        $customerId = is_object($subscription->customer)
            ? $subscription->customer->id
            : $subscription->customer;

        if ($customerId && $subscription->id) {
            try {
                $upcoming = $this->client->invoices->upcoming([
                    'customer' => $customerId,
                    'subscription' => $subscription->id,
                ]);

                return [
                    'amount_cents' => (int) ($upcoming->amount_due ?? $originalCents),
                    'note' => 'Next charge is based on your live Stripe subscription schedule.',
                ];
            } catch (\Throwable $e) {
                // Upcoming invoice may be unavailable immediately after first payment.
                Log::info('Upcoming invoice unavailable for billing summary', [
                    'subscription_id' => $subscription->id,
                    'message' => $e->getMessage(),
                ]);
            }
        }

        $primary = $discountLines[0] ?? null;
        $duration = $primary['duration'] ?? null;

        if ($duration === 'once' || ($primary['source'] ?? null) === 'promo') {
            return [
                'amount_cents' => $originalCents,
                'note' => 'Promo applied to the first billing cycle only. Future renewals bill the standard package price.',
            ];
        }

        if ($duration === 'forever') {
            return [
                'amount_cents' => $amountPaidCents > 0 ? $amountPaidCents : $originalCents,
                'note' => 'Discount applies for the life of the subscription.',
            ];
        }

        if ($duration === 'repeating') {
            $months = (int) ($primary['duration_in_months'] ?? 0);

            return [
                'amount_cents' => $amountPaidCents > 0 ? $amountPaidCents : $originalCents,
                'note' => $months > 0
                    ? "Discount continues for {$months} billing cycle(s), then returns to the standard package price."
                    : 'Discount applies for a limited number of billing cycles.',
            ];
        }

        return [
            'amount_cents' => $originalCents,
            'note' => 'Future renewals bill the standard package price unless a discount remains on the subscription.',
        ];
    }

    protected function isPaymentVerified(
        StripeSubscription $subscription,
        ?object $invoice,
        ?string $paymentStatus,
    ): bool {
        if (in_array($subscription->status, ['active', 'trialing'], true)
            && $invoice
            && in_array($invoice->status, ['paid'], true)) {
            return true;
        }

        if (in_array($paymentStatus, ['succeeded'], true)) {
            return true;
        }

        if (in_array($subscription->status, ['active', 'trialing'], true)
            && (int) ($invoice->amount_paid ?? 0) === 0
            && (int) ($invoice->total ?? 0) === 0) {
            return true;
        }

        return false;
    }

    protected function normalizeInterval(?string $interval): string
    {
        $interval = strtolower((string) $interval);

        return match ($interval) {
            'year', 'yearly', 'annual', 'annually' => 'year',
            default => 'month',
        };
    }
}
