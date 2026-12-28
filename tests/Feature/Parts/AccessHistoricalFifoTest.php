<?php

namespace Tests\Feature\Parts;

use App\Http\Controllers\Apps\PartStockHistoryController;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartStockMovement;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Services\FIFOCostingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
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

    public function test_riwayat_historis_berlabel_asal_dan_bisa_difilter(): void
    {
        Permission::firstOrCreate(['name' => 'part-stock-history-access', 'guard_name' => 'web']);
        $user = User::factory()->create();
        $user->givePermissionTo('part-stock-history-access');
        $part = Part::create(['name' => 'Part Dummy Historis', 'stock' => 0]);
        $sale = PartSale::create(['sale_number' => 'SAL-DUMMY-HIST', 'sale_date' => '2020-01-02', 'status' => 'completed']);
        $order = ServiceOrder::create(['order_number' => 'SO-DUMMY-HIST', 'status' => 'completed']);
        $rows = [
            ['type' => 'purchase', 'qty' => 10, 'source' => 'access_historical', 'notes' => 'hist-beli'],
            // Alias source dari penulisan historis tidak boleh jatuh ke Transaksi.
            ['type' => 'out', 'qty' => 2, 'source' => 'historis', 'reference_type' => PartSale::class, 'reference_id' => $sale->id, 'notes' => 'hist-jual'],
            ['type' => 'service_order', 'qty' => 1, 'source' => 'access_historical', 'reference_type' => ServiceOrder::class, 'reference_id' => $order->id, 'notes' => 'hist-servis'],
        ];
        foreach ($rows as $row) {
            PartStockMovement::create(array_merge($row, [
                'part_id' => $part->id, 'before_stock' => null, 'after_stock' => null,
            ]));
        }

        $props = fn (array $query = []) => $this->actingAs($user)
            ->get(route('part-stock-history.index', $query))->assertOk()
            ->viewData('page')['props'];
        $notes = fn (array $query) => collect($props($query)['movements']['data'])->pluck('notes')->all();

        $all = collect($props()['movements']['data'])->keyBy('notes');
        $this->assertSame('Historis Access · Pembelian Diterima', $all['hist-beli']['source_label']);
        $this->assertSame('Historis Access · Penjualan / Reservasi', $all['hist-jual']['source_label']);
        $this->assertSame('Historis Access · Dipakai Order Service', $all['hist-servis']['source_label']);
        foreach ($all as $row) {
            $this->assertSame('access_historical', $row['source']);
            $this->assertNull($row['before_stock']);
            $this->assertNull($row['after_stock']);
            $this->assertFalse($row['can_reverse']);
        }

        $this->assertEqualsCanonicalizing(['hist-beli', 'hist-jual', 'hist-servis'], $notes(['source' => 'access_historical']));
        $this->assertSame(['hist-beli'], $notes(['source' => 'purchase']));
        $this->assertSame(['hist-jual'], $notes(['source' => 'sale']));
        $this->assertSame(['hist-servis'], $notes(['source' => 'service_order']));
        $this->assertSame([], $notes(['source' => 'transaction']));
    }
}
