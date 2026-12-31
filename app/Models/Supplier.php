<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Supplier extends Model
{
    use Auditable, HasFactory;

    protected $fillable = [
        'name',
        'phone',
        'email',
        'address',
        'contact_person',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function partPurchases()
    {
        return $this->hasMany(PartPurchase::class);
    }

    public function partPurchaseOrders()
    {
        return $this->hasMany(PartPurchaseOrder::class);
    }

    public function parts()
    {
        return $this->hasMany(Part::class);
    }

    // Part yang menjadikan supplier ini utama atau alternatif resmi.
    public function suppliedParts()
    {
        return $this->belongsToMany(Part::class, 'part_suppliers')
            ->withPivot('is_primary')
            ->withTimestamps();
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    // Supplier nonaktif tidak bisa dipilih untuk transaksi baru, tetapi
    // transaksi lama yang mempertahankan supplier yang sama tetap bisa
    // diedit tanpa mengganti.
    public static function assertSelectable(?int $supplierId, ?int $currentSupplierId = null): void
    {
        if (!$supplierId || $supplierId === $currentSupplierId) {
            return;
        }
        $supplier = static::find($supplierId);
        if ($supplier && !$supplier->is_active) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'supplier_id' => "Supplier {$supplier->name} sedang tidak aktif dan tidak bisa dipilih untuk transaksi baru.",
            ]);
        }
    }
}
