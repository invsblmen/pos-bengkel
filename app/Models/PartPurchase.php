<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use App\Models\Concerns\HandlesPaymentSettlement;
use Illuminate\Database\Eloquent\Model;
use App\Services\DiscountTaxService;

class PartPurchase extends Model
{
    use Auditable, HandlesPaymentSettlement;

    protected $fillable = [
        'purchase_number',
        'supplier_id',
        'purchase_date',
        'expected_delivery_date',
        'actual_delivery_date',
        'status',
        'total_amount',
        'notes',
        'payment_method', 'paid_amount', 'remaining_amount', 'payment_status', 'transfer_destination', 'payment_meta',
        'discount_type', 'discount_value', 'discount_amount',
        'tax_type', 'tax_value', 'tax_amount', 'rounding_adjustment', 'grand_total',
        'unit_cost', 'margin_type', 'margin_value', 'promo_discount_type', 'promo_discount_value',
        'updated_by', 'idempotency_key', 'due_date', 'first_received_at'
    ];

    protected $casts = [
        'purchase_date' => 'date',
        'expected_delivery_date' => 'date',
        'actual_delivery_date' => 'date',
        'due_date' => 'date',
        'first_received_at' => 'datetime',
        'total_amount' => 'integer',
        'discount_amount' => 'integer',
        'tax_amount' => 'integer',
        'rounding_adjustment' => 'integer',
        'grand_total' => 'integer',
        'payment_method' => 'string',
        'transfer_destination' => 'string',
        'payment_meta' => 'array',
        'paid_amount' => 'integer',
        'remaining_amount' => 'integer',
        'payment_status' => 'string',
        'unit_cost' => 'integer',
        'margin_value' => 'decimal:2',
        'promo_discount_value' => 'decimal:2',
    ];

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function paymentRecords()
    {
        return $this->morphMany(PaymentRecord::class, 'payable');
    }

    public function details()
    {
        return $this->hasMany(PartPurchaseDetail::class);
    }

    public function stockMovements()
    {
        return $this->morphMany(PartStockMovement::class, 'reference');
    }

    public function corrections()
    {
        return $this->hasMany(PartPurchaseCorrection::class)->latest();
    }

    /**
     * Calculate selling price based on margin type and value
     */
    public function calculateSellingPrice()
    {
        if ($this->margin_type === 'percent') {
            return $this->unit_cost + ($this->unit_cost * $this->margin_value / 100);
        } else {
            return $this->unit_cost + $this->margin_value;
        }
    }

    /**
     * Get remaining quantity from stock movements
     */
    public function getRemainingQuantity()
    {
        return $this->details->sum(function($detail) {
            $used = PartStockMovement::where('reference_id', $this->id)
                ->where('reference_type', 'App\\Models\\PartPurchase')
                ->where('type', 'out')
                ->sum('quantity');

            return $detail->quantity - $used;
        });
    }

    /**
     * Calculate and update the purchase totals
     */
    public function recalculateTotals()
    {
        // Calculate subtotal from details (use final_amount if available, otherwise subtotal)
        $subtotal = $this->details()->get()->sum(function($detail) {
            return $detail->final_amount ?? $detail->subtotal;
        });

        $totals = DiscountTaxService::calculateTotal(
            $subtotal,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0,
            $this->tax_type ?? 'none',
            $this->tax_value ?? 0,
            ($this->payment_method ?? 'cash') === 'cash'
        );

        $this->total_amount = $subtotal;
        $this->discount_amount = $totals['discount_amount'];
        $this->tax_amount = $totals['tax_amount'];
        $this->rounding_adjustment = $totals['rounding_adjustment'];
        $this->grand_total = $totals['grand_total'];

        $this->applyManualPaymentRounding();
        $this->syncPaymentSettlementStatus();

        return $this;
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            if (empty($model->purchase_number)) {
                $model->purchase_number = self::generatePurchaseNumber();
            }
        });
    }

    public static function generatePurchaseNumber()
    {
        return app(\App\Services\TransactionNumberService::class)->next('part-purchase', 'PUR-');
    }

    /** Ekspresi SQL utang yang sama untuk antrean, supplier, laporan. */
    public static function supplierDebtExpression(string $table = 'part_purchases'): string
    {
        $grand = "COALESCE({$table}.grand_total, {$table}.total_amount, 0)";
        $ordered = "(SELECT COALESCE(SUM(COALESCE(final_amount, subtotal, 0)), 0) FROM part_purchase_details WHERE part_purchase_id = {$table}.id)";
        $received = "(SELECT COALESCE(SUM(COALESCE(final_amount, subtotal, 0) * 1.0 * COALESCE(received_quantity, 0) / CASE WHEN quantity > 0 THEN quantity ELSE 1 END), 0) FROM part_purchase_details WHERE part_purchase_id = {$table}.id)";
        $receivedAmount = "CASE WHEN {$table}.status = 'cancelled' THEN 0 WHEN {$table}.status = 'received' THEN {$grand} WHEN {$ordered} > 0 THEN {$grand} * {$received} / {$ordered} ELSE 0 END";
        $debt = "({$receivedAmount}) - COALESCE({$table}.paid_amount, 0)";
        // remaining_amount lama bisa mencerminkan pembayaran tak
        // tercatat; utang tidak pernah melebihi sisa tercatat itu.
        $capped = "CASE WHEN COALESCE({$table}.remaining_amount, 0) > 0 AND ({$debt}) > {$table}.remaining_amount THEN {$table}.remaining_amount ELSE ({$debt}) END";

        return "CASE WHEN ({$capped}) > 0 THEN ({$capped}) ELSE 0 END";
    }

    /** Nilai barang yang benar-benar diterima, termasuk alokasi header. */
    public function receivedAmount(): int
    {
        if ($this->status === 'cancelled') {
            return 0;
        }
        $grand = max(0, (int) ($this->grand_total ?? $this->total_amount ?? 0));
        if ($this->status === 'received') {
            return $grand;
        }
        $details = $this->relationLoaded('details') ? $this->details : $this->details()->get();
        $orderedFinal = (int) $details->sum(fn ($d) => (int) ($d->final_amount ?? $d->subtotal ?? 0));
        if ($orderedFinal <= 0) {
            return 0;
        }
        $receivedFinal = $details->sum(function ($d) {
            $qty = max(1, (int) $d->quantity);
            $received = min($qty, max(0, (int) ($d->received_quantity ?? 0)));
            return (int) ($d->final_amount ?? $d->subtotal ?? 0) * $received / $qty;
        });

        return (int) round($grand * $receivedFinal / $orderedFinal);
    }

    /** Satu definisi utang: diterima saja dikurangi pembayaran. */
    public function supplierDebtAmount(): int
    {
        $debt = max(0, $this->receivedAmount() - max(0, (int) $this->paid_amount));
        return (int) $this->remaining_amount > 0 ? min($debt, (int) $this->remaining_amount) : $debt;
    }

    public function receivingState(): string
    {
        if ($this->status === 'received') return 'received';
        $details = $this->relationLoaded('details') ? $this->details : $this->details()->get();
        $received = (int) $details->sum(fn ($d) => (int) ($d->received_quantity ?? 0));
        return $received > 0 ? 'partially_received' : $this->status;
    }
}
