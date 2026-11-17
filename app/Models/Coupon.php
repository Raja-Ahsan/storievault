<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Coupon extends Model
{
    protected $fillable = ['user_id', 'code', 'discount', 'is_used'];

    protected $casts = [
        'is_used' => 'boolean',
        'discount' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isAssignedTo(User $user): bool
    {
        return (int) $this->user_id === (int) $user->id;
    }

    public function isRedeemableBy(User $user): bool
    {
        return ! $this->is_used
            && $this->isAssignedTo($user)
            && (int) $this->discount > 0;
    }
}
