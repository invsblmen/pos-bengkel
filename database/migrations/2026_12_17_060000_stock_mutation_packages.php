<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Enam paket Mutasi Stok: sumber/alasan/modal mutasi, batch resmi tanpa
// header pembelian, koreksi pembalik, dan sesi opname per rak. Aditif;
// batch STK- lama tetap utuh dan ditandai batch_source agar bisa disaring.
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('stock_opname_sessions')) {
            Schema::create('stock_opname_sessions', function (Blueprint $table) {
                $table->id();
                $table->string('opname_number')->unique();
                $table->string('rack_location')->nullable()->index();
                $table->string('status')->default('counting')->index(); // counting, pending_approval, approved, cancelled
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('approved_at')->nullable();
                $table->timestamps();
            });
        }
        if (! Schema::hasTable('stock_opname_items')) {
            Schema::create('stock_opname_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('stock_opname_session_id')->constrained('stock_opname_sessions')->cascadeOnDelete();
                $table->foreignId('part_id')->constrained('parts')->cascadeOnDelete();
                $table->integer('system_stock');
                $table->integer('counted_stock')->nullable();
                $table->integer('difference')->nullable();
                $table->bigInteger('unit_cost')->nullable();
                $table->boolean('cost_known')->default(true);
                $table->string('reason_code')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->unique(['stock_opname_session_id', 'part_id']);
            });
        }

        Schema::table('part_stock_movements', function (Blueprint $table) {
            if (! Schema::hasColumn('part_stock_movements', 'source')) {
                $table->string('source', 40)->nullable()->index();
            }
            if (! Schema::hasColumn('part_stock_movements', 'reason_code')) {
                $table->string('reason_code', 40)->nullable()->index();
            }
            if (! Schema::hasColumn('part_stock_movements', 'cost_price')) {
                $table->bigInteger('cost_price')->nullable();
            }
            if (! Schema::hasColumn('part_stock_movements', 'cost_known')) {
                $table->boolean('cost_known')->default(true);
            }
            if (! Schema::hasColumn('part_stock_movements', 'rack_location')) {
                $table->string('rack_location')->nullable()->index();
            }
            if (! Schema::hasColumn('part_stock_movements', 'idempotency_key')) {
                $table->string('idempotency_key', 80)->nullable()->unique();
            }
        });
        // FK satu per satu: SQLite menolak beberapa FK baru sekaligus.
        if (! Schema::hasColumn('part_stock_movements', 'reversal_of_id')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->foreignId('reversal_of_id')->nullable()->constrained('part_stock_movements')->nullOnDelete();
            });
        }
        if (! Schema::hasColumn('part_stock_movements', 'stock_opname_session_id')) {
            Schema::table('part_stock_movements', function (Blueprint $table) {
                $table->foreignId('stock_opname_session_id')->nullable()->constrained('stock_opname_sessions')->nullOnDelete();
            });
        }
        Schema::table('part_stock_movements', function (Blueprint $table) {
            foreach ([
                [['created_at', 'id'], 'psm_created_id_idx'],
                [['part_id', 'created_at', 'id'], 'psm_part_created_idx'],
                [['type', 'created_at'], 'psm_type_created_idx'],
                [['part_purchase_detail_id', 'type'], 'psm_batch_type_idx'],
                [['reference_type', 'reference_id'], 'psm_reference_idx'],
            ] as [$columns, $name]) {
                if (! Schema::hasIndex('part_stock_movements', $name)) {
                    $table->index($columns, $name);
                }
            }
        });

        Schema::table('part_purchase_details', function (Blueprint $table) {
            if (! Schema::hasColumn('part_purchase_details', 'batch_source')) {
                $table->string('batch_source', 30)->default('purchase')->index();
            }
            if (! Schema::hasColumn('part_purchase_details', 'cost_known')) {
                $table->boolean('cost_known')->default(true);
            }
            if (! Schema::hasColumn('part_purchase_details', 'received_at')) {
                $table->timestamp('received_at')->nullable();
            }
        });
        if (! Schema::hasColumn('part_purchase_details', 'supplier_id')) {
            Schema::table('part_purchase_details', function (Blueprint $table) {
                $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            });
        }
        // Batch resmi (manual/opname/impor) tidak punya header pembelian.
        Schema::table('part_purchase_details', function (Blueprint $table) {
            $table->foreignId('part_purchase_id')->nullable()->change();
        });

        if (Schema::hasTable('part_sale_details') && ! Schema::hasColumn('part_sale_details', 'cost_known')) {
            Schema::table('part_sale_details', function (Blueprint $table) {
                $table->boolean('cost_known')->default(true);
            });
            DB::table('part_sale_details')->where('cost_price', '<=', 0)->update(['cost_known' => false]);
        }

        // Batch STK- lama ditandai sumbernya; headernya disaring dari
        // daftar/laporan pembelian, datanya tidak dihapus.
        DB::table('part_purchase_details')
            ->whereIn('part_purchase_id', fn ($q) => $q->select('id')->from('part_purchases')->where('purchase_number', 'like', 'STK-%'))
            ->update(['batch_source' => 'manual']);
        DB::table('part_purchase_details')
            ->where('unit_price', '<=', 0)
            ->where('batch_source', '!=', 'purchase')
            ->update(['cost_known' => false]);
    }

    public function down(): void
    {
        if (Schema::hasTable('part_sale_details') && Schema::hasColumn('part_sale_details', 'cost_known')) {
            Schema::table('part_sale_details', fn (Blueprint $table) => $table->dropColumn('cost_known'));
        }
        // Batch tanpa header tidak bisa kembali ke kolom wajib; rollback
        // hanya aman sebelum batch resmi pertama dibuat.
        Schema::table('part_purchase_details', function (Blueprint $table) {
            $table->foreignId('part_purchase_id')->nullable(false)->change();
        });
        foreach (['supplier_id'] as $column) {
            if (Schema::hasColumn('part_purchase_details', $column)) {
                Schema::table('part_purchase_details', function (Blueprint $table) use ($column) {
                    $table->dropConstrainedForeignId($column);
                });
            }
        }
        Schema::table('part_purchase_details', function (Blueprint $table) {
            if (Schema::hasIndex('part_purchase_details', 'part_purchase_details_batch_source_index')) {
                $table->dropIndex('part_purchase_details_batch_source_index');
            }
            foreach (['batch_source', 'cost_known', 'received_at'] as $column) {
                if (Schema::hasColumn('part_purchase_details', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
        foreach (['reversal_of_id', 'stock_opname_session_id'] as $column) {
            if (Schema::hasColumn('part_stock_movements', $column)) {
                Schema::table('part_stock_movements', function (Blueprint $table) use ($column) {
                    $table->dropConstrainedForeignId($column);
                });
            }
        }
        Schema::table('part_stock_movements', function (Blueprint $table) {
            foreach (['psm_created_id_idx', 'psm_part_created_idx', 'psm_type_created_idx', 'psm_batch_type_idx', 'psm_reference_idx'] as $name) {
                if (Schema::hasIndex('part_stock_movements', $name)) {
                    $table->dropIndex($name);
                }
            }
            foreach (['part_stock_movements_source_index', 'part_stock_movements_reason_code_index', 'part_stock_movements_rack_location_index', 'part_stock_movements_idempotency_key_unique'] as $name) {
                if (Schema::hasIndex('part_stock_movements', $name)) {
                    $table->dropIndex($name);
                }
            }
            foreach (['source', 'reason_code', 'cost_price', 'cost_known', 'rack_location', 'idempotency_key'] as $column) {
                if (Schema::hasColumn('part_stock_movements', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
        Schema::dropIfExists('stock_opname_items');
        Schema::dropIfExists('stock_opname_sessions');
    }
};
