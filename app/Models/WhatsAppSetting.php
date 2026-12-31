<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class WhatsAppSetting extends Model
{
    use Auditable, HasFactory;

    public const CACHE_KEY = 'whatsapp_settings.current';

    // Nama tabel eksplisit: pluralisasi bawaan Eloquent menghasilkan
    // "whats_app_settings", bukan nama tabel pada migration.
    protected $table = 'whatsapp_settings';

    protected $fillable = [
        'enabled',
        'api_base_url',
        'api_timeout_seconds',
        'api_device_id',
        'api_username',
        'api_password',
        'notify_service_order_created',
        'notify_service_order_updated',
        'notify_part_sale_order_ready',
        'notify_appointment',
        'part_sale_auto_waiting_pickup',
        'service_follow_up_1_enabled',
        'service_follow_up_1_days',
        'service_follow_up_2_enabled',
        'service_follow_up_2_days',
        'service_follow_up_3_enabled',
        'service_follow_up_3_days',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'api_timeout_seconds' => 'integer',
        'notify_service_order_created' => 'boolean',
        'notify_service_order_updated' => 'boolean',
        'notify_part_sale_order_ready' => 'boolean',
        'notify_appointment' => 'boolean',
        'part_sale_auto_waiting_pickup' => 'boolean',
        'service_follow_up_1_enabled' => 'boolean',
        'service_follow_up_1_days' => 'integer',
        'service_follow_up_2_enabled' => 'boolean',
        'service_follow_up_2_days' => 'integer',
        'service_follow_up_3_enabled' => 'boolean',
        'service_follow_up_3_days' => 'integer',
    ];

    /** Tahap follow-up servis aktif: kunci tahap => jarak hari. */
    public static function serviceFollowUpStages(): array
    {
        $setting = static::current();
        $defaults = ['h_plus_5' => [1, 5], 'one_week' => [2, 7], 'three_months' => [3, 90]];
        $stages = [];
        foreach ($defaults as $key => [$stage, $days]) {
            if ($setting?->{"service_follow_up_{$stage}_enabled"} ?? true) {
                $stages[$key] = max(1, (int) ($setting?->{"service_follow_up_{$stage}_days"} ?? $days));
            }
        }

        return $stages;
    }

    /**
     * Baris pengaturan tunggal (di-cache). Mengembalikan null bila tabel
     * belum dimigrasi atau belum ada baris — pemanggil jatuh ke config/.env.
     */
    public static function current(): ?static
    {
        try {
            if (!Schema::hasTable('whatsapp_settings')) {
                return null;
            }

            return Cache::remember(self::CACHE_KEY, now()->addMinutes(5), function () {
                return static::query()->first();
            });
        } catch (\Throwable $e) {
            return null;
        }
    }

    /**
     * Saklar kirim dibaca segar dari database, melewati cache dan config
     * boot: queue worker yang berjalan lama harus melihat saklar yang baru
     * dimatikan. Tanpa baris pengaturan, jatuh ke config/.env.
     */
    public static function sendingEnabledFresh(): bool
    {
        try {
            if (Schema::hasTable('whatsapp_settings')) {
                $setting = static::query()->first();

                if ($setting) {
                    return (bool) $setting->enabled;
                }
            }
        } catch (\Throwable $e) {
            // Jatuh ke config di bawah.
        }

        return (bool) config('whatsapp.enabled', false);
    }

    public static function forgetCurrent(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    protected static function booted(): void
    {
        static::saved(fn () => static::forgetCurrent());
        static::deleted(fn () => static::forgetCurrent());
    }
}
