<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Services\DiscountTaxService;

class PartPurchaseDetail extends Model
{
    protected $fillable = [
        'part_purchase_id',
        'part_id',
        'quantity',
        'received_quantity',
        'unit_price',
        'subtotal',
        'discount_type',
        'discount_value',
        'discount_amount',
        'final_amount',
        'margin_type',
        'margin_value',
        'margin_amount',
        'normal_unit_price',
        'promo_discount_type',
        'promo_discount_value',
        'promo_discount_amount',
        'selling_price',
        'created_by',
        'batch_source',
        'cost_known',
        'supplier_id',
        'received_at',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'received_quantity' => 'integer',
        'unit_price' => 'integer',
        'subtotal' => 'integer',
        'discount_value' => 'float',
        'discount_amount' => 'integer',
        'final_amount' => 'integer',
        'margin_value' => 'float',
        'margin_amount' => 'integer',
        'normal_unit_price' => 'integer',
        'promo_discount_value' => 'float',
        'promo_discount_amount' => 'integer',
        'selling_price' => 'integer',
        'cost_known' => 'boolean',
        'received_at' => 'datetime',
    ];

    public function partPurchase()
    {
        return $this->belongsTo(PartPurchase::class);
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function part()
    {
        return $this->belongsTo(Part::class);
    }

    /**
     * Calculate final amount with discount
     */
    public function calculateFinalAmount()
    {
        $this->final_amount = DiscountTaxService::calculateAmountWithDiscount(
            $this->subtotal ?? 0,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        if ($this->discount_type !== 'none' && $this->discount_value) {
            $this->discount_amount = $this->subtotal - $this->final_amount;
        } else {
            $this->discount_amount = 0;
        }

        return $this;
    }

    /**
     * Calculate all pricing fields comprehensively
     * This ensures consistency between create and update operations
     *
     * @return self
     */
    public function calculateAllPrices()
    {
        // Step 1: Calculate item subtotal and discount
        $this->subtotal = $this->quantity * $this->unit_price;

        $itemDiscountAmount = DiscountTaxService::calculateDiscount(
            $this->subtotal,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        $this->discount_amount = $itemDiscountAmount;
        $this->final_amount = max(0, $this->subtotal - $itemDiscountAmount);

        // Step 2: Calculate cost price after discount
        $priceAfterDiscount = DiscountTaxService::calculateAmountWithDiscount(
            $this->unit_price,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        // Step 3: Calculate margin amount and normal unit price
        // Margin bukan diskon: persennya boleh di atas 100.
        $this->margin_amount = ($this->margin_type ?? 'percent') === 'percent'
            ? (int) round($priceAfterDiscount * max(0.0, (float) ($this->margin_value ?? 0)) / 100)
            : max(0, (int) round((float) ($this->margin_value ?? 0)));

        $hasManualMargin = (float) ($this->margin_value ?? 0) > 0;
        $hasPromoDiscount = ($this->promo_discount_type ?? 'none') !== 'none'
            && (float) ($this->promo_discount_value ?? 0) > 0;

        // For HET-based suppliers, unit_price is the retail selling price. Supplier
        // discount becomes FIFO cost/HPP, not a reduction of the default sell price.
        $this->normal_unit_price = (!$hasManualMargin && !$hasPromoDiscount)
            ? (int) ($this->unit_price ?? 0)
            : $priceAfterDiscount + $this->margin_amount;

        // Step 4: Calculate promo discount amount and final selling price
        $this->promo_discount_amount = DiscountTaxService::calculateDiscount(
            $this->normal_unit_price,
            $this->promo_discount_type ?? 'none',
            $this->promo_discount_value ?? 0
        );

        $this->promo_discount_amount = min($this->normal_unit_price, $this->promo_discount_amount);
        $this->selling_price = max(0, $this->normal_unit_price - $this->promo_discount_amount);

        return $this;
    }

    /**
     * Calculate selling price based on margin
     *
     * @return int selling price per unit
     */
    public function calculateSellingPrice()
    {
        $costPerUnit = $this->getUnitCostPrice();

        if ($this->margin_type === 'percent') {
            // Percentage margin: selling_price = cost + (cost * margin / 100)
            return (int) round($costPerUnit + ($costPerUnit * ($this->margin_value ?? 0) / 100));
        } else {
            // Fixed margin: selling_price = cost + fixed_amount
            return (int) round($costPerUnit + ($this->margin_value ?? 0));
        }
    }

    /**
     * Calculate remaining quantity available (for FIFO tracking)
     *
     * @return int quantity remaining from this purchase
     */
    /**
     * Satu rumus sisa batch untuk alokasi FIFO dan tampilan: semua jenis
     * mutasi konsumsi/pengembalian batch dihitung. Retur/koreksi pembelian
     * sudah mengubah quantity batch di PartPurchaseCorrectionService,
     * jadi movement-nya tidak dihitung lagi agar tidak dobel. Penerimaan
     * batch itu sendiri juga tidak menambah dua kali.
     */
    public static function remainingExpression(string $detail = 'part_purchase_details', string $purchase = 'part_purchases'): string
    {
        $received = "(CASE WHEN {$purchase}.id IS NULL THEN COALESCE({$detail}.received_quantity, {$detail}.quantity)"
            . " WHEN {$purchase}.status = 'received' THEN {$detail}.quantity"
            . " ELSE COALESCE({$detail}.received_quantity, 0) END)";
        $out = "COALESCE((SELECT SUM(qty) FROM part_stock_movements WHERE part_purchase_detail_id = {$detail}.id"
            . " AND type IN ('out', 'adjustment_out')), 0)";
        $in = "COALESCE((SELECT SUM(qty) FROM part_stock_movements WHERE part_purchase_detail_id = {$detail}.id"
            . " AND type IN ('in', 'adjustment_in')"
            . " AND NOT (type IN ('in', 'adjustment_in') AND reference_type = ? AND reference_id = {$detail}.part_purchase_id)"
            . " AND NOT (COALESCE(source, '') IN ('manual_in', 'adjustment', 'initial', 'import', 'opname') AND reversal_of_id IS NULL AND type IN ('in', 'adjustment_in'))), 0)";
        return "{$received} - {$out} + {$in}";
    }

    public function getRemainingQuantity()
    {
        $row = static::query()
            ->leftJoin('part_purchases', 'part_purchases.id', '=', 'part_purchase_details.part_purchase_id')
            ->where('part_purchase_details.id', $this->id)
            ->selectRaw('(' . static::remainingExpression() . ') AS remaining', [PartPurchase::class])
            ->first();
        return max(0, (int) ($row->remaining ?? 0));
    }

    /**
     * Modal per unit batch untuk HPP FIFO.
     *
     * Diskon dan pajak header pembelian dialokasikan proporsional ke
     * batch menurut porsi final_amount-nya terhadap total pembelian:
     * modal batch = final_amount x (total - diskon header + pajak
     * header) / total. Pembulatan pembayaran tidak masuk modal.
     */
    public function getUnitCostPrice(): int
    {
        $quantity = max(1, (int) ($this->quantity ?? 1));

        $baseAmount = (int) ($this->final_amount ?? 0) > 0
            ? (int) $this->final_amount
            : (int) DiscountTaxService::calculateAmountWithDiscount(
                (int) ($this->unit_price ?? 0),
                $this->discount_type ?? 'none',
                $this->discount_value ?? 0
            ) * $quantity;

        // Alokasi FIFO membawa field header sebagai atribut agar tidak
        // ada query per batch; jalur lain membaca relasi pembelian.
        if (array_key_exists('header_total_amount', $this->attributes)) {
            $headerTotal = (int) $this->attributes['header_total_amount'];
            $headerDiscount = (int) ($this->attributes['header_discount_amount'] ?? 0);
            $headerTax = (int) ($this->attributes['header_tax_amount'] ?? 0);
        } else {
            $purchase = $this->relationLoaded('partPurchase')
                ? $this->partPurchase
                : $this->partPurchase()->first(['id', 'total_amount', 'discount_amount', 'tax_amount']);
            $headerTotal = (int) ($purchase->total_amount ?? 0);
            $headerDiscount = (int) ($purchase->discount_amount ?? 0);
            $headerTax = (int) ($purchase->tax_amount ?? 0);
        }

        if ($headerTotal > 0 && ($headerDiscount !== 0 || $headerTax !== 0)) {
            $netHeader = max(0, $headerTotal - $headerDiscount + $headerTax);
            $baseAmount = (int) round($baseAmount * $netHeader / $headerTotal);
        }

        return (int) round($baseAmount / $quantity);
    }
}
