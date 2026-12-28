<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::create('sdms_batches', function (Blueprint $t) {
            $t->id(); $t->date('batch_date'); $t->string('status')->default('queued');
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });
        Schema::create('sdms_batch_rows', function (Blueprint $t) {
            $t->id();
            $t->foreignId('sdms_batch_id')->constrained()->cascadeOnDelete();
            $t->foreignId('service_order_id')->constrained()->cascadeOnDelete();
            $t->string('status'); $t->json('reasons')->nullable();
            $t->string('sdms_pkb_no')->nullable(); $t->text('last_error')->nullable();
            $t->timestamps();
            $t->unique(['sdms_batch_id','service_order_id']);
        });
        Schema::create('sdms_order_syncs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('service_order_id')->unique()->constrained()->cascadeOnDelete();
            $t->foreignId('sdms_batch_row_id')->nullable()->constrained()->nullOnDelete();
            $t->string('status')->default('not_sent');
            $t->string('idempotency_key')->unique();
            $t->string('sdms_pkb_no')->nullable(); $t->string('sdms_status')->nullable();
            $t->unsignedInteger('attempts')->default(0);
            $t->timestamp('last_attempt_at')->nullable(); $t->timestamp('next_retry_at')->nullable();
            $t->timestamp('last_synced_at')->nullable(); $t->text('last_error')->nullable();
            $t->timestamps(); $t->index(['status','next_retry_at']);
        });
    }
    public function down(): void {
        Schema::dropIfExists('sdms_order_syncs'); Schema::dropIfExists('sdms_batch_rows'); Schema::dropIfExists('sdms_batches');
    }
};
