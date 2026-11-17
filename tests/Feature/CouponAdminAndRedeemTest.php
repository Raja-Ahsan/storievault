<?php

namespace Tests\Feature;

use App\Mail\CouponMail;
use App\Models\Coupon;
use App\Models\Package;
use App\Models\User;
use App\Services\CouponService;
use App\Services\Stripe\PackageCatalogService;
use App\Services\Stripe\StripeCheckoutService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Mockery;
use Stripe\Checkout\Session;
use Tests\Support\CreatesStripeTestSchema;
use Tests\TestCase;

class CouponAdminAndRedeemTest extends TestCase
{
    use CreatesStripeTestSchema;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpStripeSchema();

        Schema::table('users', function (Blueprint $table) {
            $table->string('full_name')->nullable();
            $table->string('username')->nullable();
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

        Schema::dropIfExists('stories');
        Schema::create('stories', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('title')->nullable();
            $table->boolean('is_community')->default(false);
            $table->unsignedInteger('read_count')->default(0);
            $table->unsignedInteger('comment_count')->default(0);
            $table->unsignedInteger('likes_count')->default(0);
            $table->timestamps();
        });

        config(['services.stripe.secret' => 'sk_test_fake_secret_for_tests']);
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    protected function makeAdmin(): User
    {
        return User::create([
            'name' => 'Admin',
            'full_name' => 'Admin User',
            'email' => 'admin-coupon@example.com',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'is_admin' => true,
            'is_active' => true,
            'is_guest' => false,
        ]);
    }

    protected function makeCustomer(string $email, string $name = 'Customer'): User
    {
        return User::create([
            'name' => $name,
            'full_name' => $name.' Full',
            'email' => $email,
            'password' => bcrypt('password'),
            'role' => 'user',
            'is_admin' => false,
            'is_active' => true,
            'is_guest' => false,
        ]);
    }

    public function test_eligible_customers_exclude_guests_and_admins(): void
    {
        $customer = $this->makeCustomer('customer1@example.com', 'Alice');
        $this->makeAdmin();
        User::create([
            'name' => 'Guest',
            'email' => 'guest@example.com',
            'password' => bcrypt('password'),
            'role' => 'user',
            'is_admin' => false,
            'is_active' => true,
            'is_guest' => true,
        ]);

        $eligible = app(CouponService::class)->eligibleCustomers();

        $this->assertCount(1, $eligible);
        $this->assertSame($customer->id, $eligible->first()->id);
        $this->assertSame('customer1@example.com', $eligible->first()->email);
    }

    public function test_store_creates_unique_coupons_and_emails_once(): void
    {
        Mail::fake();

        $admin = $this->makeAdmin();
        $a = $this->makeCustomer('a@example.com', 'A');
        $b = $this->makeCustomer('b@example.com', 'B');

        $first = $this->actingAs($admin)->post(route('admin-dashboard.coupons.store'), [
            'code' => 'SAVE1000ABC',
            'discount_value' => 25,
            'users' => [$a->id, $b->id],
        ]);

        $first->assertRedirect();
        $this->assertDatabaseCount('coupons', 2);
        Mail::assertSent(CouponMail::class, 2);

        $second = $this->actingAs($admin)->post(route('admin-dashboard.coupons.store'), [
            'code' => 'SAVE1000ABC',
            'discount_value' => 25,
            'users' => [$a->id, $b->id],
        ]);

        $second->assertRedirect();
        $this->assertDatabaseCount('coupons', 2);
        Mail::assertSent(CouponMail::class, 2);
    }

    public function test_validate_discount_requires_intended_recipient(): void
    {
        $owner = $this->makeCustomer('owner@example.com', 'Owner');
        $other = $this->makeCustomer('other@example.com', 'Other');

        Coupon::create([
            'user_id' => $owner->id,
            'code' => 'SAVE1000ABC_U'.$owner->id,
            'discount' => 20,
            'is_used' => false,
        ]);

        $this->actingAs($other)
            ->postJson(route('coupons.validate'), ['code' => 'SAVE1000ABC_U'.$owner->id])
            ->assertOk()
            ->assertJson(['success' => false]);

        $this->actingAs($owner)
            ->postJson(route('coupons.validate'), ['code' => 'SAVE1000ABC_U'.$owner->id])
            ->assertOk()
            ->assertJson([
                'success' => true,
                'discount' => 20,
            ]);
    }

    public function test_subscription_checkout_applies_recipient_coupon(): void
    {
        $user = $this->makeCustomer('buyer-coupon@example.com', 'Buyer');
        $coupon = Coupon::create([
            'user_id' => $user->id,
            'code' => 'PROMO5555XYZ_U'.$user->id,
            'discount' => 15,
            'is_used' => false,
        ]);

        $package = Package::create([
            'name' => 'Standard',
            'price_cents' => 1900,
            'interval' => 'monthly',
            'stripe_price_id' => 'price_standard_monthly',
            'stripe_product_id' => 'prod_standard',
            'stripe_account_id' => 'acct_current',
            'is_active' => true,
            'is_public' => true,
            'features' => [],
        ]);

        $session = Session::constructFrom([
            'id' => 'cs_test_user_coupon',
            'url' => 'https://checkout.stripe.com/c/pay/cs_test_user_coupon',
        ]);

        $checkout = Mockery::mock(StripeCheckoutService::class);
        $lock = Mockery::mock(\Illuminate\Contracts\Cache\Lock::class);
        $lock->shouldReceive('release')->zeroOrMoreTimes();
        $checkout->shouldReceive('acquireCheckoutLock')->once()->andReturn($lock);
        $checkout->shouldReceive('resolveSubscriptionPackage')->once()->andReturn($package);
        $checkout->shouldReceive('userHasActiveSubscription')->once()->andReturn(false);
        $checkout->shouldReceive('createSubscriptionCheckoutSession')
            ->once()
            ->with(
                Mockery::on(fn ($u) => $u->id === $user->id),
                Mockery::on(fn (Package $p) => $p->id === $package->id),
                Mockery::on(fn ($c) => $c instanceof Coupon && $c->id === $coupon->id)
            )
            ->andReturn($session);
        $this->app->instance(StripeCheckoutService::class, $checkout);

        $catalog = Mockery::mock(PackageCatalogService::class);
        $catalog->shouldReceive('belongsToCurrentAccount')->andReturn(true);
        $this->app->instance(PackageCatalogService::class, $catalog);

        $response = $this->actingAs($user)->postJson('/stripe/checkout', [
            'package_id' => $package->id,
            'mode' => 'subscription',
            'discount_code' => $coupon->code,
        ]);

        $response->assertOk()->assertJson([
            'id' => 'cs_test_user_coupon',
            'url' => 'https://checkout.stripe.com/c/pay/cs_test_user_coupon',
        ]);
    }

    public function test_subscription_checkout_rejects_foreign_coupon(): void
    {
        $owner = $this->makeCustomer('owner2@example.com', 'Owner');
        $intruder = $this->makeCustomer('intruder@example.com', 'Intruder');

        Coupon::create([
            'user_id' => $owner->id,
            'code' => 'FOREIGN_CODE_U'.$owner->id,
            'discount' => 30,
            'is_used' => false,
        ]);

        $package = Package::create([
            'name' => 'Standard',
            'price_cents' => 1900,
            'interval' => 'monthly',
            'stripe_price_id' => 'price_standard_monthly',
            'stripe_product_id' => 'prod_standard',
            'stripe_account_id' => 'acct_current',
            'is_active' => true,
            'is_public' => true,
            'features' => [],
        ]);

        $checkout = Mockery::mock(StripeCheckoutService::class);
        $lock = Mockery::mock(\Illuminate\Contracts\Cache\Lock::class);
        $lock->shouldReceive('release')->zeroOrMoreTimes();
        $checkout->shouldReceive('acquireCheckoutLock')->once()->andReturn($lock);
        $checkout->shouldReceive('resolveSubscriptionPackage')->once()->andReturn($package);
        $checkout->shouldNotReceive('createSubscriptionCheckoutSession');
        $this->app->instance(StripeCheckoutService::class, $checkout);

        $catalog = Mockery::mock(PackageCatalogService::class);
        $catalog->shouldReceive('belongsToCurrentAccount')->andReturn(true);
        $this->app->instance(PackageCatalogService::class, $catalog);

        $response = $this->actingAs($intruder)->postJson('/stripe/checkout', [
            'package_id' => $package->id,
            'mode' => 'subscription',
            'discount_code' => 'FOREIGN_CODE_U'.$owner->id,
        ]);

        $response->assertStatus(422)->assertJson([
            'error' => 'Invalid or expired discount code.',
        ]);
    }

    public function test_coupon_service_code_is_deterministic_per_user(): void
    {
        $service = app(CouponService::class);
        $this->assertSame('SAVE1_U9', $service->codeForUser('save1', 9));
    }
}
