<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Basis persen insentif per detail jasa dicatat saat persen ditentukan:
// default_jasa (persen bawaan jasa, boleh mengalahkan komisi mekanik
// sebagai pengecualian yang disengaja pemilik), komisi_mekanik, atau
// khusus_mekanik (persen khusus mekanik untuk jasa itu). Detail lama
// NULL berarti basisnya tidak tercatat, bukan ditebak dari master kini.
//
// Menit standar snapshot per detail jasa dikunci bersama snapshot
// order saat siap diambil, agar edit tambah/hapus jasa sesudah kunci
// menggeser total menit persis sebesar jasa yang berubah, bukan
// menghitung ulang jasa lama dari durasi master yang sudah berubah.
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('service_order_details')) {
            return;
        }

        Schema::table('service_order_details', function (Blueprint $table) {
            if (! Schema::hasColumn('service_order_details', 'incentive_basis')) {
                $table->string('incentive_basis', 30)->nullable();
            }
            if (! Schema::hasColumn('service_order_details', 'standard_minutes_snapshot')) {
                $table->integer('standard_minutes_snapshot')->nullable();
            }
        });

        // Order terkunci berjasa tunggal: menit detailnya pasti sama
        // dengan snapshot order. Berjasa banyak tidak bisa dipecah
        // dengan jujur, dibiarkan kosong.
        if (Schema::hasColumn('service_orders', 'standard_minutes_snapshot')) {
            DB::table('service_orders')
                ->whereNotNull('standard_minutes_snapshot')
                ->orderBy('id')
                ->chunkById(500, function ($orders) {
                    foreach ($orders as $order) {
                        $details = DB::table('service_order_details')
                            ->where('service_order_id', $order->id)
                            ->whereNotNull('service_id')
                            ->get(['id', 'standard_minutes_snapshot']);
                        if ($details->count() === 1
                            && $details->first()->standard_minutes_snapshot === null) {
                            DB::table('service_order_details')
                                ->where('id', $details->first()->id)
                                ->update(['standard_minutes_snapshot' => $order->standard_minutes_snapshot]);
                        }
                    }
                });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('service_order_details')) {
            return;
        }

        Schema::table('service_order_details', function (Blueprint $table) {
            foreach (['incentive_basis', 'standard_minutes_snapshot'] as $column) {
                if (Schema::hasColumn('service_order_details', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
