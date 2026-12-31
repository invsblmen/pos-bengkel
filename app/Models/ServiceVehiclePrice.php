<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Model;

class ServiceVehiclePrice extends Model
{
    use Auditable;

    protected $fillable = ['service_id', 'vehicle_type_id', 'price'];

    protected $casts = ['price' => 'integer'];

    public function service()
    {
        return $this->belongsTo(Service::class);
    }

    public function vehicleType()
    {
        return $this->belongsTo(VehicleType::class);
    }
}
