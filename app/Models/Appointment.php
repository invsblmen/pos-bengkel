<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

// Booking adalah janji jam kedatangan. Mekanik tidak ditentukan saat
// booking (ditentukan saat order mulai dikerjakan), jadi mechanic_id
// warisan selalu null untuk booking baru dan tidak pernah masuk payload.
class Appointment extends Model
{
    use Auditable, HasFactory;

    public const STATUS_SCHEDULED = 'scheduled';

    public const STATUS_CONFIRMED = 'confirmed';

    public const STATUS_CHECKED_IN = 'checked_in';

    public const STATUS_NO_SHOW = 'no_show';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUS_COMPLETED = 'completed';

    public const STATUSES = [
        self::STATUS_SCHEDULED,
        self::STATUS_CONFIRMED,
        self::STATUS_CHECKED_IN,
        self::STATUS_NO_SHOW,
        self::STATUS_CANCELLED,
        self::STATUS_COMPLETED,
    ];

    // Transisi manual lewat endpoint status. checked_in hanya lewat
    // check-in menjadi Order Service, lalu status mengikuti order
    // (completed/cancelled, atau kembali checked_in bila order dibuka
    // lagi). no_show/cancelled/completed terminal untuk jalur manual.
    public const STATUS_TRANSITIONS = [
        self::STATUS_SCHEDULED => [self::STATUS_CONFIRMED, self::STATUS_CANCELLED, self::STATUS_NO_SHOW],
        self::STATUS_CONFIRMED => [self::STATUS_SCHEDULED, self::STATUS_CANCELLED, self::STATUS_NO_SHOW],
        self::STATUS_CHECKED_IN => [],
        self::STATUS_NO_SHOW => [],
        self::STATUS_CANCELLED => [],
        self::STATUS_COMPLETED => [],
    ];

    // Status yang memakan kapasitas slot.
    public const CAPACITY_STATUSES = [
        self::STATUS_SCHEDULED,
        self::STATUS_CONFIRMED,
        self::STATUS_CHECKED_IN,
    ];

    // Status yang masih boleh diedit / di-check-in.
    public const EDITABLE_STATUSES = [
        self::STATUS_SCHEDULED,
        self::STATUS_CONFIRMED,
    ];

    protected $fillable = [
        'customer_id', 'vehicle_id', 'mechanic_id', 'service_id', 'service_order_id',
        'guest_name', 'guest_phone', 'plate_number',
        'deliverer_name', 'deliverer_phone', 'complaint',
        'scheduled_at', 'status', 'notes', 'cancellation_reason',
        'checked_in_at', 'no_show_at', 'cancelled_at',
        'status_changed_at', 'status_changed_by',
    ];

