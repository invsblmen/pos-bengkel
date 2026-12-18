<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleOwnershipHistory extends Model
{
    protected $fillable = [
        'vehicle_id', 'previous_customer_id', 'new_customer_id',
        'transferred_on', 'recorded_by', 'notes',
    ];

    protected $casts = [
        'transferred_on' => 'date',
    ];

    public function vehicle()
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function previousCustomer()
    {
        return $this->belongsTo(Customer::class, 'previous_customer_id');
    }

    public function newCustomer()
    {
        return $this->belongsTo(Customer::class, 'new_customer_id');
    }

    public function recordedBy()
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
