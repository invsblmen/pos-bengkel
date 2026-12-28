<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Indeks skala dashboard/laporan sesudah impor riwayat penuh:
     * agregat status + tanggal pengakuan tidak lagi memindai seluruh
     * order/penjualan historis.
     */
    public function up(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->index(['status', 'ready_to_pickup_at'], 'service_orders_status_ready_idx');
            $table->index(['status', 'actual_finish_at'], 'service_orders_status_finish_idx');
        });

        if (Schema::hasColumn('part_sales', 'delivered_at')) {
            Schema::table('part_sales', function (Blueprint $table) {
                $table->index(['status', 'delivered_at'], 'part_sales_status_delivered_idx');
            });
        }

        Schema::table('service_order_details', function (Blueprint $table) {
            $table->index(['part_id'], 'service_order_details_part_idx');
        });

        Schema::table('part_sale_details', function (Blueprint $table) {
            $table->index(['part_id'], 'part_sale_details_part_idx');
        });

        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->index(['part_sale_detail_id'], 'part_stock_movements_sale_detail_idx');
                $table->index(['service_order_detail_id'], 'part_stock_movements_order_detail_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_status_ready_idx');
            $table->dropIndex('service_orders_status_finish_idx');
        });

        if (Schema::hasColumn('part_sales', 'delivered_at')) {
            Schema::table('part_sales', function (Blueprint $table) {
                $table->dropIndex('part_sales_status_delivered_idx');
            });
        }

        Schema::table('service_order_details', function (Blueprint $table) {
            $table->dropIndex('service_order_details_part_idx');
        });

        Schema::table('part_sale_details', function (Blueprint $table) {
            $table->dropIndex('part_sale_details_part_idx');
        });

        if (Schema::hasTable('part_stock_movements')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->dropIndex('part_stock_movements_sale_detail_idx');
                $table->dropIndex('part_stock_movements_order_detail_idx');
            });
        }
    }
};
