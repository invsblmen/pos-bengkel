<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transaction_number_counters', function (Blueprint $table) {
            $table->string('scope', 80)->primary();
            $table->unsignedBigInteger('last_number')->default(0);
            $table->timestamps();
        });

        Schema::table('part_sales', function (Blueprint $table) {
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->timestamp('delivered_at')->nullable();
            $table->json('price_audit')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
        });

        Schema::table('part_sale_details', function (Blueprint $table) {
            $table->unsignedInteger('returned_quantity')->default(0);
        });

        Schema::table('part_purchases', function (Blueprint $table) {
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->date('due_date')->nullable()->index();
            $table->timestamp('first_received_at')->nullable();
        });

        Schema::table('part_purchase_details', function (Blueprint $table) {
            $table->unsignedInteger('received_quantity')->default(0);
        });

        // Pembelian lama berstatus received berarti seluruh qty sudah
        // diterima; samakan penanda barunya tanpa mengubah stok.
        DB::table('part_purchase_details')
            ->whereIn('part_purchase_id', function ($query) {
                $query->select('id')->from('part_purchases')->where('status', 'received');
            })
            ->update(['received_quantity' => DB::raw('quantity')]);

        Schema::table('warranty_registrations', function (Blueprint $table) {
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedInteger('claimed_quantity')->default(0);
        });

        // Garansi lama: jumlah unit dari detail penjualan; yang sudah
        // diklaim penuh tidak bisa diklaim lagi.
        DB::table('warranty_registrations')->orderBy('id')->each(function ($row) {
            $detail = $row->source_detail_id
                ? DB::table('part_sale_details')->where('id', $row->source_detail_id)->first()
                : null;
            $quantity = $detail ? max(1, (int) $detail->quantity) : 1;
            DB::table('warranty_registrations')->where('id', $row->id)->update([
                'quantity' => $quantity,
                'claimed_quantity' => $row->claimed_at ? $quantity : 0,
            ]);
        });

        Schema::table('parts', function (Blueprint $table) {
            $table->index(['status', 'name'], 'parts_status_name_idx');
            $table->index('part_number', 'parts_part_number_idx');
            $table->index('local_code', 'parts_local_code_idx');
        });
        Schema::table('part_sales', function (Blueprint $table) {
            $table->index(['status', 'sale_date'], 'part_sales_status_sale_date_idx');
        });
        Schema::table('part_purchases', function (Blueprint $table) {
            $table->index(['status', 'due_date'], 'part_purchases_status_due_idx');
        });

        Schema::create('part_sale_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('part_sale_id')->constrained()->cascadeOnDelete();
            $table->foreignId('part_sale_detail_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->bigInteger('amount')->default(0);
            $table->text('reason');
            $table->string('refund_method', 30)->default('cash');
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['part_sale_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('part_sale_returns');
        $this->dropIndexIfExists('part_purchases', 'part_purchases_status_due_idx');
        $this->dropIndexIfExists('part_purchases', 'part_purchases_due_date_index');
        $this->dropIndexIfExists('part_purchases', 'part_purchases_idempotency_key_unique');
        $this->dropIndexIfExists('part_sales', 'part_sales_status_sale_date_idx');
        $this->dropIndexIfExists('part_sales', 'part_sales_idempotency_key_unique');
        $this->dropIndexIfExists('parts', 'parts_status_name_idx');
        $this->dropIndexIfExists('parts', 'parts_part_number_idx');
        $this->dropIndexIfExists('parts', 'parts_local_code_idx');

        $this->dropColumnsIfExist('warranty_registrations', ['quantity', 'claimed_quantity']);
        $this->dropColumnsIfExist('part_purchase_details', ['received_quantity']);
        $this->dropColumnsIfExist('part_purchases', ['idempotency_key', 'due_date', 'first_received_at']);
        $this->dropColumnsIfExist('part_sale_details', ['returned_quantity']);
        if (Schema::hasColumn('part_sales', 'cancelled_by')) {
            $foreignKeys = collect(Schema::getForeignKeys('part_sales'))
                ->flatMap(fn ($foreign) => $foreign['columns'] ?? []);
            if ($foreignKeys->contains('cancelled_by')) {
                Schema::table('part_sales', fn (Blueprint $table) => $table->dropForeign(['cancelled_by']));
            }
        }
        $this->dropColumnsIfExist('part_sales', [
            'idempotency_key', 'delivered_at', 'price_audit',
            'cancellation_reason', 'cancelled_by',
        ]);
        Schema::dropIfExists('transaction_number_counters');
    }

    private function dropIndexIfExists(string $table, string $index): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }
        $exists = collect(Schema::getIndexes($table))
            ->contains(fn ($row) => ($row['name'] ?? null) === $index);
        if ($exists) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropIndex($index));
        }
    }

    private function dropColumnsIfExist(string $table, array $columns): void
    {
        $existing = array_values(array_filter(
            $columns,
            fn ($column) => Schema::hasColumn($table, $column)
        ));
        if ($existing !== []) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropColumn($existing));
        }
    }
};
