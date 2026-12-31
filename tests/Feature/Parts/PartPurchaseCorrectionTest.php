<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Models\PaymentRecord;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Retur pembelian berizin khusus, koreksi detail khusus super admin.
 */
class PartPurchaseCorrectionTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;
    private User $cashier;
    private Part $part;
    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['part-purchases-access', 'part-purchases-update', 'part-purchases-return'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);

        $this->superAdmin = User::factory()->create();
        $this->superAdmin->assignRole('super-admin');
        $this->superAdmin->givePermissionTo(Permission::pluck('name')->all());

        $this->cashier = User::factory()->create();
        $this->cashier->givePermissionTo(['part-purchases-access', 'part-purchases-update']);

        $this->part = Part::create([
            'part_number' => 'DUMMY-RETUR-001',
            'name' => 'Kampas Retur Dummy',
            'buy_price' => 10000,
            'sell_price' => 15000,
            'stock' => 0,
            'status' => 'active',
        ]);
        $this->supplier = Supplier::create(['name' => 'Supplier Retur Dummy']);
    }

    private function makeReceivedPurchase(array $options = []): PartPurchase
    {
        $quantity = $options['quantity'] ?? 10;
        $unitPrice = $options['unit_price'] ?? 10000;
        $discountType = $options['discount_type'] ?? 'none';
        $discountValue = $options['discount_value'] ?? 0;
        $taxType = $options['tax_type'] ?? 'none';
        $taxValue = $options['tax_value'] ?? 0;
        $used = $options['used'] ?? 0;

        $purchase = PartPurchase::create([
            'purchase_number' => $options['number'] ?? 'PUR-RETUR-1',
            'supplier_id' => $this->supplier->id,
            'purchase_date' => '2026-12-14',
            'actual_delivery_date' => '2026-12-14',
            'status' => 'received',
            'discount_type' => $discountType,
            'discount_value' => $discountValue,
            'tax_type' => $taxType,
            'tax_value' => $taxValue,
            'payment_method' => 'mixed',
            'transfer_destination' => 'transfer',
            'paid_amount' => 0,
            'remaining_amount' => 0,
            'payment_status' => 'unpaid',
        ]);
        $detail = PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $this->part->id,
            'quantity' => $quantity,
            'unit_price' => $unitPrice,
            'subtotal' => $quantity * $unitPrice,
            'final_amount' => $quantity * $unitPrice,
            'margin_type' => 'percent',
            'margin_value' => 50,
            'selling_price' => 15000,
        ]);
        $detail->calculateAllPrices()->save();
        $purchase->recalculateTotals()->save();

        $paid = $options['paid'] ?? 0;
        if ($paid > 0) {
            PaymentRecord::create([
                'payable_type' => PartPurchase::class,
                'payable_id' => $purchase->id,
                'direction' => PaymentRecord::DIRECTION_OUT,
                'method' => 'mixed',
                'non_cash_method' => 'transfer',
                'applied_amount' => $paid,
                'cash_received' => 0,
                'change_amount' => 0,
                'non_cash_amount' => $paid,
                'manual_rounding_amount' => 0,
                'created_by' => $this->superAdmin->id,
                'paid_at' => now(),
                'meta' => [],
            ]);
            $purchase->paid_amount = $paid;
            $purchase->applyPaymentSettlementStatus();
            $purchase->save();
        }

        $this->part->update(['stock' => $quantity - $used]);
        PartStockMovement::create([
            'part_id' => $this->part->id,
            'part_purchase_detail_id' => $detail->id,
            'type' => 'purchase',
            'qty' => $quantity,
            'before_stock' => 0,
            'after_stock' => $quantity,
            'unit_price' => $detail->getUnitCostPrice(),
            'supplier_id' => $this->supplier->id,
            'reference_type' => PartPurchase::class,
            'reference_id' => $purchase->id,
            'notes' => 'Penerimaan dummy',
            'created_by' => $this->superAdmin->id,
        ]);
        if ($used > 0) {
            PartStockMovement::create([
                'part_id' => $this->part->id,
                'part_purchase_detail_id' => $detail->id,
                'type' => 'out',
                'qty' => $used,
                'before_stock' => $quantity,
                'after_stock' => $quantity - $used,
                'unit_price' => 15000,
                'notes' => 'Penjualan dummy',
                'created_by' => $this->superAdmin->id,
            ]);
        }

        return $purchase->fresh(['details']);
    }

    #[Test]
    public function bukan_super_admin_ditolak_server_dan_aksi_tidak_tampil(): void
    {
        $purchase = $this->makeReceivedPurchase();
        $detail = $purchase->details->first();

        $this->actingAs($this->cashier)
            ->get(route('part-purchases.show', $purchase->id))
            ->assertSuccessful()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canCorrectPurchase', false)
                ->where('canReturnPurchase', false)
                ->etc());

        $this->actingAs($this->cashier)
            ->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), [
                'quantity' => 1,
                'reason' => 'Barang rusak',
                'idempotency_key' => 'retur-kasir-1',
            ])
            ->assertForbidden();

        $this->actingAs($this->superAdmin)
            ->get(route('part-purchases.show', $purchase->id))
            ->assertSuccessful()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canCorrectPurchase', true)
                ->etc());

        $this->assertSame(10, (int) $this->part->fresh()->stock);
        $this->assertSame(10, (int) $detail->fresh()->quantity);
    }

    #[Test]
    public function retur_sebagian_mengurangi_stok_batch_total_dan_utang_persis(): void
    {
        $purchase = $this->makeReceivedPurchase([
            'discount_type' => 'percent',
            'discount_value' => 10,
            'tax_type' => 'percent',
            'tax_value' => 10,
            'paid' => 50000,
        ]);
        $detail = $purchase->details->first();
        $this->assertSame(99000, (int) $purchase->grand_total);
        $this->assertSame(49000, (int) $purchase->remaining_amount);

        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), [
                'quantity' => 2,
                'reason' => 'Dua unit rusak saat diterima',
                'idempotency_key' => 'retur-sebagian-1',
            ])
            ->assertSuccessful();

        $purchase->refresh();
        $detail->refresh();
        $this->assertSame(8, (int) $this->part->fresh()->stock);
        $this->assertSame(8, (int) $detail->quantity);
        $this->assertSame(8, $detail->getRemainingQuantity());
        $this->assertSame(80000, (int) $purchase->total_amount);
        $this->assertSame(8000, (int) $purchase->discount_amount);
        $this->assertSame(7200, (int) $purchase->tax_amount);
        $this->assertSame(79200, (int) $purchase->grand_total);
        $this->assertSame(50000, (int) $purchase->paid_amount);
        $this->assertSame(29200, (int) $purchase->remaining_amount);
        $this->assertDatabaseHas('part_stock_movements', [
            'part_purchase_detail_id' => $detail->id,
            'type' => 'purchase_return',
            'qty' => 2,
            'before_stock' => 10,
            'after_stock' => 8,
        ]);
        $this->assertDatabaseHas('part_purchase_corrections', [
            'part_purchase_id' => $purchase->id,
            'part_purchase_detail_id' => $detail->id,
            'action' => 'return',
            'quantity_before' => 10,
            'quantity_after' => 8,
            'grand_total_before' => 99000,
            'grand_total_after' => 79200,
            'refund_amount' => 0,
            'reason' => 'Dua unit rusak saat diterima',
            'created_by' => $this->superAdmin->id,
        ]);
    }

    #[Test]
    public function retur_melebihi_sisa_batch_dan_barang_terpakai_ditolak(): void
    {
        $purchase = $this->makeReceivedPurchase(['used' => 7]);
        $detail = $purchase->details->first();

        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), [
                'quantity' => 4,
                'reason' => 'Retur terlalu banyak',
                'idempotency_key' => 'retur-terpakai-1',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quantity');

        $this->assertSame(3, (int) $this->part->fresh()->stock);
        $this->assertSame(10, (int) $detail->fresh()->quantity);
        $this->assertDatabaseCount('part_purchase_corrections', 0);
    }

    #[Test]
    public function koreksi_jumlah_dan_harga_tercatat_riwayat_sebelum_sesudah(): void
    {
        $purchase = $this->makeReceivedPurchase();
        $detail = $purchase->details->first();

        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.correct', [$purchase->id, $detail->id]), [
                'quantity' => 8,
                'unit_price' => 12000,
                'reason' => 'Faktur supplier terkoreksi',
                'idempotency_key' => 'koreksi-harga-1',
            ])
            ->assertSuccessful();

        $purchase->refresh();
        $detail->refresh();
        $this->assertSame(8, (int) $this->part->fresh()->stock);
        $this->assertSame(8, (int) $detail->quantity);
        $this->assertSame(12000, (int) $detail->unit_price);
        $this->assertSame(96000, (int) $purchase->grand_total);
        $this->assertSame(96000, (int) $purchase->remaining_amount);
        $this->assertDatabaseHas('part_purchase_corrections', [
            'part_purchase_id' => $purchase->id,
            'action' => 'correction',
            'quantity_before' => 10,
            'quantity_after' => 8,
            'unit_price_before' => 10000,
            'unit_price_after' => 12000,
            'grand_total_before' => 100000,
            'grand_total_after' => 96000,
            'reason' => 'Faktur supplier terkoreksi',
        ]);
        $this->assertDatabaseHas('part_stock_movements', [
            'part_purchase_detail_id' => $detail->id,
            'type' => 'purchase_correction_out',
            'qty' => 2,
        ]);
    }

    #[Test]
    public function koreksi_jumlah_di_bawah_yang_sudah_terpakai_ditolak(): void
    {
        $purchase = $this->makeReceivedPurchase(['used' => 7]);
        $detail = $purchase->details->first();

        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.correct', [$purchase->id, $detail->id]), [
                'quantity' => 6,
                'unit_price' => 10000,
                'reason' => 'Salah catat jumlah',
                'idempotency_key' => 'koreksi-terpakai-1',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quantity');

        $this->assertSame(3, (int) $this->part->fresh()->stock);
        $this->assertSame(10, (int) $detail->fresh()->quantity);
    }

    #[Test]
    public function kelebihan_bayar_dibalik_eksplisit_dan_kirim_dobel_tidak_dobel_retur(): void
    {
        $purchase = $this->makeReceivedPurchase([
            'discount_type' => 'percent',
            'discount_value' => 10,
            'tax_type' => 'percent',
            'tax_value' => 10,
            'paid' => 99000,
        ]);
        $detail = $purchase->details->first();
        $payload = [
            'quantity' => 2,
            'reason' => 'Retur sesudah lunas',
            'idempotency_key' => 'retur-lunas-1',
        ];

        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), $payload)
            ->assertSuccessful();
        $this->actingAs($this->superAdmin)
            ->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), $payload)
            ->assertSuccessful();

        $purchase->refresh();
        $this->assertSame(8, (int) $this->part->fresh()->stock);
        $this->assertSame(79200, (int) $purchase->grand_total);
        $this->assertSame(79200, (int) $purchase->paid_amount);
        $this->assertSame(0, (int) $purchase->remaining_amount);
        $this->assertSame('paid', $purchase->payment_status);
        $this->assertDatabaseCount('part_purchase_corrections', 1);
        $this->assertDatabaseHas('part_purchase_corrections', [
            'part_purchase_id' => $purchase->id,
            'paid_before' => 99000,
            'paid_after' => 79200,
            'refund_amount' => 19800,
        ]);
        $this->assertSame(-19800, (int) PaymentRecord::query()
            ->where('payable_type', PartPurchase::class)
            ->where('payable_id', $purchase->id)
            ->where('applied_amount', '<', 0)
            ->sum('applied_amount'));
        $this->assertSame(1, PartStockMovement::where('part_purchase_detail_id', $detail->id)
            ->where('type', 'purchase_return')->count());
    }
}
