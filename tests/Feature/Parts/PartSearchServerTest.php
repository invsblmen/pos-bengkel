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
use Tests\TestCase;

/**
 * Pencarian sparepart server untuk penjualan, pembelian, stok,
 * riwayat, dan laporan inventaris. Katalog tidak dimuat seluruhnya
 * dan harga modal hanya untuk konteks pembelian berpermission.
 */
class PartSearchServerTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'part-sales-create', 'part-sales-edit',
        'part-purchases-create', 'part-purchases-update',
        'parts-stock-in', 'parts-stock-out', 'parts-stock-access',
        'part-stock-history-access', 'reports-access',
    ];

    private function userWith(string ...$permissions): User
    {
        foreach (self::PERMISSIONS as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function part(array $attrs = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Kampas Dummy',
            'part_number' => 'DUMMY-001',
            'buy_price' => 30000,
            'sell_price' => 50000,
            'stock' => 5,
            'status' => 'active',
        ], $attrs));
    }

    #[Test]
    public function permission_tiap_modul_bisa_mencari_dan_tanpa_permission_ditolak(): void
    {
        $this->part();
        foreach (self::PERMISSIONS as $permission) {
            $this->actingAs($this->userWith($permission))
                ->getJson(route('catalog.search.parts', ['q' => 'kampas']))
                ->assertOk()
                ->assertJsonPath('data.0.name', 'Kampas Dummy');
        }

        $this->actingAs($this->userWith())
            ->getJson(route('catalog.search.parts', ['q' => 'kampas']))
            ->assertForbidden();
    }

    #[Test]
    public function alias_kode_lokal_dan_barcode_ketemu_dan_hasil_terbatas(): void
    {
        $alias = $this->part(['name' => 'Pad Set Dummy', 'part_number' => '06455-DUMMY-901']);
        $alias->aliases()->create(['alias' => 'kampas rem pasaran']);
        $generic = $this->part(['name' => 'Baut Dummy', 'part_number' => null, 'barcode' => '8991234567890']);
        for ($i = 0; $i < 25; $i++) {
            $this->part(['name' => "Filter Dummy {$i}", 'part_number' => "FILTER-{$i}"]);
        }
        $user = $this->userWith('part-sales-create');

        $byAlias = $this->actingAs($user)->getJson(route('catalog.search.parts', ['q' => 'kampas rem pasaran']))->assertOk()->json('data');
        $this->assertSame($alias->id, $byAlias[0]['id']);
        $this->assertSame('kampas rem pasaran', $byAlias[0]['matched_alias']);
        $this->assertArrayNotHasKey('buy_price', $byAlias[0]);

        $localCode = $generic->fresh()->local_code;
        $byLocal = $this->actingAs($user)->getJson(route('catalog.search.parts', ['q' => strtolower($localCode)]))->assertOk()->json('data');
        $this->assertSame($generic->id, $byLocal[0]['id']);

        $byBarcode = $this->actingAs($user)->getJson(route('catalog.search.parts', ['q' => '8991234567890']))->assertOk()->json('data');
        $this->assertSame($generic->id, $byBarcode[0]['id']);

        $limited = $this->actingAs($user)->getJson(route('catalog.search.parts', ['q' => 'filter dummy', 'limit' => 20]))->assertOk()->json('data');
        $this->assertCount(20, $limited);
    }

    #[Test]
    public function harga_beli_hanya_konteks_pembelian_berpermission(): void
    {
        $this->part();
        $cashier = $this->userWith('part-sales-create');
        $buyer = $this->userWith('part-purchases-create');

        $cashierData = $this->actingAs($cashier)
            ->getJson(route('catalog.search.parts', ['q' => 'kampas', 'context' => 'purchase']))
            ->assertOk()->json('data');
        $this->assertArrayNotHasKey('buy_price', $cashierData[0]);

        $buyerData = $this->actingAs($buyer)
            ->getJson(route('catalog.search.parts', ['q' => 'kampas', 'context' => 'purchase']))
            ->assertOk()->json('data');
        $this->assertSame(30000, $buyerData[0]['buy_price']);

        $buyerNoContext = $this->actingAs($buyer)
            ->getJson(route('catalog.search.parts', ['q' => 'kampas']))
            ->assertOk()->json('data');
        $this->assertArrayNotHasKey('buy_price', $buyerNoContext[0]);
    }

    #[Test]
    public function formulir_tidak_memuat_katalog_dan_edit_lama_tetap_utuh_tanpa_harga_modal(): void
    {
        $part = $this->part();
        $customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '+6281234567890']);
        $sale = PartSale::create([
            'sale_number' => 'SALE-DUMMY-1', 'customer_id' => $customer->id,
            'sale_date' => '2026-12-14', 'status' => 'draft',
            'subtotal' => 100000, 'grand_total' => 100000,
        ]);
        PartSaleDetail::create([
            'part_sale_id' => $sale->id, 'part_id' => $part->id, 'quantity' => 2,
            'unit_price' => 50000, 'subtotal' => 100000, 'final_amount' => 100000,
        ]);

        $supplier = Supplier::create(['name' => 'Supplier Dummy']);
        $purchase = PartPurchase::create([
            'purchase_number' => 'PUR-DUMMY-1', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14', 'status' => 'ordered',
            'grand_total' => 60000,
        ]);
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $part->id, 'quantity' => 2,
            'unit_price' => 30000, 'subtotal' => 60000, 'final_amount' => 60000,
        ]);

        $user = $this->userWith(...self::PERMISSIONS);
        $this->actingAs($user)->get(route('part-sales.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('parts'));
        $this->actingAs($user)->get(route('part-sales.edit', $sale))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('parts')
                ->where('sale.details.0.part.name', 'Kampas Dummy')
                ->where('sale.details.0.quantity', 2)
                ->missing('sale.details.0.part.buy_price'));
        $this->actingAs($user)->get(route('part-purchases.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('parts'));
        $this->actingAs($user)->get(route('part-purchases.edit', $purchase->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('parts')
                ->where('purchase.details.0.part.name', 'Kampas Dummy')
                ->where('purchase.details.0.quantity', 2));
        $this->actingAs($user)->get(route('parts.stock.in.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('parts'));
        $this->actingAs($user)->get(route('part-stock-history.index', ['part_id' => $part->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('parts')
                ->where('selectedPart.id', $part->id));
    }

    #[Test]
    public function laporan_inventaris_berpaginasi_dan_bisa_disaring_part(): void
    {
        $target = $this->part(['name' => 'Target Dummy', 'stock' => 2, 'minimal_stock' => 5]);
        for ($i = 0; $i < 30; $i++) {
            $this->part(['name' => "Inventaris Dummy {$i}", 'part_number' => "INV-{$i}", 'stock' => 9, 'minimal_stock' => 0]);
        }
        $user = $this->userWith('reports-access');

        $this->actingAs($user)->get(route('reports.parts-inventory.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('parts.data', 25)
                ->where('parts.total', 31)
                ->where('summary.total_parts', 31)
                ->where('summary.low_stock_items', 1));

        $this->actingAs($user)->get(route('reports.parts-inventory.index', ['part_id' => $target->id, 'status' => 'low']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('parts.data', 1)
                ->where('parts.data.0.id', $target->id)
                ->where('selectedPart.id', $target->id)
                ->where('summary.total_parts', 31));
    }
}
