<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Part;
use App\Models\PartCategory;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\Service;
use App\Models\ServiceOrder;
use App\Models\ServicePriceAdjustment;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Voucher;
use App\Models\VoucherEligibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket 2 audit Mekanik/Supplier/Voucher: kasir tidak terblokir.
 */
class MechanicSupplierVoucherPaket2Test extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Customer $customer;

    private Vehicle $vehicle;

    private Service $service;

    protected function setUp(): void
    {
        parent::setUp();

        $permissions = [
            'suppliers-access', 'suppliers-create', 'suppliers-update', 'suppliers-delete',
            'vouchers-access', 'vouchers-create', 'vouchers-edit', 'vouchers-delete',
            'service-orders-access', 'service-orders-create', 'service-orders-update',
            'part-sales-access', 'part-sales-create', 'part-sales-edit',
            'part-purchases-access', 'part-purchases-create', 'part-purchases-update',
        ];
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        foreach (['cashier', 'super-admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo($permissions);
        $this->actingAs($this->user);

        $this->customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '081200000002']);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->customer->id,
            'plate_number' => 'AG5678XX', 'brand' => 'Honda', 'model' => 'Beat',
        ]);
        $this->service = Service::create([
            'code' => 'SVC-P2', 'title' => 'Servis Dummy', 'price' => 100000,
            'est_time_minutes' => 60, 'status' => 'active',
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);
    }

    private function voucher(string $code, array $overrides = []): Voucher
    {
        return Voucher::create(array_merge([
            'code' => $code, 'name' => 'Voucher '.$code, 'is_active' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'quota_total' => 10, 'quota_used' => 0, 'limit_per_customer' => null,
            'discount_type' => 'fixed', 'discount_value' => 10000,
            'scope' => 'transaction', 'min_purchase' => 0,
            'can_combine_with_discount' => false,
        ], $overrides));
    }

    private function part(string $number, ?int $categoryId = null, int $stock = 10): Part
    {
        return Part::create([
            'part_number' => $number, 'name' => 'Part '.$number,
            'buy_price' => 50000, 'sell_price' => 100000, 'stock' => $stock,
            'part_category_id' => $categoryId, 'status' => 'active',
        ]);
    }

    private function salePayload(array $items, array $overrides = []): array
    {
        return array_merge([
            'customer_id' => $this->customer->id,
            'sale_date' => now()->toDateString(),
            'status' => 'draft',
            'items' => $items,
            'discount_type' => 'none', 'discount_value' => 0,
            'tax_type' => 'none', 'tax_value' => 0,
        ], $overrides);
    }

    private function saleItem(Part $part, int $price = 100000): array
    {
        return [
            'part_id' => $part->id, 'quantity' => 1, 'unit_price' => $price,
            'discount_type' => 'none', 'discount_value' => 0,
        ];
    }

    #[Test]
    public function pratinjau_voucher_hanya_dari_item_syarat_dengan_batas_maksimum_dan_tumpuk_diskon_manual(): void
    {
        $category = PartCategory::create(['name' => 'Oli']);
        $eligible = $this->part('P2-ELIGIBLE', $category->id);
        $other = $this->part('P2-OTHER');
        $voucher = $this->voucher('ITEM50', [
            'discount_type' => 'percent', 'discount_value' => 50,
            'scope' => 'item_part', 'min_purchase' => 100000, 'max_discount' => 30000,
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id,
            'eligible_type' => 'part_category', 'eligible_id' => $category->id,
        ]);

        // Item syarat Rp80.000 sesudah diskon item, item lain Rp120.000.
        // 50% dari item syarat saja Rp40.000, dibatasi maksimum Rp30.000.
        $response = $this->postJson(route('vouchers.preview'), [
            'code' => 'ITEM50',
            'customer_id' => $this->customer->id,
            'items' => [
                ['type' => 'part', 'id' => $eligible->id, 'amount' => 80000],
                ['type' => 'part', 'id' => $other->id, 'amount' => 120000],
            ],
            'transaction_discount_type' => 'fixed',
            'transaction_discount_value' => 5000,
        ])->assertOk();

        $response->assertJsonPath('discount_amount', 30000);
        $response->assertJsonPath('eligible_subtotal', 80000);
        $response->assertJsonPath('subtotal', 200000);
        $suggestion = collect($response->json('suggestions'))->firstWhere('code', 'ITEM50');
        $this->assertTrue($suggestion['eligible']);
        $this->assertSame(30000, $suggestion['discount_amount']);
    }

    #[Test]
    public function pratinjau_jasa_sesudah_potongan_otomatis_dan_diskon_item(): void
    {
        $trigger = Service::create([
            'code' => 'SVC-P2-TRIG', 'title' => 'Pemicu Dummy', 'price' => 50000,
            'est_time_minutes' => 30, 'status' => 'active',
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);
        ServicePriceAdjustment::create([
            'service_id' => $this->service->id,
            'trigger_service_id' => $trigger->id,
            'discount_type' => 'percent', 'discount_value' => 20,
        ]);
        $voucher = $this->voucher('JASA10', [
            'discount_type' => 'percent', 'discount_value' => 10, 'scope' => 'item_service',
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id,
            'eligible_type' => 'service', 'eligible_id' => $this->service->id,
        ]);

        // Jasa utama 100.000 - otomatis 20% = 80.000 - diskon item 10%
        // = 72.000. Voucher 10% hanya dari jasa itu: Rp7.200.
        $response = $this->postJson(route('vouchers.preview'), [
            'code' => 'JASA10',
            'customer_id' => $this->customer->id,
            'items' => [
                ['type' => 'service', 'id' => $trigger->id, 'base_amount' => 50000, 'discount_type' => 'none', 'discount_value' => 0],
                ['type' => 'service', 'id' => $this->service->id, 'base_amount' => 100000, 'discount_type' => 'percent', 'discount_value' => 10],
            ],
        ])->assertOk();

        $response->assertJsonPath('subtotal', 122000);
        $response->assertJsonPath('eligible_subtotal', 72000);
        $response->assertJsonPath('discount_amount', 7200);
    }

    #[Test]
    public function saran_voucher_tidak_layak_beralasan_dan_kasir_bisa_simpan_tanpa_voucher(): void
    {
        $part = $this->part('P2-SARAN');
        $this->voucher('LAYAK1');
        $this->voucher('KEDALUWARSA1', ['ends_at' => now()->subDay()]);
        $this->voucher('KUOTAHABIS1', ['quota_total' => 1, 'quota_used' => 1]);
        $this->voucher('MINBELUM1', ['min_purchase' => 500000]);
        $itemVoucher = $this->voucher('ITEMTIDAKADA1', ['scope' => 'item_service']);
        VoucherEligibility::create([
            'voucher_id' => $itemVoucher->id,
            'eligible_type' => 'service', 'eligible_id' => $this->service->id,
        ]);

        $response = $this->postJson(route('vouchers.preview'), [
            'customer_id' => $this->customer->id,
            'items' => [['type' => 'part', 'id' => $part->id, 'amount' => 100000]],
        ])->assertOk();

        $suggestions = collect($response->json('suggestions'))->keyBy('code');
        $this->assertTrue($suggestions['LAYAK1']['eligible']);
        $this->assertFalse($suggestions['KEDALUWARSA1']['eligible']);
        $this->assertStringContainsString('kedaluwarsa', $suggestions['KEDALUWARSA1']['reason']);
        $this->assertFalse($suggestions['KUOTAHABIS1']['eligible']);
        $this->assertStringContainsString('Kuota', $suggestions['KUOTAHABIS1']['reason']);
        $this->assertFalse($suggestions['MINBELUM1']['eligible']);
        $this->assertStringContainsString('Minimal belanja', $suggestions['MINBELUM1']['reason']);
        $this->assertFalse($suggestions['ITEMTIDAKADA1']['eligible']);
        $this->assertStringContainsString('memenuhi syarat', $suggestions['ITEMTIDAKADA1']['reason']);
        // Yang layak tampil pertama.
        $this->assertSame('LAYAK1', $response->json('suggestions.0.code'));

        // Voucher kedaluwarsa menunjuk kodenya dan jalan keluarnya.
        $this->postJson(route('vouchers.preview'), [
            'code' => 'KEDALUWARSA1',
            'customer_id' => $this->customer->id,
            'items' => [['type' => 'part', 'id' => $part->id, 'amount' => 100000]],
        ])->assertUnprocessable()
            ->assertJsonPath('errors.voucher_code.0', 'Voucher KEDALUWARSA1 sudah kedaluwarsa. Hapus kode voucher untuk menyimpan tanpa voucher ini.');

        // Simpan dengan voucher kedaluwarsa ditolak jelas, tanpa
        // voucher yang sama berhasil: kasir tidak terblokir.
        $this->postJson(route('part-sales.store'), $this->salePayload(
            [$this->saleItem($part)], ['voucher_code' => 'KEDALUWARSA1']
        ))->assertUnprocessable()->assertJsonValidationErrors('voucher_code');
        $this->postJson(route('part-sales.store'), $this->salePayload([$this->saleItem($part)]))
            ->assertSuccessful();
        $this->assertSame(1, PartSale::count());
        $this->assertNull(PartSale::firstOrFail()->voucher_code);
    }

    #[Test]
    public function snapshot_voucher_penjualan_terkunci_saat_definisi_berubah_dan_ganti_voucher_hitung_ulang(): void
    {
        $part = $this->part('P2-SNAPSHOT');
        $voucher = $this->voucher('SNAP1');
        $this->voucher('SNAPBARU', ['discount_value' => 5000]);

        $this->postJson(route('part-sales.store'), $this->salePayload(
            [$this->saleItem($part)], ['voucher_code' => 'SNAP1']
        ))->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(10000, (int) $sale->voucher_discount_amount);

        // Definisi diubah total dan kedaluwarsa sesudah transaksi dibuat.
        $voucher->update([
            'discount_value' => 99000, 'is_active' => false,
            'ends_at' => now()->subDay(), 'min_purchase' => 999999,
        ]);

        $this->postJson(route('vouchers.preview'), [
            'code' => 'SNAP1',
            'customer_id' => $this->customer->id,
            'items' => [['type' => 'part', 'id' => $part->id, 'amount' => 100000]],
            'preserve_voucher_code' => 'SNAP1',
            'preserve_discount_amount' => 10000,
        ])->assertOk()->assertJsonPath('discount_amount', 10000);

        $this->putJson(route('part-sales.update', $sale->id), $this->salePayload(
            [$this->saleItem($part)], ['voucher_code' => 'SNAP1']
        ))->assertSuccessful();
        $sale->refresh();
        $this->assertSame('SNAP1', $sale->voucher_code);
        $this->assertSame(10000, (int) $sale->voucher_discount_amount);
        $this->assertSame(90000, (int) $sale->grand_total);
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        // Mengganti voucher secara sadar menghitung ulang aturan baru.
        $this->putJson(route('part-sales.update', $sale->id), $this->salePayload(
            [$this->saleItem($part)], ['voucher_code' => 'SNAPBARU']
        ))->assertSuccessful();
        $sale->refresh();
        $this->assertSame('SNAPBARU', $sale->voucher_code);
        $this->assertSame(5000, (int) $sale->voucher_discount_amount);
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
    }

    #[Test]
    public function snapshot_voucher_order_terkunci_dan_potongan_hanya_item_syarat_bertumpuk_manual(): void
    {
        $part = $this->part('P2-ORDER');
        $voucher = $this->voucher('ORDERPART10', [
            'discount_type' => 'percent', 'discount_value' => 10, 'scope' => 'item_part',
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id,
            'eligible_type' => 'part', 'eligible_id' => $part->id,
        ]);

        $payload = [
            'submission_token' => 'token-'.uniqid(),
            'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id,
            'odometer_km' => 15000,
            'status' => 'pending',
            'voucher_code' => 'ORDERPART10',
            'discount_type' => 'fixed', 'discount_value' => 5000, 'audit_reason' => 'Diskon manual dummy',
            'items' => [[
                'service_id' => $this->service->id,
                'service_discount_type' => 'none', 'service_discount_value' => 0,
                'parts' => [[
                    'part_id' => $part->id, 'qty' => 1, 'price' => 100000,
                    'discount_type' => 'none', 'discount_value' => 0,
                ]],
            ]],
        ];

        // Subtotal 200.000, voucher 10% hanya part syarat = 10.000,
        // bertumpuk diskon manual 5.000: total 185.000.
        $this->postJson(route('service-orders.store'), $payload)->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->assertSame(10000, (int) $order->voucher_discount_amount);
        $this->assertSame(185000, (int) $order->grand_total);

        $voucher->update([
            'discount_value' => 90, 'is_active' => false, 'ends_at' => now()->subDay(),
        ]);

        $payload['submission_token'] = 'token-'.uniqid();
        $this->putJson(route('service-orders.update', $order->id), $payload)->assertOk();
        $order->refresh();
        $this->assertSame('ORDERPART10', $order->voucher_code);
        $this->assertSame(10000, (int) $order->voucher_discount_amount);
        $this->assertSame(185000, (int) $order->grand_total);
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
    }

    #[Test]
    public function pengguna_pembelian_bisa_tambah_supplier_cepat_dengan_peringatan_nama_sama(): void
    {
        Supplier::create(['name' => 'PT Sumber Jaya']);
        $buyer = User::factory()->create();
        $buyer->givePermissionTo('part-purchases-create');

        // Nama sama tidak peka huruf dan spasi berlebih: diperingatkan.
        $this->actingAs($buyer)
            ->postJson(route('suppliers.storeAjax'), ['name' => '  pt   sumber jaya '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('duplicate_name');
        $this->assertSame(1, Supplier::count());

        // Konfirmasi sadar lalu bisa simpan, nama ternormalisasi.
        $response = $this->actingAs($buyer)
            ->postJson(route('suppliers.storeAjax'), [
                'name' => '  pt   sumber jaya ',
                'confirm_duplicate' => true,
            ])->assertOk();
        $newSupplierId = $response->json('data.supplier.id');
        $this->assertNotNull($newSupplierId);
        $this->assertSame('pt sumber jaya', Supplier::findOrFail($newSupplierId)->name);

        // Supplier baru langsung bisa dipakai transaksi pembelian.
        $part = $this->part('P2-BELI', null, 0);
        $this->actingAs($buyer)->postJson(route('part-purchases.store'), [
            'supplier_id' => $newSupplierId,
            'purchase_date' => now()->toDateString(), 'status' => 'pending',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50000,
                'discount_type' => 'none', 'discount_value' => 0,
                'margin_type' => 'percent', 'margin_value' => 10,
            ]],
            'discount_type' => 'none', 'discount_value' => 0,
            'tax_type' => 'none', 'tax_value' => 0,
        ])->assertSuccessful();
        $this->assertSame($newSupplierId, (int) PartPurchase::firstOrFail()->supplier_id);

        // Tanpa permission pembelian maupun supplier tetap 403.
        $outsider = User::factory()->create();
        $this->actingAs($outsider)
            ->postJson(route('suppliers.storeAjax'), ['name' => 'Supplier Lain'])
            ->assertForbidden();
    }

    #[Test]
    public function pencarian_daftar_supplier_menampilkan_hasil_filter_server(): void
    {
        Supplier::create(['name' => 'Alpha Motor']);
        Supplier::create(['name' => 'Beta Jaya']);
        Supplier::create(['name' => 'Alpha Sparepart']);

        $props = $this->get(route('suppliers.index', ['q' => 'Alpha']))
            ->assertOk()->viewData('page')['props'];
        $names = collect($props['suppliers']['data'])->pluck('name')->all();
        $this->assertSame(['Alpha Motor', 'Alpha Sparepart'], $names);
        $this->assertSame(2, $props['suppliers']['total']);

        // Baris dirender dari props server, bukan state awal yang basi.
        $source = file_get_contents(resource_path('js/Pages/Dashboard/Suppliers/Index.jsx'));
        $this->assertStringNotContainsString('liveItems', $source);
        $this->assertStringContainsString('suppliers.data', $source);
    }
}
