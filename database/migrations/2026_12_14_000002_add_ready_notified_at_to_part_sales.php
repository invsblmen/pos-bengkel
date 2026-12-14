<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('part_sales', 'ready_notified_at')) {
            Schema::table('part_sales', function (Blueprint $table) {
                $table->timestamp('ready_notified_at')->nullable()->after('status');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('part_sales', 'ready_notified_at')) {
            Schema::table('part_sales', function (Blueprint $table) {
                $table->dropColumn('ready_notified_at');
            });
        }
    }
};
