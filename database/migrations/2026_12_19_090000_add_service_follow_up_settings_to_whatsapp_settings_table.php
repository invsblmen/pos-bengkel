<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_settings', function (Blueprint $table) {
            $table->boolean('service_follow_up_1_enabled')->default(true);
            $table->unsignedSmallInteger('service_follow_up_1_days')->default(5);
            $table->boolean('service_follow_up_2_enabled')->default(true);
            $table->unsignedSmallInteger('service_follow_up_2_days')->default(7);
            $table->boolean('service_follow_up_3_enabled')->default(true);
            $table->unsignedSmallInteger('service_follow_up_3_days')->default(90);
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_settings', function (Blueprint $table) {
            $table->dropColumn([
                'service_follow_up_1_enabled', 'service_follow_up_1_days',
                'service_follow_up_2_enabled', 'service_follow_up_2_days',
                'service_follow_up_3_enabled', 'service_follow_up_3_days',
            ]);
        });
    }
};
