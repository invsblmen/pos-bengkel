<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Model;

class VehicleType extends Model
{
    use Auditable;

    protected $fillable = ['brand', 'model', 'variant', 'year_from', 'year_to', 'is_active'];

    protected $casts = [
        'year_from' => 'integer',
        'year_to' => 'integer',
        'is_active' => 'boolean',
    ];

    protected $appends = ['label'];

    public function vehicles()
    {
        return $this->hasMany(Vehicle::class);
    }

    public function parts()
    {
        return $this->belongsToMany(Part::class, 'part_vehicle_types')->withTimestamps();
    }

    public function services()
    {
        return $this->belongsToMany(Service::class, 'service_vehicle_types')->withTimestamps();
    }

    public function getLabelAttribute(): string
    {
        $label = trim("{$this->brand} {$this->model} {$this->variant}");
        if ($this->year_from || $this->year_to) {
            $label .= ' (' . ($this->year_from ?: '…') . '–' . ($this->year_to ?: 'sekarang') . ')';
        }

        return $label;
    }
}
