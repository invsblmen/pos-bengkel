<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Fondasi skala katalog: tipe motor lintas merek, kesesuaian part/jasa,
// harga jasa khusus tipe, alias nama part, dan kode lokal part generik.
// Hanya menambah; data lama tidak diubah dan kendaraan tanpa tipe tetap jalan.
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('vehicle_types')) {
            Schema::create('vehicle_types', function (Blueprint $table) {
                $table->id();
                $table->string('brand', 100);
                $table->string('model', 100);
                $table->string('variant', 100)->nullable();
                $table->unsignedSmallInteger('year_from')->nullable();
                $table->unsignedSmallInteger('year_to')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
                $table->index(['brand', 'model']);
                $table->unique(['brand', 'model', 'variant', 'year_from', 'year_to'], 'vehicle_types_unique_type');
            });
        }

        if (Schema::hasTable('vehicles') && !Schema::hasColumn('vehicles', 'vehicle_type_id')) {
            Schema::table('vehicles', function (Blueprint $table) {
                $table->foreignId('vehicle_type_id')->nullable()->constrained('vehicle_types')->nullOnDelete();
            });
        }

        if (!Schema::hasTable('part_vehicle_types')) {
            Schema::create('part_vehicle_types', function (Blueprint $table) {
                $table->id();
                $table->foreignId('part_id')->constrained()->cascadeOnDelete();
                $table->foreignId('vehicle_type_id')->constrained()->cascadeOnDelete();
                $table->timestamps();
                $table->unique(['part_id', 'vehicle_type_id']);
                $table->index('vehicle_type_id');
            });
        }

        if (!Schema::hasTable('service_vehicle_types')) {
            Schema::create('service_vehicle_types', function (Blueprint $table) {
                $table->id();
                $table->foreignId('service_id')->constrained()->cascadeOnDelete();
                $table->foreignId('vehicle_type_id')->constrained()->cascadeOnDelete();
                $table->timestamps();
                $table->unique(['service_id', 'vehicle_type_id']);
                $table->index('vehicle_type_id');
            });
        }

        if (!Schema::hasTable('service_vehicle_prices')) {
            Schema::create('service_vehicle_prices', function (Blueprint $table) {
                $table->id();
                $table->foreignId('service_id')->constrained()->cascadeOnDelete();
                $table->foreignId('vehicle_type_id')->constrained()->cascadeOnDelete();
                $table->unsignedBigInteger('price');
                $table->timestamps();
                $table->unique(['service_id', 'vehicle_type_id']);
            });
        }

        if (!Schema::hasTable('part_aliases')) {
            Schema::create('part_aliases', function (Blueprint $table) {
                $table->id();
                $table->foreignId('part_id')->constrained()->cascadeOnDelete();
                $table->string('alias', 150);
                $table->timestamps();
                $table->unique(['part_id', 'alias']);
                $table->index('alias');
            });
        }

        if (Schema::hasTable('parts') && !Schema::hasColumn('parts', 'local_code')) {
            Schema::table('parts', function (Blueprint $table) {
                $table->string('local_code', 50)->nullable()->unique();
            });
        }

        // Indeks pencarian; nama indeks eksplisit agar rollback aman.
        $indexes = [
            ['parts', 'part_number', 'parts_part_number_search_idx'],
            ['parts', 'barcode', 'parts_barcode_search_idx'],
            ['parts', 'name', 'parts_name_search_idx'],
            ['services', 'code', 'services_code_search_idx'],
            ['services', 'title', 'services_title_search_idx'],
        ];
        foreach ($indexes as [$tableName, $column, $indexName]) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, $column)
                && !Schema::hasIndex($tableName, $indexName)) {
                Schema::table($tableName, function (Blueprint $table) use ($column, $indexName) {
                    $table->index($column, $indexName);
                });
            }
        }
    }

    public function down(): void
    {
        $indexes = [
            ['parts', 'parts_part_number_search_idx'],
            ['parts', 'parts_barcode_search_idx'],
            ['parts', 'parts_name_search_idx'],
            ['services', 'services_code_search_idx'],
            ['services', 'services_title_search_idx'],
        ];
        foreach ($indexes as [$tableName, $indexName]) {
            if (Schema::hasTable($tableName) && Schema::hasIndex($tableName, $indexName)) {
                Schema::table($tableName, function (Blueprint $table) use ($indexName) {
                    $table->dropIndex($indexName);
                });
            }
        }

        if (Schema::hasTable('parts') && Schema::hasColumn('parts', 'local_code')) {
            if (Schema::hasIndex('parts', 'parts_local_code_unique')) {
                Schema::table('parts', function (Blueprint $table) {
                    $table->dropUnique('parts_local_code_unique');
                });
            }
            Schema::table('parts', function (Blueprint $table) {
                $table->dropColumn('local_code');
            });
        }

        Schema::dropIfExists('part_aliases');
        Schema::dropIfExists('service_vehicle_prices');
        Schema::dropIfExists('service_vehicle_types');
        Schema::dropIfExists('part_vehicle_types');

        if (Schema::hasTable('vehicles') && Schema::hasColumn('vehicles', 'vehicle_type_id')) {
            Schema::table('vehicles', function (Blueprint $table) {
                $table->dropConstrainedForeignId('vehicle_type_id');
            });
        }

        Schema::dropIfExists('vehicle_types');
    }
};
