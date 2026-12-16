<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('part_suppliers')) {
            Schema::create('part_suppliers', function (Blueprint $table) {
                $table->id();
                $table->foreignId('part_id')->constrained('parts')->cascadeOnDelete();
                $table->foreignId('supplier_id')->constrained('suppliers')->restrictOnDelete();
                $table->boolean('is_primary')->default(false);
                $table->timestamps();
                $table->unique(['part_id', 'supplier_id']);
                $table->index(['supplier_id', 'is_primary']);
            });
        }

        // Supplier utama lama tetap utama; alternatif tidak dikarang.
        $now = now();
        DB::table('parts')
            ->whereNotNull('supplier_id')
            ->whereExists(fn ($query) => $query->select(DB::raw(1))
                ->from('suppliers')
                ->whereColumn('suppliers.id', 'parts.supplier_id'))
            ->orderBy('id')
            ->chunkById(500, function ($parts) use ($now) {
                DB::table('part_suppliers')->insertOrIgnore($parts->map(fn ($part) => [
                    'part_id' => $part->id,
                    'supplier_id' => $part->supplier_id,
                    'is_primary' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all());
            });

        if (!Schema::hasColumn('mechanics', 'source_code')) {
            Schema::table('mechanics', function (Blueprint $table) {
                // Kode mekanik historis Access; kosong untuk mekanik lama
                // sampai diisi sadar, unik agar importer idempotent.
                $table->string('source_code', 50)->nullable()->unique()->after('employee_number');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('mechanics', 'source_code')) {
            Schema::table('mechanics', function (Blueprint $table) {
                $table->dropUnique(['source_code']);
                $table->dropColumn('source_code');
            });
        }
        Schema::dropIfExists('part_suppliers');
    }
};
