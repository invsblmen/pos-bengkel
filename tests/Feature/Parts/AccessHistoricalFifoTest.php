<?php

namespace Tests\Feature\Parts;

use App\Http\Controllers\Apps\PartStockHistoryController;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Services\FIFOCostingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccessHistoricalFifoTest extends TestCase
{
    use RefreshDatabase;

    private function batch(Part $part, int $qty, int $unitPrice, ?string $batchSource, string $date): PartPurchaseDetail
    {
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-UJI-' . uniqid(),
            'purchase_date' => $date,
            'actual_delivery_date' => $date,
            'status' => 'received',
            'total_amount' => $qty * $unitPrice,
            'grand_total' => $qty * $unitPrice,
            'paid_amount' => $qty * $unitPrice,
            'remaining_amount' => 0,
            'payment_status' => 'paid',
        ]);

        return PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $part->id,
            'quantity' => $qty,
            'received_quantity' => $qty,
            'received_at' => $date,
            'unit_price' => $unitPrice,
            'subtotal' => $qty * $unitPrice,
            'final_amount' => $qty * $unitPrice,
            'selling_price' => $part->sell_price,
            'batch_source' => $batchSource,
        ]);
    }

    public function test_alokasi_fifo_melewati_batch_historis_access(): void
    {
        $part = Part::create(['name' => 'Part Uji', 'stock' => 5, 'sell_price' => 20000]);
        // Batch historis paling tua dan besar: tidak boleh terambil.
        $this->batch($part, 100, 1000, 'access_history', '2020-01-01');
        $nyata = $this->batch($part, 5, 10000, 'import', '2026-12-01');

        $allocation = FIFOCostingService::allocateStock($part->id, 5);

        $this->assertTrue($allocation['success']);
        $this->assertCount(1, $allocation['allocations']);
        $this->assertSame($nyata->id, $allocation['allocations'][0]['purchase_detail_id']);
        $this->assertSame(10000, $allocation['allocations'][0]['cost_price']);

        // Melebihi stok fisik nyata gagal, bukan ditutup batch historis.
        $this->assertFalse(FIFOCostingService::allocateStock($part->id, 6)['success']);
    }

    public function test_rekonsiliasi_sisa_batch_sama_stok_fisik(): void
    {
        $part = Part::create(['name' => 'Part Uji', 'stock' => 5, 'sell_price' => 20000]);
        $this->batch($part, 100, 1000, 'access_history', '2020-01-01');
        $this->batch($part, 5, 10000, 'import', '2026-12-01');

        $reconcile = FIFOCostingService::reconcilePart($part);

        $this->assertSame(5, $reconcile['batch_remaining']);
        $this->assertSame(0, $reconcile['difference']);
    }

    public function test_label_dan_filter_historis_access_tersedia(): void
    {
        $this->assertSame('Historis Access', PartStockHistoryController::SOURCES['access_historical'] ?? null);

        $part = Part::create(['name' => 'Part Uji', 'stock' => 0]);
        PartStockMovement::create([
            'part_id' => $part->id,
            'type' => 'out',
            'qty' => 3,
            'source' => 'access_historical',
            'notes' => 'Mutasi historis impor Access (buku besar)',
        ]);

        $this->assertSame(1, PartStockMovement::where('source', 'access_historical')->count());
    }
}
