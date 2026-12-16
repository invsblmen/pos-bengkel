<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Models\User;
use App\Services\FIFOCostingService;
use App\Services\Import\WorkshopImportManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class PartStockMutationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['parts-create', 'parts-update', 'parts-stock-in', 'parts-stock-out', 'parts-stock-access', 'parts-stock-adjust'] as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }
    }

    private function user(): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo(['parts-create', 'parts-update', 'parts-stock-in', 'parts-stock-out', 'parts-stock-access', 'parts-stock-adjust']);
        return $user;
    }

    private function batch(Part $part, int $qty, int $unitPrice): PartPurchaseDetail
    {
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-TEST-' . uniqid(),
            'purchase_date' => now()->toDateString(),
            'status' => 'received',
            'total_amount' => $qty * $unitPrice,
            'grand_total' => $qty * $unitPrice,
            'paid_amount' => $qty * $unitPrice,
            'remaining_amount' => 0,
            'payment_status' => 'paid',
        ]);
        $detail = PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $part->id,
            'quantity' => $qty,
            'unit_price' => $unitPrice,
            'subtotal' => $qty * $unitPrice,
            'final_amount' => $qty * $unitPrice,
            'selling_price' => $part->sell_price,
        ]);
        PartStockMovement::create([
            'part_id' => $part->id,
            'part_purchase_detail_id' => $detail->id,
            'type' => 'purchase',
            'qty' => $qty,
            'before_stock' => 0,
            'after_stock' => $qty,
            'unit_price' => $unitPrice,
            'reference_type' => PartPurchase::class,
            'reference_id' => $purchase->id,
        ]);
        return $detail;
    }

    public function test_edit_master_stock_up_writes_adjustment_movement_and_batch(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Kampas', 'stock' => 5, 'buy_price' => 10000, 'sell_price' => 15000]);

        $this->actingAs($user)->patch(route('parts.update', $part->id), [
            'name' => 'Kampas',
            'stock' => 8,
            'expected_stock' => 5,
            'stock_adjustment_notes' => 'Opname menemukan 3 pcs di rak B',
        ])->assertSessionHasNoErrors();

        $this->assertSame(8, $part->fresh()->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->sole();
        $this->assertSame('adjustment_in', $movement->type);
        $this->assertSame(3, $movement->qty);
        $this->assertSame(5, $movement->before_stock);
        $this->assertSame(8, $movement->after_stock);
        $this->assertSame($user->id, $movement->created_by);
        $this->assertNotNull($movement->part_purchase_detail_id);
        $this->assertSame(3, $movement->purchaseDetail->getRemainingQuantity());
        $this->assertSame(10000, $movement->purchaseDetail->getUnitCostPrice());
    }

    public function test_edit_master_stock_down_consumes_fifo_batch(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Rantai', 'stock' => 10, 'buy_price' => 50000, 'sell_price' => 70000]);
        $detail = $this->batch($part, 10, 50000);

        $this->actingAs($user)->patch(route('parts.update', $part->id), [
            'name' => 'Rantai',
            'stock' => 6,
            'expected_stock' => 10,
            'stock_adjustment_notes' => '4 pcs rusak',
        ])->assertSessionHasNoErrors();

        $this->assertSame(6, $part->fresh()->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->where('type', 'adjustment_out')->sole();
        $this->assertSame($detail->id, $movement->part_purchase_detail_id);
        $this->assertSame(4, $movement->qty);
        $this->assertSame(10, $movement->before_stock);
        $this->assertSame(6, $movement->after_stock);
        $this->assertSame(6, $detail->fresh()->getRemainingQuantity());
    }

    public function test_stale_edit_form_is_rejected_and_unchanged_stock_does_not_overwrite(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Busi', 'stock' => 7]);

        // Form dibuka saat stok 10, kasir menjual 3, lalu form basi mengubah ke 8.
        $this->actingAs($user)->patch(route('parts.update', $part->id), [
            'name' => 'Busi',
            'stock' => 8,
            'expected_stock' => 10,
            'stock_adjustment_notes' => 'Opname',
        ])->assertSessionHasErrors('stock');
        $this->assertSame(7, $part->fresh()->stock);
        $this->assertSame(0, PartStockMovement::where('part_id', $part->id)->count());

        // Form basi yang tidak mengubah stok tidak menghidupkan stok terjual.
        $this->actingAs($user)->patch(route('parts.update', $part->id), [
            'name' => 'Busi NGK',
            'stock' => 10,
            'expected_stock' => 10,
        ])->assertSessionHasNoErrors();
        $this->assertSame(7, $part->fresh()->stock);
        $this->assertSame('Busi NGK', $part->fresh()->name);
    }

    public function test_edit_stock_change_requires_notes(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Filter', 'stock' => 5]);

        $this->actingAs($user)->patch(route('parts.update', $part->id), [
            'name' => 'Filter',
            'stock' => 9,
            'expected_stock' => 5,
        ])->assertSessionHasErrors('stock_adjustment_notes');
        $this->assertSame(5, $part->fresh()->stock);
    }

    public function test_new_part_initial_stock_writes_movement_and_batch(): void
    {
        $user = $this->user();

        $this->actingAs($user)->post(route('parts.store'), [
            'name' => 'Oli Mesin',
            'buy_price' => 40000,
            'sell_price' => 55000,
            'stock' => 12,
        ])->assertSessionHasNoErrors();

        $part = Part::where('name', 'Oli Mesin')->sole();
        $this->assertSame(12, $part->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->sole();
        $this->assertSame('adjustment_in', $movement->type);
        $this->assertSame(0, $movement->before_stock);
        $this->assertSame(12, $movement->after_stock);
        $this->assertSame($user->id, $movement->created_by);
        $this->assertSame(12, $movement->purchaseDetail->getRemainingQuantity());
    }

    public function test_manual_stock_in_creates_batch_with_honest_cost(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Ban', 'stock' => 0, 'sell_price' => 200000]);

        $this->actingAs($user)->post(route('parts.stock.in.store'), [
            'part_id' => $part->id,
            'qty' => 4,
            'unit_price' => 150000,
            'reason_code' => 'titipan', 'notes' => 'Titipan sales luar',
        ])->assertSessionHasNoErrors();

        $this->assertSame(4, $part->fresh()->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->sole();
        $this->assertNotNull($movement->part_purchase_detail_id);
        // Sisa batch persis 4, tidak dobel terhitung sebagai retur.
        $this->assertSame(4, $movement->purchaseDetail->getRemainingQuantity());
        $allocation = FIFOCostingService::allocateStock($part->id, 4);
        $this->assertTrue($allocation['success']);
        $this->assertSame(150000, $allocation['allocations'][0]['cost_price']);
    }

    public function test_manual_stock_in_requires_price_and_notes(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Ban', 'stock' => 0]);

        $this->actingAs($user)->post(route('parts.stock.in.store'), [
            'part_id' => $part->id,
            'qty' => 4,
        ])->assertSessionHasErrors(['unit_price', 'notes']);
        $this->assertSame(0, $part->fresh()->stock);
    }

    public function test_manual_stock_out_allocates_fifo_and_requires_notes(): void
    {
        $user = $this->user();
        $part = Part::create(['name' => 'Aki', 'stock' => 10, 'sell_price' => 300000]);
        $detail = $this->batch($part, 10, 250000);

        $this->actingAs($user)->post(route('parts.stock.out.store'), [
            'part_id' => $part->id,
            'qty' => 3,
        ])->assertSessionHasErrors('notes');
        $this->assertSame(10, $part->fresh()->stock);

        $this->actingAs($user)->post(route('parts.stock.out.store'), [
            'part_id' => $part->id,
            'qty' => 3,
            'reason_code' => 'pemakaian_internal', 'notes' => 'Dipakai motor operasional',
        ])->assertSessionHasNoErrors();

        $this->assertSame(7, $part->fresh()->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->where('type', 'out')->sole();
        $this->assertSame($detail->id, $movement->part_purchase_detail_id);
        $this->assertSame(7, $detail->fresh()->getRemainingQuantity());
    }

    public function test_import_rejects_negative_stock_and_records_movements(): void
    {
        $manager = new WorkshopImportManager();
        $path = tempnam(sys_get_temp_dir(), 'part_import_');
        file_put_contents($path, "name,part_number,buy_price,sell_price,stock\nPart Negatif,PN-1,1000,2000,-3\nPart Baru,PN-2,10000,15000,6\n");
        $file = new UploadedFile($path, 'parts.csv', 'text/csv', null, true);

        try {
            $result = $manager->import('parts', $file, false);
        } finally {
            @unlink($path);
        }

        $this->assertSame(1, $result['failed_rows']);
        $this->assertStringContainsString('negatif', $result['failures'][0]['message']);
        $this->assertNull(Part::where('part_number', 'PN-1')->first());

        $part = Part::where('part_number', 'PN-2')->sole();
        $this->assertSame(6, $part->stock);
        $movement = PartStockMovement::where('part_id', $part->id)->sole();
        $this->assertSame('adjustment_in', $movement->type);
        $this->assertSame(6, $movement->purchaseDetail->getRemainingQuantity());

        // Impor ulang mengubah stok lewat mutasi penyesuaian, bukan timpa diam-diam.
        $path = tempnam(sys_get_temp_dir(), 'part_import_');
        file_put_contents($path, "name,part_number,buy_price,sell_price,stock\nPart Baru,PN-2,10000,15000,2\n");
        $file = new UploadedFile($path, 'parts.csv', 'text/csv', null, true);
        try {
            $manager->import('parts', $file, false);
        } finally {
            @unlink($path);
        }

        $this->assertSame(2, $part->fresh()->stock);
        $out = PartStockMovement::where('part_id', $part->id)->where('type', 'adjustment_out')->sole();
        $this->assertSame(4, $out->qty);
        $this->assertSame(6, $out->before_stock);
        $this->assertSame(2, $out->after_stock);
    }
}
