<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PartAlias extends Model
{
    protected $fillable = ['part_id', 'alias'];

    public function part()
    {
        return $this->belongsTo(Part::class);
    }
}
