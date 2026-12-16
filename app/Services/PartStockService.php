<?php

namespace App\Services;

use App\Models\Part;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Models\Supplier;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Satu jalur resmi mengubah stok di luar transaksi penjualan/pembelian.
 * Stok masuk tanpa faktur adalah batch stok resmi (tanpa header
 * pembelian), stok keluar mengalokasikan batch tertua.
 */
class PartStockService
{
    public function recordIn(Part $part, int $qty, int $unitPrice, string $notes, ?int $createdBy = null, ?int $supplierId = null, string $movementType = 'in', array $meta = []): PartStockMovement
    {
        Supplier::assertSelectable($supplierId);
        $source = $meta['source'] ?? ($movementType === 'adjustment_in' ? 'adjustment' : 'manual_in');

        $movement = DB::transaction(function () use ($part, $qty, $unitPrice, $notes, $createdBy, $supplierId, $movementType, $meta, $source) {
            $locked = Part::whereKey($part->id)->lockForUpdate()->firstOrFail();
            if (! empty($meta['idempotency_key'])) {
                $existing = PartStockMovement::where('idempotency_key', $meta['idempotency_key'])->lockForUpdate()->first();
                if ($existing) return $existing;
            }
            $this->assertExpectedStock($locked, $meta);
            $before = (int) $locked->stock;
            $costKnown = $unitPrice > 0;
            $detail = PartPurchaseDetail::create([
                'part_purchase_id' => null,
                'part_id' => $locked->id,
                'quantity' => $qty,
                'received_quantity' => $qty,
                'unit_price' => $unitPrice,
                'subtotal' => $qty * $unitPrice,
                'final_amount' => $qty * $unitPrice,
                'selling_price' => (int) ($locked->sell_price ?: $unitPrice),
                'created_by' => $createdBy,
                'batch_source' => $meta['batch_source'] ?? match ($source) {
                    'manual_in' => 'manual', 'initial' => 'initial', 'import' => 'import', 'opname' => 'opname', default => 'adjustment',
                },
                'cost_known' => $costKnown,
                'supplier_id' => $supplierId,
                'received_at' => now(),
            ]);
            $locked->update(['stock' => $before + $qty]);
            return PartStockMovement::create([
                'part_id' => $locked->id,
                'part_purchase_detail_id' => $detail->id,
                'type' => $movementType,
                'qty' => $qty,
                'before_stock' => $before,
                'after_stock' => $before + $qty,
                'unit_price' => $unitPrice,
                'supplier_id' => $supplierId,
                'reference_type' => Part::class,
                'reference_id' => $locked->id,
                'notes' => $notes,
                'created_by' => $createdBy,
                'source' => $source,
                'reason_code' => $meta['reason_code'] ?? null,
                'cost_price' => $unitPrice,
                'cost_known' => $costKnown,
                'rack_location' => $locked->rack_location,
                'idempotency_key' => $meta['idempotency_key'] ?? null,
                'reversal_of_id' => $meta['reversal_of_id'] ?? null,
                'stock_opname_session_id' => $meta['stock_opname_session_id'] ?? null,
            ]);
        });

        // Stok baru memenuhi antrean pre-order tertua, seperti pembelian diterima.
        if ($meta['fulfill_queue'] ?? true) {
            app(PartSaleWaitingStockService::class)->fulfillQueue([(int) $part->id]);
        }
        return $movement->fresh();
    }

    public function recordOut(Part $part, int $qty, string $notes, ?int $createdBy = null, string $movementType = 'out', array $meta = []): void
    {
        if (! empty($meta['idempotency_key']) && PartStockMovement::where('idempotency_key', $meta['idempotency_key'])->exists()) {
            return;
        }
        if (isset($meta['expected_stock'])) {
            $current = (int) Part::whereKey($part->id)->value('stock');
            if ((int) $meta['expected_stock'] !== $current) {
                throw ValidationException::withMessages(['expected_stock' => "Stok sudah berubah dari {$meta['expected_stock']} menjadi {$current} sejak form dibuka. Muat ulang lalu periksa kembali."]);
            }
        }
        FIFOCostingService::consumeStock($part, $qty, Part::class, (int) $part->id, $notes, $createdBy, null, null, null, $movementType, [
            'source' => $meta['source'] ?? ($movementType === 'adjustment_out' ? 'adjustment' : 'manual_out'),
            'reason_code' => $meta['reason_code'] ?? null,
            'idempotency_key' => $meta['idempotency_key'] ?? null,
            'reversal_of_id' => $meta['reversal_of_id'] ?? null,
            'stock_opname_session_id' => $meta['stock_opname_session_id'] ?? null,
        ]);
    }

