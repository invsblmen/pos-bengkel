<?php

namespace App\Services;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseCorrection;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Retur dan koreksi terbatas pembelian yang sudah diterima.
 *
 * Keputusan Dany 2026-12-31: retur boleh pemegang izin
 * part-purchases-return (kasir) beralasan, koreksi detail tetap
 * super admin. Detail diubah ke jumlah dan
 * harga efektif baru, stok bergerak lewat movement resmi, total dan
 * utang dihitung ulang dari detail, dan kelebihan bayar dibalik lewat
 * buku pembayaran. Setiap aksi meninggalkan riwayat sebelum-sesudah.
 */
class PartPurchaseCorrectionService
{
    public function __construct(private PaymentRecordingService $payments)
    {
    }

    public function returnItem(
        User $actor,
        int $purchaseId,
        int $detailId,
        int $quantity,
        string $reason,
        ?string $idempotencyKey = null
    ): PartPurchaseCorrection {
        return $this->adjust(
            $actor,
            $purchaseId,
            $detailId,
            PartPurchaseCorrection::ACTION_RETURN,
            $quantity,
            null,
            null,
            $reason,
            $idempotencyKey
        );
    }

    public function correctItem(
        User $actor,
        int $purchaseId,
        int $detailId,
        int $quantity,
        int $unitPrice,
        string $reason,
        ?string $idempotencyKey = null
    ): PartPurchaseCorrection {
        return $this->adjust(
            $actor,
            $purchaseId,
            $detailId,
            PartPurchaseCorrection::ACTION_CORRECTION,
            null,
            $quantity,
            $unitPrice,
            $reason,
            $idempotencyKey
        );
    }

