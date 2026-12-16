<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Voucher;
use App\Services\VoucherService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket 5 audit Mekanik/Supplier/Voucher: pivot supplier alternatif,
 * kode sumber mekanik historis, kunci kuota voucher, detail utang
 * supplier dan Performa Mekanik hanya manajerial.
 */
class MechanicSupplierVoucherPaket5Test extends TestCase
{
    use RefreshDatabase;

    private User $staff;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $permissions = [
            'mechanics-access', 'mechanics-create', 'mechanics-update', 'mechanics-delete',
            'suppliers-access', 'suppliers-create', 'suppliers-update', 'suppliers-delete',
            'parts-access', 'parts-create', 'parts-update', 'parts-delete',
            'part-purchases-access', 'part-purchases-create', 'part-purchases-update',
            'reports-access',
        ];
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'cashier', 'guard_name' => 'web']);

        $this->staff = User::factory()->create();
        $this->staff->givePermissionTo(array_diff($permissions, ['reports-access']));
        $this->manager = User::factory()->create();
        $this->manager->givePermissionTo($permissions);
    }

    private function supplier(string $name, bool $active = true): Supplier
    {
        return Supplier::create(['name' => $name, 'is_active' => $active]);
    }

    private function receivedPurchase(Supplier $supplier, Part $part, int $unitPrice, string $date): PartPurchase
    {
        $purchase = PartPurchase::create([
            'purchase_number' => 'PP-P5-'.uniqid(),
            'supplier_id' => $supplier->id,
            'purchase_date' => $date,
            'actual_delivery_date' => $date,
            'status' => 'received',
            'total_amount' => $unitPrice,
            'grand_total' => $unitPrice,
            'paid_amount' => $unitPrice,
            'remaining_amount' => 0,
        ]);
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $part->id,
            'quantity' => 1,
            'unit_price' => $unitPrice,
            'subtotal' => $unitPrice,
            'final_amount' => $unitPrice,
        ]);

        return $purchase;
    }

    #[Test]
    public function pivot_utama_alternatif_harga_terakhir_dan_penjaga_hapus_supplier(): void
    {
        $primary = $this->supplier('Supplier Utama P5');
        $alternative = $this->supplier('Supplier Alternatif P5');
        $inactive = $this->supplier('Supplier Nonaktif P5', false);

        // Form part memilih utama + alternatif resmi.
        $this->actingAs($this->staff)->postJson(route('parts.store'), [
            'name' => 'Kampas Rem P5', 'part_number' => 'P5-KAMPAS',
            'supplier_id' => $primary->id,
            'alternative_supplier_ids' => [$alternative->id, $primary->id, $alternative->id],
            'buy_price' => 50000, 'sell_price' => 80000, 'stock' => 0,
        ])->assertSuccessful();
        $part = Part::where('part_number', 'P5-KAMPAS')->firstOrFail();
        $this->assertSame($primary->id, (int) $part->supplier_id);
        $this->assertDatabaseHas('part_suppliers', [
            'part_id' => $part->id, 'supplier_id' => $primary->id, 'is_primary' => 1,
        ]);
        $this->assertDatabaseHas('part_suppliers', [
            'part_id' => $part->id, 'supplier_id' => $alternative->id, 'is_primary' => 0,
        ]);
        $this->assertSame(2, DB::table('part_suppliers')->where('part_id', $part->id)->count());

        // Supplier nonaktif tidak bisa dipilih baru sebagai alternatif.
        $this->actingAs($this->staff)->postJson(route('parts.store'), [
            'name' => 'Part Nonaktif P5', 'part_number' => 'P5-NONAKTIF',
            'supplier_id' => $primary->id,
            'alternative_supplier_ids' => [$inactive->id],
            'buy_price' => 1000, 'sell_price' => 2000, 'stock' => 0,
        ])->assertUnprocessable()->assertJsonValidationErrors('supplier_id');
        $this->assertDatabaseMissing('parts', ['part_number' => 'P5-NONAKTIF']);

        // Harga beli terakhir per supplier dari pembelian diterima;
        // pembelian belum diterima tidak dihitung, yang belum pernah
        // dibeli jujur null.
        $this->receivedPurchase($primary, $part, 45000, '2026-12-01');
        $this->receivedPurchase($primary, $part, 47000, '2026-12-10');
        PartPurchase::create([
            'purchase_number' => 'PP-P5-PENDING', 'supplier_id' => $alternative->id,
            'purchase_date' => '2026-12-12', 'status' => 'pending',
            'total_amount' => 1, 'remaining_amount' => 1,
        ])->details()->create([
            'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 1,
            'subtotal' => 1, 'final_amount' => 1,
        ]);

        $this->actingAs($this->staff)->get(route('parts.edit', $part->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Parts/Edit')
                ->where('supplier_options.0.id', $primary->id)
                ->where('supplier_options.0.is_primary', true)
                ->where('supplier_options.0.last_buy_price', 47000)
                ->where('supplier_options.0.last_purchase_date', '2026-12-10')
                ->where('supplier_options.1.id', $alternative->id)
                ->where('supplier_options.1.is_primary', false)
                ->where('supplier_options.1.last_buy_price', null)
                ->missing('suppliers')
            );

        // Pilihan pembelian membawa alternatif + harga terakhirnya.
        $this->actingAs($this->staff)
            ->getJson(route('catalog.search.parts', ['q' => 'P5-KAMPAS', 'context' => 'purchase']))
            ->assertOk()
            ->assertJsonPath('data.0.supplier_options.0.id', $primary->id)
            ->assertJsonPath('data.0.supplier_options.0.last_buy_price', 47000)
            ->assertJsonPath('data.0.supplier_options.1.id', $alternative->id)
            ->assertJsonPath('data.0.supplier_options.1.last_buy_price', null);

        // Pembelian bisa memakai supplier alternatif part itu.
        $this->actingAs($this->staff)->postJson(route('part-purchases.store'), [
            'supplier_id' => $alternative->id,
            'purchase_date' => now()->toDateString(), 'status' => 'pending',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 48000,
                'discount_type' => 'none', 'discount_value' => 0,
                'margin_type' => 'percent', 'margin_value' => 10,
            ]],
            'discount_type' => 'none', 'discount_value' => 0,
            'tax_type' => 'none', 'tax_value' => 0,
        ])->assertSuccessful();
        $this->assertSame($alternative->id, (int) PartPurchase::latest('id')->firstOrFail()->supplier_id);

        // Alternatif lama yang kini nonaktif tetap tampil dan bisa
        // dipertahankan saat edit part.
        $alternative->update(['is_active' => false]);
        $this->actingAs($this->staff)->patchJson(route('parts.update', $part->id), [
            'name' => 'Kampas Rem P5', 'part_number' => 'P5-KAMPAS',
            'supplier_id' => $primary->id,
            'alternative_supplier_ids' => [$alternative->id],
            'buy_price' => 50000, 'sell_price' => 80000,
            'stock' => $part->stock, 'expected_stock' => $part->stock,
        ])->assertSuccessful();
        $this->assertDatabaseHas('part_suppliers', [
            'part_id' => $part->id, 'supplier_id' => $alternative->id, 'is_primary' => 0,
        ]);

        // Penjaga hapus menghitung pivot: supplier yang hanya jadi
        // alternatif (tanpa pembelian sendiri) tetap tidak bisa dihapus.
        $onlyAlternative = $this->supplier('Hanya Alternatif P5');
        $part->syncSuppliers($primary->id, [$alternative->id, $onlyAlternative->id]);
        $this->actingAs($this->staff)
            ->deleteJson(route('suppliers.destroy', $onlyAlternative->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('supplier');
        $this->assertDatabaseHas('suppliers', ['id' => $onlyAlternative->id]);
    }

    #[Test]
    public function kode_sumber_mekanik_unik_ternormalisasi_dan_boleh_kosong(): void
    {
        $this->actingAs($this->staff)->postJson(route('mechanics.store'), [
            'name' => 'Mekanik Historis Satu', 'status' => 'inactive',
            'source_code' => '  mk   access 1 ',
        ])->assertOk();
        $this->assertDatabaseHas('mechanics', [
            'name' => 'Mekanik Historis Satu', 'source_code' => 'MK ACCESS 1',
        ]);

        // Duplikat sesudah normalisasi ditolak pesan jelas.
        $this->actingAs($this->staff)->postJson(route('mechanics.store'), [
            'name' => 'Mekanik Historis Dua', 'source_code' => 'mk access 1',
        ])->assertUnprocessable()->assertJsonValidationErrors('source_code');
        $this->assertSame(1, Mechanic::count());

        // Mekanik lama tanpa kode tidak dikarang kodenya; dua kosong boleh.
        $this->actingAs($this->staff)->postJson(route('mechanics.store'), [
            'name' => 'Mekanik Tanpa Kode A',
        ])->assertOk();
        $this->actingAs($this->staff)->postJson(route('mechanics.store'), [
            'name' => 'Mekanik Tanpa Kode B', 'source_code' => '   ',
        ])->assertOk();
        $this->assertSame(2, Mechanic::whereNull('source_code')->count());

        // Edit diri sendiri mempertahankan kode; mengosongkan boleh.
        $mechanic = Mechanic::where('source_code', 'MK ACCESS 1')->firstOrFail();
        $this->actingAs($this->staff)->patchJson(route('mechanics.update', $mechanic->id), [
            'name' => 'Mekanik Historis Satu', 'status' => 'inactive',
            'source_code' => 'mk access 1',
        ])->assertOk();
        $this->actingAs($this->staff)->patchJson(route('mechanics.update', $mechanic->id), [
            'name' => 'Mekanik Historis Satu', 'status' => 'inactive',
            'source_code' => '',
        ])->assertOk();
        $this->assertNull($mechanic->fresh()->source_code);

        // Pencarian daftar menemukan kode sumber.
        $mechanic->update(['source_code' => 'MK-ACCESS-9']);
        $this->actingAs($this->staff)->get(route('mechanics.index', ['q' => 'MK-ACCESS-9']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.total', 1)
                ->where('mechanics.data.0.source_code', 'MK-ACCESS-9')
            );
    }

    #[Test]
    public function kuota_voucher_anti_race_sekuensial_dan_pengembalian_idempotent(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Kuota P5', 'phone' => '081200000005']);
        $other = Customer::create(['name' => 'Pelanggan Lain P5', 'phone' => '081200000006']);
        $voucher = Voucher::create([
            'code' => 'KUOTA1', 'name' => 'Kuota Satu', 'is_active' => true,
            'quota_total' => 1, 'quota_used' => 0, 'limit_per_customer' => null,
            'discount_type' => 'fixed', 'discount_value' => 10000,
            'scope' => 'transaction', 'min_purchase' => 0,
            'can_combine_with_discount' => true,
        ]);
        $service = new VoucherService();

        // Kasir pertama memotong kuota terakhir di dalam transaksi berkunci.
        DB::transaction(function () use ($service, $voucher, $customer) {
            $result = $service->validateForTransaction('KUOTA1', [
                'subtotal' => 100000, 'customer_id' => $customer->id,
                'lock' => true,
                'exclude_source_type' => PartSale::class, 'exclude_source_id' => 9001,
            ]);
            $service->markUsed($result['voucher'], PartSale::class, 9001, $customer->id, 10000);
        });
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);

        // Kasir kedua pada kuota yang sama ditolak, baik di validasi
        // berkunci maupun gerbang pencatatan pemakaian.
        try {
            DB::transaction(function () use ($service, $customer) {
                $service->validateForTransaction('KUOTA1', [
                    'subtotal' => 100000, 'customer_id' => $customer->id,
                    'lock' => true,
                    'exclude_source_type' => PartSale::class, 'exclude_source_id' => 9002,
                ]);
            });
            $this->fail('Validasi kuota habis seharusnya menolak.');
        } catch (ValidationException $e) {
            $this->assertStringContainsString('kuotanya sudah habis', $e->errors()['voucher_code'][0]);
        }
        try {
            $service->markUsed($voucher, PartSale::class, 9002, $customer->id, 10000);
            $this->fail('Pencatatan pemakaian melewati kuota seharusnya menolak.');
        } catch (ValidationException $e) {
            $this->assertStringContainsString('kuotanya sudah habis', $e->errors()['voucher_code'][0]);
        }
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
        $this->assertDatabaseCount('voucher_usages', 1);

        // Batal mengembalikan kuota dan memanggilnya dua kali tidak
        // mengembalikan dua kali; sesudahnya kasir lain bisa memakai.
        $service->clearUsageBySource(PartSale::class, 9001);
        $service->clearUsageBySource(PartSale::class, 9001);
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $service->markUsed($voucher, PartSale::class, 9002, $other->id, 10000);
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);

        // Batas per pelanggan ditegakkan jalur kunci yang sama.
        $limited = Voucher::create([
            'code' => 'BATAS1', 'name' => 'Batas Satu', 'is_active' => true,
            'quota_total' => 100, 'quota_used' => 0, 'limit_per_customer' => 1,
            'discount_type' => 'fixed', 'discount_value' => 5000,
            'scope' => 'transaction', 'min_purchase' => 0,
            'can_combine_with_discount' => true,
        ]);
        $service->markUsed($limited, ServiceOrder::class, 9101, $customer->id, 5000);
        try {
            $service->markUsed($limited, ServiceOrder::class, 9102, $customer->id, 5000);
            $this->fail('Batas per pelanggan seharusnya menolak pemakaian kedua.');
        } catch (ValidationException $e) {
            $this->assertStringContainsString('batas penggunaan untuk pelanggan ini', $e->errors()['voucher_code'][0]);
        }
        // Pelanggan lain tetap bisa, dan mencatat ulang sumber yang
        // sama (edit transaksi) tidak memotong dua kali.
        $service->markUsed($limited, ServiceOrder::class, 9103, $other->id, 5000);
        $service->markUsed($limited, ServiceOrder::class, 9101, $customer->id, 5000);
        $this->assertSame(2, (int) $limited->fresh()->quota_used);
    }

    #[Test]
    public function detail_utang_supplier_hanya_manajerial_dan_total_cocok_daftar(): void
    {
        $supplier = $this->supplier('Supplier Detail Utang');
        PartPurchase::create([
            'purchase_number' => 'PP-P5-UTANG-1', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-05', 'status' => 'received',
            'total_amount' => 500000, 'grand_total' => 500000,
            'paid_amount' => 200000, 'remaining_amount' => 300000,
        ]);
        PartPurchase::create([
            'purchase_number' => 'PP-P5-UTANG-2', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-10', 'status' => 'ordered',
            'total_amount' => 250000, 'grand_total' => 250000,
            'paid_amount' => 0, 'remaining_amount' => 250000,
        ]);
        // Batal dan lunas tidak masuk utang, sama definisi daftar Paket 3.
        PartPurchase::create([
            'purchase_number' => 'PP-P5-BATAL', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-11', 'status' => 'cancelled',
            'total_amount' => 999000, 'remaining_amount' => 999000,
        ]);
        PartPurchase::create([
            'purchase_number' => 'PP-P5-LUNAS', 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-12', 'status' => 'received',
            'total_amount' => 100000, 'paid_amount' => 100000, 'remaining_amount' => 0,
        ]);

        $this->actingAs($this->staff)->get(route('suppliers.show', $supplier->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Suppliers/Show')
                ->where('supplier.name', 'Supplier Detail Utang')
                ->where('can_view_managerial', false)
                ->missing('debts')
                ->missing('debt_total')
            );

        $this->actingAs($this->manager)->get(route('suppliers.show', $supplier->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Suppliers/Show')
                ->where('can_view_managerial', true)
                ->where('debt_total', 550000)
                ->has('debts', 2)
                ->where('debts.0.purchase_number', 'PP-P5-UTANG-2')
                ->where('debts.0.remaining_amount', 250000)
                ->where('debts.0.due_date', null)
                ->where('debts.1.purchase_number', 'PP-P5-UTANG-1')
                ->where('debts.1.remaining_amount', 300000)
            );

        // Total detail sama dengan kolom utang daftar manajerial.
        $this->actingAs($this->manager)->get(route('suppliers.index', ['q' => 'Detail Utang']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('suppliers.data.0.debt_amount', 550000)
            );
    }

    #[Test]
    public function performa_mekanik_penghasilan_hanya_manajerial_termasuk_ekspor(): void
    {
        $mechanic = Mechanic::create([
            'name' => 'Mekanik Performa P5', 'status' => 'active',
            'hourly_rate' => 35000, 'commission_percentage' => 12.5,
            'source_code' => 'MK-PERF-1',
        ]);
        $customer = Customer::create(['name' => 'Pelanggan Performa', 'phone' => '081200000007']);
        ServiceOrder::create([
            'order_number' => 'SO-P5-PERF-1',
            'customer_id' => $customer->id,
            'mechanic_id' => $mechanic->id,
            'status' => 'completed',
            'total' => 400000, 'grand_total' => 400000, 'labor_cost' => 100000,
        ]);

        $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Mechanics/Dashboard')
                ->where('can_view_managerial', false)
                ->where('mechanics.0.total_service_orders', 1)
                ->missing('mechanics.0.total_earnings')
                ->missing('mechanics.0.total_labor_cost')
                ->missing('mechanics.0.average_order_value')
                ->missing('summary.total_earnings')
                ->missing('summary.average_earnings_per_mechanic')
            );

        $this->actingAs($this->staff)->get(route('mechanics.performance.show', $mechanic->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Mechanics/Performance')
                ->where('can_view_managerial', false)
                ->where('mechanic.source_code', 'MK-PERF-1')
                ->missing('mechanic.hourly_rate')
                ->missing('mechanic.commission_percentage')
                ->missing('stats.total_earnings')
                ->missing('stats.average_order_value')
                ->where('monthly_earnings', [])
                ->missing('service_orders.data.0.total')
            );

        $export = $this->actingAs($this->staff)
            ->getJson(route('mechanics.performance.export'))
            ->assertOk();
        $this->assertArrayNotHasKey('total_earnings', $export->json('0'));
        $csv = $this->actingAs($this->staff)
            ->get(route('mechanics.performance.export', ['format' => 'csv']))
            ->assertOk()
            ->streamedContent();
        $this->assertStringNotContainsString('Total Penghasilan', $csv);
        $this->assertStringNotContainsString('400000', $csv);

        $this->actingAs($this->manager)->get(route('mechanics.performance.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can_view_managerial', true)
                ->where('mechanics.0.total_earnings', 400000)
                ->where('summary.total_earnings', 400000)
            );
        $this->actingAs($this->manager)
            ->getJson(route('mechanics.performance.export'))
            ->assertOk()
            ->assertJsonPath('0.total_earnings', 400000);
    }
}
