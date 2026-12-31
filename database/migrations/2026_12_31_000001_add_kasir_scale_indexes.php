<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Indeks jalur kasir sesudah impor riwayat penuh (169 ribu order,
     * 56 ribu pelanggan/kendaraan). Kolom generated membuat ekspresi
     * COALESCE/REPLACE yang selama ini memindai seluruh tabel menjadi
     * kolom terindeks; definisi angkanya persis sama.
     */
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('plate_normalized', 32)
                ->virtualAs("REPLACE(REPLACE(REPLACE(UPPER(COALESCE(plate_number, '')), ' ', ''), '-', ''), '.', '')");
            $table->index('plate_normalized', 'vehicles_plate_normalized_idx');
            $table->index(['brand', 'model'], 'vehicles_brand_model_idx');
        });

        Schema::table('customers', function (Blueprint $table) {
            // Pencarian kasir nama/telepon: indeks penutup agar LIKE
            // memindai indeks saja, bukan baris utuh.
            $table->index(['name', 'phone'], 'customers_name_phone_idx');
            $table->index(['phone', 'name'], 'customers_phone_name_idx');
        });

        Schema::table('service_orders', function (Blueprint $table) {
            $table->dateTime('revenue_at')
                ->virtualAs('COALESCE(ready_to_pickup_at, actual_finish_at, created_at)');
            $table->dateTime('finish_at')
                ->virtualAs('COALESCE(actual_finish_at, updated_at)');
            $table->index(
                ['status', 'revenue_at', 'grand_total', 'total', 'paid_amount'],
                'service_orders_status_revenue_cover_idx'
            );
            $table->index(['status', 'finish_at'], 'service_orders_status_finish_at_idx');
            $table->index(
                ['deleted_at', 'status', 'paid_amount', 'grand_total', 'total'],
                'service_orders_outstanding_cover_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_outstanding_cover_idx');
            $table->dropIndex('service_orders_status_finish_at_idx');
            $table->dropIndex('service_orders_status_revenue_cover_idx');
            $table->dropColumn(['revenue_at', 'finish_at']);
        });

        Schema::table('customers', function (Blueprint $table) {
            $table->dropIndex('customers_phone_name_idx');
            $table->dropIndex('customers_name_phone_idx');
        });

        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropIndex('vehicles_brand_model_idx');
            $table->dropIndex('vehicles_plate_normalized_idx');
            $table->dropColumn('plate_normalized');
        });
    }
};
