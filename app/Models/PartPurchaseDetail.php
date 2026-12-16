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
    ];

    public function partPurchase()
    {
        return $this->belongsTo(PartPurchase::class);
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
    public function getRemainingQuantity()
    {
        $outbound = PartStockMovement::where('part_purchase_detail_id', $this->id)
            ->whereIn('type', ['out', 'adjustment_out'])
            ->sum('qty');

        // Penerimaan batch itu sendiri (stok masuk manual) bukan retur,
        // jadi tidak menambah sisa batch dua kali.
        $returned = PartStockMovement::where('part_purchase_detail_id', $this->id)
            ->where('type', 'in')
            ->where(function ($query) {
                $query->whereNull('reference_type')
                    ->orWhere('reference_type', '!=', PartPurchase::class)
                    ->orWhere('reference_id', '!=', $this->part_purchase_id);
            })
            ->sum('qty');

        $received = (int) ($this->received_quantity ?? 0);
        if ($received === 0 && $this->partPurchase()->value('status') === 'received') {
            $received = (int) $this->quantity;
        }

        return max(0, $received - (int) $outbound + (int) $returned);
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
