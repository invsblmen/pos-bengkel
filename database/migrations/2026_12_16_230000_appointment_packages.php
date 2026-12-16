<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Enam paket Appointment: identitas tamu/pengantar, jasa awal, tautan
// Order Service, jejak status, pengaturan slot di profil bisnis, dan
// kunci dedupe WhatsApp. Semua aditif; kolom lama (termasuk mechanic_id)
// tidak dihapus agar rollback aman dan data lama utuh.
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('appointments')) {
            Schema::table('appointments', function (Blueprint $table) {
                if (! Schema::hasColumn('appointments', 'guest_name')) {
                    $table->string('guest_name')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'guest_phone')) {
                    $table->string('guest_phone', 30)->nullable();
                }
                if (! Schema::hasColumn('appointments', 'plate_number')) {
                    $table->string('plate_number', 20)->nullable();
                }
                if (! Schema::hasColumn('appointments', 'deliverer_name')) {
                    $table->string('deliverer_name')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'deliverer_phone')) {
                    $table->string('deliverer_phone', 30)->nullable();
                }
                if (! Schema::hasColumn('appointments', 'complaint')) {
                    $table->text('complaint')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'cancellation_reason')) {
                    $table->text('cancellation_reason')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'checked_in_at')) {
                    $table->timestamp('checked_in_at')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'no_show_at')) {
                    $table->timestamp('no_show_at')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'cancelled_at')) {
                    $table->timestamp('cancelled_at')->nullable();
                }
                if (! Schema::hasColumn('appointments', 'status_changed_at')) {
                    $table->timestamp('status_changed_at')->nullable();
                }
            });

            // FK ditambah satu per satu: SQLite tidak menerima beberapa
            // foreign key baru dalam satu ALTER TABLE.
            if (! Schema::hasColumn('appointments', 'service_order_id')) {
                Schema::table('appointments', function (Blueprint $table) {
                    $table->foreignId('service_order_id')->nullable()->unique()
                        ->constrained('service_orders')->nullOnDelete();
                });
            }
            if (! Schema::hasColumn('appointments', 'service_id')) {
                Schema::table('appointments', function (Blueprint $table) {
                    $table->foreignId('service_id')->nullable()
                        ->constrained('services')->nullOnDelete();
                });
            }
            if (! Schema::hasColumn('appointments', 'status_changed_by')) {
                Schema::table('appointments', function (Blueprint $table) {
                    $table->foreignId('status_changed_by')->nullable()
                        ->constrained('users')->nullOnDelete();
                });
            }

            Schema::table('appointments', function (Blueprint $table) {
                if (! Schema::hasIndex('appointments', 'appointments_scheduled_status_idx')) {
                    $table->index(['scheduled_at', 'status'], 'appointments_scheduled_status_idx');
                }
                if (! Schema::hasIndex('appointments', 'appointments_customer_scheduled_idx')) {
                    $table->index(['customer_id', 'scheduled_at'], 'appointments_customer_scheduled_idx');
                }
                if (! Schema::hasIndex('appointments', 'appointments_vehicle_scheduled_idx')) {
                    $table->index(['vehicle_id', 'scheduled_at'], 'appointments_vehicle_scheduled_idx');
                }
                if (! Schema::hasIndex('appointments', 'appointments_service_order_idx')) {
                    $table->index('service_order_id', 'appointments_service_order_idx');
                }
            });

            // Status baru checked_in (Sudah Datang) dan no_show (Tidak
            // Datang). ENUM hanya di MySQL/MariaDB; SQLite varchar bebas.
            $driver = Schema::getConnection()->getDriverName();
            if (in_array($driver, ['mysql', 'mariadb'], true)) {
                DB::statement("ALTER TABLE appointments MODIFY COLUMN status ENUM('scheduled', 'confirmed', 'checked_in', 'no_show', 'cancelled', 'completed') DEFAULT 'scheduled'");
            }
        }

        if (Schema::hasTable('business_profiles')) {
            Schema::table('business_profiles', function (Blueprint $table) {
                if (! Schema::hasColumn('business_profiles', 'appointment_open_time')) {
                    $table->string('appointment_open_time', 5)->default('09:00');
                }
                if (! Schema::hasColumn('business_profiles', 'appointment_close_time')) {
                    $table->string('appointment_close_time', 5)->default('17:00');
                }
                if (! Schema::hasColumn('business_profiles', 'appointment_slot_minutes')) {
                    $table->unsignedSmallInteger('appointment_slot_minutes')->default(60);
                }
                if (! Schema::hasColumn('business_profiles', 'appointment_capacity_per_slot')) {
                    $table->unsignedSmallInteger('appointment_capacity_per_slot')->default(2);
                }
                if (! Schema::hasColumn('business_profiles', 'appointment_closed_weekdays')) {
                    $table->json('appointment_closed_weekdays')->nullable();
                }
                if (! Schema::hasColumn('business_profiles', 'appointment_holidays')) {
                    $table->json('appointment_holidays')->nullable();
                }
            });

            // Baris singleton lama: isi bawaan eksplisit agar payload
            // pengaturan tidak pernah null.
            DB::table('business_profiles')->update([
                'appointment_open_time' => DB::raw("COALESCE(NULLIF(appointment_open_time, ''), '09:00')"),
                'appointment_close_time' => DB::raw("COALESCE(NULLIF(appointment_close_time, ''), '17:00')"),
                'appointment_closed_weekdays' => DB::raw("COALESCE(appointment_closed_weekdays, '[]')"),
                'appointment_holidays' => DB::raw("COALESCE(appointment_holidays, '[]')"),
            ]);
        }

        if (Schema::hasTable('whatsapp_outbound_messages')
            && ! Schema::hasColumn('whatsapp_outbound_messages', 'dedupe_key')) {
            Schema::table('whatsapp_outbound_messages', function (Blueprint $table) {
                $table->string('dedupe_key')->nullable()->unique();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('whatsapp_outbound_messages')
            && Schema::hasColumn('whatsapp_outbound_messages', 'dedupe_key')) {
            Schema::table('whatsapp_outbound_messages', function (Blueprint $table) {
                $table->dropUnique(['dedupe_key']);
                $table->dropColumn('dedupe_key');
            });
        }

        if (Schema::hasTable('business_profiles')) {
            $columns = array_values(array_filter(
                [
                    'appointment_open_time', 'appointment_close_time',
                    'appointment_slot_minutes', 'appointment_capacity_per_slot',
                    'appointment_closed_weekdays', 'appointment_holidays',
                ],
                fn (string $column) => Schema::hasColumn('business_profiles', $column)
            ));
            if ($columns !== []) {
                Schema::table('business_profiles', function (Blueprint $table) use ($columns) {
                    $table->dropColumn($columns);
                });
            }
        }

        if (Schema::hasTable('appointments')) {
            // Status baru dipetakan kembali sebelum enum dipersempit
            // supaya tidak ada baris terpotong di MySQL.
            DB::table('appointments')->where('status', 'checked_in')->update(['status' => 'confirmed']);
            DB::table('appointments')->where('status', 'no_show')->update(['status' => 'cancelled']);

            $driver = Schema::getConnection()->getDriverName();
            if (in_array($driver, ['mysql', 'mariadb'], true)) {
                DB::statement("ALTER TABLE appointments MODIFY COLUMN status ENUM('scheduled', 'confirmed', 'cancelled', 'completed') DEFAULT 'scheduled'");
            }

            Schema::table('appointments', function (Blueprint $table) {
                foreach ([
                    'appointments_scheduled_status_idx',
                    'appointments_customer_scheduled_idx',
                    'appointments_vehicle_scheduled_idx',
                    'appointments_service_order_idx',
                ] as $index) {
                    if (Schema::hasIndex('appointments', $index)) {
                        $table->dropIndex($index);
                    }
                }
            });

            foreach (['service_order_id', 'service_id', 'status_changed_by'] as $column) {
                if (Schema::hasColumn('appointments', $column)) {
                    Schema::table('appointments', function (Blueprint $table) use ($column) {
                        $table->dropForeign([$column]);
                        if ($column === 'service_order_id') {
                            $table->dropUnique(['service_order_id']);
                        }
                        $table->dropColumn($column);
                    });
                }
            }

            $columns = array_values(array_filter(
                [
                    'guest_name', 'guest_phone', 'plate_number',
                    'deliverer_name', 'deliverer_phone', 'complaint',
                    'cancellation_reason', 'checked_in_at', 'no_show_at',
                    'cancelled_at', 'status_changed_at',
                ],
                fn (string $column) => Schema::hasColumn('appointments', $column)
            ));
            if ($columns !== []) {
                Schema::table('appointments', function (Blueprint $table) use ($columns) {
                    $table->dropColumn($columns);
                });
            }
        }
    }
};
