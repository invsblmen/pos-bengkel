<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use App\Models\Concerns\HandlesPaymentSettlement;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Services\CashRoundingService;
use App\Services\DiscountTaxService;

class PartSale extends Model
{
    use Auditable, HasFactory, HandlesPaymentSettlement;

    /** Kolom generated sisa tagihan hanya untuk query terindeks. */
    protected $hidden = ['outstanding_amount'];

    public const STATUS_DRAFT = 'draft';
    public const STATUS_CONFIRMED = 'confirmed';
    public const STATUS_WAITING_STOCK = 'waiting_stock';
    public const STATUS_READY_TO_NOTIFY = 'ready_to_notify';
    public const STATUS_WAITING_PICKUP = 'waiting_pickup';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_CANCELLED = 'cancelled';

    /**
     * Transisi status yang sah. Kembali ke draf dan batal selalu
     * melepas reservasi; selesai dan batal adalah status final.
     * Syarat lunas untuk selesai belum diputuskan pemilik, jadi
     * matriks ini tidak menambah syarat pembayaran baru.
     */
    public const STATUS_TRANSITIONS = [
        self::STATUS_DRAFT => [self::STATUS_CONFIRMED, self::STATUS_WAITING_STOCK, self::STATUS_CANCELLED],
        self::STATUS_CONFIRMED => [self::STATUS_DRAFT, self::STATUS_WAITING_STOCK, self::STATUS_READY_TO_NOTIFY, self::STATUS_WAITING_PICKUP, self::STATUS_COMPLETED, self::STATUS_CANCELLED],
        self::STATUS_WAITING_STOCK => [self::STATUS_DRAFT, self::STATUS_CONFIRMED, self::STATUS_READY_TO_NOTIFY, self::STATUS_WAITING_PICKUP, self::STATUS_COMPLETED, self::STATUS_CANCELLED],
        self::STATUS_READY_TO_NOTIFY => [self::STATUS_DRAFT, self::STATUS_WAITING_PICKUP, self::STATUS_COMPLETED, self::STATUS_CANCELLED],
        self::STATUS_WAITING_PICKUP => [self::STATUS_DRAFT, self::STATUS_COMPLETED, self::STATUS_CANCELLED],
        self::STATUS_COMPLETED => [],
        self::STATUS_CANCELLED => [],
    ];

    public function canTransitionTo(string $status): bool
    {
        return in_array($status, self::STATUS_TRANSITIONS[$this->status] ?? [], true);
    }

    protected $fillable = [
        'sale_number',
        'customer_id',
        'sale_date',
        'part_sales_order_id',
        'subtotal',
        'discount_type',
        'discount_value',
        'discount_amount',
        'voucher_id',
        'voucher_code',
        'voucher_discount_amount',
        'tax_type',
        'tax_value',
        'tax_amount',
        'rounding_adjustment',
        'grand_total',
        'payment_method',
        'paid_amount',
        'remaining_amount',
        'payment_status',
        'transfer_destination',
        'payment_meta',
        'status',
        'ready_notified_at',
        'notes',
        'created_by',
        'idempotency_key',
        'delivered_at',
        'price_audit',
        'cancellation_reason',
        'cancelled_by',
    ];

    protected $casts = [
        'sale_date' => 'date',
        'subtotal' => 'integer',
        'discount_value' => 'float',
        'discount_amount' => 'integer',
        'voucher_id' => 'integer',
        'voucher_discount_amount' => 'integer',
        'tax_value' => 'float',
        'tax_amount' => 'integer',
        'rounding_adjustment' => 'integer',
        'grand_total' => 'integer',
        'payment_method' => 'string',
        'transfer_destination' => 'string',
        'payment_meta' => 'array',
        'paid_amount' => 'integer',
        'remaining_amount' => 'integer',
        'payment_status' => 'string',
        'ready_notified_at' => 'datetime',
        'delivered_at' => 'datetime',
        'price_audit' => 'array',
    ];

    // Relationships
    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function salesOrder()
    {
        return $this->belongsTo(PartSalesOrder::class, 'part_sales_order_id');
    }

    public function details()
    {
        return $this->hasMany(PartSaleDetail::class);
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function stockMovements()
    {
        return $this->morphMany(PartStockMovement::class, 'reference');
    }

    public function voucher()
    {
        return $this->belongsTo(Voucher::class);
    }

    public function paymentRecords()
    {
        return $this->morphMany(PaymentRecord::class, 'payable');
    }

    public function cancelledBy()
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function returns()
    {
        return $this->hasMany(PartSaleReturn::class)->latest();
    }

    // Methods
    public function recalculateTotals()
    {
        // Calculate subtotal from details (use final_amount which includes item discounts)
        // Subtotal bersih sesudah retur: nilai baris proporsional qty
        // yang tidak diretur, agar header selalu menjumlah.
        $subtotal = $this->details()->get()->sum(function($detail) {
            $qty = max(1, (int) $detail->quantity);
            $net = max(0, $qty - (int) ($detail->returned_quantity ?? 0));
            return (int) round(($detail->final_amount ?? $detail->subtotal ?? 0) * $net / $qty);
        });

        $this->subtotal = $subtotal;

        // Apply transaction-level discount
        $this->discount_amount = DiscountTaxService::calculateDiscount(
            $subtotal,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        $voucherDiscountAmount = max(0, (int) ($this->voucher_discount_amount ?? 0));
        $amountAfterDiscount = max(0, $subtotal - $this->discount_amount - $voucherDiscountAmount);

        // Apply transaction-level tax
        $this->tax_amount = DiscountTaxService::calculateTax(
            $amountAfterDiscount,
            $this->tax_type ?? 'none',
            $this->tax_value ?? 0
        );

        $rawTotal = $amountAfterDiscount + $this->tax_amount;
        // Pembulatan Rp100 hanya tunai; non-tunai dan piutang eksak.
        $rounding = ($this->payment_method ?? 'cash') === 'cash'
            ? CashRoundingService::roundToCashDenomination($rawTotal)
            : ['rounding_adjustment' => 0, 'grand_total' => $rawTotal];
        $this->rounding_adjustment = $rounding['rounding_adjustment'];
        $this->grand_total = $rounding['grand_total'];

        $this->applyManualPaymentRounding();
        $this->syncPaymentSettlementStatus();

        return $this;
    }

    public static function generateSaleNumber()
    {
        return app(\App\Services\TransactionNumberService::class)->next('part-sale', 'SAL');
    }
}
