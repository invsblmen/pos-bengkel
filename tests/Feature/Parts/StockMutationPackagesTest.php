<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartStockMovement;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use App\Services\FIFOCostingService;
use App\Services\PartStockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class StockMutationPackagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['parts-stock-in', 'parts-stock-out', 'parts-stock-access', 'part-stock-history-access', 'part-stock-history-export', 'parts-stock-adjust', 'parts-stock-opname', 'parts-stock-opname-approve', 'reports-access', 'parts-access'] as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }
    }

    private function user(array $permissions): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);
        return $user;
    }

    private function movement(Part $part, array $attrs): PartStockMovement
    {
        return PartStockMovement::create(array_merge([
            'part_id' => $part->id, 'type' => 'out', 'qty' => 1,
            'before_stock' => 10, 'after_stock' => 9, 'notes' => 'uji',
        ], $attrs));
    }

    // Paket 1: riwayat lengkap semua sumber, payload ramping, modal manajerial.
    public function test_history_shows_all_sources_and_hides_cost_from_cashier(): void
    {
        $part = Part::create(['name' => 'Busi', 'stock' => 9, 'buy_price' => 99999, 'rack_location' => 'A1']);
        $order = ServiceOrder::create(['order_number' => 'SO-1', 'status' => 'completed']);
        $this->movement($part, ['reference_type' => ServiceOrder::class, 'reference_id' => $order->id, 'source' => 'service_order', 'cost_price' => 12345]);
        $this->movement($part, ['reference_type' => Part::class, 'reference_id' => $part->id, 'source' => 'manual_out', 'reason_code' => 'rusak']);
        $this->movement($part, ['type' => 'adjustment_out', 'reference_type' => Part::class, 'reference_id' => $part->id, 'source' => 'adjustment']);

        $cashier = $this->user(['part-stock-history-access']);
        DB::enableQueryLog();
        $response = $this->actingAs($cashier)->get(route('part-stock-history.index'));
        $summarySql = collect(DB::getQueryLog())->pluck('query')
            ->first(fn ($sql) => str_contains($sql, 'as qty_in'));
        // Regresi MariaDB 1140: agregat ringkasan tidak boleh membawa ORDER BY daftar.
        $this->assertNotNull($summarySql);
        $this->assertStringNotContainsStringIgnoringCase('order by', $summarySql);
        DB::disableQueryLog();
        $response->assertOk();
        $props = $response->viewData('page')['props'];
        $this->assertSame(3, $props['summary']['total']);
        $this->assertSame(3, $props['summary']['qty_out']);
        foreach ($props['movements']['data'] as $row) {
            $this->assertArrayNotHasKey('cost_price', $row);
            $this->assertArrayNotHasKey('buy_price', $row['part']);
        }
        $labels = collect($props['movements']['data'])->pluck('source_label')->all();
        $this->assertContains('Dipakai Order Service', $labels);
        $this->assertContains('Stok Keluar Manual', $labels);

        $manager = $this->user(['part-stock-history-access', 'reports-access']);
        $props = $this->actingAs($manager)->get(route('part-stock-history.index'))->viewData('page')['props'];
        $this->assertSame(12345, collect($props['movements']['data'])->firstWhere('source', 'service_order')['cost_price']);

        // Ekspor satu query dengan layar + sanitasi formula.
        $exporter = $this->user(['part-stock-history-export']);
        $csv = $this->actingAs($exporter)->get(route('part-stock-history.export'))->streamedContent();
        $this->assertStringContainsString('Dipakai Order Service', $csv);
        $this->assertStringContainsString('SO-1', $csv);
        $this->assertStringNotContainsString('Modal per Satuan', $csv);
    }

    // Paket 2: sisa batch sesudah retur/koreksi tidak dobel, rekonsiliasi.
    public function test_fifo_remaining_after_purchase_return_and_correction(): void
    {
        $part = Part::create(['name' => 'Oli', 'stock' => 15, 'sell_price' => 50000]);
        $purchase = PartPurchase::create(['purchase_number' => 'PUR-1', 'purchase_date' => now()->toDateString(), 'status' => 'received', 'total_amount' => 100000, 'grand_total' => 100000, 'paid_amount' => 100000, 'remaining_amount' => 0, 'payment_status' => 'paid']);
        // Sesudah retur 5 dari 10: quantity batch sudah 5, received_quantity lama 10.
        $detail = PartPurchaseDetail::create(['part_purchase_id' => $purchase->id, 'part_id' => $part->id, 'quantity' => 5, 'received_quantity' => 10, 'unit_price' => 10000, 'subtotal' => 50000, 'final_amount' => 50000, 'selling_price' => 50000]);
        $this->movement($part, ['type' => 'purchase_return', 'qty' => 5, 'before_stock' => 20, 'after_stock' => 15, 'part_purchase_detail_id' => $detail->id, 'reference_type' => PartPurchase::class, 'reference_id' => $purchase->id]);
        $this->assertSame(5, $detail->getRemainingQuantity());

        $pricing = FIFOCostingService::consumeStock($part, 5, Part::class, $part->id, 'uji', null);
        $this->assertSame(10000, $pricing['cost_price']);
        $this->assertSame(0, $detail->fresh()->getRemainingQuantity());
        $reconcile = FIFOCostingService::reconcilePart($part->fresh());
        $this->assertSame(10, $reconcile['physical']);
        $this->assertSame(10, $reconcile['without_batch']);
    }

    // Paket 3: batch resmi, idempoten, basi ditolak, modal tak diketahui, antrean.
    public function test_manual_in_official_batch_idempotent_and_unknown_cost(): void
    {
        $user = $this->user(['parts-stock-in', 'part-stock-history-access']);
        $part = Part::create(['name' => 'Filter', 'stock' => 0, 'sell_price' => 30000, 'rack_location' => 'B2']);
        $payload = ['part_id' => $part->id, 'qty' => 4, 'unit_price' => 0, 'reason_code' => 'titipan', 'notes' => 'Titipan sales', 'expected_stock' => 0, 'idempotency_key' => 'kunci-1'];
        $this->actingAs($user)->post(route('parts.stock.in.store'), $payload)->assertRedirect(route('part-stock-history.index'));
        $this->actingAs($user)->post(route('parts.stock.in.store'), $payload);
        $this->assertSame(4, $part->fresh()->stock);
        $this->assertSame(1, PartStockMovement::count());
        $this->assertSame(0, PartPurchase::count());
        $batch = PartPurchaseDetail::sole();
        $this->assertNull($batch->part_purchase_id);
        $this->assertSame('manual', $batch->batch_source);
        $this->assertFalse((bool) $batch->cost_known);
        $movement = PartStockMovement::sole();
        $this->assertFalse((bool) $movement->cost_known);
        $this->assertSame('B2', $movement->rack_location);

        // Form basi ditolak.
        $this->actingAs($user)->post(route('parts.stock.in.store'), array_merge($payload, ['idempotency_key' => 'kunci-2']))
            ->assertSessionHasErrors('expected_stock');
        $this->assertSame(4, $part->fresh()->stock);
    }

    public function test_manual_in_fulfills_oldest_waiting_queue(): void
    {
        $part = Part::create(['name' => 'Aki', 'stock' => 0, 'sell_price' => 200000]);
        $sale = PartSale::create(['sale_number' => 'SALE-1', 'status' => PartSale::STATUS_WAITING_STOCK, 'sale_date' => now()->toDateString(), 'subtotal' => 200000, 'grand_total' => 200000]);
        $detail = PartSaleDetail::create(['part_sale_id' => $sale->id, 'part_id' => $part->id, 'quantity' => 2, 'reserved_quantity' => 0, 'unit_price' => 200000, 'subtotal' => 400000, 'final_amount' => 400000]);
        app(PartStockService::class)->recordIn($part, 3, 150000, 'Barang datang', null, null, 'in', ['reason_code' => 'titipan']);
        $this->assertSame(2, (int) $detail->fresh()->reserved_quantity);
        $this->assertSame(1, $part->fresh()->stock);
    }

    public function test_inactive_supplier_and_part_rejected_for_manual_in(): void
    {
        $user = $this->user(['parts-stock-in']);
        $supplier = Supplier::create(['name' => 'Lama', 'is_active' => false]);
        $part = Part::create(['name' => 'Rantai', 'stock' => 0]);
        $this->actingAs($user)->post(route('parts.stock.in.store'), [
            'part_id' => $part->id, 'qty' => 1, 'unit_price' => 1000, 'supplier_id' => $supplier->id,
            'reason_code' => 'titipan', 'notes' => 'uji',
        ])->assertSessionHasErrors('supplier_id');
    }

    // Paket 4: pembalik terhubung sekali, asal utuh, append-only.
    public function test_reversal_linked_once_and_original_untouched(): void
    {
        $manager = $this->user(['part-stock-history-access', 'parts-stock-adjust']);
        $part = Part::create(['name' => 'Ban', 'stock' => 0, 'sell_price' => 300000]);
        $movement = app(PartStockService::class)->recordIn($part, 3, 200000, 'Masuk', $manager->id, null, 'in', ['reason_code' => 'titipan', 'fulfill_queue' => false]);
        $this->actingAs($manager)->post(route('part-stock-history.reverse', $movement), ['reason' => 'Salah jumlah'])
            ->assertRedirect();
        $this->assertSame(0, $part->fresh()->stock);
        $reversal = PartStockMovement::where('reversal_of_id', $movement->id)->sole();
        $this->assertSame('reversal', $reversal->source);
        $this->assertSame(3, $movement->fresh()->qty);
        $this->actingAs($manager)->post(route('part-stock-history.reverse', $movement), ['reason' => 'Lagi'])
            ->assertSessionHasErrors('movement');
        $this->assertFalse($movement->update(['qty' => 99]));
        $this->assertFalse($movement->delete());
    }

    // Paket 5: opname per rak sampai persetujuan menjadi mutasi.
    public function test_opname_rack_count_approve_creates_adjustment_movements(): void
    {
        $counter = $this->user(['parts-stock-opname']);
        $manager = $this->user(['parts-stock-opname', 'parts-stock-opname-approve']);
        $part = Part::create(['name' => 'Kampas Rem', 'stock' => 10, 'buy_price' => 40000, 'sell_price' => 60000, 'rack_location' => 'C1']);
        app(PartStockService::class)->recordIn($part, 10, 40000, 'Stok awal', null, null, 'adjustment_in', ['source' => 'initial', 'fulfill_queue' => false]);
        // recordIn menambah; kembalikan stok sistem ke 10 untuk skenario hitung 8.
        $part->update(['stock' => 10]);

        $this->actingAs($counter)->post(route('part-stock-opname.store'), ['rack_location' => 'C1']);
        $session = \App\Models\StockOpnameSession::sole();
        $this->assertSame(1, $session->items()->count());
        $this->actingAs($counter)->post(route('part-stock-opname.count', $session), [
            'part_id' => $part->id, 'counted_stock' => 8, 'reason_code' => 'hilang', 'notes' => 'Selisih 2',
        ])->assertRedirect();
        $this->actingAs($counter)->post(route('part-stock-opname.submit', $session), ['audit_reason' => 'Selisih hitung dummy']);
        // Penghitung tanpa manajerial tidak bisa menyetujui.
        $this->actingAs($counter)->postJson(route('part-stock-opname.approve', $session), ['audit_reason' => 'Coba setujui sendiri'])->assertForbidden();
        $this->actingAs($manager)->post(route('part-stock-opname.approve', $session), ['audit_reason' => 'Selisih disetujui dummy'])->assertRedirect();
        $this->assertSame(8, $part->fresh()->stock);
        $this->assertSame('approved', $session->fresh()->status);
        $this->assertDatabaseHas('part_stock_movements', [
            'part_id' => $part->id, 'source' => 'opname', 'type' => 'adjustment_out',
            'stock_opname_session_id' => $session->id, 'reason_code' => 'hilang',
        ]);
    }

    // Paket A: opname wajib per rak, hitung bebas tanpa rak ditutup.
    public function test_opname_cannot_start_without_rack(): void
    {
        $counter = $this->user(['parts-stock-opname']);
        $this->actingAs($counter)->post(route('part-stock-opname.store'), [])
            ->assertSessionHasErrors('rack_location');
        $this->actingAs($counter)->post(route('part-stock-opname.store'), ['rack_location' => ''])
            ->assertSessionHasErrors('rack_location');
        $this->assertSame(0, \App\Models\StockOpnameSession::count());
    }

    public function test_part_info_panel_and_menu_permissions(): void
    {
        $user = $this->user(['parts-stock-out']);
        $part = Part::create(['name' => 'Gear', 'stock' => 7, 'rack_location' => 'D1', 'minimal_stock' => 2]);
        $this->actingAs($user)->getJson(route('parts.stock.part-info', ['part_id' => $part->id]))
            ->assertOk()->assertJsonPath('data.stock', 7)->assertJsonPath('data.rack_location', 'D1');
    }
}
