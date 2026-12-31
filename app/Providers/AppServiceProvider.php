<?php

namespace App\Providers;

use App\Models\PartSale;
use App\Models\ServiceOrder;
use App\Models\WhatsAppSetting;
use App\Observers\PartSaleObserver;
use App\Observers\ServiceOrderAppointmentObserver;
use App\Listeners\SendServiceOrderWhatsAppNotification;
use App\Events\ServiceOrderCreated;
use App\Events\ServiceOrderUpdated;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Carbon;
use App\Observers\AuditLogObserver;
use App\Services\AuditLogger;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Support\Facades\Event;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Pengirim PKB SDMS belum diaktifkan sampai terverifikasi dummy;
        // binding dummy memastikan antrean tidak menulis ke produksi.
        $this->app->bind(\App\Services\Sdms\SdmsPkbSender::class, \App\Services\Sdms\DisabledSdmsPkbSender::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Timpa config WhatsApp dengan nilai dari UI Konfigurasi (database)
        // bila ada; nilai null tetap memakai config/.env.
        $this->registerWhatsAppSettingsOverride();

        // Audit log: model Role/Permission spatie tidak bisa diberi
        // trait, jadi observer dipasang langsung di sini.
        Role::observe(AuditLogObserver::class);
        Permission::observe(AuditLogObserver::class);
        $this->registerAuditAuthListeners();

        PartSale::observe(PartSaleObserver::class);
        // Status booking mengikuti Order Service sesudah check-in.
        ServiceOrder::observe(ServiceOrderAppointmentObserver::class);

        // Laporan dihitung segar saat dibuka; tidak ada cache laporan.
        $this->registerServiceOrderWhatsAppListener();

        // Keep a lightweight heartbeat for queue-worker monitoring.
        $this->registerQueueHeartbeat();

        // Ensure all Carbon dates serialize to a stable local string without timezone shifts
        Carbon::serializeUsing(function ($carbon) {
            return $carbon->format('Y-m-d H:i:s');
        });
    }

    /**
     * Login/logout/login gagal dicatat untuk semua role, tanpa
     * password. Login gagal hanya mencatat email yang dicoba.
     */
    private function registerAuditAuthListeners(): void
    {
        Event::listen(Login::class, function (Login $event): void {
            AuditLogger::record('login', $event->user, AuditLogger::labelOf($event->user), null, null, null, $event->user);
        });

        Event::listen(Logout::class, function (Logout $event): void {
            if ($event->user) {
                AuditLogger::record('logout', $event->user, AuditLogger::labelOf($event->user), null, null, null, $event->user);
            }
        });

        Event::listen(Failed::class, function (Failed $event): void {
            $email = $event->credentials['email'] ?? null;

            AuditLogger::record(
                'login_failed',
                $event->user,
                $event->user ? AuditLogger::labelOf($event->user) : 'Login gagal: '.($email ?: '-'),
                null,
                ['email' => $email],
                null,
                $event->user,
                forceActor: true,
            );
        });
    }

    private function registerServiceOrderWhatsAppListener(): void
    {
        $whatsAppListener = new SendServiceOrderWhatsAppNotification();

        // Service order WhatsApp notifications (queued)
        $this->app['events']->listen(
            [ServiceOrderCreated::class, ServiceOrderUpdated::class],
            [$whatsAppListener, 'handle']
        );

        // Kabar WhatsApp booking diantrekan langsung oleh
        // AppointmentController lewat WhatsAppMessageService
        // (created/rescheduled/cancelled) agar tidak dobel dengan
        // listener event broadcast.
    }

    /**
     * Muat pengaturan WhatsApp dari database (UI Konfigurasi WhatsApp)
     * menimpa config. Semua konsumen membaca config('whatsapp.*'),
     * jadi override di sini cukup tanpa mengubah titik pemakaian.
     * Kegagalan apa pun (tabel belum dimigrasi, DB belum siap) diabaikan
     * agar boot aplikasi tidak pernah gagal karenanya.
     */
    private function registerWhatsAppSettingsOverride(): void
    {
        try {
            $setting = WhatsAppSetting::current();

            if (!$setting) {
                return;
            }

            $overrides = [
                'whatsapp.enabled' => $setting->enabled,
                'whatsapp.api.base_url' => $setting->api_base_url,
                'whatsapp.api.timeout_seconds' => $setting->api_timeout_seconds,
                'whatsapp.api.device_id' => $setting->api_device_id,
                'whatsapp.api.username' => $setting->api_username,
                'whatsapp.api.password' => $setting->api_password,
                'whatsapp.notifications.service_order_created' => $setting->notify_service_order_created,
                'whatsapp.notifications.service_order_updated' => $setting->notify_service_order_updated,
                'whatsapp.notifications.part_sale_order_ready' => $setting->notify_part_sale_order_ready,
                'whatsapp.notifications.part_sale_auto_waiting_pickup' => $setting->part_sale_auto_waiting_pickup,
                'whatsapp.notifications.appointment' => $setting->notify_appointment,
            ];

            foreach ($overrides as $key => $value) {
                if ($value !== null) {
                    config([$key => $value]);
                }
            }
        } catch (\Throwable $e) {
            // Abaikan: fallback ke config/.env.
        }
    }

    private function registerQueueHeartbeat(): void
    {
        Queue::looping(function (): void {
            $heartbeatKey = (string) config('whatsapp.monitoring.heartbeat_key', 'whatsapp:queue:heartbeat');
            $heartbeatTtl = max(30, (int) config('whatsapp.monitoring.heartbeat_ttl_seconds', 90));

            Cache::put($heartbeatKey, [
                'checked_at' => now()->toIso8601String(),
                'timestamp' => now()->timestamp,
                'pid' => function_exists('getmypid') ? getmypid() : null,
                'host' => gethostname() ?: php_uname('n'),
                'queue_connection' => (string) config('queue.default', 'database'),
                'queue_name' => (string) config('whatsapp.notifications.queue', 'default'),
            ], now()->addSeconds($heartbeatTtl));
        });
    }
}
