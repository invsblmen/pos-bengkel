<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Data lama selesai sebelum ready_to_pickup_at ada: isi tanggal siap
// diambil dari actual_finish_at (sumber paling jujur yang tersimpan,
// order yang langsung selesai memang siap pada momen selesai).
// Hanya mengisi yang kosong, jadi aman dijalankan ulang. Order lama
// tanpa keduanya tidak dikarang tanggalnya; laporan memakai
// created_at yang stabil sebagai cadangan terakhir, bukan updated_at
// yang bergeser tiap edit.
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('service_orders')
            || ! Schema::hasColumn('service_orders', 'ready_to_pickup_at')
            || ! Schema::hasColumn('service_orders', 'actual_finish_at')) {
            return;
        }

        DB::table('service_orders')
            ->whereIn('status', ['ready_to_pickup', 'completed'])
            ->whereNull('ready_to_pickup_at')
            ->whereNotNull('actual_finish_at')
            ->update(['ready_to_pickup_at' => DB::raw('actual_finish_at')]);
    }

    public function down(): void
    {
        if (! Schema::hasTable('service_orders')
            || ! Schema::hasColumn('service_orders', 'ready_to_pickup_at')
            || ! Schema::hasColumn('service_orders', 'actual_finish_at')) {
            return;
        }

        // Hanya kosongkan baris yang persis hasil backfill di atas;
        // tanggal siap asli dari transisi status tidak sama persis
        // dengan actual_finish_at kecuali order langsung selesai,
        // dan untuk itu laporan tetap memakai actual_finish_at.
        DB::table('service_orders')
            ->whereIn('status', ['ready_to_pickup', 'completed'])
            ->whereNotNull('ready_to_pickup_at')
            ->whereColumn('ready_to_pickup_at', 'actual_finish_at')
            ->update(['ready_to_pickup_at' => null]);
    }
};
