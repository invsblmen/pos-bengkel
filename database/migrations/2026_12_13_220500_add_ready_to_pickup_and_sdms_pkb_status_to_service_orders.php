<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('service_orders', function (Blueprint $table) {
            if (! Schema::hasColumn('service_orders', 'sdms_pkb_status')) {
                $table->string('sdms_pkb_status')->default('pending');
            }
            if (! Schema::hasColumn('service_orders', 'sdms_pkb_number')) {
                $table->string('sdms_pkb_number')->nullable();
            }
            if (! Schema::hasColumn('service_orders', 'sdms_pkb_synced_at')) {
                $table->timestamp('sdms_pkb_synced_at')->nullable();
            }
        });

        // Status kerja baru ready_to_pickup (Siap Diambil). Kolom status
        // adalah ENUM di MySQL/MariaDB; SQLite menyimpannya sebagai varchar.
        // Nilai 'paid' lama dipertahankan agar data lama tidak rusak.
        $driver = Schema::getConnection()->getDriverName();
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::statement("ALTER TABLE service_orders MODIFY COLUMN status ENUM('pending', 'in_progress', 'ready_to_pickup', 'completed', 'paid', 'cancelled') DEFAULT 'pending'");
        }
    }

    public function down(): void
    {
        $driver = Schema::getConnection()->getDriverName();
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            // Order yang siap diambil kembali ke dikerjakan sebelum enum
            // dipersempit, supaya tidak ada baris yang terpotong.
            DB::table('service_orders')
                ->where('status', 'ready_to_pickup')
                ->update(['status' => 'in_progress']);
            DB::statement("ALTER TABLE service_orders MODIFY COLUMN status ENUM('pending', 'in_progress', 'completed', 'paid', 'cancelled') DEFAULT 'pending'");
        }

        Schema::table('service_orders', function (Blueprint $table) {
            $columns = array_values(array_filter(
                ['sdms_pkb_status', 'sdms_pkb_number', 'sdms_pkb_synced_at'],
                fn (string $column) => Schema::hasColumn('service_orders', $column)
            ));
            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
