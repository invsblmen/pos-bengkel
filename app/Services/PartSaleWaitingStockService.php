<?php

namespace App\Services;

use App\Models\Part;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\User;
use App\Notifications\PartSaleOrderReadyNotification;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Pemenuhan antrean pre-order sparepart.
 *
 * Reservasi selalu di bawah kunci baris penjualan, detail, dan part.
 * Notifikasi siap diklaim sekali lewat ready_notified_at pada transaksi
 * yang sama dengan perubahan status, lalu dikirim sesudah commit.
 */
class PartSaleWaitingStockService
{
    /**
     * Penuhi antrean waiting_stock tertua untuk part terkait.
     *
     * @return PartSale[] penjualan yang baru diklaim untuk notifikasi siap
     */
    public function fulfillQueue(array $partIds = [], ?int $excludeSaleId = null, bool $notify = true): array
    {
        $partIds = array_values(array_unique(array_filter(array_map('intval', $partIds))));

        $saleIds = PartSale::query()
            ->where('status', PartSale::STATUS_WAITING_STOCK)
            ->when($excludeSaleId, fn ($query) => $query->whereKeyNot($excludeSaleId))
            ->when($partIds !== [], fn ($query) => $query->whereHas(
                'details',
                fn ($detailQuery) => $detailQuery->whereIn('part_id', $partIds)
            ))
            ->orderBy('created_at')
            ->orderBy('id')
            ->pluck('id');

        $ready = [];
        $blockedPartIds = [];
        foreach ($saleIds as $saleId) {
            $claimed = $this->fulfillSale((int) $saleId, $blockedPartIds);
            if ($claimed) {
                $ready[] = $claimed;
                continue;
            }
            // Antrean tertua yang belum lengkap menahan part-nya;
            // pemesanan lebih muda tidak menyerobot part yang sama.
            $waiting = PartSale::with('details')->find($saleId);
            if ($waiting?->status === PartSale::STATUS_WAITING_STOCK) {
                foreach ($waiting->details as $detail) {
                    if ((int) ($detail->reserved_quantity ?? 0) < (int) $detail->quantity) {
                        $blockedPartIds[] = (int) $detail->part_id;
                    }
                }
            }
        }

        if ($notify) {
            $this->notifyReady($ready);
        }

        return $ready;
    }

    /**
     * Coba penuhi satu penjualan waiting_stock.
     *
     * Reservasi parsial ditahan untuk pelanggan ini (keputusan Dany
     * 2026-12-16): stok yang sudah datang dikunci walau belum lengkap.
     *
     * @return PartSale|null penjualan bila notifikasi siap baru diklaim
     */
    public function fulfillSale(int $saleId, array $blockedPartIds = []): ?PartSale
    {
        return DB::transaction(function () use ($saleId, $blockedPartIds) {
            $sale = PartSale::whereKey($saleId)->lockForUpdate()->first();
            if (!$sale || $sale->status !== PartSale::STATUS_WAITING_STOCK) {
                return null;
            }

            $details = PartSaleDetail::query()
                ->where('part_sale_id', $sale->id)
                ->orderBy('part_id')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $partIds = $details->pluck('part_id')->unique()->sort()->values();
            $parts = Part::query()
                ->whereIn('id', $partIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $allReserved = true;
            foreach ($details as $detail) {
                $need = max(0, (int) $detail->quantity - (int) ($detail->reserved_quantity ?? 0));
                if ($need <= 0) {
                    continue;
                }

                $part = $parts->get($detail->part_id);
                if (!$part || in_array((int) $detail->part_id, $blockedPartIds, true) || (int) $part->stock <= 0) {
                    $allReserved = false;
                    continue;
                }
                $need = min($need, (int) $part->stock);

                try {
                    $pricing = FIFOCostingService::consumeStock(
                        $part,
                        $need,
                        PartSale::class,
                        (int) $sale->id,
                        "Reservasi Pesanan #{$sale->sale_number}",
                        Auth::id() ?? $sale->created_by,
                        $detail,
                        null,
                        (int) $detail->unit_price
                    );
                } catch (ValidationException) {
                    $allReserved = false;
                    continue;
                }

                $part->stock = (int) $part->stock - $need;
                $detail->update([
                    'reserved_quantity' => (int) ($detail->reserved_quantity ?? 0) + $need,
                    'source_purchase_detail_id' => $detail->source_purchase_detail_id ?: $pricing['source_purchase_detail_id'],
                    'cost_price' => FIFOCostingService::mergeWeightedCost(
                        (int) ($detail->reserved_quantity ?? 0),
                        (int) ($detail->cost_price ?? 0),
                        $need,
                        (int) $pricing['cost_price']
                    ),
                    'cost_known' => ((int) ($detail->reserved_quantity ?? 0) === 0 || (bool) $detail->cost_known) && $pricing['cost_known'],
                ]);
            }

            foreach ($details as $detail) {
                if ((int) ($detail->reserved_quantity ?? 0) < (int) $detail->quantity) {
                    $allReserved = false;
                    break;
                }
            }

            if (!$allReserved) {
                return null;
            }

            if ($sale->ready_notified_at) {
                $sale->update(['status' => PartSale::STATUS_READY_TO_NOTIFY]);
                return null;
            }

            $sale->update([
                'status' => PartSale::STATUS_READY_TO_NOTIFY,
                'ready_notified_at' => now(),
            ]);

            return $sale->fresh(['customer', 'details.part']);
        });
    }

    /**
     * Kirim notifikasi internal dan WhatsApp untuk klaim siap.
     * Panggil sesudah transaksi reservasi commit.
     */
    public function notifyReady(array $sales): void
    {
        foreach ($sales as $sale) {
            try {
                $sale->loadMissing('customer', 'details.part');

                foreach (User::permission(['part-sales-access', 'part-sales-edit'])->get() as $user) {
                    $user->notify(new PartSaleOrderReadyNotification($sale));
                }

                if (!config('whatsapp.enabled')) {
                    continue;
                }
                if (!config('whatsapp.notifications.part_sale_order_ready', true)) {
                    continue;
                }

                $outbound = app(WhatsAppMessageService::class)->sendPartSaleReadyNotification($sale);
                if ($outbound && config('whatsapp.notifications.part_sale_auto_waiting_pickup', true)) {
                    PartSale::whereKey($sale->id)
                        ->where('status', PartSale::STATUS_READY_TO_NOTIFY)
                        ->update(['status' => PartSale::STATUS_WAITING_PICKUP]);
                }
            } catch (\Throwable $e) {
                Log::warning('Gagal mengirim notifikasi pesanan sparepart siap.', [
                    'part_sale_id' => $sale->id,
                    'sale_number' => $sale->sale_number,
                    'error' => $e->getMessage(),
                ]);
            }
        }
    }
}
