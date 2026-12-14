<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Buku pembayaran satu pintu: setiap penerimaan/pembayaran DP dan
// pelunasan tercatat sebagai payment_records (reversal bernilai negatif),
// bukan hanya saldo akhir di header transaksi. Snapshot gaji mengunci
// menit standar dan tarif mekanik saat order selesai.
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('payment_records')) {
            Schema::create('payment_records', function (Blueprint $table) {
                $table->id();
                $table->string('payable_type');
                $table->unsignedBigInteger('payable_id');
                // in: uang masuk dari pelanggan; out: uang keluar ke supplier.
                $table->string('direction', 10);
                // cash, credit (non-tunai), mixed.
                $table->string('method', 20);
                $table->string('non_cash_method')->nullable();
                // Nilai yang diterapkan ke tagihan; negatif untuk reversal.
                $table->bigInteger('applied_amount')->default(0);
                // Tunai bruto yang berpindah tangan (diterima/diserahkan);
                // negatif pada reversal sebesar tunai bersih yang dikembalikan.
                $table->bigInteger('cash_received')->default(0);
                $table->bigInteger('change_amount')->default(0);
                $table->bigInteger('non_cash_amount')->default(0);
                // Potongan pembulatan manual sah yang menurunkan grand_total.
                $table->bigInteger('manual_rounding_amount')->default(0);
                $table->string('idempotency_key')->nullable()->unique();
                $table->foreignId('reversal_of_id')->nullable()
                    ->constrained('payment_records')->nullOnDelete();
                $table->foreignId('created_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamp('paid_at')->nullable();
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->index(['payable_type', 'payable_id']);
                $table->index(['paid_at', 'direction', 'method']);
            });
        }

        if (Schema::hasTable('service_orders')) {
            Schema::table('service_orders', function (Blueprint $table) {
                if (!Schema::hasColumn('service_orders', 'standard_minutes_snapshot')) {
                    $table->integer('standard_minutes_snapshot')->nullable();
                }
                if (!Schema::hasColumn('service_orders', 'mechanic_rate_snapshot')) {
                    $table->bigInteger('mechanic_rate_snapshot')->nullable();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('service_orders')) {
            Schema::table('service_orders', function (Blueprint $table) {
                foreach (['standard_minutes_snapshot', 'mechanic_rate_snapshot'] as $column) {
                    if (Schema::hasColumn('service_orders', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }

        Schema::dropIfExists('payment_records');
    }
};