    public function adjustTo(Part $part, int $newStock, ?int $expectedStock, string $notes, ?int $createdBy = null, ?int $unitPrice = null, array $meta = []): Part
    {
        if ($newStock < 0) {
            throw ValidationException::withMessages(['stock' => 'Stok tidak boleh negatif.']);
        }
        return DB::transaction(function () use ($part, $newStock, $expectedStock, $notes, $createdBy, $unitPrice, $meta) {
            $locked = Part::whereKey($part->id)->lockForUpdate()->firstOrFail();
            $current = (int) $locked->stock;
            if ($expectedStock !== null && $expectedStock !== $current) {
                throw ValidationException::withMessages(['stock' => "Stok sudah berubah dari {$expectedStock} menjadi {$current} sejak form dibuka. Muat ulang halaman lalu periksa kembali sebelum menyesuaikan stok."]);
            }
            $delta = $newStock - $current;
            if ($delta > 0) {
                $this->recordIn($locked, $delta, $unitPrice ?? (int) ($locked->buy_price ?? 0), $notes, $createdBy, null, 'adjustment_in', $meta);
            } elseif ($delta < 0) {
                $this->recordOut($locked, -$delta, $notes, $createdBy, 'adjustment_out', $meta);
            }
            return $locked->fresh();
        });
    }

    /** Koreksi lewat mutasi pembalik terhubung; asal tidak diedit/dihapus. */
    public function reverseMovement(PartStockMovement $movement, string $reason, ?int $createdBy = null): PartStockMovement
    {
        return DB::transaction(function () use ($movement, $reason, $createdBy) {
            $original = PartStockMovement::whereKey($movement->id)->lockForUpdate()->firstOrFail();
            $manualSources = ['manual_in', 'manual_out', 'adjustment', 'opname', 'initial', 'import'];
            $isManual = in_array($original->source, $manualSources, true)
                || ($original->source === null && $original->reference_type === Part::class)
                || ($original->source === null && in_array($original->type, ['adjustment_in', 'adjustment_out'], true));
            if (! $isManual) {
                throw ValidationException::withMessages(['movement' => 'Mutasi transaksi hanya bisa dikoreksi lewat transaksi asalnya.']);
            }
            if ($original->reversal_of_id) {
                throw ValidationException::withMessages(['movement' => 'Mutasi pembalik tidak bisa dibalik lagi.']);
            }
            if (PartStockMovement::where('reversal_of_id', $original->id)->exists()) {
                throw ValidationException::withMessages(['movement' => 'Mutasi ini sudah pernah dibalik.']);
            }
            $part = Part::whereKey($original->part_id)->lockForUpdate()->firstOrFail();
            $before = (int) $part->stock;
            $qty = (int) $original->qty;
            $isIn = $original->direction() === 'in';
            if ($isIn) {
                if ($before < $qty) {
                    throw ValidationException::withMessages(['movement' => "Stok fisik hanya {$before}, tidak cukup membalik {$qty} unit yang mungkin sudah terpakai."]);
                }
                $batchRemaining = $original->part_purchase_detail_id
                    ? (PartPurchaseDetail::find($original->part_purchase_detail_id)?->getRemainingQuantity() ?? 0)
                    : $qty;
                if ($batchRemaining < $qty) {
                    throw ValidationException::withMessages(['movement' => "Sisa batch asal hanya {$batchRemaining} unit, sebagian sudah terpakai dan tidak bisa dibalik utuh."]);
                }
            }
            $after = $isIn ? $before - $qty : $before + $qty;
            $part->update(['stock' => $after]);
            $reversal = PartStockMovement::create([
                'part_id' => $part->id,
                'part_purchase_detail_id' => $original->part_purchase_detail_id,
                'type' => $isIn ? 'out' : 'in',
                'qty' => $qty,
                'before_stock' => $before,
                'after_stock' => $after,
                'unit_price' => $original->unit_price,
                'supplier_id' => $original->supplier_id,
                'reference_type' => Part::class,
                'reference_id' => $part->id,
                'notes' => 'Pembalik mutasi #' . $original->id . ': ' . $reason,
                'created_by' => $createdBy,
                'source' => 'reversal',
                'reason_code' => 'koreksi_hitung',
                'cost_price' => $original->cost_price,
                'cost_known' => $original->cost_known,
                'rack_location' => $part->rack_location,
                'reversal_of_id' => $original->id,
            ]);
            if (! $isIn) {
                app(PartSaleWaitingStockService::class)->fulfillQueue([(int) $part->id]);
            }
            return $reversal;
        });
    }

    private function assertExpectedStock(Part $locked, array $meta): void
    {
        if (isset($meta['expected_stock']) && (int) $meta['expected_stock'] !== (int) $locked->stock) {
            throw ValidationException::withMessages(['expected_stock' => "Stok sudah berubah dari {$meta['expected_stock']} menjadi {$locked->stock} sejak form dibuka. Muat ulang lalu periksa kembali."]);
        }
    }
}
