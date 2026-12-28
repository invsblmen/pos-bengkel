<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Indeks skala daftar sesudah impor riwayat penuh: urutan bawaan
     * Mutasi Stok dan Kendaraan (created_at, id) tanpa filesort
     * ratusan ribu baris. Cabang tanggal pengakuan Laba Sparepart
     * memakai indeks (status, kolom) yang sudah ada.
     */
    public function up(): void
    {
        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->index(['created_at', 'id'], 'part_stock_movements_created_id_idx');
            });
        }

        Schema::table('vehicles', function (Blueprint $table) {
            $table->index(['created_at', 'id'], 'vehicles_created_id_idx');
        });
    }

    public function down(): void
    {
        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->dropIndex('part_stock_movements_created_id_idx');
            });
        }

        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropIndex('vehicles_created_id_idx');
        });
    }
};
