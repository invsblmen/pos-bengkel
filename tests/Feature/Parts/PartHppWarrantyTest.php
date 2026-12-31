<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartStockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Models\WarrantyRegistration;
use App\Services\FIFOCostingService;
use App\Services\PartSaleWaitingStockService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * HPP FIFO tertimbang dan garansi yang aktif saat serah terima.
 */
class PartHppWarrantyTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private int $customerId;
    private Part $part;
    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'part-sales-access', 'part-sales-create', 'part-sales-edit',
            'reports-access', 'suppliers-delete',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::pluck('name')->all());
        $this->actingAs($this->user);

        $now = '2026-12-14 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '+6281234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->part = Part::create([
            'part_number' => 'DUMMY-HPP-001', 'name' => 'Kampas HPP Dummy',
            'buy_price' => 10000, 'sell_price' => 50000, 'stock' => 0,
            'status' => 'active', 'has_warranty' => true, 'warranty_duration_days' => 30,
        ]);
        $this->supplier = Supplier::create(['name' => 'Supplier Dummy']);
    }

    private function makeBatch(
        int $quantity,
        int $unitCost,
        string $number,
        ?Supplier $supplier = null,
        ?string $actualDeliveryDate = null,
        array $header = []
    ): PartPurchaseDetail {
        $purchase = PartPurchase::create(array_merge([
            'purchase_number' => $number,
            'supplier_id' => ($supplier ?? $this->supplier)->id,
            'purchase_date' => '2026-12-01',
            'actual_delivery_date' => $actualDeliveryDate,
            'status' => 'received',
            'total_amount' => $quantity * $unitCost,
            'grand_total' => $quantity * $unitCost,
            'paid_amount' => $quantity * $unitCost,
            'remaining_amount' => 0,
            'payment_status' => 'paid',
        ], $header));

        return PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $this->part->id,
            'quantity' => $quantity,
            'unit_price' => $unitCost,
            'subtotal' => $quantity * $unitCost,
            'final_amount' => $quantity * $unitCost,
            'selling_price' => 50000,
        ]);
    }

    private function makeSale(string $status, int $quantity, string $number, array $detail = []): PartSale
    {
        $sale = PartSale::create([
            'sale_number' => $number,
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => $status,
            'subtotal' => $quantity * 50000,
            'grand_total' => $quantity * 50000,
            'paid_amount' => 0,
            'remaining_amount' => $quantity * 50000,
            'payment_status' => 'unpaid',
            'created_by' => $this->user->id,
        ]);
        PartSaleDetail::create(array_merge([
            'part_sale_id' => $sale->id,
            'part_id' => $this->part->id,
            'quantity' => $quantity,
            'reserved_quantity' => 0,
            'unit_price' => 50000,
            'subtotal' => $quantity * 50000,
            'final_amount' => $quantity * 50000,
            'selling_price' => 50000,
        ], $detail));

        return $sale->fresh('details');
    }

    #[Test]
    public function reservasi_bertahap_menghasilkan_cost_price_rata_rata_tertimbang(): void
    {
        $batchLama = $this->makeBatch(2, 10000, 'PUR-HPP-1');
        $this->makeBatch(2, 20000, 'PUR-HPP-2');
        $this->part->update(['stock' => 2]);

        $sale = $this->makeSale(PartSale::STATUS_WAITING_STOCK, 4, 'SAL-HPP-STAGED', [
            'reserved_quantity' => 2,
            'cost_price' => 10000,
            'source_purchase_detail_id' => $batchLama->id,
        ]);
        $detail = $sale->details->first();
        PartStockMovement::create([
            'part_id' => $this->part->id,
            'part_purchase_detail_id' => $batchLama->id,
            'part_sale_detail_id' => $detail->id,
            'reference_type' => PartSale::class,
            'reference_id' => $sale->id,
            'type' => 'out',
            'qty' => 2,
            'unit_price' => 50000,
            'notes' => 'Reservasi tahap pertama dummy',
        ]);

        app(PartSaleWaitingStockService::class)->fulfillSale((int) $sale->id);

        $this->assertSame(4, (int) $detail->fresh()->reserved_quantity);
        // (2 x 10.000 + 2 x 20.000) / 4, bukan tahap terakhir 20.000.
        $this->assertSame(15000, (int) $detail->fresh()->cost_price);
    }

    #[Test]
    public function diskon_dan_pajak_header_pembelian_teralokasi_proporsional_ke_batch(): void
    {
        $detail = $this->makeBatch(10, 10000, 'PUR-HPP-HEADER', header: [
            'discount_type' => 'fixed',
            'discount_value' => 10000,
            'discount_amount' => 10000,
            'tax_type' => 'percent',
            'tax_value' => 11,
            'tax_amount' => 9900,
            'grand_total' => 99900,
        ]);

        // (100.000 - 10.000 + 9.900) / 10 unit.
        $this->assertSame(9990, $detail->fresh()->getUnitCostPrice());

        $this->part->update(['stock' => 10]);
        $allocation = FIFOCostingService::allocateStock((int) $this->part->id, 1);
        $this->assertSame(9990, $allocation['allocations'][0]['cost_price']);
    }

    #[Test]
    public function fifo_mengurutkan_dari_tanggal_terima_bukan_pembuatan_detail(): void
    {
        $dibuatDuluDiterimaBelakangan = $this->makeBatch(5, 20000, 'PUR-HPP-LATE', actualDeliveryDate: '2026-12-10');
        $diterimaDulu = $this->makeBatch(5, 10000, 'PUR-HPP-EARLY', actualDeliveryDate: '2026-12-01');
        $this->part->update(['stock' => 10]);

        $allocation = FIFOCostingService::allocateStock((int) $this->part->id, 1);

        $this->assertSame($diterimaDulu->id, $allocation['allocations'][0]['purchase_detail_id']);
        $this->assertNotSame($dibuatDuluDiterimaBelakangan->id, $allocation['allocations'][0]['purchase_detail_id']);
    }

    #[Test]
    public function laba_per_supplier_multi_batch_terbagi_menurut_alokasi(): void
    {
        $supplierB = Supplier::create(['name' => 'Supplier Dummy B']);
        $batchA = $this->makeBatch(2, 10000, 'PUR-HPP-SUP-A');
        $batchB = $this->makeBatch(2, 20000, 'PUR-HPP-SUP-B', supplier: $supplierB);

        $sale = $this->makeSale(PartSale::STATUS_COMPLETED, 4, 'SAL-HPP-SUPPLIER', [
            'reserved_quantity' => 4,
            'cost_price' => 15000,
            'source_purchase_detail_id' => $batchA->id,
        ]);
        $detail = $sale->details->first();
        foreach ([[$batchA, 2], [$batchB, 2]] as [$batch, $qty]) {
            PartStockMovement::create([
                'part_id' => $this->part->id,
                'part_purchase_detail_id' => $batch->id,
                'part_sale_detail_id' => $detail->id,
                'reference_type' => PartSale::class,
                'reference_id' => $sale->id,
                'type' => 'out',
                'qty' => $qty,
                'unit_price' => 50000,
                'notes' => 'Alokasi dummy',
            ]);
        }

        // Rentang eksplisit: bawaan laporan bulan berjalan, sedangkan
        // data dummy penjualan bertanggal tetap 2026-12-14.
        $response = $this->getJson(route('reports.part-sales-profit.by-supplier', [
            'start_date' => '2026-12-01',
            'end_date' => '2026-12-31',
        ]))->assertOk();
        $rows = collect($response->json('supplier_performance'))->keyBy('supplier_name');

        // Pendapatan 200.000 terbagi rata qty; modal A 20.000, B 40.000.
        $this->assertSame(100000, $rows['Supplier Dummy']['total_revenue']);
        $this->assertSame(20000, $rows['Supplier Dummy']['total_cost']);
        $this->assertSame(80000, $rows['Supplier Dummy']['total_profit']);
        $this->assertSame(100000, $rows['Supplier Dummy B']['total_revenue']);
        $this->assertSame(40000, $rows['Supplier Dummy B']['total_cost']);
        $this->assertSame(60000, $rows['Supplier Dummy B']['total_profit']);
    }

    #[Test]
    public function garansi_hanya_aktif_sesudah_penjualan_selesai(): void
    {
        $this->travelTo('2026-12-14 10:00:00');
        $this->part->update(['stock' => 5]);
        $this->makeBatch(5, 10000, 'PUR-HPP-WARRANTY');

        $this->postJson(route('part-sales.store'), [
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-01',
            'status' => 'draft',
            'items' => [[
                'part_id' => $this->part->id,
                'quantity' => 1,
                'unit_price' => 50000,
                'warranty_period_days' => 30,
            ]],
        ])->assertSuccessful();

        $sale = PartSale::where('status', 'draft')->firstOrFail();
        $this->assertSame(0, WarrantyRegistration::count());

        $this->postJson(route('part-sales.update-status', $sale->id), ['status' => 'confirmed'])
            ->assertSuccessful();
        $this->assertSame(0, WarrantyRegistration::count());

        $this->postJson(route('part-sales.update-status', $sale->id), ['status' => 'completed'])
            ->assertSuccessful();

        $registration = WarrantyRegistration::firstOrFail();
        $this->assertSame('active', $registration->status);
        $this->assertSame('2026-12-14', $registration->warranty_start_date->toDateString());
        $this->assertSame('2027-01-13', $registration->warranty_end_date->toDateString());
        $detail = $sale->details()->first();
        $this->assertSame('2026-12-14', $detail->warranty_start_date->toDateString());
    }

    #[Test]
    public function klaim_garansi_berpermission_bisa_dan_tanpa_permission_ditolak(): void
    {
        Permission::where('name', 'part-sales-warranty-claim')->delete();
        $this->seed(PermissionSeeder::class);
        $this->assertDatabaseHas('permissions', ['name' => 'part-sales-warranty-claim', 'guard_name' => 'web']);

        $sale = $this->makeSale(PartSale::STATUS_COMPLETED, 1, 'SAL-HPP-CLAIM', [
            'reserved_quantity' => 1,
            'cost_price' => 10000,
            'warranty_period_days' => 30,
            'warranty_start_date' => '2026-12-14',
            'warranty_end_date' => '2027-01-13',
        ]);
        $detail = $sale->details->first();
        $url = route('part-sales.details.claim-warranty', [$sale->id, $detail->id]);

        $tanpaIzin = User::factory()->create();
        $this->actingAs($tanpaIzin)->postJson($url, [])->assertForbidden();
        $this->assertNull($detail->fresh()->warranty_claimed_at);

        $this->user->givePermissionTo('part-sales-warranty-claim');
        $this->part->update(['stock' => 1]);
        $this->actingAs($this->user)->postJson($url, ['warranty_claim_notes' => 'Klaim dummy'])
            ->assertSuccessful();
        $this->assertNotNull($detail->fresh()->warranty_claimed_at);
    }

    #[Test]
    public function hapus_supplier_berutang_atau_berriwayat_ditolak(): void
    {
        $this->makeBatch(2, 10000, 'PUR-HPP-SUPPLIER-DEBT', header: [
            'paid_amount' => 0,
            'remaining_amount' => 20000,
            'payment_status' => 'unpaid',
        ]);

        $this->deleteJson(route('suppliers.destroy', $this->supplier->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('supplier');
        $this->assertDatabaseHas('suppliers', ['id' => $this->supplier->id]);

        $bersih = Supplier::create(['name' => 'Supplier Bersih Dummy']);
        $this->deleteJson(route('suppliers.destroy', $bersih->id))->assertSuccessful();
        $this->assertDatabaseMissing('suppliers', ['id' => $bersih->id]);
    }
}
