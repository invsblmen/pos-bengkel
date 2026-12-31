<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Service extends Model
{
    use Auditable, HasFactory, SoftDeletes;

    protected $fillable = [
        'code', 'title', 'description', 'est_time_minutes', 'price',
        'service_category_id', 'complexity_level', 'required_tools', 'status',
        'incentive_mode', 'default_incentive_percentage', 'is_external_work',
        'has_warranty', 'warranty_duration_days', 'warranty_terms'
    ];

    protected $casts = [
        'required_tools' => 'array',
        'est_time_minutes' => 'integer',
        'price' => 'integer',
        'default_incentive_percentage' => 'decimal:2',
        'has_warranty' => 'boolean',
        'is_external_work' => 'boolean',
        'warranty_duration_days' => 'integer',
    ];

    public function vehicleTypes()
    {
        return $this->belongsToMany(VehicleType::class, 'service_vehicle_types')->withTimestamps();
    }

    public function vehiclePrices()
    {
        return $this->hasMany(ServiceVehiclePrice::class);
    }

    // Harga khusus tipe motor menang atas harga dasar jasa.
    public function priceForVehicleType(?int $vehicleTypeId): int
    {
        if ($vehicleTypeId) {
            $special = $this->relationLoaded('vehiclePrices')
                ? $this->vehiclePrices->firstWhere('vehicle_type_id', $vehicleTypeId)
                : $this->vehiclePrices()->where('vehicle_type_id', $vehicleTypeId)->first();
            if ($special) {
                return (int) $special->price;
            }
        }

        return (int) $this->price;
    }

    public function aliases()
    {
        return $this->hasMany(ServiceAlias::class);
    }

    public function category()
    {
        return $this->belongsTo(ServiceCategory::class, 'service_category_id');
    }

    public function serviceOrderDetails()
    {
        return $this->hasMany(ServiceOrderDetail::class);
    }

    public function priceAdjustments()
    {
        return $this->hasMany(ServicePriceAdjustment::class);
    }

    public function mechanicIncentives()
    {
        return $this->hasMany(ServiceMechanicIncentive::class);
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }
}
