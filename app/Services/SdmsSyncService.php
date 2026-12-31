<?php
namespace App\Services;
use App\Jobs\SyncServiceOrderToSdms;
use App\Models\SdmsBatch;
use App\Models\SdmsOrderSync;
use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SdmsSyncService {
    public function __construct(private SdmsBatchPreviewService $preview) {}

    public function propFor(ServiceOrder $order, ?User $user = null): array {
        $sync = SdmsOrderSync::where('service_order_id', $order->id)->first();
        $status = $sync?->status ?? match ($order->sdms_pkb_status) {
            ServiceOrder::SDMS_PKB_ISSUED => SdmsOrderSync::SENT,
            ServiceOrder::SDMS_PKB_FAILED => SdmsOrderSync::FAILED,
            ServiceOrder::SDMS_PKB_NOT_NEEDED => SdmsOrderSync::SKIPPED,
            default => SdmsOrderSync::NOT_SENT,
        };
        if ($order->status === ServiceOrder::STATUS_CANCELLED) $status = SdmsOrderSync::SKIPPED;
        return [
            'status' => $status,
            'label' => SdmsOrderSync::LABELS[$status] ?? $status,
            'sdms_pkb_no' => $sync?->sdms_pkb_no ?? $order->sdms_pkb_number,
            'sdms_status' => $sync?->sdms_status ?? $order->sdms_pkb_status,
            'attempts' => (int) ($sync?->attempts ?? 0),
            'last_attempt_at' => $sync?->last_attempt_at?->toIso8601String(),
            'next_retry_at' => $sync?->next_retry_at?->toIso8601String(),
            'last_synced_at' => ($sync?->last_synced_at ?? $order->sdms_pkb_synced_at)?->toIso8601String(),
            'last_error' => $sync?->last_error,
            'sender_enabled' => (bool) config('sdms.sync_enabled'),
            'can_retry' => (bool) config('sdms.sync_enabled')
                && $order->status !== ServiceOrder::STATUS_CANCELLED
                && in_array($status, [SdmsOrderSync::NOT_SENT, SdmsOrderSync::FAILED], true)
                && ($user === null || $user->can('sdms.sync.retry')),
        ];
    }

    /** Antrekan satu order. Idempoten: antre/kirim yang berjalan tidak diduplikat. */
    public function queue(ServiceOrder $order, ?int $batchRowId = null): SdmsOrderSync {
        if (! config('sdms.sync_enabled')) {
            throw ValidationException::withMessages(['sdms_sync' => 'Pengirim SDMS belum diaktifkan, PKB tidak diantrekan. Aktifkan pengirim dulu sebelum mengirim.']);
        }
        $check = $this->preview->validateOrder($order);
        if ($check['status'] === SdmsBatchPreviewService::ACTIVE) {
            $sync = $this->syncFor($order, $batchRowId);
            $sync->update(['status' => SdmsOrderSync::ALREADY_ACTIVE, 'sdms_pkb_no' => $order->sdms_pkb_number, 'last_error' => null, 'next_retry_at' => null]);
            return $sync->fresh();
        }
        if ($check['status'] !== SdmsBatchPreviewService::READY) {
            throw ValidationException::withMessages(['sdms_sync' => $check['reasons'][0] ?? 'Order belum siap dikirim ke SDMS.']);
        }
        $sync = DB::transaction(function () use ($order, $batchRowId) {
            $sync = SdmsOrderSync::lockForUpdate()->firstOrCreate(
                ['service_order_id' => $order->id],
                ['idempotency_key' => hash('sha256', 'sdms-pkb:' . $order->id . ':' . $order->order_number), 'status' => SdmsOrderSync::NOT_SENT],
            );
            if (in_array($sync->status, [SdmsOrderSync::QUEUED, SdmsOrderSync::SENDING, SdmsOrderSync::SENT, SdmsOrderSync::ALREADY_ACTIVE], true)) {
                if ($batchRowId && $sync->sdms_batch_row_id !== $batchRowId) $sync->update(['sdms_batch_row_id' => $batchRowId]);
                return $sync;
            }
            $sync->update(['status' => SdmsOrderSync::QUEUED, 'next_retry_at' => null, 'sdms_batch_row_id' => $batchRowId ?? $sync->sdms_batch_row_id]);
            return $sync;
        });
        if ($sync->status === SdmsOrderSync::QUEUED && $sync->wasChanged('status')) {
            SyncServiceOrderToSdms::dispatch($sync->id)->afterCommit();
        } elseif ($sync->status === SdmsOrderSync::QUEUED && $batchRowId) {
            // Baris batch baru menempel ke antrean lama: job lama yang
            // memperbarui barisnya, tidak dispatch duplikat.
        }
        return $sync->fresh();
    }

    private function syncFor(ServiceOrder $order, ?int $batchRowId): SdmsOrderSync {
        return SdmsOrderSync::firstOrCreate(
            ['service_order_id' => $order->id],
            ['idempotency_key' => hash('sha256', 'sdms-pkb:' . $order->id . ':' . $order->order_number), 'status' => SdmsOrderSync::NOT_SENT, 'sdms_batch_row_id' => $batchRowId],
        );
    }

    /** Eksekusi batch: hanya baris ready yang diantrekan. */
    public function executeBatch(string $date, ?array $orderIds, ?User $user): SdmsBatch {
        if (! config('sdms.sync_enabled')) {
            throw ValidationException::withMessages(['sdms_sync' => 'Pengirim SDMS belum diaktifkan, batch PKB tidak diantrekan. Aktifkan pengirim dulu sebelum mengirim.']);
        }
        $preview = $this->preview->preview($date);
        $rows = collect($preview['rows']);
        if ($orderIds !== null) $rows = $rows->whereIn('service_order_id', $orderIds)->values();
        $batch = DB::transaction(function () use ($date, $rows, $user) {
            $batch = SdmsBatch::create(['batch_date' => $date, 'status' => 'queued', 'created_by' => $user?->id]);
            foreach ($rows as $row) {
                $batch->rows()->create([
                    'service_order_id' => $row['service_order_id'],
                    'status' => $row['status'] === 'ready' ? 'queued' : $row['status'],
                    'reasons' => $row['reasons'],
                    'sdms_pkb_no' => $row['sdms_pkb_number'] ?? null,
                ]);
            }
            return $batch;
        });
        foreach ($batch->rows()->where('status', 'queued')->get() as $batchRow) {
            $order = ServiceOrder::find($batchRow->service_order_id);
            if (! $order) { $batchRow->update(['status' => 'failed', 'last_error' => 'Order tidak ditemukan.']); continue; }
            try {
                $sync = $this->queue($order, $batchRow->id);
                if ($sync->status === SdmsOrderSync::ALREADY_ACTIVE) $batchRow->update(['status' => 'already_active', 'sdms_pkb_no' => $sync->sdms_pkb_no]);
                elseif ($sync->status === SdmsOrderSync::SENT) $batchRow->update(['status' => 'created', 'sdms_pkb_no' => $sync->sdms_pkb_no]);
            } catch (ValidationException $e) {
                $batchRow->update(['status' => 'invalid', 'reasons' => collect($e->errors())->flatten()->all()]);
            }
        }
        $batch->load('rows.serviceOrder:id,order_number');
        $batch->refreshStatus();
        return $batch->fresh(['rows.serviceOrder:id,order_number']);
    }

    public function batchPayload(SdmsBatch $batch): array {
        $batch->loadMissing('rows.serviceOrder:id,order_number');
        return [
            'id' => $batch->id,
            'date' => $batch->batch_date?->toDateString(),
            'status' => $batch->status,
            'counts' => $batch->counts(),
            'rows' => $batch->rows->map(fn ($r) => [
                'id' => $r->id, 'service_order_id' => $r->service_order_id,
                'order_number' => $r->serviceOrder?->order_number,
                'status' => $r->status, 'reasons' => $r->reasons ?? [],
                'sdms_pkb_no' => $r->sdms_pkb_no, 'last_error' => $r->last_error,
            ])->all(),
        ];
    }
}
