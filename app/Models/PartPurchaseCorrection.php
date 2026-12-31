<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Model;

class PartPurchaseCorrection extends Model
{
    use Auditable;

    public const ACTION_RETURN = 'return';
    public const ACTION_CORRECTION = 'correction';

    protected $fillable = [
        'part_purchase_id',
        'part_purchase_detail_id',
        'part_id',
        'created_by',
        'action',
        'quantity_before',
        'quantity_after',
        'unit_price_before',
        'unit_price_after',
        'grand_total_before',
        'grand_total_after',
        'paid_before',
        'paid_after',
        'refund_amount',
        'reason',
        'idempotency_key',
    ];

    protected $casts = [
        'quantity_before' => 'integer',
        'quantity_after' => 'integer',
        'unit_price_before' => 'integer',
        'unit_price_after' => 'integer',
        'grand_total_before' => 'integer',
        'grand_total_after' => 'integer',
        'paid_before' => 'integer',
        'paid_after' => 'integer',
        'refund_amount' => 'integer',
    ];

    public function purchase()
    {
        return $this->belongsTo(PartPurchase::class, 'part_purchase_id');
    }

    public function detail()
    {
        return $this->belongsTo(PartPurchaseDetail::class, 'part_purchase_detail_id');
    }

    public function part()
    {
        return $this->belongsTo(Part::class);
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
