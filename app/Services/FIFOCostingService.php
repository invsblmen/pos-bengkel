<?php

namespace App\Services;

use App\Models\Part;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartStockMovement;
use App\Models\ServiceOrderDetail;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\DB;

class FIFOCostingService
{
    /**
     * Alokasi dari batch yang paling dulu diterima.
     *
     * Urutan memakai actual_delivery_date pembelian (tanggal terima),
     * bukan tanggal detail dibuat; batch tanpa tanggal terima di
     * belakang. Sisa batch dihitung subquery agregat dan batch dibaca
     * mengalir sampai kebutuhan terpenuhi, jadi tidak memuat semua
     * batch sepanjang masa dan tidak ada query per batch.
     */
    public static function allocateStock(int $partId, int $quantityNeeded, bool $useLock = false): array
    {
        $allocations = [];
        $remainingQty = max(0, $quantityNeeded);

        $query = PartPurchaseDetail::query()
            ->leftJoin('part_purchases', 'part_purchases.id', '=', 'part_purchase_details.part_purchase_id')
            ->where('part_purchase_details.part_id', $partId)
            // Batch historis Access hanya riwayat, bukan stok fisik:
            // jangan pernah dialokasikan ke transaksi baru.
            ->where(function ($q) {
                $q->whereNull('part_purchase_details.batch_source')
                    ->orWhere('part_purchase_details.batch_source', '!=', 'access_history');
            })
            ->where(function ($q) {
                // Batch resmi tanpa header pembelian ikut FIFO; batch
                // pembelian hanya bila diterima (penuh atau sebagian).
                $q->whereNull('part_purchase_details.part_purchase_id')
                    ->orWhere(function ($q2) {
                        $q2->where('part_purchases.status', '!=', 'cancelled')
                            ->where(function ($q3) {
                                $q3->where('part_purchases.status', 'received')
                                    ->orWhere('part_purchase_details.received_quantity', '>', 0);
                            });
                    });
            })
            ->select('part_purchase_details.*')
            ->addSelect([
                'part_purchases.total_amount as header_total_amount',
                'part_purchases.discount_amount as header_discount_amount',
                'part_purchases.tax_amount as header_tax_amount',
            ])
            ->selectRaw(
                '(' . PartPurchaseDetail::remainingExpression() . ') AS remaining_quantity',
                [\App\Models\PartPurchase::class]
            )
            ->orderByRaw('CASE WHEN COALESCE(part_purchase_details.received_at, part_purchases.actual_delivery_date) IS NULL THEN 1 ELSE 0 END')
            ->orderByRaw('COALESCE(part_purchase_details.received_at, part_purchases.actual_delivery_date)')
            ->orderBy('part_purchase_details.id');

        if ($useLock) {
            $query->lockForUpdate('part_purchase_details');
        }

        foreach ($query->cursor() as $detail) {
            if ($remainingQty <= 0) {
                break;
            }

            $remainingStock = max(0, (int) $detail->remaining_quantity);
            if ($remainingStock <= 0) {
                continue;
            }

            $allocatedQty = min($remainingStock, $remainingQty);
            $allocations[] = [
                'purchase_detail_id' => $detail->id,
                'purchase_detail' => $detail,
                'quantity' => $allocatedQty,
                'cost_price' => $detail->getUnitCostPrice(),
                'selling_price' => (int) ($detail->selling_price ?: $detail->calculateSellingPrice()),
                'cost_known' => (bool) ($detail->cost_known ?? true) && $detail->getUnitCostPrice() > 0,
            ];

            $remainingQty -= $allocatedQty;
        }

        if ($remainingQty > 0) {
            return [
                'success' => false,
                'allocations' => $allocations,
                'remaining_qty' => $remainingQty,
                'message' => "Stok batch FIFO tidak mencukupi. Dibutuhkan {$quantityNeeded}, tersedia " . ($quantityNeeded - $remainingQty) . '.',
            ];
        }

        return [
            'success' => true,
            'allocations' => $allocations,
            'remaining_qty' => 0,
            'message' => 'Stock allocated successfully',
        ];
    }

