<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicle_ownership_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_id')->constrained()->cascadeOnDelete();
            // Pemilik lama boleh kosong bila kendaraan lama belum tercatat pemiliknya;
            // nullOnDelete agar riwayat tidak hilang bila pelanggan dihapus.
            $table->foreignId('previous_customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('new_customer_id')->constrained('customers')->restrictOnDelete();
            $table->date('transferred_on');
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['vehicle_id', 'transferred_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_ownership_histories');
    }
};
