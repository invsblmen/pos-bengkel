<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ServiceAlias extends Model
{
    protected $fillable = ['service_id', 'alias'];

    public function service()
    {
        return $this->belongsTo(Service::class);
    }
}