    public static function calculateWeightedPrices(array $allocations): array
    {
        $totalQty = 0;
        $totalCost = 0;
        $totalSelling = 0;

        foreach ($allocations as $allocation) {
            $qty = (int) ($allocation['quantity'] ?? 0);
            $totalQty += $qty;
            $totalCost += (int) ($allocation['cost_price'] ?? 0) * $qty;
            $totalSelling += (int) ($allocation['selling_price'] ?? 0) * $qty;
        }

        if ($totalQty <= 0) {
            return ['cost_price' => 0, 'selling_price' => 0];
        }

        return [
            'cost_price' => (int) round($totalCost / $totalQty),
            'selling_price' => (int) round($totalSelling / $totalQty),
        ];
    }

    /**
     * Gabung modal reservasi tahap sebelumnya dengan tahap baru menjadi
     * rata-rata tertimbang seluruh unit yang sudah direservasi.
     */
    public static function mergeWeightedCost(int $previousQty, int $previousCost, int $newQty, int $newCost): int
    {
        $totalQty = max(0, $previousQty) + max(0, $newQty);
        if ($totalQty <= 0) {
            return 0;
        }

        return (int) round(
            (max(0, $previousQty) * max(0, $previousCost) + max(0, $newQty) * max(0, $newCost)) / $totalQty
        );
    }

