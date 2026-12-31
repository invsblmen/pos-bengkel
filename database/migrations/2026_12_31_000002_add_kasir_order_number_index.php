<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Susulan optimasi kasir: nomor order ternormalisasi terindeks
     * untuk pencarian global/list, dan indeks penutup stats list.
     */
    public function up(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->string('order_number_normalized', 64)
                ->virtualAs("REPLACE(REPLACE(REPLACE(UPPER(COALESCE(order_number, '')), ' ', ''), '-', ''), '.', '')");
            $table->index('order_number_normalized', 'service_orders_order_number_norm_idx');
            $table->index(['deleted_at', 'payment_status'], 'service_orders_deleted_payment_idx');
            $table->index(['status', 'total'], 'service_orders_status_total_idx');
        });
    }

    public function down(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_status_total_idx');
            $table->dropIndex('service_orders_deleted_payment_idx');
            $table->dropIndex('service_orders_order_number_norm_idx');
            $table->dropColumn('order_number_normalized');
        });
    }
};
