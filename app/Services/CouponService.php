<?php

namespace App\Services;

use App\Mail\CouponMail;
use App\Models\Coupon;
use App\Models\Story;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class CouponService
{
    /**
     * Registered customer accounts eligible for admin coupon assignment.
     */
    public function eligibleCustomers(): Collection
    {
        return User::query()
            ->where('is_guest', false)
            ->where(function ($q) {
                $q->whereNull('role')->orWhere('role', '!=', 'admin');
            })
            ->where(function ($q) {
                $q->whereNull('is_admin')->orWhere('is_admin', false);
            })
            ->where(function ($q) {
                $q->whereNull('is_active')->orWhere('is_active', true);
            })
            ->orderByRaw('COALESCE(full_name, name) ASC')
            ->get(['id', 'name', 'full_name', 'email']);
    }

    /**
     * Deterministic per-user code from a base prefix (prevents duplicates on resubmit).
     */
    public function codeForUser(string $baseCode, int $userId): string
    {
        return strtoupper(trim($baseCode)).'_U'.$userId;
    }

    /**
     * Coupon is unused and assigned to this user.
     */
    public function findRedeemableForUser(string $code, User $user): ?Coupon
    {
        $coupon = Coupon::query()
            ->where('code', trim($code))
            ->where('is_used', false)
            ->first();

        if (! $coupon) {
            return null;
        }

        if ((int) $coupon->user_id !== (int) $user->id) {
            return null;
        }

        return $coupon;
    }

    /**
     * Create unique coupons for selected customers and email only newly created ones.
     *
     * @param  array<int, int|string>  $userIds
     * @return array{created:int, emailed:int, email_failed:int, skipped:int, message:string}
     */
    public function createAndSend(string $baseCode, float|int $discount, array $userIds, int $adminId): array
    {
        $baseCode = strtoupper(trim($baseCode));
        $userIds = collect($userIds)->map(fn ($id) => (int) $id)->unique()->sort()->values()->all();

        $lockKey = 'coupon-create:'.$adminId.':'.md5($baseCode.'|'.implode(',', $userIds).'|'.$discount);
        $lock = Cache::lock($lockKey, 60);

        if (! $lock->get()) {
            return [
                'created' => 0,
                'emailed' => 0,
                'email_failed' => 0,
                'skipped' => 0,
                'message' => 'Coupon creation is already in progress. Please wait a moment and avoid resubmitting.',
                'duplicate' => true,
            ];
        }

        try {
            $eligibleIds = $this->eligibleCustomers()
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $created = 0;
            $emailed = 0;
            $emailFailed = 0;
            $skipped = 0;

            DB::transaction(function () use (
                $baseCode,
                $discount,
                $userIds,
                $eligibleIds,
                &$created,
                &$emailed,
                &$emailFailed,
                &$skipped
            ) {
                foreach ($userIds as $userId) {
                    if (! in_array($userId, $eligibleIds, true)) {
                        $skipped++;

                        continue;
                    }

                    $user = User::find($userId);
                    if (! $user) {
                        $skipped++;

                        continue;
                    }

                    $code = $this->codeForUser($baseCode, $userId);

                    $coupon = Coupon::firstOrCreate(
                        ['code' => $code],
                        [
                            'user_id' => $userId,
                            'discount' => (int) $discount,
                            'is_used' => false,
                        ]
                    );

                    if (! $coupon->wasRecentlyCreated) {
                        $skipped++;

                        continue;
                    }

                    $created++;
                    $coupon->load('user');

                    $story = Story::query()
                        ->where('user_id', $userId)
                        ->where('is_community', true)
                        ->orderByRaw('(read_count * 0.5) + (comment_count * 0.3) + (likes_count * 0.2) DESC')
                        ->first();

                    if (! $user->email) {
                        $emailFailed++;

                        continue;
                    }

                    try {
                        Mail::to($user->email)->send(new CouponMail($coupon, $story));
                        $emailed++;
                    } catch (\Throwable $e) {
                        $emailFailed++;
                        Log::error('Failed to send coupon email', [
                            'user_id' => $userId,
                            'email' => $user->email,
                            'message' => $e->getMessage(),
                        ]);
                    }
                }
            });

            $message = sprintf(
                '%d coupon(s) created, %d email(s) sent, %d email(s) failed, %d skipped (already existed or ineligible).',
                $created,
                $emailed,
                $emailFailed,
                $skipped
            );

            return [
                'created' => $created,
                'emailed' => $emailed,
                'email_failed' => $emailFailed,
                'skipped' => $skipped,
                'message' => $message,
                'duplicate' => false,
            ];
        } finally {
            optional($lock)->release();
        }
    }

    public function markUsed(string $code, ?int $userId = null): void
    {
        $query = Coupon::query()
            ->where('code', $code)
            ->where('is_used', false);

        if ($userId !== null) {
            $query->where('user_id', $userId);
        }

        $query->update(['is_used' => true]);
    }
}