    public static function consumeStock(
        Part $part,
        int $quantity,
        string $referenceType,
        int $referenceId,
        string $notes,
        ?int $createdBy = null,
        ?PartSaleDetail $saleDetail = null,
        ?ServiceOrderDetail $serviceOrderDetail = null,
        ?int $fallbackUnitPrice = null,
        string $movementType = 'out',
        array $meta = []
    ): array {
        return DB::transaction(function () use ($part, $quantity, $referenceType, $referenceId, $notes, $createdBy, $saleDetail, $serviceOrderDetail, $fallbackUnitPrice, $movementType, $meta) {
            // Lock part row to avoid concurrent oversell
            $lockedPart = Part::where('id', $part->id)->lockForUpdate()->first();

            if ((int) $lockedPart->stock < $quantity) {
                throw ValidationException::withMessages([
                    'items' => ["Stock {$lockedPart->name} tidak mencukupi. Tersedia: {$lockedPart->stock}, diminta: {$quantity}"],
                ]);
            }

            $fifoResult = self::allocateStock((int) $lockedPart->id, $quantity, true);
            $untrackedQty = (int) ($fifoResult['remaining_qty'] ?? 0);
            if (!$fifoResult['success'] && $untrackedQty <= 0) {
                throw ValidationException::withMessages(['items' => [$fifoResult['message']]]);
            }

            $beforeStock = (int) $lockedPart->stock;
            $runningStock = $beforeStock;

            foreach ($fifoResult['allocations'] as $allocation) {
                $allocatedQty = (int) $allocation['quantity'];
                $afterStock = max(0, $runningStock - $allocatedQty);

                PartStockMovement::create([
                    'part_id' => $lockedPart->id,
                    'part_purchase_detail_id' => $allocation['purchase_detail_id'],
                    'part_sale_detail_id' => $saleDetail?->id,
                    'service_order_detail_id' => $serviceOrderDetail?->id,
                    'reference_type' => $referenceType,
                    'reference_id' => $referenceId,
                    'type' => $movementType,
                    'qty' => $allocatedQty,
                    'before_stock' => $runningStock,
                    'after_stock' => $afterStock,
                    'unit_price' => $fallbackUnitPrice ?? $allocation['selling_price'],
                    'notes' => $notes,
                    'created_by' => $createdBy,
                    'source' => $meta['source'] ?? self::sourceFor($referenceType, $movementType),
                    'reason_code' => $meta['reason_code'] ?? null,
                    'cost_price' => $allocation['cost_price'],
                    'cost_known' => $allocation['cost_known'],
                    'rack_location' => $lockedPart->rack_location,
                    'idempotency_key' => $meta['idempotency_key'] ?? null,
                    'reversal_of_id' => $meta['reversal_of_id'] ?? null,
                    'stock_opname_session_id' => $meta['stock_opname_session_id'] ?? null,
                ]);
                $meta['idempotency_key'] = null;

                $runningStock = $afterStock;
            }

            if ($untrackedQty > 0) {
                $afterStock = max(0, $runningStock - $untrackedQty);

                PartStockMovement::create([
                    'part_id' => $lockedPart->id,
                    'part_purchase_detail_id' => null,
                    'part_sale_detail_id' => $saleDetail?->id,
                    'service_order_detail_id' => $serviceOrderDetail?->id,
                    'reference_type' => $referenceType,
                    'reference_id' => $referenceId,
                    'type' => $movementType,
                    'qty' => $untrackedQty,
                    'before_stock' => $runningStock,
                    'after_stock' => $afterStock,
                    'unit_price' => $fallbackUnitPrice ?? (int) ($lockedPart->buy_price ?? 0),
                    'notes' => $notes . ' (stok legacy tanpa batch FIFO)',
                    'created_by' => $createdBy,
                    'source' => $meta['source'] ?? self::sourceFor($referenceType, $movementType),
                    'reason_code' => $meta['reason_code'] ?? null,
                    'cost_price' => 0,
                    'cost_known' => false,
                    'rack_location' => $lockedPart->rack_location,
                    'idempotency_key' => $meta['idempotency_key'] ?? null,
                    'reversal_of_id' => $meta['reversal_of_id'] ?? null,
                    'stock_opname_session_id' => $meta['stock_opname_session_id'] ?? null,
                ]);

                $runningStock = $afterStock;
            }

            $lockedPart->update(['stock' => $runningStock]);

            $prices = self::calculateWeightedPrices($fifoResult['allocations']);
            // Unit legacy tanpa batch berbiaya 0 dan ditandai di movement;
            // modal per unit dirata-rata ke seluruh qty agar total modal
            // detail tidak melebihi modal batch yang benar-benar terpakai.
            $allocatedQty = $quantity - $untrackedQty;
            if ($untrackedQty > 0 && $quantity > 0) {
                $prices['cost_price'] = (int) round($prices['cost_price'] * max(0, $allocatedQty) / $quantity);
            }

            return [
                ...$prices,
                'untracked_qty' => $untrackedQty,
                'cost_known' => $untrackedQty === 0 && collect($fifoResult['allocations'])->every(fn ($a) => $a['cost_known']),
                'source_purchase_detail_id' => $fifoResult['allocations'][0]['purchase_detail_id'] ?? null,
                'allocations' => $fifoResult['allocations'],
                'before_stock' => $beforeStock,
                'after_stock' => $runningStock,
            ];
        });
    }

    public static function sourceFor(string $referenceType, string $movementType): string
    {
        return match (true) {
            $movementType === 'adjustment_out' => 'adjustment',
            $referenceType === PartSale::class => 'sale',
            str_ends_with($referenceType, 'ServiceOrder') => 'service_order',
            $referenceType === Part::class => 'manual_out',
            default => 'transaction',
        };
    }

    /** Rekonsiliasi satu part: fisik vs sisa batch vs tanpa batch. */
    public static function reconcilePart(Part $part): array
    {
        $batchRemaining = (int) PartPurchaseDetail::query()
            ->leftJoin('part_purchases', 'part_purchases.id', '=', 'part_purchase_details.part_purchase_id')
            ->where('part_purchase_details.part_id', $part->id)
            ->where(function ($q) {
                $q->whereNull('part_purchase_details.batch_source')
                    ->orWhere('part_purchase_details.batch_source', '!=', 'access_history');
            })
            ->where(function ($q) {
                $q->whereNull('part_purchase_details.part_purchase_id')
                    ->orWhere('part_purchases.status', 'received')
                    ->orWhere('part_purchase_details.received_quantity', '>', 0);
            })
            ->selectRaw('COALESCE(SUM(CASE WHEN (' . PartPurchaseDetail::remainingExpression() . ') > 0 THEN (' . PartPurchaseDetail::remainingExpression() . ') ELSE 0 END), 0) AS total', [\App\Models\PartPurchase::class, \App\Models\PartPurchase::class])
            ->value('total');
        $physical = (int) $part->stock;
        return [
            'physical' => $physical,
            'batch_remaining' => $batchRemaining,
            'without_batch' => max(0, $physical - $batchRemaining),
            'difference' => $physical - $batchRemaining,
        ];
    }

