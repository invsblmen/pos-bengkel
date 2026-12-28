<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Indeks skala Laba Sparepart: header transaksi memeriksa detail
     * per penjualan/order (EXISTS) dan baris laba memeriksa movement
     * modal tidak diketahui per detail (NOT EXISTS). Tanpa indeks
     * detail, pemeriksaan itu memindai tabel detail per header.
     * SQLite tidak membuat indeks foreign key otomatis; di MariaDB
     * indeks eksplisit ini sejajar indeks FK bawaan InnoDB.
     */
    public function up(): void
    {
        Schema::table('part_sale_details', function (Blueprint $table) {
            $table->index(['part_sale_id'], 'part_sale_details_sale_idx');
        });

        Schema::table('service_order_details', function (Blueprint $table) {
            $table->index(['service_order_id', 'part_id'], 'service_order_details_order_part_idx');
        });

        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->index(['part_sale_detail_id', 'cost_known'], 'part_stock_movements_sale_cost_idx');
                $table->index(['service_order_detail_id', 'cost_known'], 'part_stock_movements_order_cost_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::table('part_sale_details', function (Blueprint $table) {
            $table->dropIndex('part_sale_details_sale_idx');
        });

        Schema::table('service_order_details', function (Blueprint $table) {
            $table->dropIndex('service_order_details_order_part_idx');
        });

        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->dropIndex('part_stock_movements_sale_cost_idx');
                $table->dropIndex('part_stock_movements_order_cost_idx');
            });
        }
    }
};
