<?php

namespace App\Services\Stripe;

use App\Models\Coupon;
use App\Models\Package;
use App\Models\User;
use App\Services\CouponService;

/**
 * Authoritative subscription pricing quotes.
 *
 * Business rule: Stripe allows a single subscription discount. A recipient-bound
 * promo coupon replaces any package-level discount (they do not stack).
 */
class SubscriptionPricingService
{
    public function __construct(protected CouponService $coupons)
    {
    }

    /**
     * @return array<string, mixed>
     */
    public function quote(Package $package, ?User $user = null, ?string $discountCode = null): array
    {
        $original = (int) ($package->price_cents ?? 0);
        $interval = $this->normalizeInterval($package->interval);
        $packageDiscountActive = $package->hasActiveDiscountWindow() && $original > 0;

        $packageDiscount = null;
        if ($packageDiscountActive) {
            $packageDiscount = [
                'type' => $package->discount_type,
                'value' => (int) $package->discount_value,
                'duration' => $package->discount_duration,
                'duration_in_months' => $package->discount_duration === 'repeating'
                    ? (int) $package->discount_duration_in_months
                    : null,
                'label' => $package->discount_badge,
                'amount_off_cents' => max(0, $original - $package->discountedPriceCents()),
                'discounted_price_cents' => $package->discountedPriceCents(),
                'note' => $package->renewal_note,
            ];
        }

        $promo = null;
        $promoCoupon = null;
        $promoError = null;

        if ($discountCode !== null && trim($discountCode) !== '') {
            if (! $user) {
                $promoError = 'Please log in to apply a discount code.';
            } else {
                $promoCoupon = $this->coupons->findRedeemableForUser($discountCode, $user);
                if (! $promoCoupon) {
                    $promoError = 'Invalid or expired discount code';
                } else {
                    $pct = (int) $promoCoupon->discount;
                    $promoAmountOff = (int) round($original * ($pct / 100));
                    $promo = [
                        'code' => $promoCoupon->code,
                        'percent' => $pct,
                        'amount_off_cents' => $promoAmountOff,
                        'duration' => 'once',
                        'label' => $pct.'% OFF promo',
                    ];
                }
            }
        }

        // Promo replaces package discount — never stack.
        $appliedSource = null;
        $amountDueToday = $original;
        $recurringCents = $original;
        $lines = [];

        $lines[] = [
            'key' => 'original',
            'label' => 'Subscription price',
            'amount_cents' => $original,
            'emphasis' => false,
        ];

        if ($promo) {
            $appliedSource = 'promo';
            $amountDueToday = max(0, $original - (int) $promo['amount_off_cents']);
            $recurringCents = $original;
            $lines[] = [
                'key' => 'promo',
                'label' => 'Promo '.$promo['code'].' ('.$promo['percent'].'% off first billing)',
                'amount_cents' => -1 * (int) $promo['amount_off_cents'],
                'emphasis' => false,
            ];
            if ($packageDiscount) {
                $lines[] = [
                    'key' => 'package_skipped',
                    'label' => 'Package discount not applied (promo replaces package discount)',
                    'amount_cents' => 0,
                    'emphasis' => false,
                    'muted' => true,
                ];
            }
        } elseif ($packageDiscount) {
            $appliedSource = 'package';
            $amountDueToday = (int) $packageDiscount['discounted_price_cents'];
            $lines[] = [
                'key' => 'package',
                'label' => 'Package discount ('.$packageDiscount['label'].')',
                'amount_cents' => -1 * (int) $packageDiscount['amount_off_cents'],
                'emphasis' => false,
            ];
            $recurringCents = match ($package->discount_duration) {
                'forever' => $amountDueToday,
                'once', 'repeating' => $original,
                default => $original,
            };
        }

        $lines[] = [
            'key' => 'due_today',
            'label' => 'Due today',
            'amount_cents' => $amountDueToday,
            'emphasis' => true,
        ];

        $recurringNote = $this->recurringNote($package, $appliedSource, $amountDueToday, $recurringCents, $promo, $packageDiscount);

        return [
            'package_id' => $package->id,
            'package_name' => $package->name,
            'interval' => $interval,
            'interval_label' => $interval === 'year' ? 'yearly' : 'monthly',
            'currency' => 'usd',
            'original_cents' => $original,
            'package_discount' => $packageDiscount,
            'promo' => $promo,
            'promo_error' => $promoError,
            'applied_discount_source' => $appliedSource,
            'stacking_policy' => 'promo_replaces_package',
            'amount_due_today_cents' => $amountDueToday,
            'recurring_cents' => $recurringCents,
            'recurring_note' => $recurringNote,
            'lines' => $lines,
            'coupon_model' => $promoCoupon,
        ];
    }

    protected function normalizeInterval(?string $interval): string
    {
        $interval = strtolower((string) $interval);

        return match ($interval) {
            'year', 'yearly', 'annual', 'annually' => 'year',
            default => 'month',
        };
    }

    protected function recurringNote(
        Package $package,
        ?string $appliedSource,
        int $dueToday,
        int $recurring,
        ?array $promo,
        ?array $packageDiscount,
    ): string {
        $due = '$'.number_format($dueToday / 100, 2);
        $full = '$'.number_format($recurring / 100, 2);
        $interval = $this->normalizeInterval($package->interval) === 'year' ? 'year' : 'month';

        if ($appliedSource === 'promo') {
            return "You'll be charged {$due} today. Then {$full} / {$interval} starting with the next billing cycle (promo applies once).";
        }

        if ($appliedSource === 'package' && $packageDiscount) {
            return match ($packageDiscount['duration']) {
                'once' => "You'll be charged {$due} today. Then {$full} / {$interval} starting next cycle.",
                'repeating' => "You'll be charged {$due} / {$interval} for "
                    .(int) $packageDiscount['duration_in_months']
                    ." billing cycle(s), then {$full} / {$interval}.",
                'forever' => "You'll be charged {$due} / {$interval} for the life of the subscription.",
                default => "You'll be charged {$due} today.",
            };
        }

        return "You'll be charged {$due} / {$interval}. Recurring billing renews automatically until canceled.";
    }
}
