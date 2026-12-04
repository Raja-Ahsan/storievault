<?php

namespace App\Providers;

use App\Models\Post;
use Carbon\Carbon;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\View;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Inertia\Inertia;
use Stripe\StripeClient;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(StripeClient::class, function () {
            return new StripeClient(config('services.stripe.secret'));
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Keep asset/Ziggy URLs on the real domain root (never /lp subdirectory).
        if ($root = config('app.url')) {
            URL::forceRootUrl(rtrim($root, '/'));
        }
        if (str_starts_with((string) config('app.url'), 'https://')) {
            URL::forceScheme('https');
        }

        Route::bind('blog_post', fn (string $value) => Post::whereKey($value)->firstOrFail());

        Vite::prefetch(concurrency: 3);
        Inertia::share([
            'appUrl' => env('APP_URL'),
            'today' => Carbon::now()->format('F j, Y'),
            'auth' => function () {
                $user = auth()->user(); 
    
                return [
                    'user' => $user,
                    'subscription_active' => $user?->subscription?->ends_at?->isFuture() ?? false,
                ];
            },
            'categories' => function () {
                return \App\Models\Category::orderBy('name')->get();
            },
        ]);
    }
}

