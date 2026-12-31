<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PartStockMovement extends Model
{
    use Auditable, HasFactory;

    protected $fillable = [
        'part_id',
        'part_purchase_detail_id',
        'part_sale_detail_id',
        'service_order_detail_id',
        'type',
        'qty',
        'before_stock',
        'after_stock',
        'unit_price',
        'supplier_id',
        'reference_type',
        'reference_id',
        'notes',
        'created_by',
        'source',
        'reason_code',
        'cost_price',
        'cost_known',
        'rack_location',
        'idempotency_key',
        'reversal_of_id',
        'stock_opname_session_id',
    ];

    public const REASONS = [
        'titipan' => 'Titipan',
        'rusak' => 'Rusak',
        'hilang' => 'Hilang',
        'pemakaian_internal' => 'Pemakaian Internal',
        'koreksi_hitung' => 'Koreksi Hitung',
        'stok_awal' => 'Stok Awal',
        'lain_lain' => 'Lain-lain',
    ];

    /** Kolom generated arah mutasi hanya untuk query terindeks. */
    protected $hidden = ['stock_direction'];

    protected $casts = [
        'qty' => 'integer',
        'before_stock' => 'integer',
        'after_stock' => 'integer',
        'cost_price' => 'integer',
        'cost_known' => 'boolean',
    ];

    // Mutasi adalah buku besar: tidak diedit/dihapus, koreksi lewat pembalik.
    protected static function booted(): void
    {
        static::updating(fn () => false);
        static::deleting(fn () => false);
    }

    /** Tipe warisan yang arahnya pasti walau sebelum/sesudah kosong. */
    public const IN_TYPES = [
        'in', 'stock_in', 'adjustment_in', 'purchase', 'purchase_received',
        'purchase_order_received', 'purchase_correction_in', 'sales_order_reversal',
        'return', 'sale_return', 'service_order_return', 'service_order_reversal',
        'manual_in', 'initial',
    ];

    public const OUT_TYPES = [
        'out', 'stock_out', 'adjustment_out', 'purchase_return', 'purchase_reversal',
        'purchase_order_reversal', 'purchase_correction_out', 'sale', 'sales_order',
        'service_order', 'manual_out', 'warranty',
    ];

    public function direction(): ?string
    {
        if ($this->before_stock !== null && $this->after_stock !== null && $this->after_stock !== $this->before_stock) {
            return $this->after_stock > $this->before_stock ? 'in' : 'out';
        }
        // Tipe ambigu (adjustment, import, opname, reversal, transaksi
        // lama) tanpa selisih stok arahnya tidak diketahui, bukan keluar.
        return in_array($this->type, self::IN_TYPES, true) ? 'in'
            : (in_array($this->type, self::OUT_TYPES, true) ? 'out' : null);
    }

    public function reversalOf()
    {
        return $this->belongsTo(self::class, 'reversal_of_id');
    }

    public function reversal()
    {
        return $this->hasOne(self::class, 'reversal_of_id');
    }

    public function opnameSession()
    {
        return $this->belongsTo(StockOpnameSession::class, 'stock_opname_session_id');
    }


    public function part()
    {
        return $this->belongsTo(Part::class);
    }

    public function purchaseDetail()
    {
        return $this->belongsTo(PartPurchaseDetail::class, 'part_purchase_detail_id');
    }

    public function saleDetail()
    {
        return $this->belongsTo(PartSaleDetail::class, 'part_sale_detail_id');
    }

    public function serviceOrderDetail()
    {
        return $this->belongsTo(ServiceOrderDetail::class, 'service_order_detail_id');
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function reference()
    {
        return $this->morphTo();
    }
}
