<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use App\Models\Concerns\HandlesPaymentSettlement;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Services\CashRoundingService;
use App\Services\DiscountTaxService;

class ServiceOrder extends Model
{
    use Auditable, HasFactory, SoftDeletes, HandlesPaymentSettlement;

    /** Field turunan yang tidak dicatat audit log. */
    public array $auditExclude = ['order_number_normalized'];

    public const STATUS_PENDING = 'pending';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_READY_TO_PICKUP = 'ready_to_pickup';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_IN_PROGRESS,
        self::STATUS_READY_TO_PICKUP,
        self::STATUS_COMPLETED,
        self::STATUS_CANCELLED,
    ];

    /**
     * Transisi status kerja yang sah. completed hanya bisa kembali ke
     * in_progress sebagai koreksi (stok part tetap terpotong, part masih
     * terpasang atau terpesan untuk order itu); cancelled terminal.
     * 'paid' adalah nilai enum lama yang sudah tidak
     * dipakai sebagai status kerja, diberi jalan keluar yang sama.
     */
    public const STATUS_TRANSITIONS = [
        self::STATUS_PENDING => [self::STATUS_IN_PROGRESS, self::STATUS_CANCELLED],
        self::STATUS_IN_PROGRESS => [self::STATUS_READY_TO_PICKUP, self::STATUS_COMPLETED],
        self::STATUS_READY_TO_PICKUP => [self::STATUS_COMPLETED, self::STATUS_IN_PROGRESS],
        self::STATUS_COMPLETED => [self::STATUS_IN_PROGRESS],
        self::STATUS_CANCELLED => [],
        'paid' => [self::STATUS_IN_PROGRESS],
    ];

    public const SDMS_PKB_PENDING = 'pending';

    public const SDMS_PKB_ISSUED = 'issued';

    public const SDMS_PKB_FAILED = 'failed';

    public const SDMS_PKB_NOT_NEEDED = 'not_needed';

    public const SDMS_PKB_STATUSES = [
        self::SDMS_PKB_PENDING,
        self::SDMS_PKB_ISSUED,
        self::SDMS_PKB_FAILED,
        self::SDMS_PKB_NOT_NEEDED,
    ];

    public function canTransitionTo(string $status): bool
    {
        return $status === $this->status
            || in_array($status, self::STATUS_TRANSITIONS[$this->status] ?? [], true);
    }

    /**
     * Catat waktu pengerjaan dari transisi status kerja. Satu tempat
     * bersama agar semua jalur (buat order, ubah status) konsisten.
     * Status yang sama tidak mengubah waktu, jadi klik ganda aman.
     */
    public function applyWorkStatusTimestamps(?string $oldStatus, string $newStatus): void
    {
        if ($oldStatus === $newStatus) {
            return;
        }

        if ($newStatus === self::STATUS_IN_PROGRESS) {
            $this->actual_start_at ??= now();
            if ($oldStatus === self::STATUS_READY_TO_PICKUP) {
                $this->ready_to_pickup_at = null;
            }
            if ($oldStatus === self::STATUS_COMPLETED || $oldStatus === 'paid') {
                $this->actual_finish_at = null;
            }
        } elseif ($newStatus === self::STATUS_READY_TO_PICKUP) {
            $this->ready_to_pickup_at = now();
        } elseif ($newStatus === self::STATUS_COMPLETED) {
            $this->actual_finish_at = now();
        }
        // Pembatalan tidak mengarang waktu selesai.
    }

    // Kolom generated untuk agregat terindeks, bukan data UI.
    protected $hidden = ['revenue_at', 'finish_at', 'order_number_normalized', 'outstanding_amount'];

    protected $fillable = [
        'order_number', 'customer_id', 'vehicle_id', 'mechanic_id', 'status', 'odometer_km',
        'sdms_pkb_status', 'sdms_pkb_number', 'sdms_pkb_synced_at',
        'estimated_start_at', 'estimated_finish_at',
        'actual_start_at', 'ready_to_pickup_at', 'actual_finish_at',
        'total', 'labor_cost', 'material_cost', 'warranty_period', 'notes',
        'maintenance_type', 'next_service_km', 'next_service_date',
        'discount_type', 'discount_value', 'discount_amount',
        'voucher_id', 'voucher_code', 'voucher_discount_amount',
        'tax_type', 'tax_value', 'tax_amount', 'rounding_adjustment', 'grand_total',
        'payment_method', 'paid_amount', 'remaining_amount', 'payment_status', 'transfer_destination', 'payment_meta',
        'standard_minutes_snapshot', 'mechanic_rate_snapshot'
    ];

    protected $casts = [
        'estimated_start_at' => 'datetime:Y-m-d H:i:s',
        'estimated_finish_at' => 'datetime:Y-m-d H:i:s',
        'actual_start_at' => 'datetime',
        'ready_to_pickup_at' => 'datetime',
        'actual_finish_at' => 'datetime',
        'sdms_pkb_synced_at' => 'datetime',
        'total' => 'integer',
        'labor_cost' => 'integer',
        'material_cost' => 'integer',
        'warranty_period' => 'integer',
        'odometer_km' => 'integer',
        'discount_amount' => 'integer',
        'voucher_id' => 'integer',
        'voucher_discount_amount' => 'integer',
        'tax_amount' => 'integer',
        'rounding_adjustment' => 'integer',
        'grand_total' => 'integer',
        'payment_method' => 'string',
        'transfer_destination' => 'string',
        'payment_meta' => 'array',
        'paid_amount' => 'integer',
        'remaining_amount' => 'integer',
        'payment_status' => 'string',
        'standard_minutes_snapshot' => 'integer',
        'mechanic_rate_snapshot' => 'integer',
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

    public function details()
    {
        return $this->hasMany(ServiceOrderDetail::class);
    }

    public function tags()
    {
        return $this->belongsToMany(Tag::class, 'service_order_tags');
    }

    public function statusHistories()
    {
        return $this->hasMany(ServiceOrderStatusHistory::class)->orderByDesc('created_at');
    }

    public function voucher()
    {
        return $this->belongsTo(Voucher::class);
    }

    public function paymentRecords()
    {
        return $this->morphMany(PaymentRecord::class, 'payable');
    }

    /**
     * Kunci dasar gaji saat order siap diambil (atau langsung selesai):
     * total menit standar jasa dan tarif per jam mekanik saat itu.
     * Hanya diisi bila kolom ada dan snapshot belum terisi; membuka
     * ulang ke dikerjakan mengosongkannya lewat clearPayrollSnapshot()
     * agar siap ulang mengunci ulang.
     */
    public function applyPayrollSnapshot(): void
    {
        if (!\Illuminate\Support\Facades\Schema::hasColumn('service_orders', 'standard_minutes_snapshot')
            || $this->standard_minutes_snapshot !== null) {
            return;
        }

        $estMinutes = Service::whereIn('id', $this->details()
            ->whereNotNull('service_id')->pluck('service_id'))
            ->pluck('est_time_minutes', 'id');
        $total = 0;
        foreach ($this->details()->whereNotNull('service_id')->get() as $detail) {
            $minutes = (int) ($estMinutes[$detail->service_id] ?? 0);
            $total += $minutes;
            if (\Illuminate\Support\Facades\Schema::hasColumn('service_order_details', 'standard_minutes_snapshot')) {
                $detail->update(['standard_minutes_snapshot' => $minutes]);
            }
        }
        $this->standard_minutes_snapshot = $total;
        $this->mechanic_rate_snapshot = $this->mechanic_id
            ? (int) (Mechanic::whereKey($this->mechanic_id)->value('hourly_rate') ?? 0)
            : null;
    }

    /**
     * Sesudah edit jasa pada order terkunci, total menit snapshot
     * adalah jumlah menit snapshot per detail jasa: jasa lama
     * mempertahankan menit terkuncinya, jasa baru memakai menit
     * standar master saat edit. Tarif snapshot tidak berubah.
     * Order lama tanpa snapshot dibiarkan kosong (estimasi lama),
     * tidak dikarang kunci barunya. Bila ada detail lama yang menit
     * snapshotnya tidak tercatat (terkunci sebelum kolom per detail
     * ada dan berjasa banyak), total lama dipertahankan apa adanya
     * daripada ditebak dari master kini.
     */
    public function refreshPayrollSnapshotMinutes(int $addedMinutes = 0, bool $hasRemoval = false): void
    {
        if ($this->standard_minutes_snapshot === null
            || !\Illuminate\Support\Facades\Schema::hasColumn('service_order_details', 'standard_minutes_snapshot')) {
            return;
        }

        $details = $this->details()->whereNotNull('service_id')->get();
        if ($details->contains(fn ($detail) => $detail->standard_minutes_snapshot === null)) {
            // Menit jasa lama tidak terpecah: penambahan jasa saja
            // tetap bisa ditambahkan persis, penghapusan tidak ditebak.
            if ($addedMinutes !== 0 && ! $hasRemoval) {
                $this->standard_minutes_snapshot = max(0, (int) $this->standard_minutes_snapshot + $addedMinutes);
                $this->save();
            }

            return;
        }

        $this->standard_minutes_snapshot = (int) $details->sum('standard_minutes_snapshot');
        $this->save();
    }

    public function clearPayrollSnapshot(): void
    {
        if (\Illuminate\Support\Facades\Schema::hasColumn('service_orders', 'standard_minutes_snapshot')) {
            $this->standard_minutes_snapshot = null;
            $this->mechanic_rate_snapshot = null;
        }
        if (\Illuminate\Support\Facades\Schema::hasColumn('service_order_details', 'standard_minutes_snapshot')) {
            $this->details()->update(['standard_minutes_snapshot' => null]);
        }
    }

    /**
     * Calculate and update the service order totals
     */
    public function recalculateTotals()
    {
        $amountSum = max(0, (int) ($this->details()->sum('amount') ?? 0));
        $finalSum = max(0, (int) ($this->details()->sum('final_amount') ?? 0));

        // Subtotal uses amounts after item-level discount
        $subtotal = max(0, $finalSum);
        $itemDiscount = max(0, $amountSum - $finalSum);

        $transactionDiscount = DiscountTaxService::calculateDiscount(
            $subtotal,
            $this->discount_type ?? 'none',
            $this->discount_value ?? 0
        );

        $voucherDiscount = max(0, (int) ($this->voucher_discount_amount ?? 0));
        $taxBase = max(0, $subtotal - $transactionDiscount - $voucherDiscount);
        $taxAmount = DiscountTaxService::calculateTax(
            $taxBase,
            $this->tax_type ?? 'none',
            $this->tax_value ?? 0
        );

        $this->total = $subtotal;
        $this->discount_amount = min($subtotal, $itemDiscount + $transactionDiscount);
        $this->tax_amount = $taxAmount;
        $rounding = CashRoundingService::roundToCashDenomination(max(0, $taxBase + $taxAmount));
        $this->rounding_adjustment = $rounding['rounding_adjustment'];
        $this->grand_total = $rounding['grand_total'];

        $this->applyManualPaymentRounding();
        $this->syncPaymentSettlementStatus();

        return $this;
    }

    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    public function scopeInProgress($query)
    {
        return $query->where('status', 'in_progress');
    }

    public function scopeReadyToPickup($query)
    {
        return $query->where('status', self::STATUS_READY_TO_PICKUP);
    }

    public function scopeCompleted($query)
    {
        return $query->where('status', 'completed');
    }
}
