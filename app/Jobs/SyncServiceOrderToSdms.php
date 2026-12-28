<?php
namespace App\Jobs;
use App\Models\SdmsOrderSync;
use App\Models\ServiceOrder;
use App\Services\Sdms\SdmsPkbSender;
use App\Services\Sdms\SdmsSyncException;
use App\Services\SdmsBatchPreviewService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SyncServiceOrderToSdms implements ShouldQueue, ShouldBeUnique {
    use Queueable;
    public int $tries = 1; // retry dijadwalkan manual dengan backoff tercatat
    public function __construct(public int $syncId) {}
    public function uniqueId(): string { return 'sdms-sync-' . $this->syncId; }

    public function handle(SdmsPkbSender $sender, SdmsBatchPreviewService $preview): void {
        $sync = SdmsOrderSync::find($this->syncId);
        if (! $sync || in_array($sync->status, [SdmsOrderSync::SENT, SdmsOrderSync::ALREADY_ACTIVE], true)) return;
        $order = ServiceOrder::with(['customer', 'vehicle'])->find($sync->service_order_id);
        if (! $order) { $this->fail($sync, 'Order tidak ditemukan.', false); return; }

        $check = $preview->validateOrder($order);
        if ($check['status'] === SdmsBatchPreviewService::ACTIVE) {
            $sync->update(['status' => SdmsOrderSync::ALREADY_ACTIVE, 'sdms_pkb_no' => $order->sdms_pkb_number, 'last_error' => null, 'next_retry_at' => null]);
            $this->syncBatchRow($sync, 'already_active');
            return;
        }
        if ($check['status'] !== SdmsBatchPreviewService::READY) {
            $this->fail($sync, $check['reasons'][0] ?? 'Order belum siap dikirim ke SDMS.', false);
            return;
        }

        $sync->update(['status' => SdmsOrderSync::SENDING, 'attempts' => $sync->attempts + 1, 'last_attempt_at' => now(), 'next_retry_at' => null]);
        $this->syncBatchRow($sync, 'processing');
        try {
            if (! config('sdms.sync_enabled')) {
                throw new SdmsSyncException('Pengiriman PKB ke SDMS belum diaktifkan. Order tercatat di antrean lokal dan belum terkirim ke SDMS.', false);
            }
            $result = $sender->send($order, $sync->idempotency_key);
        } catch (SdmsSyncException $e) {
            $this->fail($sync->fresh(), $e->getMessage(), $e->retryable);
            return;
        } catch (\Throwable $e) {
            $this->fail($sync->fresh(), 'Pengiriman PKB ke SDMS gagal: ' . $e->getMessage(), true);
            return;
        }
        $sync->update([
            'status' => SdmsOrderSync::SENT, 'sdms_pkb_no' => $result['sdms_pkb_no'] ?? null,
            'sdms_status' => $result['sdms_status'] ?? ServiceOrder::SDMS_PKB_ISSUED,
            'last_synced_at' => now(), 'last_error' => null, 'next_retry_at' => null,
        ]);
        $order->update([
            'sdms_pkb_status' => ServiceOrder::SDMS_PKB_ISSUED,
            'sdms_pkb_number' => $result['sdms_pkb_no'] ?? $order->sdms_pkb_number,
            'sdms_pkb_synced_at' => now(),
        ]);
        $this->syncBatchRow($sync->fresh(), 'created');
    }

    private function fail(SdmsOrderSync $sync, string $message, bool $retryable): void {
        $max = max(1, (int) config('sdms.sync_max_attempts', 3));
        if ($retryable && $sync->attempts < $max) {
            $delay = [60, 300, 900][$sync->attempts - 1] ?? 900;
            $sync->update(['status' => SdmsOrderSync::QUEUED, 'last_error' => $message, 'next_retry_at' => now()->addSeconds($delay)]);
            $this->syncBatchRow($sync, 'queued', $message);
            self::dispatch($sync->id)->delay($delay);
            return;
        }
        $sync->update(['status' => SdmsOrderSync::FAILED, 'last_error' => $message, 'next_retry_at' => null]);
        ServiceOrder::whereKey($sync->service_order_id)
            ->where('sdms_pkb_status', '!=', ServiceOrder::SDMS_PKB_ISSUED)
            ->update(['sdms_pkb_status' => ServiceOrder::SDMS_PKB_FAILED]);
        $this->syncBatchRow($sync, 'failed', $message);
    }

    private function syncBatchRow(SdmsOrderSync $sync, string $status, ?string $error = null): void {
        $row = $sync->batchRow;
        if (! $row) return;
        $row->update(['status' => $status, 'sdms_pkb_no' => $sync->sdms_pkb_no ?? $row->sdms_pkb_no, 'last_error' => $error]);
        $row->batch?->load('rows')->refreshStatus();
    }
}
