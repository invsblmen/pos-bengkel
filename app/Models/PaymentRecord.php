<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Model;

class PaymentRecord extends Model
{
    use Auditable;

    public const DIRECTION_IN = 'in';

    public const DIRECTION_OUT = 'out';

    protected $fillable = [
        'payable_type',
        'payable_id',
        'direction',
        'method',
        'non_cash_method',
        'applied_amount',
        'cash_received',
        'change_amount',
        'non_cash_amount',
        'manual_rounding_amount',
        'idempotency_key',
        'reversal_of_id',
        'created_by',
        'paid_at',
        'meta',
    ];

    protected $casts = [
        'payable_id' => 'integer',
        'applied_amount' => 'integer',
        'cash_received' => 'integer',
        'change_amount' => 'integer',
        'non_cash_amount' => 'integer',
        'manual_rounding_amount' => 'integer',
        'paid_at' => 'datetime:Y-m-d H:i:s',
        'meta' => 'array',
    ];

    public function payable()
    {
        return $this->morphTo();
    }

    public function reversalOf()
    {
        return $this->belongsTo(self::class, 'reversal_of_id');
    }

    public function reversals()
    {
        return $this->hasMany(self::class, 'reversal_of_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function isReversal(): bool
    {
        return $this->reversal_of_id !== null || (int) $this->applied_amount < 0;
    }
}
