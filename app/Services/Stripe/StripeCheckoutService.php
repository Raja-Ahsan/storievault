<?php

namespace App\Services\Stripe;

use App\Exceptions\CheckoutException;
use App\Models\Coupon;
use App\Models\Package;
use App\Models\PublishPackage;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\Price;
use Stripe\Stripe;
use Stripe\StripeClient;

class StripeCheckoutService
{
    public function __construct(?StripeClient $client = null)
    {
        $secret = config('services.stripe.secret');

        if (! $secret) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                'STRIPE_SECRET is not configured',
                503
            );
        }

        Stripe::setApiKey($secret);
        $this->client = $client ?? new StripeClient($secret);
    }

    protected StripeClient $client;

    /**
     * Whether the configured secret key is a test key.
     */
    public function isTestMode(): bool
    {
        $secret = (string) config('services.stripe.secret');

        return str_starts_with($secret, 'sk_test_');
    }

    public function isLiveMode(): bool
    {
        $secret = (string) config('services.stripe.secret');

        return str_starts_with($secret, 'sk_live_');
    }

    /**
     * Acquire a short-lived lock to prevent duplicate checkout clicks.
     * Caller must release via the returned lock (or it auto-expires).
     *
     * @return \Illuminate\Contracts\Cache\Lock
     */
    public function acquireCheckoutLock(int $userId): \Illuminate\Contracts\Cache\Lock
    {
        $lock = Cache::lock("stripe-checkout:{$userId}", 30);

        if (! $lock->get()) {
            throw new CheckoutException(
                'Checkout is already in progress. Please wait a moment.',
                "Duplicate checkout lock held for user {$userId}",
                429
            );
        }

        return $lock;
    }

    public function userHasActiveSubscription(User $user): bool
    {
        return Subscription::where('user_id', $user->id)
            ->whereIn('stripe_status', ['active', 'trialing'])
            ->where(function ($q) {
                $q->whereNull('ends_at')->orWhere('ends_at', '>', now());
            })
            ->exists();
    }

    public function resolveSubscriptionPackage(int $packageId): Package
    {
        $package = Package::where('id', $packageId)->where('is_active', true)->first();

        if (! $package) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Inactive or missing subscription package #{$packageId}",
                404
            );
        }

        return $package;
    }

    public function resolvePublishPackage(int $packageId): PublishPackage
    {
        $package = PublishPackage::where('id', $packageId)->where('is_active', true)->first();

        if (! $package) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Inactive or missing publish package #{$packageId}",
                404
            );
        }

        return $package;
    }

    /**
     * Non-throwing check used by the public catalog: does this Price exist
     * and belong to the currently configured Stripe account/mode?
     */
    public function isPriceAvailableForCurrentAccount(string $priceId): bool
    {
        $cacheKey = $this->priceAvailabilityCacheKey($priceId);

        return (bool) Cache::remember($cacheKey, now()->addMinutes(10), function () use ($priceId) {
            try {
                $this->assertPricePurchasable($priceId, 'catalog filter');

                return true;
            } catch (CheckoutException $e) {
                Log::info('Package catalog excluding Stripe price', [
                    'price_id' => $priceId,
                    'reason' => $e->logContext(),
                ]);

                return false;
            } catch (\Throwable $e) {
                Log::warning('Package catalog Stripe check failed', [
                    'price_id' => $priceId,
                    'message' => $e->getMessage(),
                ]);

                return false;
            }
        });
    }

    public function forgetPriceAvailabilityCache(?string $priceId = null): void
    {
        if ($priceId) {
            Cache::forget($this->priceAvailabilityCacheKey($priceId));

            return;
        }

        // Best-effort: key fingerprint change already isolates cache per Stripe account.
    }

    protected function priceAvailabilityCacheKey(string $priceId): string
    {
        $secret = (string) config('services.stripe.secret');
        $fingerprint = substr(hash('sha256', $secret), 0, 16);

        return "stripe_price_ok:{$fingerprint}:{$priceId}";
    }

    /**
     * Ensure the package was created under the currently configured Stripe account.
     */
    public function assertPackageBelongsToCurrentAccount(Package $package): void
    {
        $accountId = app(StripeAccountService::class)->currentAccountId();

        if (! $accountId) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                'Unable to resolve current Stripe account for package #'.$package->id,
                503
            );
        }

        if (! empty($package->stripe_account_id)
            && ! hash_equals((string) $package->stripe_account_id, (string) $accountId)) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} belongs to Stripe account {$package->stripe_account_id}, current is {$accountId}",
                422
            );
        }

        // Legacy unstamped rows: require a live Price that resolves on this account, then stamp.
        if (empty($package->stripe_account_id)) {
            if ((int) ($package->price_cents ?? 0) === 0) {
                $package->forceFill(['stripe_account_id' => $accountId])->save();

                return;
            }

            $meta = $this->assertPricePurchasable(
                (string) ($package->stripe_price_id ?? ''),
                "subscription package #{$package->id}"
            );

            $package->forceFill([
                'stripe_account_id' => $accountId,
                'stripe_product_id' => $meta['product_id'] ?? $package->stripe_product_id,
            ])->save();
        }
    }

    /**
     * Validate that a Stripe Price is purchasable with the current API keys.
     *
     * @return array{price_id: string, product_id: string, livemode: bool}
     */
    public function assertPricePurchasable(string $priceId, string $context = 'package'): array
    {
        if ($priceId === '' || ! str_starts_with($priceId, 'price_')) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Invalid Stripe price id for {$context}: {$priceId}",
                422
            );
        }

        try {
            $price = $this->client->prices->retrieve($priceId, ['expand' => ['product']]);
        } catch (ApiErrorException $e) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Stripe price retrieve failed for {$priceId}: ".$e->getMessage(),
                422,
                $e
            );
        }

        if (! $price->active) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Stripe price {$priceId} is inactive",
                422
            );
        }

        $product = $price->product;
        $productId = is_object($product) ? $product->id : (string) $product;
        $productActive = is_object($product) ? (bool) $product->active : true;

        if (! $productActive) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Stripe product {$productId} for price {$priceId} is inactive",
                422
            );
        }

        $priceIsLive = (bool) $price->livemode;
        if ($this->isTestMode() && $priceIsLive) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Test/live Price ID mismatch: test keys used with live price {$priceId}",
                422
            );
        }

        if ($this->isLiveMode() && ! $priceIsLive) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Test/live Price ID mismatch: live keys used with test price {$priceId}",
                422
            );
        }

        return [
            'price_id' => $price->id,
            'product_id' => $productId,
            'livemode' => $priceIsLive,
        ];
    }

    /**
     * Ensure the user has a Stripe customer (Cashier stripe_id).
     */
    public function ensureCustomer(User $user): string
    {
        if (! empty($user->stripe_id)) {
            try {
                $this->client->customers->retrieve($user->stripe_id);

                return $user->stripe_id;
            } catch (ApiErrorException $e) {
                Log::warning('Stored Stripe customer missing; recreating', [
                    'user_id' => $user->id,
                    'stripe_id' => $user->stripe_id,
                ]);
            }
        }

        try {
            $customer = $this->client->customers->create([
                'email' => $user->email,
                'name' => $user->name,
                'metadata' => [
                    'user_id' => (string) $user->id,
                ],
            ], [
                'idempotency_key' => 'customer_user_'.$user->id,
            ]);
        } catch (ApiErrorException $e) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                'Stripe customer create failed: '.$e->getMessage(),
                502,
                $e
            );
        }

        $user->forceFill(['stripe_id' => $customer->id])->save();

        return $customer->id;
    }

    /**
     * Create a subscription Checkout Session from authoritative package data.
     *
     * When a recipient-bound local Coupon is provided, it takes precedence over
     * any package-level Stripe discount (Stripe allows only one session discount).
     */
    public function createSubscriptionCheckoutSession(User $user, Package $package, ?Coupon $userCoupon = null): Session
    {
        if ((int) ($package->price_cents ?? 0) === 0) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} is free; use free activation path",
                422
            );
        }

        if (empty($package->stripe_price_id) || ! str_starts_with((string) $package->stripe_price_id, 'price_')) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} is missing a valid stripe_price_id",
                422
            );
        }

        $this->assertPackageBelongsToCurrentAccount($package);
        $meta = $this->assertPricePurchasable($package->stripe_price_id, "subscription package #{$package->id}");

        if (! empty($package->stripe_product_id)
            && ! hash_equals((string) $package->stripe_product_id, (string) $meta['product_id'])) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} product mismatch: stored {$package->stripe_product_id}, live {$meta['product_id']}",
                422
            );
        }

        $customerId = $this->ensureCustomer($user);
        $domain = rtrim((string) config('app.url'), '/');

        $localCouponCode = '';
        $couponId = null;

        if ($userCoupon) {
            if (! $userCoupon->isRedeemableBy($user)) {
                throw new CheckoutException(
                    'Invalid or expired discount code.',
                    "Local coupon {$userCoupon->code} not redeemable by user {$user->id}",
                    422
                );
            }

            $couponId = $this->createEphemeralUserStripeCoupon($userCoupon, $user);
            $localCouponCode = $userCoupon->code;
        } else {
            $couponId = app(PackageDiscountService::class)->checkoutCouponId($package);
        }

        $params = [
            'mode' => 'subscription',
            'customer' => $customerId,
            'payment_method_types' => ['card'],
            'line_items' => [[
                'price' => $package->stripe_price_id,
                'quantity' => 1,
            ]],
            'success_url' => $domain.'/stripe/success?session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $domain.'/stripe/cancel',
            'client_reference_id' => (string) $user->id,
            'metadata' => [
                'user_id' => (string) $user->id,
                'package_id' => (string) $package->id,
                'checkout_type' => 'subscription',
                'discount_applied' => $couponId ? 'true' : 'false',
                'stripe_coupon_id' => $couponId ?? '',
                'local_coupon_code' => $localCouponCode,
                'discount_code' => $localCouponCode,
                'display_price_cents' => (string) $package->display_price_cents,
                'original_price_cents' => (string) ($package->price_cents ?? 0),
            ],
            'subscription_data' => [
                'metadata' => [
                    'user_id' => (string) $user->id,
                    'package_id' => (string) $package->id,
                    'local_coupon_code' => $localCouponCode,
                ],
            ],
        ];

        // Apply at most one discount — never stack with allow_promotion_codes.
        if ($couponId) {
            $params['discounts'] = [
                ['coupon' => $couponId],
            ];
        }

        try {
            return $this->client->checkout->sessions->create($params, [
                'idempotency_key' => $this->idempotencyKey(
                    $localCouponCode !== '' ? 'sub_user_coup' : ($couponId ? 'sub_disc' : 'sub'),
                    $user->id,
                    $package->id,
                    $localCouponCode !== '' ? crc32($localCouponCode) : $package->display_price_cents
                ),
            ]);
        } catch (ApiErrorException $e) {
            throw $this->mapStripeApiError($e, 'subscription checkout');
        }
    }

    /**
     * Create a one-time Stripe Coupon matching a recipient-bound local coupon.
     *
     * Do not set max_redemptions on the Stripe object: incomplete Payment Element
     * attempts (and canceled incomplete subscriptions) would exhaust a
     * max_redemptions=1 coupon before payment succeeds. Local Coupon.is_used is
     * the authority for one-time redemption after a successful payment.
     */
    protected function createEphemeralUserStripeCoupon(Coupon $coupon, User $user, bool $forceFresh = false): string
    {
        $params = [
            'percent_off' => (float) $coupon->discount,
            'duration' => 'once',
            'name' => mb_substr('SV '.$coupon->code, 0, 40),
            'metadata' => [
                'local_coupon_id' => (string) $coupon->id,
                'local_coupon_code' => $coupon->code,
                'user_id' => (string) $user->id,
            ],
        ];

        $idempotencyKey = $forceFresh
            ? 'local_coup_v3_'.$coupon->id.'_'.$user->id.'_'.bin2hex(random_bytes(4))
            : 'local_coup_v3_'.$coupon->id.'_'.$user->id;

        try {
            $stripeCoupon = $this->client->coupons->create($params, [
                'idempotency_key' => $idempotencyKey,
            ]);
        } catch (ApiErrorException $e) {
            throw new CheckoutException(
                "We couldn't apply your discount code right now. Please try again.",
                'Ephemeral Stripe coupon create failed: '.$e->getMessage(),
                502,
                $e
            );
        }

        if (! ($stripeCoupon->valid ?? false)) {
            if ($forceFresh) {
                throw new CheckoutException(
                    "We couldn't apply your discount code right now. Please try again.",
                    'Ephemeral Stripe coupon remained invalid after fresh create',
                    502
                );
            }

            return $this->createEphemeralUserStripeCoupon($coupon, $user, true);
        }

        return $stripeCoupon->id;
    }

    /**
     * Create a one-time payment Checkout Session for story publishing.
     *
     * @param  array<string, mixed>  $metadata
     */
    public function createPublishCheckoutSession(
        User $user,
        PublishPackage $package,
        array $metadata = [],
        ?int $overrideAmountCents = null,
    ): Session {
        $domain = rtrim((string) config('app.url'), '/');
        $customerId = $this->ensureCustomer($user);

        $amountCents = $overrideAmountCents;
        if ($amountCents === null) {
            $amountCents = (int) round(((float) $package->price) * 100);
        }

        if ($amountCents < 50) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Publish package #{$package->id} amount too low: {$amountCents}",
                422
            );
        }

        $lineItems = [];
        $priceId = $package->stripe_price_id;

        // Only use Stripe Price when valid and amount matches (no client-trusted discounts on price IDs).
        if ($priceId && str_starts_with((string) $priceId, 'price_') && $overrideAmountCents === null) {
            $this->assertPricePurchasable($priceId, "publish package #{$package->id}");
            $lineItems[] = [
                'price' => $priceId,
                'quantity' => 1,
            ];
        } else {
            $lineItems[] = [
                'price_data' => [
                    'currency' => 'usd',
                    'product_data' => [
                        'name' => ($metadata['story_title'] ?? $package->name).' Publication',
                        'description' => 'One-time payment for story publication review',
                    ],
                    'unit_amount' => $amountCents,
                ],
                'quantity' => 1,
            ];
        }

        $params = [
            'mode' => 'payment',
            'customer' => $customerId,
            'payment_method_types' => ['card'],
            'line_items' => $lineItems,
            'success_url' => $domain.'/stripe/publish-success?session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $domain.'/stripe/publish-cancel',
            'client_reference_id' => (string) $user->id,
            'metadata' => array_merge([
                'user_id' => (string) $user->id,
                'package_id' => (string) $package->id,
                'checkout_type' => 'publish',
            ], $metadata),
        ];

        try {
            return $this->client->checkout->sessions->create($params, [
                'idempotency_key' => $this->idempotencyKey('pub', $user->id, $package->id, $amountCents),
            ]);
        } catch (ApiErrorException $e) {
            throw $this->mapStripeApiError($e, 'publish checkout');
        }
    }

    public function retrieveCheckoutSession(string $sessionId): Session
    {
        try {
            return $this->client->checkout->sessions->retrieve($sessionId, [
                'expand' => ['subscription', 'payment_intent'],
            ]);
        } catch (ApiErrorException $e) {
            throw new CheckoutException(
                'Your payment could not be verified. Please contact support if you were charged.',
                'Session retrieve failed: '.$e->getMessage(),
                400,
                $e
            );
        }
    }

    public function retrieveSubscription(string $subscriptionId): \Stripe\Subscription
    {
        try {
            return $this->client->subscriptions->retrieve($subscriptionId, [
                'expand' => [
                    'latest_invoice.payment_intent',
                    'latest_invoice.discount',
                    'latest_invoice.discounts',
                    'customer',
                    'discount',
                    'discounts',
                ],
            ]);
        } catch (ApiErrorException $e) {
            throw new CheckoutException(
                'Your payment could not be verified. Please contact support if you were charged.',
                'Subscription retrieve failed: '.$e->getMessage(),
                400,
                $e
            );
        }
    }

    /**
     * Create an incomplete Stripe Billing subscription and return a PaymentIntent
     * client_secret for the embedded Payment Element.
     *
     * @return array{
     *   subscription_id: string,
     *   client_secret: string,
     *   payment_intent_id: string,
     *   amount_due_cents: int,
     *   currency: string,
     *   local_coupon_code: string,
     *   stripe_coupon_id: string|null
     * }
     */
    public function createEmbeddedSubscriptionPayment(User $user, Package $package, ?Coupon $userCoupon = null): array
    {
        if ((int) ($package->price_cents ?? 0) === 0) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} is free; use free activation path",
                422
            );
        }

        if (empty($package->stripe_price_id) || ! str_starts_with((string) $package->stripe_price_id, 'price_')) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} is missing a valid stripe_price_id",
                422
            );
        }

        $this->assertPackageBelongsToCurrentAccount($package);
        $meta = $this->assertPricePurchasable($package->stripe_price_id, "subscription package #{$package->id}");

        if (! empty($package->stripe_product_id)
            && ! hash_equals((string) $package->stripe_product_id, (string) $meta['product_id'])) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Package #{$package->id} product mismatch: stored {$package->stripe_product_id}, live {$meta['product_id']}",
                422
            );
        }

        $this->cancelOpenIncompleteSubscriptions($user);

        $customerId = $this->ensureCustomer($user);

        $localCouponCode = '';
        $couponId = null;

        if ($userCoupon) {
            if (! $userCoupon->isRedeemableBy($user)) {
                throw new CheckoutException(
                    'Invalid or expired discount code.',
                    "Local coupon {$userCoupon->code} not redeemable by user {$user->id}",
                    422
                );
            }
            $couponId = $this->createEphemeralUserStripeCoupon($userCoupon, $user);
            $localCouponCode = $userCoupon->code;
        } else {
            $couponId = app(PackageDiscountService::class)->checkoutCouponId($package);
        }

        $params = [
            'customer' => $customerId,
            'items' => [[
                'price' => $package->stripe_price_id,
                'quantity' => 1,
            ]],
            'payment_behavior' => 'default_incomplete',
            'payment_settings' => [
                'save_default_payment_method' => 'on_subscription',
                'payment_method_types' => ['card'],
            ],
            'expand' => ['latest_invoice.payment_intent'],
            'metadata' => [
                'user_id' => (string) $user->id,
                'package_id' => (string) $package->id,
                'checkout_type' => 'subscription_embedded',
                'local_coupon_code' => $localCouponCode,
                'discount_code' => $localCouponCode,
                'stripe_coupon_id' => $couponId ?? '',
            ],
        ];

        if ($couponId) {
            $params['discounts'] = [
                ['coupon' => $couponId],
            ];
        }

        $subscription = $this->createIncompleteSubscriptionWithRetry(
            $params,
            $user,
            $package,
            $userCoupon,
            $localCouponCode
        );

        $invoice = $subscription->latest_invoice;
        $paymentIntent = is_object($invoice) ? ($invoice->payment_intent ?? null) : null;

        if (is_string($paymentIntent)) {
            try {
                $paymentIntent = $this->client->paymentIntents->retrieve($paymentIntent);
            } catch (ApiErrorException $e) {
                throw $this->mapStripeApiError($e, 'embedded subscription payment intent');
            }
        }

        if (! $paymentIntent || empty($paymentIntent->client_secret)) {
            throw new CheckoutException(
                "We couldn't start checkout right now. Please try again.",
                "Embedded subscription {$subscription->id} missing payment_intent client_secret",
                502
            );
        }

        Subscription::updateOrCreate(
            ['stripe_id' => $subscription->id],
            [
                'user_id' => $user->id,
                'type' => 'stripe',
                'stripe_status' => $subscription->status ?? 'incomplete',
                'stripe_price' => $package->stripe_price_id,
                'quantity' => 1,
            ]
        );

        return [
            'subscription_id' => $subscription->id,
            'client_secret' => $paymentIntent->client_secret,
            'payment_intent_id' => $paymentIntent->id,
            'amount_due_cents' => (int) (is_object($invoice) ? ($invoice->amount_due ?? 0) : 0),
            'currency' => (string) (is_object($invoice) ? ($invoice->currency ?? 'usd') : 'usd'),
            'local_coupon_code' => $localCouponCode,
            'stripe_coupon_id' => $couponId,
        ];
    }

    /**
     * @param  array<string, mixed>  $params
     */
    protected function createIncompleteSubscriptionWithRetry(
        array $params,
        User $user,
        Package $package,
        ?Coupon $userCoupon,
        string $localCouponCode,
    ): \Stripe\Subscription {
        $attempt = 0;
        $lastException = null;

        while ($attempt < 2) {
            $attempt++;
            $prefix = $localCouponCode !== ''
                ? ($attempt === 1 ? 'emb_promo' : 'emb_promo_r')
                : (($params['discounts'][0]['coupon'] ?? null) ? 'emb_disc' : 'emb');

            try {
                return $this->client->subscriptions->create($params, [
                    'idempotency_key' => $this->idempotencyKey(
                        $prefix,
                        $user->id,
                        $package->id,
                        $localCouponCode !== ''
                            ? (int) crc32($localCouponCode.$attempt)
                            : (int) $package->display_price_cents
                    ),
                ]);
            } catch (ApiErrorException $e) {
                $lastException = $e;
                $message = strtolower($e->getMessage());
                $canRetryPromo = $userCoupon
                    && $attempt === 1
                    && (
                        str_contains($message, 'used up')
                        || (str_contains($message, 'coupon') && str_contains($message, 'cannot be applied'))
                    );

                if (! $canRetryPromo) {
                    throw $this->mapStripeApiError($e, 'embedded subscription');
                }

                Log::warning('Retrying embedded subscription with a fresh promo coupon', [
                    'user_id' => $user->id,
                    'package_id' => $package->id,
                    'message' => $e->getMessage(),
                ]);

                $freshCouponId = $this->createEphemeralUserStripeCoupon($userCoupon, $user, true);
                $params['discounts'] = [['coupon' => $freshCouponId]];
                $params['metadata']['stripe_coupon_id'] = $freshCouponId;
            }
        }

        throw $this->mapStripeApiError($lastException, 'embedded subscription');
    }

    /**
     * Cancel leftover incomplete subscriptions so customers don't accumulate drafts.
     */
    public function cancelOpenIncompleteSubscriptions(User $user): void
    {
        $locals = Subscription::query()
            ->where('user_id', $user->id)
            ->whereIn('stripe_status', ['incomplete', 'incomplete_expired'])
            ->get();

        foreach ($locals as $local) {
            if (! empty($local->stripe_id) && str_starts_with((string) $local->stripe_id, 'sub_')) {
                try {
                    $this->client->subscriptions->cancel($local->stripe_id, [
                        'invoice_now' => false,
                        'prorate' => false,
                    ]);
                } catch (ApiErrorException $e) {
                    Log::info('Incomplete subscription cancel skipped', [
                        'stripe_id' => $local->stripe_id,
                        'message' => $e->getMessage(),
                    ]);
                }
            }

            $local->update([
                'stripe_status' => 'canceled',
                'ends_at' => now(),
            ]);
        }
    }

    protected function idempotencyKey(string $prefix, int $userId, int $packageId, ?int $amount = null): string
    {
        // 30-second window reduces duplicate charges from double-clicks without
        // permanently blocking legitimate retries.
        $window = (int) floor(time() / 30);

        return implode('_', array_filter([
            $prefix,
            'u'.$userId,
            'p'.$packageId,
            $amount !== null ? 'a'.$amount : null,
            'w'.$window,
        ]));
    }

    protected function mapStripeApiError(ApiErrorException $e, string $context): CheckoutException
    {
        $code = $e->getStripeCode() ?: $e->getError()?->code;
        $message = $e->getMessage();

        Log::error("Stripe API error during {$context}", [
            'stripe_code' => $code,
            'stripe_type' => $e->getError()?->type,
            'message' => $message,
        ]);

        $userMessage = match ($code) {
            'card_declined' => 'Your payment could not be completed. Please check your details or try another payment method.',
            'expired_card' => 'Your card has expired. Please try another payment method.',
            'insufficient_funds' => 'Your payment could not be completed. Please try another payment method.',
            'authentication_required' => 'Additional authentication is required. Please try again and complete verification.',
            'resource_missing' => "We couldn't start checkout right now. Please try again.",
            default => "We couldn't start checkout right now. Please try again.",
        };

        if (str_contains(strtolower($message), 'product is not active')
            || str_contains(strtolower($message), 'not available to be purchased')) {
            $userMessage = "We couldn't start checkout right now. Please try again.";
        }

        $status = in_array($e->getHttpStatus(), [400, 402, 404, 409, 429], true)
            ? (int) $e->getHttpStatus()
            : 502;

        return new CheckoutException($userMessage, "{$context}: {$message}", $status, $e);
    }
}
