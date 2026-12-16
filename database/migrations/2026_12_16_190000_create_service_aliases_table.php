<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Alias nama pasaran jasa, menyamai part_aliases. Aditif saja;
// jasa lama tidak diberi alias karangan.
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('service_aliases')) {
            Schema::create('service_aliases', function (Blueprint $table) {
                $table->id();
                $table->foreignId('service_id')->constrained()->cascadeOnDelete();
                $table->string('alias', 150);
                $table->timestamps();
                $table->unique(['service_id', 'alias']);
                $table->index('alias');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('service_aliases');
    }
};
