<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ServiceCategory extends Model
{
    use Auditable, HasFactory;

    protected $fillable = [
        'parent_id', 'name', 'description', 'icon', 'sort_order'
    ];

    public function parent()
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children()
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('sort_order')->orderBy('name');
    }

    public function services()
    {
        return $this->hasMany(Service::class);
    }

    public function getDepth(): int
    {
        $depth = 0;
        $current = $this;
        while ($current->parent_id !== null) {
            $current = $current->parent;
            $depth++;
        }
        return $depth;
    }
}
