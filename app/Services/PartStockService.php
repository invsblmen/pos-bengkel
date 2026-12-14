<?php

namespace App\Services;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Satu jalur resmi mengubah stok di luar transaksi penjualan/pembelian:
 * setiap perubahan menulis movement dan menjaga batch FIFO tetap jujur.
 * Stok masuk membuat batch modal, stok keluar mengalokasikan batch tertua.
 */
class PartStockService
{
    /**
     * Stok masuk manual atau penyesuaian naik. Membuat batch FIFO agar
     * HPP penjualan berikutnya memakai harga masuk ini.
     */
    public function recordIn(
        Part $part,
        int $qty,
        int $unitPrice,
        string $notes,
        ?int $createdBy = null,
        ?int $supplierId = null,
        string $movementType = 'in'
    ): PartStockMovement {
        return DB::transaction(function () use ($part, $qty, $unitPrice, $notes, $createdBy, $supplierId, $movementType) {
            $locked = Part::whereKey($part->id)->lockForUpdate()->firstOrFail();
            $before = (int) $locked->stock;
            $after = $before + $qty;

            // Header pembelian sistem bertotal nol: batch ini bukan utang
            // atau belanja baru, hanya wadah modal FIFO yang bisa ditelusur.
            $purchase = PartPurchase::create([
                'purchase_number' => 'STK-' . now()->format('YmdHis') . '-' . Str::upper(Str::random(6)),
                'supplier_id' => $supplierId,
                'purchase_date' => now()->toDateString(),
                'actual_delivery_date' => now()->toDateString(),
                'status' => 'received',
                'total_amount' => 0,
                'grand_total' => 0,
                'paid_amount' => 0,
                'remaining_amount' => 0,
                'payment_status' => 'paid',
                'notes' => $notes,
                'updated_by' => $createdBy,
            ]);

            $detail = PartPurchaseDetail::create([
                'part_purchase_id' => $purchase->id,
                'part_id' => $locked->id,
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'subtotal' => $qty * $unitPrice,
                'final_amount' => $qty * $unitPrice,
                'selling_price' => (int) ($locked->sell_price ?: $unitPrice),
                'created_by' => $createdBy,
            ]);

            $locked->update(['stock' => $after]);

            return PartStockMovement::create([
                'part_id' => $locked->id,
                'part_purchase_detail_id' => $detail->id,
                'type' => $movementType,
                'qty' => $qty,
                'before_stock' => $before,
                'after_stock' => $after,
                'unit_price' => $unitPrice,
                'supplier_id' => $supplierId,
                'reference_type' => PartPurchase::class,
                'reference_id' => $purchase->id,
                'notes' => $notes,
                'created_by' => $createdBy,
            ]);
        });
    }

    /**
     * Stok keluar manual lewat alokasi FIFO yang sama dengan penjualan.
     */
    public function recordOut(
        Part $part,
        int $qty,
        string $notes,
        ?int $createdBy = null,
        string $movementType = 'out'
    ): void {
        FIFOCostingService::consumeStock(
            $part,
            $qty,
            Part::class,
            (int) $part->id,
            $notes,
            $createdBy,
            null,
            null,
            null,
            $movementType
        );
    }

    /**
     * Penyesuaian stok ke jumlah hasil opname. Jumlah lama yang diharapkan
     * wajib cocok dengan stok saat ini, agar form basi tidak menimpa
     * transaksi yang terjadi sesudah form dibuka.
     */
    public function adjustTo(
        Part $part,
        int $newStock,
        ?int $expectedStock,
        string $notes,
        ?int $createdBy = null,
        ?int $unitPrice = null
    ): Part {
        if ($newStock < 0) {
            throw ValidationException::withMessages([
                'stock' => 'Stok tidak boleh negatif.',
            ]);
        }

        return DB::transaction(function () use ($part, $newStock, $expectedStock, $notes, $createdBy, $unitPrice) {
            $locked = Part::whereKey($part->id)->lockForUpdate()->firstOrFail();
            $current = (int) $locked->stock;

            if ($expectedStock !== null && $expectedStock !== $current) {
                throw ValidationException::withMessages([
                    'stock' => "Stok sudah berubah dari {$expectedStock} menjadi {$current} sejak form dibuka. Muat ulang halaman lalu periksa kembali sebelum menyesuaikan stok.",
                ]);
            }

            $delta = $newStock - $current;
            if ($delta > 0) {
                $this->recordIn(
                    $locked,
                    $delta,
                    $unitPrice ?? (int) ($locked->buy_price ?? 0),
                    $notes,
                    $createdBy,
                    null,
                    'adjustment_in'
                );
            } elseif ($delta < 0) {
                $this->recordOut($locked, -$delta, $notes, $createdBy, 'adjustment_out');
            }

            return $locked->fresh();
        });
    }
}
