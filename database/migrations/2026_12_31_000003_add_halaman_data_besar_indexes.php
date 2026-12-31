<?php

use App\Models\PartStockMovement;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Halaman data besar: arah mutasi stok sebagai kolom generated
     * terindeks (summary 454 ribu mutasi), indeks penutup sisa batch
     * FIFO, dan hitungan kendaraan terlayani per kendaraan unik.
     */
    public function up(): void
    {
        $in = "'" . implode("','", PartStockMovement::IN_TYPES) . "'";
        $out = "'" . implode("','", PartStockMovement::OUT_TYPES) . "'";

        Schema::table('part_stock_movements', function (Blueprint $table) use ($in, $out) {
            $table->string('stock_direction', 8)->nullable()
                ->virtualAs("CASE WHEN after_stock > before_stock THEN 'in'"
                    . " WHEN after_stock < before_stock THEN 'out'"
                    . " WHEN type IN ({$in}) THEN 'in'"
                    . " WHEN type IN ({$out}) THEN 'out' ELSE NULL END");
            $table->index(['stock_direction', 'qty'], 'movements_direction_qty_idx');
            $table->index(
                ['part_purchase_detail_id', 'type', 'qty', 'source', 'reference_type', 'reference_id', 'reversal_of_id'],
                'movements_batch_remaining_idx'
            );
        });

        Schema::table('service_orders', function (Blueprint $table) {
            $table->index(['status', 'vehicle_id'], 'service_orders_status_vehicle_idx');
            $table->index(['created_at', 'vehicle_id'], 'service_orders_created_vehicle_idx');
        });

        Schema::table('part_purchase_details', function (Blueprint $table) {
            $table->index(
                ['part_id', 'batch_source', 'received_at', 'id'],
                'purchase_details_part_batch_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::table('part_purchase_details', function (Blueprint $table) {
            $table->dropIndex('purchase_details_part_batch_idx');
        });

        Schema::table('service_orders', function (Blueprint $table) {
            $table->dropIndex('service_orders_created_vehicle_idx');
            $table->dropIndex('service_orders_status_vehicle_idx');
        });

        Schema::table('part_stock_movements', function (Blueprint $table) {
            $table->dropIndex('movements_batch_remaining_idx');
            $table->dropIndex('movements_direction_qty_idx');
            $table->dropColumn('stock_direction');
        });
    }
};
