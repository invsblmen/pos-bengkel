<?php

namespace Tests\Feature\Parts;

use App\Models\Customer;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PartTransactionFormTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'part-sales-create', 'part-sales-edit',
        'part-purchases-create', 'part-purchases-update',
    ];

    private function userWith(string ...$permissions): User
    {
        foreach (self::PERMISSIONS as $permission) {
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

    private function part(): Part
    {
        return Part::create([
            'name' => 'Kampas Dummy', 'part_number' => 'DUMMY-001',
            'buy_price' => 30000, 'sell_price' => 50000,
            'stock' => 10, 'status' => 'active',
        ]);
    }

    #[Test]
    public function pencarian_pelanggan_dan_supplier_terbatas_dan_berpermission_modul(): void
    {
        for ($i = 0; $i < 25; $i++) {
            Customer::create(['name' => "Pelanggan Dummy {$i}", 'phone' => "081200000{$i}", 'email' => "dummy{$i}@example.test"]);
            Supplier::create(['name' => "Supplier Dummy {$i}", 'phone' => "081300000{$i}", 'contact_person' => "Kontak {$i}"]);
        }

        $cashier = $this->userWith('part-sales-create');
        $customers = $this->actingAs($cashier)
            ->getJson(route('catalog.search.customers', ['q' => 'pelanggan dummy']))
            ->assertOk()->assertJsonPath('success', true)->json('data');
        $this->assertCount(20, $customers);
        $this->actingAs($cashier)
            ->getJson(route('catalog.search.suppliers', ['q' => 'supplier dummy']))
            ->assertForbidden();

        $buyer = $this->userWith('part-purchases-update');
        $suppliers = $this->actingAs($buyer)
            ->getJson(route('catalog.search.suppliers', ['q' => 'kontak 24']))
            ->assertOk()->json('data');
        $this->assertSame('Supplier Dummy 24', $suppliers[0]['name']);
        $this->actingAs($buyer)
            ->getJson(route('catalog.search.customers', ['q' => 'pelanggan']))
            ->assertForbidden();
        $this->actingAs($this->userWith())
            ->getJson(route('catalog.search.customers', ['q' => 'pelanggan']))
            ->assertForbidden();
    }

    #[Test]
    public function formulir_tidak_memuat_seluruh_pelanggan_supplier_dan_edit_memakai_snapshot(): void
    {
        $part = $this->part();
        $customer = Customer::create(['name' => 'Pelanggan Snapshot', 'phone' => '081234567890']);
        $sale = PartSale::create([
            'sale_number' => 'SALE-DUMMY-FORM', 'customer_id' => $customer->id,
            'sale_date' => '2026-12-14', 'status' => 'draft',
            'subtotal' => 45000, 'grand_total' => 45000,
        ]);
        PartSaleDetail::create([
            'part_sale_id' => $sale->id, 'part_id' => $part->id, 'quantity' => 1,
            'unit_price' => 50000, 'subtotal' => 50000,
            'discount_type' => 'percent', 'discount_value' => 10,
            'discount_amount' => 5000, 'final_amount' => 45000,
            'warranty_period_days' => 30,
        ]);
        $supplier = Supplier::create(['name' => 'Supplier Snapshot', 'phone' => '081298765432']);
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-DUMMY-FORM', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14', 'status' => 'ordered', 'grand_total' => 27000,
        ]);
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $part->id, 'quantity' => 1,
            'unit_price' => 30000, 'subtotal' => 30000,
            'discount_type' => 'percent', 'discount_value' => 10,
            'final_amount' => 27000, 'margin_type' => 'percent', 'margin_value' => 20,
            'promo_discount_type' => 'fixed', 'promo_discount_value' => 1000,
        ]);

        $user = $this->userWith(...self::PERMISSIONS);
        $this->actingAs($user)->get(route('part-sales.create'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('customers'));
        $this->actingAs($user)->get(route('part-sales.edit', $sale))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('customers')
                ->where('selectedCustomer.id', $customer->id)
                ->where('sale.details.0.discount_value', 10)
                ->where('sale.details.0.warranty_period_days', 30));
        $this->actingAs($user)->get(route('part-purchases.create'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('suppliers'));
        $this->actingAs($user)->get(route('part-purchases.edit', $purchase->id))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('suppliers')
                ->where('purchase.supplier.id', $supplier->id)
                ->where('purchase.details.0.discount_value', 10)
                ->where('purchase.details.0.margin_value', 20)
                ->where('purchase.details.0.promo_discount_value', 1000));
    }

    #[Test]
    public function tombol_akibat_penjualan_memetakan_status_dan_status_lain_ditolak(): void
    {
        $part = $this->part();
        $customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '081234567891']);
        $user = $this->userWith('part-sales-create', 'part-sales-edit');
        $payload = [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-14',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50000,
                'discount_type' => 'percent', 'discount_value' => 10,
                'warranty_period_days' => 30,
            ]],
            'audit_reason' => 'Diskon dummy',
        ];

        foreach (['draft', 'waiting_stock', 'confirmed', 'completed'] as $status) {
            $this->actingAs($user)->postJson(route('part-sales.store'), $payload + ['status' => $status])
                ->assertSuccessful();
            $sale = PartSale::latest('id')->first();
            $this->assertSame($status === 'waiting_stock' ? 'ready_to_notify' : $status, $sale->status);
            $this->assertSame(30, (int) $sale->details()->first()->warranty_period_days);
            $this->assertEquals(10, $sale->details()->first()->discount_value);
        }
        $this->assertSame(7, $part->fresh()->stock);
        $this->assertNotNull(PartSale::where('status', 'completed')->sole()->delivered_at);

        $this->actingAs($user)->postJson(route('part-sales.store'), $payload + ['status' => 'cancelled'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');
    }

    #[Test]
    public function tombol_akibat_pembelian_memetakan_pesanan_dan_dipesan_tanpa_menerima_stok(): void
    {
        $part = $this->part();
        $supplier = Supplier::create(['name' => 'Supplier Dummy']);
        $user = $this->userWith('part-purchases-create', 'part-purchases-update');
        $payload = [
            'supplier_id' => $supplier->id, 'purchase_date' => '2026-12-14',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 2, 'unit_price' => 30000,
                'discount_type' => 'percent', 'discount_value' => 10,
                'margin_type' => 'percent', 'margin_value' => 20,
                'promo_discount_type' => 'fixed', 'promo_discount_value' => 1000,
            ]],
        ];

        $this->actingAs($user)->postJson(route('part-purchases.store'), $payload + ['status' => 'pending'])
            ->assertSuccessful();
        $pending = PartPurchase::latest('id')->first();
        $this->assertSame('pending', $pending->status);

        $this->actingAs($user)->postJson(route('part-purchases.store'), $payload + ['status' => 'ordered'])
            ->assertSuccessful();
        $ordered = PartPurchase::latest('id')->first();
        $this->assertSame('ordered', $ordered->status);
        $this->assertSame(10, $part->fresh()->stock);
        $this->assertEquals(10, $ordered->details()->first()->discount_value);
        $this->assertEquals(20, $ordered->details()->first()->margin_value);

        $this->actingAs($user)->putJson(route('part-purchases.update', $ordered->id), $payload + ['status' => 'pending'])
            ->assertSuccessful();
        $this->assertSame('pending', $ordered->fresh()->status);

        $this->actingAs($user)->postJson(route('part-purchases.store'), $payload + ['status' => 'received'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');
    }
}