    private function adjust(
        User $actor,
        int $purchaseId,
        int $detailId,
        string $action,
        ?int $returnQuantity,
        ?int $targetQuantity,
        ?int $targetUnitPrice,
        string $reason,
        ?string $idempotencyKey
    ): PartPurchaseCorrection {
        $allowed = $action === PartPurchaseCorrection::ACTION_RETURN
            ? ($actor->can('part-purchases-return') || $actor->isSuperAdmin())
            : $actor->isSuperAdmin();
        if (! $allowed) {
            throw new AuthorizationException($action === PartPurchaseCorrection::ACTION_RETURN
                ? 'Retur pembelian hanya boleh dilakukan pemegang izin retur pembelian.'
                : 'Koreksi pembelian hanya boleh dilakukan super admin.');
        }

        $reason = trim($reason);
        if ($reason === '') {
            throw ValidationException::withMessages([
                'reason' => 'Alasan retur atau koreksi wajib diisi.',
            ]);
        }

        return DB::transaction(function () use (
            $actor,
            $purchaseId,
            $detailId,
            $action,
            $returnQuantity,
            $targetQuantity,
            $targetUnitPrice,
            $reason,
            $idempotencyKey
        ) {
            $purchase = PartPurchase::whereKey($purchaseId)->lockForUpdate()->firstOrFail();

            if ($idempotencyKey !== null && $idempotencyKey !== '') {
                $existing = PartPurchaseCorrection::where('idempotency_key', $idempotencyKey)
                    ->lockForUpdate()
                    ->first();
                if ($existing) {
                    if ((int) $existing->part_purchase_id !== $purchaseId
                        || (int) $existing->part_purchase_detail_id !== $detailId
                        || $existing->action !== $action) {
                        throw ValidationException::withMessages([
                            'idempotency_key' => 'Kunci idempotensi sudah dipakai untuk koreksi lain.',
                        ]);
                    }

                    return $existing;
                }
            }

            // Retur boleh sesudah terima sebagian; koreksi detail
            // hanya pembelian yang sudah diterima penuh.
            $receivedQuantity = (int) $purchase->details()->sum('received_quantity');
            if ($action === PartPurchaseCorrection::ACTION_RETURN
                ? ($purchase->status !== 'received' && $receivedQuantity <= 0)
                : $purchase->status !== 'received') {
                throw ValidationException::withMessages([
                    'status' => 'Retur dan koreksi hanya untuk pembelian yang sudah diterima.',
                ]);
            }
            if (str_starts_with((string) $purchase->purchase_number, 'STK-')) {
                throw ValidationException::withMessages([
                    'status' => 'Batch stok sistem tidak bisa diretur atau dikoreksi sebagai pembelian supplier.',
                ]);
            }

            $detailPreview = PartPurchaseDetail::whereKey($detailId)
                ->where('part_purchase_id', $purchase->id)
                ->firstOrFail();
            $part = Part::whereKey($detailPreview->part_id)->lockForUpdate()->firstOrFail();
            $detail = PartPurchaseDetail::whereKey($detailId)
                ->where('part_purchase_id', $purchase->id)
                ->lockForUpdate()
                ->firstOrFail();
            $detail->setRelation('partPurchase', $purchase);

            $quantityBefore = (int) $detail->quantity;
            $unitPriceBefore = (int) $detail->unit_price;
            $grandTotalBefore = (int) $purchase->grand_total;
            $paidBefore = (int) $purchase->paid_amount;
            $remainingBatch = $detail->getRemainingQuantity();
            $usedQuantity = max(0, $quantityBefore - $remainingBatch);

            if ($action === PartPurchaseCorrection::ACTION_RETURN) {
                if ($returnQuantity === null || $returnQuantity < 1) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Jumlah retur minimal 1.',
                    ]);
                }
                if ($returnQuantity > $remainingBatch || $returnQuantity > $quantityBefore) {
                    throw ValidationException::withMessages([
                        'quantity' => "Jumlah retur melebihi sisa batch. Sisa batch {$remainingBatch} unit, {$usedQuantity} unit sudah terpakai.",
                    ]);
                }
                $targetQuantity = $quantityBefore - $returnQuantity;
                $targetUnitPrice = $unitPriceBefore;
            } else {
                if ($targetQuantity === null || $targetQuantity < 0 || $targetUnitPrice === null || $targetUnitPrice < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Jumlah dan harga koreksi tidak boleh negatif.',
                    ]);
                }
                if ($targetQuantity < $usedQuantity) {
                    throw ValidationException::withMessages([
                        'quantity' => "Jumlah koreksi tidak boleh lebih kecil dari {$usedQuantity} unit yang sudah terpakai dari batch ini.",
                    ]);
                }
                if ($targetQuantity === $quantityBefore && $targetUnitPrice === $unitPriceBefore) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Tidak ada perubahan jumlah atau harga untuk dikoreksi.',
                    ]);
                }
            }

            $stockDelta = $targetQuantity - $quantityBefore;
            $stockBefore = (int) $part->stock;
            if ($stockDelta < 0 && -$stockDelta > $stockBefore) {
                throw ValidationException::withMessages([
                    'quantity' => "Stok fisik {$part->name} hanya {$stockBefore} unit, tidak cukup untuk retur atau koreksi turun " . (-$stockDelta) . ' unit.',
                ]);
            }

            $unitCostBefore = $detail->getUnitCostPrice();

            $detail->quantity = $targetQuantity;
            $detail->received_quantity = $targetQuantity;
            $detail->unit_price = $targetUnitPrice;
            $detail->calculateAllPrices()->save();

            $purchase->unsetRelation('details');
            $purchase->recalculateTotals()->save();
            $detail->setRelation('partPurchase', $purchase);
            $unitCostAfter = $detail->getUnitCostPrice();

            if ($stockDelta !== 0) {
                $stockAfter = $stockBefore + $stockDelta;
                $part->update(['stock' => $stockAfter]);

                PartStockMovement::create([
                    'part_id' => $part->id,
                    'part_purchase_detail_id' => $detail->id,
                    'type' => $action === PartPurchaseCorrection::ACTION_RETURN
                        ? 'purchase_return'
                        : ($stockDelta > 0 ? 'purchase_correction_in' : 'purchase_correction_out'),
                    'qty' => abs($stockDelta),
                    'before_stock' => $stockBefore,
                    'after_stock' => $stockAfter,
                    'unit_price' => $stockDelta < 0 ? $unitCostBefore : $unitCostAfter,
                    'supplier_id' => $purchase->supplier_id,
                    'reference_type' => PartPurchase::class,
                    'reference_id' => $purchase->id,
                    'source' => $action === PartPurchaseCorrection::ACTION_RETURN ? 'purchase_return' : 'purchase_correction',
                    'cost_price' => $stockDelta < 0 ? $unitCostBefore : $unitCostAfter,
                    'cost_known' => ($stockDelta < 0 ? $unitCostBefore : $unitCostAfter) > 0,
                    'rack_location' => $part->rack_location,
                    'notes' => ($action === PartPurchaseCorrection::ACTION_RETURN
                        ? 'Retur pembelian ke supplier: '
                        : 'Koreksi pembelian diterima: ') . $reason,
                    'created_by' => $actor->id,
                ]);
            }

            $refundAmount = 0;
            $excessPaid = $paidBefore - (int) $purchase->grand_total;
            if ($excessPaid > 0) {
                $this->payments->reversePartial(
                    $purchase,
                    $excessPaid,
                    $actor->id,
                    'Kelebihan bayar sesudah ' . ($action === PartPurchaseCorrection::ACTION_RETURN ? 'retur' : 'koreksi')
                        . ' pembelian: ' . $reason
                );
                $refundAmount = $excessPaid;

                // Pembalikan pembayaran penuh dapat memulihkan pembulatan
                // manual lama ke grand_total; total efektif dihitung
                // ulang dari detail agar utang tetap persis.
                $purchase->refresh();
                $purchase->unsetRelation('details');
                $purchase->recalculateTotals()->save();
            }

            return PartPurchaseCorrection::create([
                'part_purchase_id' => $purchase->id,
                'part_purchase_detail_id' => $detail->id,
                'part_id' => $part->id,
                'created_by' => $actor->id,
                'action' => $action,
                'quantity_before' => $quantityBefore,
                'quantity_after' => $targetQuantity,
                'unit_price_before' => $unitPriceBefore,
                'unit_price_after' => $targetUnitPrice,
                'grand_total_before' => $grandTotalBefore,
                'grand_total_after' => (int) $purchase->grand_total,
                'paid_before' => $paidBefore,
                'paid_after' => (int) $purchase->paid_amount,
                'refund_amount' => $refundAmount,
                'reason' => $reason,
                'idempotency_key' => $idempotencyKey !== '' ? $idempotencyKey : null,
            ]);
        });
    }
}
