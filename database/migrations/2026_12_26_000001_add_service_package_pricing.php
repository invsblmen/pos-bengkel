<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('service_price_adjustments', function (Blueprint $table) {
            if (! Schema::hasColumn('service_price_adjustments', 'trigger_service_category_id')) {
                $table->foreignId('trigger_service_category_id')
                    ->nullable()
                    ->after('trigger_service_id')
                    ->constrained('service_categories')
                    ->cascadeOnDelete();
            }
        });

        // Pemicu kini jasa tertentu ATAU kategori/paket, dan hasil
        // potongan bisa harga akhir khusus. Kolom lama enum percent/fixed
        // dan trigger wajib dilonggarkan menjadi string + nullable.
        Schema::table('service_price_adjustments', function (Blueprint $table) {
            $table->foreignId('trigger_service_id')->nullable()->change();
            $table->string('discount_type', 20)->default('fixed')->change();
        });

        Schema::table('service_order_details', function (Blueprint $table) {
            if (! Schema::hasColumn('service_order_details', 'auto_discount_override_reason')) {
                $table->string('auto_discount_override_reason')->nullable()->after('auto_discount_notes');
            }
            if (! Schema::hasColumn('service_order_details', 'auto_discount_override_by')) {
                $table->foreignId('auto_discount_override_by')->nullable()->after('auto_discount_override_reason')
                    ->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('service_order_details', 'auto_discount_override_at')) {
                $table->timestamp('auto_discount_override_at')->nullable()->after('auto_discount_override_by');
            }
        });
    }

    public function down(): void
    {
        Schema::table('service_order_details', function (Blueprint $table) {
            foreach (['auto_discount_override_at', 'auto_discount_override_by', 'auto_discount_override_reason'] as $column) {
                if (Schema::hasColumn('service_order_details', $column)) {
                    $table->dropColumn($column);
                }
            }
        });

        Schema::table('service_price_adjustments', function (Blueprint $table) {
            if (Schema::hasColumn('service_price_adjustments', 'trigger_service_category_id')) {
                $table->dropConstrainedForeignId('trigger_service_category_id');
            }
        });
    }
};
