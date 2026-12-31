<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('services', function (Blueprint $table) {
            $table->boolean('is_external_work')->default(false)->after('status');
        });

        Schema::table('service_order_details', function (Blueprint $table) {
            // Biaya tukang luar per pekerjaan OPL. Null berarti tidak
            // diketahui (riwayat lama dan yang belum diisi), bukan nol.
            // Terpisah dari cost_price yang khusus modal FIFO sparepart.
            $table->unsignedBigInteger('external_cost')->nullable()->after('cost_price');
            $table->string('external_worker_name')->nullable()->after('external_cost');
        });

        // Jasa impor Access berkode OPL adalah pekerjaan luar. Daftar
        // hasil backfill ini diverifikasi Mek secara agregat di PC
        // sebelum dan sesudah migrate.
        DB::table('services')
            ->whereRaw("UPPER(code) LIKE 'OPL%'")
            ->update(['is_external_work' => true]);
    }

    public function down(): void
    {
        Schema::table('service_order_details', function (Blueprint $table) {
            $table->dropColumn(['external_cost', 'external_worker_name']);
        });

        Schema::table('services', function (Blueprint $table) {
            $table->dropColumn('is_external_work');
        });
    }
};