    protected $casts = [
        'scheduled_at' => 'datetime',
        'checked_in_at' => 'datetime',
        'no_show_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'status_changed_at' => 'datetime',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle()
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function mechanic()
    {
        return $this->belongsTo(Mechanic::class);
    }

    public function service()
    {
        return $this->belongsTo(Service::class);
    }

    public function serviceOrder()
    {
        return $this->belongsTo(ServiceOrder::class);
    }

    public function statusChangedBy()
    {
        return $this->belongsTo(User::class, 'status_changed_by');
    }

    // Kabar WhatsApp terakhir booking ini, untuk status kirim payload.
    public function latestWhatsApp()
    {
        return $this->hasOne(WhatsAppOutboundMessage::class, 'related_id')
            ->where('related_type', 'appointment')
            ->latestOfMany();
    }

    public function canTransitionTo(string $status): bool
    {
        return in_array($status, self::STATUS_TRANSITIONS[$this->status] ?? [], true);
    }

    public function isEditable(): bool
    {
        return in_array($this->status, self::EDITABLE_STATUSES, true);
    }

    // Kontak yang dikabari: pengantar didahulukan, lalu tamu, lalu
    // pelanggan tercatat (pemilik). Pemilik dan pengantar dibedakan.
    public function contactName(): ?string
    {
        return $this->deliverer_name ?: ($this->guest_name ?: $this->customer?->name);
    }

    public function contactPhone(): ?string
    {
        return $this->deliverer_phone ?: ($this->guest_phone ?: $this->customer?->phone);
    }

    public function displayPlate(): ?string
    {
        return $this->vehicle?->plate_number ?: $this->plate_number;
    }

    // Kolom datetime aplikasi tersimpan sebagai waktu dinding
    // Asia/Jakarta walau APP_TIMEZONE=UTC; semua perbandingan jadwal
    // booking memakai jam dinding lokal ini.
    public static function nowLocal(): \Illuminate\Support\Carbon
    {
        return \Illuminate\Support\Carbon::createFromFormat(
            'Y-m-d H:i:s',
            \Illuminate\Support\Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s'),
            config('app.timezone')
        );
    }

    public function isScheduledToday(): bool
    {
        return $this->scheduled_at?->toDateString() === self::nowLocal()->toDateString();
    }

    public static function normalizePlate(?string $plate): string
    {
        return strtoupper(preg_replace('/[\s\-\.]/', '', (string) $plate) ?? '');
    }

    /**
     * Status booking mengikuti Order Service sesudah check-in: order
     * selesai -> completed, order batal -> cancelled, order dibuka lagi
     * atau masih berjalan -> checked_in.
     */
    public function syncFromServiceOrder(ServiceOrder $order): void
    {
        $status = match ($order->status) {
            ServiceOrder::STATUS_COMPLETED => self::STATUS_COMPLETED,
            ServiceOrder::STATUS_CANCELLED => self::STATUS_CANCELLED,
            default => self::STATUS_CHECKED_IN,
        };

        if ($this->status === $status) {
            return;
        }

        $this->status = $status;
        $this->status_changed_at = self::nowLocal();
        $this->status_changed_by = Auth::id();
        if ($status === self::STATUS_CANCELLED && ! $this->cancelled_at) {
            $this->cancelled_at = self::nowLocal();
            $this->cancellation_reason ??= 'Order service dibatalkan.';
        }
        if ($status === self::STATUS_CHECKED_IN) {
            // Order dibuka lagi: jejak batal booking tidak berlaku lagi.
            $this->cancelled_at = null;
            $this->cancellation_reason = null;
            $this->checked_in_at ??= self::nowLocal();
        }
        $this->save();
    }

    /**
     * Satu bentuk payload booking untuk daftar, kalender, form, dan
     * prefill Penerimaan Cepat. Tanpa mekanik sama sekali.
     */
    public function payload(): array
    {
        $this->loadMissing(['customer', 'vehicle', 'service', 'serviceOrder']);

        $latestWhatsApp = $this->relationLoaded('latestWhatsApp')
            ? $this->latestWhatsApp
            : $this->latestWhatsApp()->first(['id', 'related_id', 'status', 'event_type', 'created_at']);

        return [
            'id' => $this->id,
            'status' => $this->status,
            'scheduled_at' => $this->scheduled_at?->format('Y-m-d H:i:s'),
            'customer' => $this->customer ? [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'phone' => $this->customer->phone,
            ] : null,
            'vehicle' => $this->vehicle ? [
                'id' => $this->vehicle->id,
                'customer_id' => $this->vehicle->customer_id,
                'plate_number' => $this->vehicle->plate_number,
                'brand' => $this->vehicle->brand,
                'model' => $this->vehicle->model,
                'vehicle_type_id' => $this->vehicle->vehicle_type_id,
            ] : null,
            'service' => $this->service ? [
                'id' => $this->service->id,
                'title' => $this->service->title,
                'price' => $this->service->priceForVehicleType(
                    $this->vehicle?->vehicle_type_id ? (int) $this->vehicle->vehicle_type_id : null
                ),
                'est_time_minutes' => $this->service->est_time_minutes,
            ] : null,
            'service_order' => $this->serviceOrder ? [
                'id' => $this->serviceOrder->id,
                'order_number' => $this->serviceOrder->order_number,
                'status' => $this->serviceOrder->status,
            ] : null,
            'guest_name' => $this->guest_name,
            'guest_phone' => $this->guest_phone,
            'plate_number' => $this->plate_number,
            'deliverer_name' => $this->deliverer_name,
            'deliverer_phone' => $this->deliverer_phone,
            'complaint' => $this->complaint,
            'notes' => $this->notes,
            'cancellation_reason' => $this->cancellation_reason,
            'checked_in_at' => $this->checked_in_at?->format('Y-m-d H:i:s'),
            'no_show_at' => $this->no_show_at?->format('Y-m-d H:i:s'),
            'cancelled_at' => $this->cancelled_at?->format('Y-m-d H:i:s'),
            'status_changed_at' => $this->status_changed_at?->format('Y-m-d H:i:s'),
            'updated_at' => $this->updated_at?->format('Y-m-d H:i:s'),
            'whatsapp' => $latestWhatsApp ? [
                'status' => $latestWhatsApp->status,
                'event_type' => $latestWhatsApp->event_type,
                'created_at' => $latestWhatsApp->created_at?->format('Y-m-d H:i:s'),
            ] : null,
        ];
    }
}
