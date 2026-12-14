<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Part extends Model
{
    use HasFactory, SoftDeletes;

    protected static function booted()
    {
        // Part generik tanpa part number resmi mendapat kode lokal unik
        // agar tetap bisa dicari dan dirujuk; part resmi tidak diubah.
        static::created(function (self $part) {
            if (empty($part->part_number) && empty($part->local_code)) {
                $part->forceFill([
                    'local_code' => 'GEN-' . str_pad((string) $part->id, 5, '0', STR_PAD_LEFT),
                ])->saveQuietly();
            }
        });

        static::saved(function (self $part) {
            if ($part->minimal_stock > 0 && $part->stock <= $part->minimal_stock) {
                LowStockAlert::updateOrCreate(
                    ['part_id' => $part->id],
                    [
                        'current_stock' => $part->stock,
                        'minimal_stock' => $part->minimal_stock,
                    ]
                );
            } else {
                LowStockAlert::where('part_id', $part->id)->delete();
            }
        });
    }

    protected $appends = ['display_code'];

    protected $fillable = [
        'part_number', 'local_code', 'barcode', 'name', 'description', 'buy_price', 'sell_price', 'stock', 'minimal_stock', 'rack_location',
        'supplier_id', 'part_category_id', 'unit_measure', 'reorder_level', 'status',
        'has_warranty', 'warranty_duration_days', 'warranty_terms'
    ];

    protected $casts = [
        'stock' => 'integer',
        'reorder_level' => 'integer',
        'minimal_stock' => 'integer',
        'buy_price' => 'integer',
        'sell_price' => 'integer',
        'has_warranty' => 'boolean',
        'warranty_duration_days' => 'integer',
    ];

    public function aliases()
    {
        return $this->hasMany(PartAlias::class);
    }

    public function vehicleTypes()
    {
        return $this->belongsToMany(VehicleType::class, 'part_vehicle_types')->withTimestamps();
    }

    public function displayCode(): ?string
    {
        return $this->part_number ?: $this->local_code;
    }

    public function getDisplayCodeAttribute(): ?string
    {
        return $this->displayCode();
    }

    public function category()
    {
        return $this->belongsTo(PartCategory::class, 'part_category_id');
    }

    public function categories()
    {
        return $this->belongsToMany(PartCategory::class, 'part_part_category')->withTimestamps();
    }

    // Pivot adalah daftar kategori lengkap; kolom part_category_id adalah
    // kategori utama (pertama) yang dibaca katalog dan voucher. Keduanya
    // selalu disinkronkan lewat sini agar tidak beda antar layar.
    public function syncCategoryIds(array $categoryIds): void
    {
        $ids = collect($categoryIds)->map(fn ($id) => (int) $id)->filter()->unique()->values()->all();
        $this->categories()->sync($ids);
        $primary = $ids[0] ?? null;
        if ((int) ($this->part_category_id ?? 0) !== (int) ($primary ?? 0)) {
            $this->forceFill(['part_category_id' => $primary])->saveQuietly();
        }
    }

    public function serviceOrderDetails()
    {
        return $this->hasMany(ServiceOrderDetail::class);
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function stockMovements()
    {
        return $this->hasMany(PartStockMovement::class);
    }

    public function purchases()
    {
        return $this->hasMany(PartPurchase::class);
    }

    public function purchaseDetails()
    {
        return $this->hasMany(PartPurchaseDetail::class);
    }

    public function lowStockAlert()
    {
        return $this->hasOne(LowStockAlert::class);
    }

    /**
     * Get the current cost price based on FIFO (oldest remaining purchase)
     */
    public function getCurrentCostPrice()
    {
        $purchaseDetail = $this->purchaseDetails()
            ->whereHas('partPurchase', fn ($query) => $query->where('status', 'received'))
            ->orderBy('created_at', 'asc')
            ->get()
            ->first(fn ($detail) => $detail->getRemainingQuantity() > 0);

        return $purchaseDetail ? $purchaseDetail->getUnitCostPrice() : (int) ($this->buy_price ?? 0);
    }

    /**
     * Get the selling price for this purchase batch
     */
    public function getSellingPrice($purchase = null)
    {
        $purchaseDetail = $purchase instanceof PartPurchaseDetail
            ? $purchase
            : $this->purchaseDetails()
                ->whereHas('partPurchase', fn ($query) => $query->where('status', 'received'))
                ->orderBy('created_at', 'asc')
                ->get()
                ->first(fn ($detail) => $detail->getRemainingQuantity() > 0);

        return $purchaseDetail
            ? (int) ($purchaseDetail->selling_price ?: $purchaseDetail->calculateSellingPrice())
            : (int) ($this->sell_price ?? 0);
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeLowStock($query)
    {
        return $query->whereRaw('stock <= minimal_stock')
            ->where('minimal_stock', '>', 0);
    }
    /**
     * Check if part stock is below minimal stock
     */
    public function isLowStock(): bool
    {
        if ($this->minimal_stock <= 0) {
            return false;
        }
        return $this->stock <= $this->minimal_stock;
    }

    /**
     * Get accessor for stock status
     */
    public function getStockStatusAttribute(): string
    {
        if ($this->minimal_stock > 0 && $this->stock <= $this->minimal_stock) {
            return 'low';
        }
        if ($this->stock == 0) {
            return 'out';
        }
        return 'normal';
    }
}