    /**
     * Backward-compatible helper for older controller paths.
     */
    public static function createStockMovements(PartSaleDetail $saleDetail, array $allocations): void
    {
        foreach ($allocations as $allocation) {
            PartStockMovement::create([
                'part_id' => $saleDetail->part_id,
                'part_purchase_detail_id' => $allocation['purchase_detail_id'] ?? null,
                'part_sale_detail_id' => $saleDetail->id,
                'reference_type' => PartSaleDetail::class,
                'reference_id' => $saleDetail->id,
                'type' => 'out',
                'qty' => (int) ($allocation['quantity'] ?? 0),
                'unit_price' => $saleDetail->unit_price,
                'notes' => "FIFO allocation from purchase detail #{$allocation['purchase_detail_id']}",
            ]);
        }
    }

    /** Kembalikan sebagian qty detail penjualan ke batch asalnya. */
    public static function releaseQuantityForSaleDetail(PartSaleDetail $detail, int $quantity, string $notes, ?int $createdBy = null): void
    {
        DB::transaction(function () use ($detail, $quantity, $notes, $createdBy) {
            $remaining = $quantity;
            $movements = PartStockMovement::query()
                ->where('part_sale_detail_id', $detail->id)
                ->where('type', 'out')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();
            foreach ($movements as $movement) {
                if ($remaining <= 0) break;
                $already = (int) PartStockMovement::query()
                    ->where('part_sale_detail_id', $detail->id)
                    ->where('type', 'in')
                    ->where('part_purchase_detail_id', $movement->part_purchase_detail_id)
                    ->sum('qty');
                $available = max(0, (int) $movement->qty - $already);
                $qty = min($available, $remaining);
                if ($qty <= 0) continue;
                $part = Part::whereKey($movement->part_id)->lockForUpdate()->firstOrFail();
                $before = (int) $part->stock;
                $part->update(['stock' => $before + $qty]);
                PartStockMovement::create([
                    'part_id' => $part->id,
                    'part_purchase_detail_id' => $movement->part_purchase_detail_id,
                    'part_sale_detail_id' => $detail->id,
                    'reference_type' => PartSale::class,
                    'reference_id' => $detail->part_sale_id,
                    'type' => 'in',
                    'qty' => $qty,
                    'before_stock' => $before,
                    'after_stock' => $before + $qty,
                    'unit_price' => $movement->unit_price,
                    'notes' => $notes,
                    'created_by' => $createdBy,
                    'source' => 'sale_return',
                    'cost_price' => $movement->cost_price,
                    'cost_known' => $movement->cost_known ?? true,
                    'rack_location' => $part->rack_location,
                ]);
                $remaining -= $qty;
            }
            if ($remaining > 0) {
                // Stok legacy tanpa movement keluar tetap kembali fisik.
                $part = Part::whereKey($detail->part_id)->lockForUpdate()->firstOrFail();
                $before = (int) $part->stock;
                $part->update(['stock' => $before + $remaining]);
                PartStockMovement::create([
                    'part_id' => $part->id,
                    'part_sale_detail_id' => $detail->id,
                    'reference_type' => PartSale::class,
                    'reference_id' => $detail->part_sale_id,
                    'type' => 'in',
                    'qty' => $remaining,
                    'before_stock' => $before,
                    'after_stock' => $before + $remaining,
                    'unit_price' => $detail->unit_price,
                    'notes' => $notes,
                    'created_by' => $createdBy,
                    'source' => 'sale_return',
                    'cost_price' => $movement->cost_price,
                    'cost_known' => $movement->cost_known ?? true,
                    'rack_location' => $part->rack_location,
                ]);
            }
        });
    }

