<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Samakan kategori ganda lama: pivot dilengkapi dari kolom tunggal,
    // kolom tunggal yang kosong diisi kategori pivot pertama. Tidak ada
    // kolom atau data yang dihapus.
    public function up(): void
    {
        if (!Schema::hasTable('parts') || !Schema::hasTable('part_part_category')) {
            return;
        }

        $now = now();
        DB::table('parts')->whereNotNull('part_category_id')->orderBy('id')
            ->chunkById(500, function ($parts) use ($now) {
                foreach ($parts as $part) {
                    $exists = DB::table('part_part_category')
                        ->where('part_id', $part->id)
                        ->where('part_category_id', $part->part_category_id)
                        ->exists();
                    if (!$exists) {
                        DB::table('part_part_category')->insert([
                            'part_id' => $part->id,
                            'part_category_id' => $part->part_category_id,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            });

        DB::table('parts')->whereNull('part_category_id')->orderBy('id')
            ->chunkById(500, function ($parts) {
                foreach ($parts as $part) {
                    $first = DB::table('part_part_category')
                        ->where('part_id', $part->id)
                        ->orderBy('id')
                        ->value('part_category_id');
                    if ($first) {
                        DB::table('parts')->where('id', $part->id)
                            ->update(['part_category_id' => $first]);
                    }
                }
            });
    }

    public function down(): void
    {
        // Backfill penyelarasan tidak dibalik; menghapusnya bisa
        // mengembalikan perbedaan antar layar.
    }
};
