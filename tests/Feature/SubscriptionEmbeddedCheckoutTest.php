<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Package;
use App\Models\User;
use App\Services\Stripe\PackageCatalogService;
use App\Services\Stripe\StripeCheckoutService;
use App\Services\Stripe\SubscriptionPricingService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Mockery;
use Tests\Support\CreatesStripeTestSchema;
use Tests\TestCase;

class SubscriptionEmbeddedCheckoutTest extends TestCase
{
    use CreatesStripeTestSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpStripeSchema();

        Schema::table('users', function (Blueprint $table) {
            $table->string('full_name')->nullable();
        });

        Schema::dropIfExists('coupons');
        Schema::create('coupons', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('code')->unique();
            $table->integer('discount')->default(20);
            $table->boolean('is_used')->default(false);
            $table->timestamps();
        });

        config(['services.stripe.secret' => 'sk_test_fake_secret_for_tests']);
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    protected function makeUser(): User
    {
        return User::create([
            'name' => 'Buyer',
            'email' => 'embedded-buyer@example.com',
            'password' => bcrypt('password'),
            'role' => 'user',
            'is_admin' => false,
            'is_active' => true,
            'is_guest' => false,
        ]);
    }

    protected function makePackage(array $overrides = []): Package
    {
        return Package::create(array_merge([
            'name' => 'Premium',
            'price_cents' => 2000,
            'interval' => 'monthly',
            'stripe_price_id' => 'price_premium_monthly',
            'stripe_product_id' => 'prod_premium',
            'stripe_account_id' => 'acct_current',
            'is_active' => true,
            'is_public' => true,
            'features' => [],
            'discount_enabled' => true,
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'discount_duration' => 'repeating',
            'discount_duration_in_months' => 5,
            'stripe_coupon_id' => 'coupon_pkg_20',
        ], $overrides));
    }

    public function test_quote_uses_package_discount_without_promo(): void
    {
        $user = $this->makeUser();
        $package = $this->makePackage();

        $response = $this->actingAs($user)->postJson('/stripe/subscription/quote', [
            'package_id' => $package->id,
        ]);

        $response->assertOk()
            ->assertJsonPath('quote.original_cents', 2000)
            ->assertJsonPath('quote.amount_due_today_cents', 1600)
            ->assertJsonPath('quote.applied_discount_source', 'package')
            ->assertJsonPath('quote.recurring_cents', 2000)
            ->assertJsonPath('quote.stacking_policy', 'promo_replaces_package');
    }

    public function test_quote_promo_replaces_package_discount(): void
    {
        $user = $this->makeUser();
        $package = $this->makePackage();

        Coupon::create([
            'user_id' => $user->id,
            'code' => 'PROMO30_U'.$user->id,
            'discount' => 30,
            'is_used' => false,
        ]);

        $response = $this->actingAs($user)->postJson('/stripe/subscription/quote', [
            'package_id' => $package->id,
            'discount_code' => 'PROMO30_U'.$user->id,
        ]);

        $response->assertOk()
            ->assertJsonPath('quote.applied_discount_source', 'promo')
            ->assertJsonPath('quote.amount_due_today_cents', 1400)
            ->assertJsonPath('quote.recurring_cents', 2000)
            ->assertJsonPath('quote.promo.percent', 30);
    }

    public function test_quote_rejects_foreign_promo_in_breakdown(): void
    {
        $owner = $this->makeUser();
        $intruder = User::create([
            'name' => 'Intruder',
            'email' => 'intruder-embedded@example.com',
            'password' => bcrypt('password'),
            'role' => 'user',
            'is_admin' => false,
            'is_active' => true,
            'is_guest' => false,
        ]);
        $package = $this->makePackage();

        Coupon::create([
            'user_id' => $owner->id,
            'code' => 'ONLY_OWNER',
            'discount' => 50,
            'is_used' => false,
        ]);

        $response = $this->actingAs($intruder)->postJson('/stripe/subscription/quote', [
            'package_id' => $package->id,
            'discount_code' => 'ONLY_OWNER',
        ]);

        $response->assertOk()
            ->assertJsonPath('quote.promo', null)
            ->assertJsonPath('quote.promo_error', 'Invalid or expired discount code')
            ->assertJsonPath('quote.applied_discount_source', 'package')
            ->assertJsonPath('quote.amount_due_today_cents', 1600);
    }

    public function test_payment_element_endpoint_returns_client_secret(): void
    {
        $user = $this->makeUser();
        $package = $this->makePackage();

        $checkout = Mockery::mock(StripeCheckoutService::class);
        $lock = Mockery::mock(\Illuminate\Contracts\Cache\Lock::class);
        $lock->shouldReceive('release')->zeroOrMoreTimes();
        $checkout->shouldReceive('acquireCheckoutLock')->once()->andReturn($lock);
        $checkout->shouldReceive('resolveSubscriptionPackage')->once()->andReturn($package);
        $checkout->shouldReceive('userHasActiveSubscription')->once()->andReturn(false);
        $checkout->shouldReceive('createEmbeddedSubscriptionPayment')
            ->once()
            ->with(
                Mockery::on(fn ($u) => $u->id === $user->id),
                Mockery::on(fn ($p) => $p->id === $package->id),
                null
            )
            ->andReturn([
                'subscription_id' => 'sub_test_embedded',
                'client_secret' => 'pi_test_secret_123',
                'payment_intent_id' => 'pi_test_123',
                'amount_due_cents' => 1600,
                'currency' => 'usd',
                'local_coupon_code' => '',
                'stripe_coupon_id' => 'coupon_pkg_20',
            ]);
        $this->app->instance(StripeCheckoutService::class, $checkout);

        $catalog = Mockery::mock(PackageCatalogService::class);
        $catalog->shouldReceive('belongsToCurrentAccount')->andReturn(true);
        $this->app->instance(PackageCatalogService::class, $catalog);

        $response = $this->actingAs($user)->postJson('/stripe/subscription/payment-element', [
            'package_id' => $package->id,
        ]);

        $response->assertOk()
            ->assertJsonPath('client_secret', 'pi_test_secret_123')
            ->assertJsonPath('subscription_id', 'sub_test_embedded')
            ->assertJsonPath('quote.amount_due_today_cents', 1600);
    }

    public function test_pricing_service_yearly_interval_label(): void
    {
        $package = $this->makePackage([
            'interval' => 'yearly',
            'discount_enabled' => false,
            'stripe_coupon_id' => null,
        ]);

        $quote = app(SubscriptionPricingService::class)->quote($package);

        $this->assertSame('year', $quote['interval']);
        $this->assertSame('yearly', $quote['interval_label']);
        $this->assertSame(2000, $quote['amount_due_today_cents']);
    }
}
