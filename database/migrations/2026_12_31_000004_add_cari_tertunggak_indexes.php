<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Pencarian order per pelanggan/kendaraan/nomor dan tertunggak:
     * indeks relasi yang selama ini belum ada, plus sisa tagihan
     * sebagai kolom generated terindeks.
     */
    public function up(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->bigInteger('outstanding_amount')->virtualAs(
                'CASE WHEN (COALESCE(grand_total, total, 0) - COALESCE(paid_amount, 0)) > 0'
                . ' THEN (COALESCE(grand_total, total, 0) - COALESCE(paid_amount, 0)) ELSE 0 END'
            );
            $table->index(['customer_id', 'id'], 'service_orders_customer_idx');
            $table->index(['vehicle_id', 'id'], 'service_orders_vehicle_idx');
            $table->index(['order_number', 'id'], 'service_orders_number_idx');
            $table->index(
                ['status', 'outstanding_amount', 'revenue_at'],
                'service_orders_outstanding_idx'
            );
            $table->index(
                ['status', 'deleted_at', 'vehicle_id'],
                'service_orders_status_deleted_vehicle_idx'
            );
        });

        Schema::table('part_sales', function (Blueprint $table) {
            $table->bigInteger('outstanding_amount')->virtualAs(
                'CASE WHEN (COALESCE(grand_total, subtotal, 0) - COALESCE(paid_amount, 0)) > 0'
                . ' THEN (COALESCE(grand_total, subtotal, 0) - COALESCE(paid_amount, 0)) ELSE 0 END'
            );
            $table->index(
                ['status', 'outstanding_amount'],
                'part_sales_outstanding_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::table('part_sales', function (Blueprint $table) {
            $table->dropIndex('part_sales_outstanding_idx');
            $table->dropColumn('outstanding_amount');
        });

        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_status_deleted_vehicle_idx');
            $table->dropIndex('service_orders_outstanding_idx');
            $table->dropIndex('service_orders_number_idx');
            $table->dropIndex('service_orders_vehicle_idx');
            $table->dropIndex('service_orders_customer_idx');
            $table->dropColumn('outstanding_amount');
        });
    }
};
