<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Services\DiscountTaxService;

class ServiceOrderDetail extends Model
{
    use Auditable, HasFactory;

    protected $fillable = [
        'service_order_id', 'service_id', 'part_id', 'source_purchase_detail_id',
        'cost_price', 'external_cost', 'external_worker_name', 'selling_price', 'qty', 'price', 'notes', 'amount',
        'base_amount', 'auto_discount_amount', 'auto_discount_notes',
        'auto_discount_override_reason', 'auto_discount_override_by', 'auto_discount_override_at',
        'discount_type', 'discount_value', 'discount_amount', 'final_amount',
        'incentive_percentage', 'incentive_amount', 'incentive_basis',
        'standard_minutes_snapshot'
    ];

    protected $casts = [
        'amount' => 'integer',
        'cost_price' => 'integer',
        'external_cost' => 'integer',
        'selling_price' => 'integer',
        'base_amount' => 'integer',
        'auto_discount_amount' => 'integer',
        'discount_amount' => 'integer',
        'final_amount' => 'integer',
        'incentive_percentage' => 'decimal:2',
        'incentive_amount' => 'integer',
        'auto_discount_override_at' => 'datetime',
    ];

    public function serviceOrder()
    {
        return $this->belongsTo(ServiceOrder::class);
    }

    public function service()
    {
        return $this->belongsTo(Service::class);
    }

    public function part()
    {
        return $this->belongsTo(Part::class);
    }

    public function autoDiscountOverrideUser()
    {
        return $this->belongsTo(User::class, 'auto_discount_override_by');
    }

    public function sourcePurchaseDetail()
    {
        return $this->belongsTo(PartPurchaseDetail::class, 'source_purchase_detail_id');
    }

    /**
     * Calculate final amount with discount
     */
    public function calculateFinalAmount()
    {
        $amount = $this->amount ?? 0;

        $this->final_amount = DiscountTaxService::calculateAmountWithDiscount(
            $amount,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        if ($this->discount_type !== 'none' && $this->discount_value) {
            $this->discount_amount = $amount - $this->final_amount;
        } else {
            $this->discount_amount = 0;
        }

        return $this;
    }
}
