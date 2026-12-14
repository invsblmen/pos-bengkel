<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Nama kategori bawaan seeder menjadi Bahasa Indonesia. Hanya nama
    // Inggris bawaan yang persis dikenal yang diganti, dan hanya bila
    // nama Indonesianya belum dipakai kategori lain, agar kategori
    // buatan pengguna tidak tertimpa atau tergabung diam-diam.
    // Deskripsi hanya diselaraskan bila masih deskripsi bawaan lama.
    public function up(): void
    {
        if (!Schema::hasTable('part_categories')) {
            return;
        }

        $defaults = [
            'Engine Parts' => ['Mesin', 'Suku cadang mesin', 'Suku cadang mesin'],
            'Transmission & Clutch' => ['Transmisi dan Kopling', 'Suku cadang transmisi dan kopling', 'Suku cadang transmisi dan kopling'],
            'Electrical Parts' => ['Kelistrikan', 'Suku cadang listrik', 'Suku cadang kelistrikan'],
            'Brake Parts' => ['Rem', 'Suku cadang rem', 'Suku cadang rem'],
            'Suspension Parts' => ['Suspensi', 'Suku cadang suspensi', 'Suku cadang suspensi'],
            'Wheel & Tire' => ['Roda dan Ban', 'Roda dan ban', 'Roda dan ban'],
            'Filters & Fluids' => ['Filter dan Cairan', 'Filter dan cairan servis', 'Filter dan cairan servis'],
            'Fasteners & Hardware' => ['Baut, Mur, dan Pengikat', 'Baut, mur, dan hardware', 'Baut, mur, dan pengikat'],
            'Accessories' => ['Aksesori', 'Aksesori motor', 'Aksesori motor'],
        ];

        foreach ($defaults as $oldName => [$newName, $oldDescription, $newDescription]) {
            $category = DB::table('part_categories')->where('name', $oldName)->first();
            if (!$category) {
                continue;
            }
            if (DB::table('part_categories')->where('name', $newName)->exists()) {
                continue;
            }

            $update = ['name' => $newName, 'updated_at' => now()];
            if ($category->description === $oldDescription) {
                $update['description'] = $newDescription;
            }
            DB::table('part_categories')->where('id', $category->id)->update($update);
        }
    }

    public function down(): void
    {
        // Penggantian nama bawaan tidak dibalik; nama Indonesia adalah
        // keputusan pemilik dan membaliknya bisa menabrak nama unik.
    }
};
