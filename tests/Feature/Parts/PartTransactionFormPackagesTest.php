<?php

namespace Tests\Feature\Parts;

use App\Models\CashDenomination;
use App\Models\Customer;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PartTransactionFormPackagesTest extends TestCase
{
    use RefreshDatabase;

    private function userWith(string ...$permissions): User
    {
        foreach (['part-sales-create', 'part-sales-edit', 'part-purchases-create', 'part-purchases-update'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        foreach (['cashier', 'super-admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function part(array $overrides = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Kampas Dummy', 'part_number' => 'DUMMY-'.uniqid(),
            'buy_price' => 30000, 'sell_price' => 50037,
            'stock' => 10, 'status' => 'active',
        ], $overrides));
    }

    private function salePayload(Part $part, array $overrides = []): array
    {
        return array_merge([
            'sale_date' => now()->toDateString(),
            'status' => 'completed',
            'payment_method' => 'credit',
            'applied_amount' => 50037,
            'transfer_destination' => 'qris',
            'payment_meta' => ['non_cash_amount' => 50037, 'non_cash_method' => 'qris', 'total_paid' => 50037],
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50037]],
        ], $overrides);
    }

    #[Test]
    public function permission_pendukung_mengikuti_kasir(): void
    {
        $cashier = $this->userWith('part-sales-create');
        $this->actingAs($cashier)->postJson(route('customers.storeAjax'), [
            'name' => 'Pelanggan Cepat', 'phone' => '081200001111',
        ])->assertSuccessful();
        $denom50 = CashDenomination::firstOrCreate(['value' => 50000], ['is_active' => true]);
        $denom5 = CashDenomination::firstOrCreate(['value' => 5000], ['is_active' => true]);
        $this->actingAs($cashier)->postJson(route('cash-management.change.suggest'), [
            'total_due' => 50000,
            'received' => [
                ['denomination_id' => $denom50->id, 'quantity' => 1],
                ['denomination_id' => $denom5->id, 'quantity' => 1],
            ],
        ])->assertSuccessful();
        $this->actingAs($cashier)->postJson(route('parts.store'), [
            'name' => 'Part Cepat Dummy', 'sell_price' => 10000,
        ])->assertSuccessful();

        $stranger = $this->userWith();
        $this->actingAs($stranger)->postJson(route('customers.storeAjax'), [
            'name' => 'Tidak Boleh', 'phone' => '081200002222',
        ])->assertForbidden();
        $this->actingAs($stranger)->postJson(route('parts.store'), [
            'name' => 'Tidak Boleh',
        ])->assertForbidden();
    }

    #[Test]
    public function pembeli_umum_lunas_langsung_boleh_kredit_dan_garansi_wajib_pelanggan(): void
    {
        $cashier = $this->userWith('part-sales-create');
        $part = $this->part();

        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part))
            ->assertSessionHasNoErrors();
        $sale = PartSale::sole();
        $this->assertNull($sale->customer_id);
        $this->assertSame('completed', $sale->status);
        $this->assertNotNull($sale->delivered_at);
        $this->assertSame(50037, (int) $sale->grand_total, 'non-tunai eksak tanpa pembulatan');
        $this->assertSame(9, (int) $part->fresh()->stock);

        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part, [
            'applied_amount' => 10000,
            'payment_meta' => ['non_cash_amount' => 10000, 'non_cash_method' => 'qris', 'total_paid' => 10000],
        ]))->assertSessionHasErrors('customer_id');

        $warrantyPart = $this->part(['has_warranty' => true, 'warranty_duration_days' => 30]);
        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($warrantyPart))
            ->assertSessionHasErrors('customer_id');
        $this->assertSame(1, PartSale::count());
    }

    #[Test]
    public function pembulatan_hanya_tunai(): void
    {
        $cashier = $this->userWith('part-sales-create');
        $customer = Customer::create(['name' => 'Pelanggan Tunai', 'phone' => '081200003333']);
        $part = $this->part();
        $denomination = CashDenomination::firstOrCreate(['value' => 50000], ['is_active' => true]);

        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part, [
            'customer_id' => $customer->id,
            'payment_method' => 'cash',
            'applied_amount' => 50000,
            'transfer_destination' => null,
            'payment_meta' => ['payment_method' => 'cash', 'cash_breakdown' => [['denomination_id' => $denomination->id, 'value' => 50000, 'quantity' => 1]], 'cash_received_total' => 50000, 'non_cash_amount' => 0, 'total_paid' => 50000],
        ]))->assertSessionHasNoErrors();
        $this->assertSame(50000, (int) PartSale::sole()->grand_total);
    }

    #[Test]
    public function draf_murni_menolak_dp(): void
    {
        $cashier = $this->userWith('part-sales-create');
        $customer = Customer::create(['name' => 'Pelanggan Draf', 'phone' => '081200004444']);
        $part = $this->part();

        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part, [
            'customer_id' => $customer->id,
            'status' => 'draft',
            'applied_amount' => 10000,
            'payment_meta' => ['non_cash_amount' => 10000, 'non_cash_method' => 'qris', 'total_paid' => 10000],
        ]))->assertSessionHasErrors('applied_amount');
        $this->assertSame(0, PartSale::count());
        $this->assertSame(10, (int) $part->fresh()->stock);

        $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part, [
            'customer_id' => $customer->id,
            'status' => 'draft',
            'applied_amount' => 0,
            'payment_meta' => [],
        ]))->assertSessionHasNoErrors();
        $this->assertSame(0, (int) PartSale::sole()->paid_amount);
    }

    #[Test]
    public function stok_dijumlah_antar_baris_duplikat_dan_pesan_mengarahkan_pemesanan(): void
    {
        $cashier = $this->userWith('part-sales-create');
        $customer = Customer::create(['name' => 'Pelanggan Stok', 'phone' => '081200005555']);
        $part = $this->part(['stock' => 3]);

        $response = $this->actingAs($cashier)->post(route('part-sales.store'), $this->salePayload($part, [
            'customer_id' => $customer->id,
            'items' => [
                ['part_id' => $part->id, 'quantity' => 2, 'unit_price' => 50037],
                ['part_id' => $part->id, 'quantity' => 2, 'unit_price' => 50037],
            ],
        ]));
        $response->assertSessionHasErrors('items');
        $this->assertStringContainsString('Pemesanan', session('errors')->first('items'));
        $this->assertSame(3, (int) $part->fresh()->stock);
    }

    #[Test]
    public function pembelian_harga_nol_dan_tanggal_salah_ditolak_bahasa_indonesia(): void
    {
        $buyer = $this->userWith('part-purchases-create');
        $supplier = Supplier::create(['name' => 'Supplier Dummy']);
        $part = $this->part();

        $response = $this->actingAs($buyer)->post(route('part-purchases.store'), [
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-16',
            'due_date' => '2026-12-01',
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 0, 'margin_type' => 'percent', 'margin_value' => 20]],
        ]);
        $response->assertSessionHasErrors(['due_date', 'items.0.unit_price']);
        $this->assertStringContainsString('Harga beli', session('errors')->first('items.0.unit_price'));
        $this->assertSame(0, PartPurchase::count());
    }

    #[Test]
    public function supplier_tidak_bisa_diganti_sesudah_dp_dan_edit_basi_ditolak(): void
    {
        $buyer = $this->userWith('part-purchases-create', 'part-purchases-update');
        $supplierA = Supplier::create(['name' => 'Supplier A']);
        $supplierB = Supplier::create(['name' => 'Supplier B']);
        $part = $this->part();

        $this->actingAs($buyer)->post(route('part-purchases.store'), [
            'supplier_id' => $supplierA->id,
            'purchase_date' => now()->toDateString(),
            'status' => 'ordered',
            'payment_method' => 'credit',
            'applied_amount' => 10000,
            'transfer_destination' => 'transfer',
            'payment_meta' => ['non_cash_amount' => 10000, 'non_cash_method' => 'transfer', 'total_paid' => 10000],
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 30000, 'margin_type' => 'percent', 'margin_value' => 20]],
        ])->assertSessionHasNoErrors();
        $purchase = PartPurchase::sole();
        $this->assertSame(10000, (int) $purchase->paid_amount);

        $payload = [
            'supplier_id' => $supplierB->id,
            'purchase_date' => now()->toDateString(),
            'status' => 'ordered',
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 30000, 'margin_type' => 'percent', 'margin_value' => 20]],
        ];
        $this->actingAs($buyer)->put(route('part-purchases.update', $purchase->id), $payload)
            ->assertSessionHasErrors('supplier_id');
        $this->assertSame($supplierA->id, (int) $purchase->fresh()->supplier_id);

        $payload['supplier_id'] = $supplierA->id;
        $payload['expected_updated_at'] = '2000-01-01T00:00:00.000000Z';
        $this->actingAs($buyer)->put(route('part-purchases.update', $purchase->id), $payload)
            ->assertSessionHasErrors('error');
    }

    #[Test]
    public function jatuh_tempo_bisa_diubah_sesudah_terima_sebagian(): void
    {
        $buyer = $this->userWith('part-purchases-create', 'part-purchases-update');
        $supplier = Supplier::create(['name' => 'Supplier Tempo']);
        $part = $this->part();

        $this->actingAs($buyer)->post(route('part-purchases.store'), [
            'supplier_id' => $supplier->id,
            'purchase_date' => now()->toDateString(),
            'status' => 'ordered',
            'items' => [['part_id' => $part->id, 'quantity' => 2, 'unit_price' => 30000, 'margin_type' => 'percent', 'margin_value' => 20]],
        ])->assertSessionHasNoErrors();
        $purchase = PartPurchase::sole();
        $detail = $purchase->details()->sole();
        $detail->update(['received_quantity' => 1]);
        $purchase->update(['status' => 'partially_received']);

        $this->actingAs($buyer)->post(route('part-purchases.due-date', $purchase->id), [
            'due_date' => now()->addDays(14)->toDateString(),
        ])->assertSessionHasNoErrors();
        $this->assertSame(now()->addDays(14)->toDateString(), $purchase->fresh()->due_date->toDateString());

        $this->actingAs($this->userWith())->postJson(route('part-purchases.due-date', $purchase->id), [
            'due_date' => now()->addDays(30)->toDateString(),
        ])->assertForbidden();
    }
}
