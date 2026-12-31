<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BusinessProfile extends Model
{
    use Auditable, HasFactory;

    protected $fillable = [
        'business_name',
        'business_phone',
        'business_address',
        'facebook',
        'instagram',
        'tiktok',
        'google_my_business',
        'website',
        'receipt_note_transaction',
        'receipt_note_service_order',
        'receipt_note_part_sale',
        'receipt_note_part_purchase',
        'appointment_open_time',
        'appointment_close_time',
        'appointment_slot_minutes',
        'appointment_capacity_per_slot',
        'appointment_closed_weekdays',
        'appointment_holidays',
    ];

    protected $casts = [
        'appointment_slot_minutes' => 'integer',
        'appointment_capacity_per_slot' => 'integer',
        'appointment_closed_weekdays' => 'array',
        'appointment_holidays' => 'array',
    ];

    // Profil bisnis adalah singleton; satu tempat membuatnya agar
    // pengaturan booking selalu punya baris untuk dikunci transaksi.
    public static function current(): self
    {
        return static::firstOrCreate([], [
            'business_name' => 'Nama Usaha Anda',
            'appointment_open_time' => '07:30',
            'appointment_close_time' => '16:30',
            'appointment_slot_minutes' => 60,
            'appointment_capacity_per_slot' => 2,
            'appointment_closed_weekdays' => [],
            'appointment_holidays' => [],
        ]);
    }

    /**
     * Pengaturan slot booking ternormalisasi dengan nilai bawaan bila
     * kolom lama masih null.
     */
    public function appointmentSettings(): array
    {
        $weekdays = collect($this->appointment_closed_weekdays ?? [])
            ->map(fn ($day) => (int) $day)
            ->filter(fn (int $day) => $day >= 0 && $day <= 6)
            ->unique()->sort()->values()->all();
        $holidays = collect($this->appointment_holidays ?? [])
            ->map(fn ($date) => (string) $date)
            ->filter(fn (string $date) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1)
            ->unique()->sort()->values()->all();

        return [
            'appointment_open_time' => $this->appointment_open_time ?: '07:30',
            'appointment_close_time' => $this->appointment_close_time ?: '16:30',
            'appointment_slot_minutes' => (int) ($this->appointment_slot_minutes ?: 60),
            'appointment_capacity_per_slot' => (int) ($this->appointment_capacity_per_slot ?: 2),
            'appointment_closed_weekdays' => $weekdays,
            'appointment_holidays' => $holidays,
        ];
    }
}
