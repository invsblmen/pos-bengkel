<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Indeks daftar order servis skala riwayat penuh: fallback selesai
     * hari ini (status, updated_at) dan indeks penutup stats kartu
     * (satu lintasan agregat tanpa menyentuh baris tabel).
     * (status, created_at) dan (status, actual_finish_at) sudah ada.
     */
    public function up(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->index(['status', 'updated_at'], 'service_orders_status_updated_idx');
            $table->index(
                ['deleted_at', 'status', 'payment_status', 'actual_finish_at', 'updated_at', 'total'],
                'service_orders_stats_cover_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_status_updated_idx');
            $table->dropIndex('service_orders_stats_cover_idx');
        });
    }
};