    public static function releaseStockForReference(
        string $referenceType,
        int $referenceId,
        string $notes,
        ?int $createdBy = null,
        ?int $partSaleDetailId = null,
        ?int $serviceOrderDetailId = null
    ): void {
        DB::transaction(function () use ($referenceType, $referenceId, $notes, $createdBy, $partSaleDetailId, $serviceOrderDetailId) {
        $movements = PartStockMovement::query()
            ->where('reference_type', $referenceType)
            ->where('reference_id', $referenceId)
            ->where('type', 'out')
            ->when($partSaleDetailId, fn ($query) => $query->where('part_sale_detail_id', $partSaleDetailId))
            ->when($serviceOrderDetailId, fn ($query) => $query->where('service_order_detail_id', $serviceOrderDetailId))
            ->lockForUpdate()
            ->get();

        $releasedByBatch = PartStockMovement::query()
            ->where('reference_type', $referenceType)
            ->where('reference_id', $referenceId)
            ->where('type', 'in')
            ->whereNotNull('part_purchase_detail_id')
            ->when($partSaleDetailId, fn ($query) => $query->where('part_sale_detail_id', $partSaleDetailId))
            ->when($serviceOrderDetailId, fn ($query) => $query->where('service_order_detail_id', $serviceOrderDetailId))
            ->selectRaw('part_purchase_detail_id, SUM(qty) as released_qty')
            ->groupBy('part_purchase_detail_id')
            ->pluck('released_qty', 'part_purchase_detail_id')
            ->map(fn ($qty) => (int) $qty)
            ->all();

        $releasedUntrackedQty = (int) PartStockMovement::query()
            ->where('reference_type', $referenceType)
            ->where('reference_id', $referenceId)
            ->where('type', 'in')
            ->whereNull('part_purchase_detail_id')
            ->when($partSaleDetailId, fn ($query) => $query->where('part_sale_detail_id', $partSaleDetailId))
            ->when($serviceOrderDetailId, fn ($query) => $query->where('service_order_detail_id', $serviceOrderDetailId))
            ->sum('qty');

        foreach ($movements as $movement) {
            $batchId = (int) $movement->part_purchase_detail_id;
            $alreadyReleased = $batchId > 0
                ? (int) ($releasedByBatch[$batchId] ?? 0)
                : $releasedUntrackedQty;

            if ($alreadyReleased >= (int) $movement->qty) {
                if ($batchId > 0) {
                    $releasedByBatch[$batchId] = $alreadyReleased - (int) $movement->qty;
                } else {
                    $releasedUntrackedQty = $alreadyReleased - (int) $movement->qty;
                }
                continue;
            }

            $qtyToRelease = (int) $movement->qty - max(0, $alreadyReleased);
            if ($batchId > 0) {
                $releasedByBatch[$batchId] = 0;
            } else {
                $releasedUntrackedQty = 0;
            }

            $part = Part::whereKey($movement->part_id)->lockForUpdate()->first();
            if (!$part) {
                continue;
            }

            $beforeStock = (int) $part->stock;
            $afterStock = $beforeStock + $qtyToRelease;
            $part->update(['stock' => $afterStock]);

            PartStockMovement::create([
                'part_id' => $movement->part_id,
                'part_purchase_detail_id' => $movement->part_purchase_detail_id,
                'part_sale_detail_id' => $movement->part_sale_detail_id,
                'service_order_detail_id' => $movement->service_order_detail_id,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'type' => 'in',
                'qty' => $qtyToRelease,
                'before_stock' => $beforeStock,
                'after_stock' => $afterStock,
                'unit_price' => $movement->unit_price,
                'notes' => $notes,
                'created_by' => $createdBy,
                'source' => str_ends_with($referenceType, 'ServiceOrder') ? 'service_order_return' : 'sale_return',
                'cost_price' => $movement->cost_price,
                'cost_known' => $movement->cost_known ?? true,
                'rack_location' => $part->rack_location,
            ]);
        }
        });
    }
}
