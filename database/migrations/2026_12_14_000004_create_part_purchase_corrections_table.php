<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('part_purchase_corrections')) {
            return;
        }

        Schema::create('part_purchase_corrections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('part_purchase_id')->constrained('part_purchases')->cascadeOnDelete();
            $table->foreignId('part_purchase_detail_id')->nullable()->constrained('part_purchase_details')->nullOnDelete();
            $table->foreignId('part_id')->nullable()->constrained('parts')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 30)->index();
            $table->integer('quantity_before');
            $table->integer('quantity_after');
            $table->integer('unit_price_before');
            $table->integer('unit_price_after');
            $table->integer('grand_total_before');
            $table->integer('grand_total_after');
            $table->integer('paid_before');
            $table->integer('paid_after');
            $table->integer('refund_amount')->default(0);
            $table->text('reason');
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->timestamps();

            $table->index(['part_purchase_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('part_purchase_corrections');
    }
};
