<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('service_orders', 'ready_to_pickup_at')) {
            Schema::table('service_orders', function (Blueprint $table) {
                $table->timestamp('ready_to_pickup_at')->nullable()->after('actual_start_at');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('service_orders', 'ready_to_pickup_at')) {
            Schema::table('service_orders', function (Blueprint $table) {
                $table->dropColumn('ready_to_pickup_at');
            });
        }
    }
};
