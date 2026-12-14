<?php

namespace Database\Seeders;

use App\Models\PartCategory;
use Illuminate\Database\Seeder;

class PartCategorySeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            [
                'name' => 'Mesin',
                'description' => 'Suku cadang mesin',
                'sort_order' => 1,
            ],
            [
                'name' => 'Transmisi dan Kopling',
                'description' => 'Suku cadang transmisi dan kopling',
                'sort_order' => 2,
            ],
            [
                'name' => 'Kelistrikan',
                'description' => 'Suku cadang kelistrikan',
                'sort_order' => 3,
            ],
            [
                'name' => 'Rem',
                'description' => 'Suku cadang rem',
                'sort_order' => 4,
            ],
            [
                'name' => 'Suspensi',
                'description' => 'Suku cadang suspensi',
                'sort_order' => 5,
            ],
            [
                'name' => 'Roda dan Ban',
                'description' => 'Roda dan ban',
                'sort_order' => 6,
            ],
            [
                'name' => 'Filter dan Cairan',
                'description' => 'Filter dan cairan servis',
                'sort_order' => 7,
            ],
            [
                'name' => 'Baut, Mur, dan Pengikat',
                'description' => 'Baut, mur, dan pengikat',
                'sort_order' => 8,
            ],
            [
                'name' => 'Aksesori',
                'description' => 'Aksesori motor',
                'sort_order' => 9,
            ],
        ];

        foreach ($categories as $category) {
            PartCategory::firstOrCreate(
                ['name' => $category['name']],
                $category
            );
        }
    }
}
