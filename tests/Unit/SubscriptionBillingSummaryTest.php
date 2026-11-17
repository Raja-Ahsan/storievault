<?php

namespace Tests\Unit;

use App\Models\Package;
use App\Services\Stripe\SubscriptionBillingSummaryService;
use Mockery;
use Stripe\Invoice;
use Stripe\Service\InvoiceService;
use Stripe\StripeClient;
use Stripe\Subscription as StripeSubscription;
use Tests\TestCase;

class SubscriptionBillingSummaryTest extends TestCase
{
    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_summary_uses_invoice_amount_paid_not_package_base_price(): void
    {
        $package = new Package([
            'name' => 'Standard',
            'price_cents' => 2000,
            'interval' => 'monthly',
        ]);

        $invoice = Invoice::constructFrom([
            'id' => 'in_test_paid',
            'status' => 'paid',
            'currency' => 'usd',
            'amount_paid' => 1400,
            'total' => 1400,
            'total_discount_amounts' => [[
                'amount' => 600,
                'discount' => [
                    'coupon' => [
                        'id' => 'coupon_promo',
                        'name' => 'Promo OFFER22157N2_U2',
                        'percent_off' => 30,
                        'duration' => 'once',
                    ],
                ],
            ]],
            'lines' => [
                'data' => [[
                    'amount' => 2000,
                    'price' => ['unit_amount' => 2000],
                ]],
            ],
            'payment_intent' => [
                'id' => 'pi_test',
                'status' => 'succeeded',
            ],
        ]);

        $subscription = StripeSubscription::constructFrom([
            'id' => 'sub_test',
            'status' => 'active',
            'current_period_start' => 1700000000,
            'current_period_end' => 1702592000,
            'customer' => 'cus_test',
            'metadata' => [
                'local_coupon_code' => 'OFFER22157N2_U2',
                'user_id' => '2',
            ],
            'items' => [
                'data' => [[
                    'price' => [
                        'id' => 'price_standard',
                        'unit_amount' => 2000,
                        'recurring' => ['interval' => 'month'],
                    ],
                ]],
            ],
            'latest_invoice' => $invoice,
        ]);

        $invoices = Mockery::mock(InvoiceService::class);
        $invoices->shouldReceive('upcoming')
            ->once()
            ->andReturn(Invoice::constructFrom([
                'amount_due' => 2000,
            ]));

        $client = Mockery::mock(StripeClient::class);
        $client->invoices = $invoices;

        $summary = (new SubscriptionBillingSummaryService($client))
            ->fromSubscription($subscription, $package);

        $this->assertTrue($summary['payment_verified']);
        $this->assertSame(2000, $summary['original_cents']);
        $this->assertSame(1400, $summary['amount_paid_cents']);
        $this->assertSame(600, $summary['discount_total_cents']);
        $this->assertSame(2000, $summary['next_billing_cents']);
        $this->assertSame('OFFER22157N2_U2', $summary['local_coupon_code']);
        $this->assertSame('promo', $summary['discount_lines'][0]['source']);
        $this->assertNotEquals(2000, $summary['amount_paid_cents']);
    }

    public function test_summary_marks_unpaid_invoice_as_unverified(): void
    {
        $subscription = StripeSubscription::constructFrom([
            'id' => 'sub_incomplete',
            'status' => 'incomplete',
            'customer' => 'cus_test',
            'metadata' => [],
            'items' => [
                'data' => [[
                    'price' => [
                        'unit_amount' => 2000,
                        'recurring' => ['interval' => 'month'],
                    ],
                ]],
            ],
            'latest_invoice' => [
                'id' => 'in_open',
                'status' => 'open',
                'amount_paid' => 0,
                'total' => 2000,
                'currency' => 'usd',
                'payment_intent' => [
                    'id' => 'pi_requires',
                    'status' => 'requires_payment_method',
                ],
            ],
        ]);

        $client = Mockery::mock(StripeClient::class);
        $client->invoices = Mockery::mock(InvoiceService::class);

        $summary = (new SubscriptionBillingSummaryService($client))
            ->fromSubscription($subscription, null);

        $this->assertFalse($summary['payment_verified']);
    }
}
