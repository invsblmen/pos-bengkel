<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PartCategory extends Model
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

    public function parts()
    {
        return $this->hasMany(Part::class);
    }

    public function partsByMany()
    {
        return $this->belongsToMany(Part::class, 'part_part_category')->withTimestamps();
    }

    /**
     * Jumlah sparepart pemakai kategori ini, satu definisi dengan
     * saringan kategori di master: kolom utama atau pivot, part yang
     * tersinkron di keduanya tetap dihitung satu.
     */
    public function usedPartsCount(): int
    {
        return Part::query()
            ->where(fn ($q) => $q
                ->where('part_category_id', $this->id)
                ->orWhereHas('categories', fn ($sub) => $sub->where('part_category_id', $this->id)))
            ->count();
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
