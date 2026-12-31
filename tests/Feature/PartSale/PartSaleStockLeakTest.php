<?php

namespace Tests\Feature\PartSale;

use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PaymentRecord;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use App\Models\WarrantyRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Bocor stok penjualan part dan modal pelunasan sesudah DP.
 */
class PartSaleStockLeakTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private int $customerId;
    private Part $part;
    private PartPurchaseDetail $batch;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'part-sales-create', 'part-sales-edit', 'part-sales-delete',
            'part-purchases-update', 'parts-delete', 'service-orders-delete',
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
            'part_number' => 'DUMMY-001', 'name' => 'Kampas Dummy',
            'buy_price' => 30000, 'sell_price' => 50000, 'stock' => 10,
            'status' => 'active', 'has_warranty' => true, 'warranty_duration_days' => 30,
        ]);
        $supplier = Supplier::create(['name' => 'Supplier Dummy']);
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-DUMMY-1', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14', 'status' => 'received',
            'grand_total' => 300000, 'paid_amount' => 300000, 'created_by' => $this->user->id,
        ]);
        $this->batch = PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $this->part->id,
            'quantity' => 10, 'unit_price' => 30000, 'subtotal' => 300000,
            'final_amount' => 300000, 'selling_price' => 50000,
        ]);

        foreach ([100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000] as $value) {
            $denomination = CashDenomination::firstOrCreate(['value' => $value], ['is_active' => true]);
            DB::table('cash_drawer_denominations')->updateOrInsert(
                ['denomination_id' => $denomination->id],
                ['quantity' => 10, 'created_at' => $now, 'updated_at' => $now]
            );
        }
    }

    private function denomId(int $value): int
    {
        return (int) CashDenomination::where('value', $value)->value('id');
    }

    private function drawerQty(int $value): int
    {
        return (int) CashDrawerDenomination::where('denomination_id', $this->denomId($value))->value('quantity');
    }

    private function breakdown(array $valueQty): array
    {
        return collect($valueQty)->map(fn ($qty, $value) => [
            'denomination_id' => $this->denomId((int) $value),
            'value' => (int) $value,
            'quantity' => $qty,
        ])->values()->all();
    }

    private function makeConfirmedSale(int $quantity = 2, int $paid = 0): PartSale
    {
        $this->postJson(route('part-sales.store'), [
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => 'confirmed',
            'payment_method' => 'cash',
            'applied_amount' => $paid,
            'paid_amount' => $paid,
            'payment_meta' => $paid > 0 ? [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => $paid,
                'non_cash_amount' => 0,
                'total_paid' => $paid,
            ] : [],
            'items' => [[
                'part_id' => $this->part->id,
                'quantity' => $quantity,
                'unit_price' => 50000,
                'warranty_period_days' => 30,
            ]],
        ])->assertSuccessful();

        return PartSale::latest('id')->firstOrFail();
    }

    #[Test]
    public function kembali_ke_draf_melepas_stok_dan_batch_lalu_edit_tidak_dobel_potong(): void
    {
        $sale = $this->makeConfirmedSale(2);
        $this->assertSame(8, (int) $this->part->fresh()->stock);
        $this->assertSame(8, $this->batch->fresh()->getRemainingQuantity());

        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'draft'])
            ->assertSuccessful();

        $this->assertSame('draft', $sale->fresh()->status);
        $this->assertSame(10, (int) $this->part->fresh()->stock);
        $this->assertSame(10, $this->batch->fresh()->getRemainingQuantity());
        $this->assertSame(0, (int) $sale->details()->first()->reserved_quantity);

        $this->putJson(route('part-sales.update', $sale), [
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => 'confirmed',
            'payment_method' => 'cash',
            'applied_amount' => 0,
            'items' => [[
                'part_id' => $this->part->id,
                'quantity' => 3,
                'unit_price' => 50000,
                'warranty_period_days' => 30,
            ]],
        ])->assertSuccessful();

        $this->assertSame(7, (int) $this->part->fresh()->stock);
        $this->assertSame(7, $this->batch->fresh()->getRemainingQuantity());
    }

    #[Test]
    public function hapus_draf_sesudah_kembali_dari_terkonfirmasi_tidak_membocorkan_stok(): void
    {
        $sale = $this->makeConfirmedSale(2);
        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'draft'])->assertSuccessful();
        $this->deleteJson(route('part-sales.destroy', $sale))->assertSuccessful();

        $this->assertSame(10, (int) $this->part->fresh()->stock);
        $this->assertSame(10, $this->batch->fresh()->getRemainingQuantity());
        $this->assertDatabaseMissing('part_sales', ['id' => $sale->id]);
    }

    #[Test]
    public function transisi_melompat_dan_batal_membersihkan_garansi(): void
    {
        $sale = $this->makeConfirmedSale(1);
        // Garansi baru aktif saat penjualan selesai/diserahkan.
        $this->assertSame(0, WarrantyRegistration::where('source_type', PartSale::class)
            ->where('source_id', $sale->id)->count());

        // Draf tidak boleh melompat langsung siap diberitahu.
        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'draft'])->assertSuccessful();
        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'ready_to_notify'])
            ->assertUnprocessable();
        $this->assertSame('draft', $sale->fresh()->status);

        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'confirmed'])->assertSuccessful();
        $this->postJson(route('part-sales.update-status', $sale), ['status' => 'cancelled', 'cancellation_reason' => 'Batal dummy'])->assertSuccessful();

        $this->assertSame(10, (int) $this->part->fresh()->stock);
        $this->assertSame(0, WarrantyRegistration::where('source_type', PartSale::class)
            ->where('source_id', $sale->id)->count());
    }

    #[Test]
    public function pelunasan_penjualan_sesudah_dp_hanya_mencatat_uang_pelunasan_dan_idempoten(): void
    {
        $sale = $this->makeConfirmedSale(2, 50000);
        $this->assertSame(11, $this->drawerQty(50000));

        $payload = [
            'payment_amount' => 50000,
            'applied_amount' => 50000,
            'payment_method' => 'cash',
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'non_cash_amount' => 0,
                'total_paid' => 50000,
            ],
            'received_denominations' => $this->breakdown([50000 => 1]),
            'idempotency_key' => 'pelunasan-penjualan-1',
        ];
        $this->postJson(route('part-sales.update-payment', $sale), $payload)->assertSuccessful();
        $this->postJson(route('part-sales.update-payment', $sale), $payload)->assertSuccessful();

        $this->assertSame(100000, (int) $sale->fresh()->paid_amount);
        $this->assertSame(12, $this->drawerQty(50000));
        $this->assertSame(2, PaymentRecord::where('payable_type', PartSale::class)
            ->where('payable_id', $sale->id)->where('applied_amount', '>', 0)->count());
    }

    #[Test]
    public function pelunasan_pembelian_sesudah_dp_hanya_mencatat_uang_pelunasan_dan_idempoten(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Pelunasan']);
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-DUMMY-2', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14', 'status' => 'received',
            'grand_total' => 100000, 'paid_amount' => 0, 'created_by' => $this->user->id,
        ]);

        $dp = [
            'payment_amount' => 50000,
            'applied_amount' => 50000,
            'payment_method' => 'cash',
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'cash_given_total' => 50000,
                'non_cash_amount' => 0,
                'total_paid' => 50000,
            ],
            'given_denominations' => $this->breakdown([50000 => 1]),
            'idempotency_key' => 'dp-pembelian-1',
        ];
        $this->postJson(route('part-purchases.update-payment', $purchase->id), $dp)->assertSuccessful();
        $this->assertSame(9, $this->drawerQty(50000));

        $settlement = $dp;
        $settlement['idempotency_key'] = 'pelunasan-pembelian-1';
        $this->postJson(route('part-purchases.update-payment', $purchase->id), $settlement)->assertSuccessful();
        $this->postJson(route('part-purchases.update-payment', $purchase->id), $settlement)->assertSuccessful();

        $this->assertSame(100000, (int) $purchase->fresh()->paid_amount);
        $this->assertSame(8, $this->drawerQty(50000));
        $this->assertSame(2, PaymentRecord::where('payable_type', PartPurchase::class)
            ->where('payable_id', $purchase->id)->where('applied_amount', '>', 0)->count());
    }

    #[Test]
    public function hapus_order_selesai_ditolak_dan_part_berriwayat_ditolak(): void
    {
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG9999XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $order = ServiceOrder::create([
            'order_number' => 'SO-DUMMY-SELESAI',
            'customer_id' => $this->customerId,
            'vehicle_id' => $vehicleId,
            'status' => 'completed',
            'odometer_km' => 15000,
            'total' => 50000,
            'grand_total' => 50000,
            'paid_amount' => 50000,
            'payment_method' => 'cash',
        ]);

        $this->deleteJson(route('service-orders.destroy', $order->id))->assertUnprocessable();
        $this->assertDatabaseHas('service_orders', ['id' => $order->id]);

        $this->makeConfirmedSale(1);
        $this->deleteJson(route('parts.destroy', $this->part->id))->assertUnprocessable();
        $this->assertNotNull(Part::find($this->part->id));
    }
}
