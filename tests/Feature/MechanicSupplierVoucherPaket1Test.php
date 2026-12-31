<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartPurchaseOrder;
use App\Models\PartSale;
use App\Models\Service;
use App\Models\ServiceMechanicIncentive;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Voucher;
use App\Models\VoucherUsage;
use App\Services\WorkshopPricingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket 1 audit Mekanik/Supplier/Voucher: kebenaran uang dan riwayat.
 */
class MechanicSupplierVoucherPaket1Test extends TestCase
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
            'mechanics-access', 'mechanics-create', 'mechanics-update', 'mechanics-delete',
            'suppliers-access', 'suppliers-create', 'suppliers-update', 'suppliers-delete',
            'vouchers-access', 'vouchers-create', 'vouchers-edit', 'vouchers-delete',
            'service-orders-access', 'service-orders-create', 'service-orders-update',
            'part-sales-access', 'part-sales-create', 'part-sales-edit', 'part-sales-update',
            'part-purchases-access', 'part-purchases-create', 'part-purchases-update',
            'reports-access',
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

        $this->customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '081200000001']);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->customer->id,
            'plate_number' => 'AG1234XX', 'brand' => 'Honda', 'model' => 'Beat',
        ]);
        $this->service = Service::create([
            'code' => 'SVC-P1', 'title' => 'Servis Dummy', 'price' => 100000,
            'est_time_minutes' => 60, 'status' => 'active',
            'incentive_mode' => 'by_mechanic', 'default_incentive_percentage' => 0,
        ]);
    }

    private function mechanic(string $name, float $commission = 10, string $status = 'active'): Mechanic
    {
        return Mechanic::create([
            'name' => $name, 'status' => $status,
            'hourly_rate' => 50000, 'commission_percentage' => $commission,
        ]);
    }

    private function voucher(string $code, array $overrides = []): Voucher
    {
        return Voucher::create(array_merge([
            'code' => $code, 'name' => 'Voucher '.$code, 'is_active' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'quota_total' => 1, 'quota_used' => 0, 'limit_per_customer' => 1,
            'discount_type' => 'fixed', 'discount_value' => 10000,
            'scope' => 'transaction', 'min_purchase' => 0,
            'can_combine_with_discount' => true,
        ], $overrides));
    }

    private function orderPayload(array $overrides = []): array
    {
        return array_merge([
            'submission_token' => 'token-'.uniqid(),
            'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id,
            'odometer_km' => 15000,
            'status' => 'pending',
            'items' => [[
                'service_id' => $this->service->id,
                'service_discount_type' => 'none', 'service_discount_value' => 0,
                'parts' => [],
            ]],
        ], $overrides);
    }

    private function makePartWithStock(): Part
    {
        $supplier = Supplier::create(['name' => 'Supplier Stok Dummy']);
        $part = Part::create([
            'part_number' => 'P-P1', 'name' => 'Oli Dummy',
            'buy_price' => 50000, 'sell_price' => 100000, 'stock' => 10,
            'supplier_id' => $supplier->id, 'status' => 'active',
        ]);
        $purchase = PartPurchase::create([
            'purchase_number' => 'PP-P1', 'supplier_id' => $supplier->id,
            'purchase_date' => now()->toDateString(), 'status' => 'received',
            'total_amount' => 500000,
        ]);
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $part->id,
            'quantity' => 10, 'unit_price' => 50000, 'subtotal' => 500000,
        ]);

        return $part;
    }

    private function salePayload(Part $part, array $overrides = []): array
    {
        return array_merge([
            'customer_id' => $this->customer->id,
            'sale_date' => now()->toDateString(),
            'status' => 'draft',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 100000,
                'discount_type' => 'none', 'discount_value' => 0,
            ]],
            'discount_type' => 'none', 'discount_value' => 0,
            'tax_type' => 'none', 'tax_value' => 0,
        ], $overrides);
    }

    #[Test]
    public function kuota_voucher_kembali_saat_order_batal_idempotent_dan_bisa_dipakai_lagi(): void
    {
        $voucher = $this->voucher('BATAL1');

        $this->postJson(route('service-orders.store'), $this->orderPayload(['voucher_code' => 'BATAL1']))
            ->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);

        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'cancelled', 'audit_reason' => 'Batal dummy'])
            ->assertOk();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->assertSame(0, VoucherUsage::count());

        // Batal dua kali tidak mengembalikan kuota dua kali.
        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'cancelled'])
            ->assertOk();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        // Pemakaian ulang sesudah batal memotong lagi, termasuk batas pelanggan.
        $this->postJson(route('service-orders.store'), $this->orderPayload(['voucher_code' => 'BATAL1']))
            ->assertOk();
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
        $this->assertSame(1, VoucherUsage::count());
    }

    #[Test]
    public function kuota_voucher_kembali_saat_penjualan_batal_idempotent_dan_bisa_dipakai_lagi(): void
    {
        $part = $this->makePartWithStock();
        $voucher = $this->voucher('BATAL2');

        $this->postJson(route('part-sales.store'), $this->salePayload($part, [
            'status' => 'confirmed', 'voucher_code' => 'BATAL2',
        ]))->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);

        $this->postJson(route('part-sales.update-status', $sale->id), ['status' => 'cancelled', 'cancellation_reason' => 'Batal dummy'])
            ->assertSuccessful();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->assertSame(0, VoucherUsage::count());

        $this->postJson(route('part-sales.update-status', $sale->id), ['status' => 'cancelled'])
            ->assertSuccessful();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        $this->postJson(route('part-sales.store'), $this->salePayload($part, [
            'status' => 'confirmed', 'voucher_code' => 'BATAL2',
        ]))->assertSuccessful();
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
    }

    #[Test]
    public function hapus_mekanik_supplier_voucher_yang_sudah_dipakai_ditolak_yang_belum_boleh(): void
    {
        $mechanic = $this->mechanic('Mekanik Terpakai');
        ServiceOrder::create([
            'order_number' => 'SO-P1-DEL', 'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id, 'mechanic_id' => $mechanic->id,
            'status' => 'completed', 'odometer_km' => 15000,
            'total' => 100000, 'grand_total' => 100000,
        ]);
        $this->deleteJson(route('mechanics.destroy', $mechanic->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('mechanic');
        $this->assertDatabaseHas('mechanics', ['id' => $mechanic->id]);

        $unusedMechanic = $this->mechanic('Mekanik Belum Dipakai');
        $this->deleteJson(route('mechanics.destroy', $unusedMechanic->id))->assertOk();
        $this->assertDatabaseMissing('mechanics', ['id' => $unusedMechanic->id]);

        // Supplier ber-PO tanpa pembelian dan supplier di master part sama-sama terjaga.
        $poSupplier = Supplier::create(['name' => 'Supplier PO Dummy']);
        PartPurchaseOrder::create([
            'po_number' => 'PO-P1', 'supplier_id' => $poSupplier->id,
            'po_date' => now()->toDateString(), 'status' => 'pending', 'total_amount' => 100000,
        ]);
        $this->deleteJson(route('suppliers.destroy', $poSupplier->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('supplier');
        $this->assertDatabaseHas('suppliers', ['id' => $poSupplier->id]);

        $partSupplier = Supplier::create(['name' => 'Supplier Part Dummy']);
        Part::create([
            'part_number' => 'P-DEL', 'name' => 'Part Dummy', 'buy_price' => 1000,
            'sell_price' => 2000, 'stock' => 0, 'supplier_id' => $partSupplier->id,
            'status' => 'active',
        ]);
        $this->deleteJson(route('suppliers.destroy', $partSupplier->id))->assertUnprocessable();
        $this->assertDatabaseHas('suppliers', ['id' => $partSupplier->id]);

        $unusedSupplier = Supplier::create(['name' => 'Supplier Belum Dipakai']);
        $this->assertTrue((bool) $unusedSupplier->fresh()->is_active);
        $this->deleteJson(route('suppliers.destroy', $unusedSupplier->id))->assertOk();
        $this->assertDatabaseMissing('suppliers', ['id' => $unusedSupplier->id]);

        $usedVoucher = $this->voucher('TERPAKAI');
        VoucherUsage::create([
            'voucher_id' => $usedVoucher->id, 'customer_id' => $this->customer->id,
            'source_type' => ServiceOrder::class, 'source_id' => 999,
            'discount_amount' => 10000, 'used_at' => now(),
        ]);
        $this->deleteJson(route('vouchers.destroy', $usedVoucher->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('voucher');
        $this->assertDatabaseHas('vouchers', ['id' => $usedVoucher->id]);

        $unusedVoucher = $this->voucher('BELUMPAKAI');
        $this->deleteJson(route('vouchers.destroy', $unusedVoucher->id))->assertSuccessful();
        $this->assertDatabaseMissing('vouchers', ['id' => $unusedVoucher->id]);
    }

    #[Test]
    public function status_nonaktif_bisa_diatur_dan_hilang_dari_pilihan_baru_tetapi_order_lama_bisa_diedit(): void
    {
        $mechanic = $this->mechanic('Mekanik Lama');
        $otherInactive = $this->mechanic('Mekanik Nonaktif Lain', 10, 'inactive');

        $this->postJson(route('service-orders.store'), $this->orderPayload([
            'mechanic_id' => $mechanic->id,
        ]))->assertOk();
        $order = ServiceOrder::firstOrFail();

        // Nonaktifkan lewat endpoint yang dipakai UI edit mekanik.
        $this->patchJson(route('mechanics.update', $mechanic->id), [
            'name' => $mechanic->name, 'status' => 'inactive',
            'hourly_rate' => 50000, 'commission_percentage' => 10,
        ])->assertOk();
        $this->assertSame('inactive', $mechanic->fresh()->status);

        // Hilang dari pilihan order baru, tetap tampil di edit order lama.
        $createProps = $this->get(route('service-orders.create'))->viewData('page')['props'];
        $this->assertNotContains($mechanic->id, collect($createProps['mechanics'])->pluck('id')->all());
        $editProps = $this->get(route('service-orders.edit', $order->id))->viewData('page')['props'];
        $this->assertContains($mechanic->id, collect($editProps['mechanics'])->pluck('id')->all());

        // Order baru tidak bisa memilih mekanik nonaktif.
        $this->postJson(route('service-orders.store'), $this->orderPayload([
            'mechanic_id' => $otherInactive->id,
        ]))->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');

        // Edit order lama tanpa mengganti mekanik nonaktif tetap bisa.
        $this->putJson(route('service-orders.update', $order->id), $this->orderPayload([
            'mechanic_id' => $mechanic->id,
        ]))->assertOk();
        $this->assertSame($mechanic->id, (int) $order->fresh()->mechanic_id);

        // Mengganti ke mekanik nonaktif lain ditolak.
        $this->putJson(route('service-orders.update', $order->id), $this->orderPayload([
            'mechanic_id' => $otherInactive->id,
        ]))->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');
    }

    #[Test]
    public function supplier_nonaktif_hilang_dari_pencarian_pembelian_dan_ditolak_di_transaksi_baru(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Akan Nonaktif']);
        $part = Part::create([
            'part_number' => 'P-SUP', 'name' => 'Part Supplier', 'buy_price' => 50000,
            'sell_price' => 100000, 'stock' => 0, 'status' => 'active',
        ]);
        $purchasePayload = [
            'supplier_id' => $supplier->id,
            'purchase_date' => now()->toDateString(), 'status' => 'pending',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50000,
                'discount_type' => 'none', 'discount_value' => 0,
                'margin_type' => 'percent', 'margin_value' => 10,
            ]],
            'discount_type' => 'none', 'discount_value' => 0,
            'tax_type' => 'none', 'tax_value' => 0,
        ];

        $this->postJson(route('part-purchases.store'), $purchasePayload)->assertSuccessful();
        $purchase = PartPurchase::firstOrFail();

        $this->patchJson(route('suppliers.update', $supplier->id), [
            'name' => $supplier->name, 'is_active' => false,
        ])->assertOk();
        $this->assertFalse((bool) $supplier->fresh()->is_active);

        $search = $this->getJson(route('catalog.search.suppliers', ['q' => 'Akan Nonaktif']))
            ->assertOk()->json('data');
        $this->assertSame([], $search);

        // Pembelian baru dengan supplier nonaktif ditolak.
        $this->postJson(route('part-purchases.store'), $purchasePayload)
            ->assertUnprocessable()->assertJsonValidationErrors('supplier_id');

        // Edit pembelian lama tanpa mengganti supplier tetap bisa.
        $this->putJson(route('part-purchases.update', $purchase->id), $purchasePayload)
            ->assertSuccessful();
        $this->assertSame($supplier->id, (int) $purchase->fresh()->supplier_id);
    }

    #[Test]
    public function voucher_nonaktif_hilang_dari_kasir_tetapi_draf_lama_bisa_diedit_tanpa_mengganti(): void
    {
        $part = $this->makePartWithStock();
        $voucher = $this->voucher('NONAKTIF1', ['quota_total' => 5, 'limit_per_customer' => 5]);

        $this->postJson(route('part-sales.store'), $this->salePayload($part, [
            'voucher_code' => 'NONAKTIF1',
        ]))->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        $voucher->update(['is_active' => false]);

        // Saran kasir dari endpoint preview tidak menawarkan voucher
        // nonaktif; snapshot di draf lama tetap terbawa ke form edit.
        $preview = $this->postJson(route('vouchers.preview'), [
            'customer_id' => $this->customer->id,
            'items' => [['type' => 'part', 'id' => $part->id, 'amount' => 100000]],
        ])->assertOk();
        $this->assertNotContains('NONAKTIF1', collect($preview->json('suggestions'))->pluck('code')->all());
        $editProps = $this->get(route('part-sales.edit', $sale->id))->viewData('page')['props'];
        $this->assertSame('NONAKTIF1', $editProps['sale']['voucher_code']);
        $this->assertSame(10000, (int) $editProps['sale']['voucher_discount_amount']);

        // Transaksi baru tidak bisa memakai voucher nonaktif.
        $this->postJson(route('part-sales.store'), $this->salePayload($part, [
            'voucher_code' => 'NONAKTIF1',
        ]))->assertUnprocessable()->assertJsonValidationErrors('voucher_code');

        // Edit draf lama mempertahankan voucher yang sama tetap bisa;
        // kuota draf belum terpotong sampai keluar dari draf.
        $this->putJson(route('part-sales.update', $sale->id), $this->salePayload($part, [
            'voucher_code' => 'NONAKTIF1',
        ]))->assertSuccessful();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->assertSame('NONAKTIF1', $sale->fresh()->voucher_code);
    }

    #[Test]
    public function server_mewajibkan_mekanik_saat_mulai_dikerjakan_dan_tidak_bisa_selesai_tanpa_mekanik(): void
    {
        // Buat order boleh kosong.
        $this->postJson(route('service-orders.store'), $this->orderPayload())->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->assertNull($order->mechanic_id);

        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'in_progress'])
            ->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');
        $this->assertSame('pending', $order->fresh()->status);

        $mechanic = $this->mechanic('Mekanik Mulai');
        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress', 'mechanic_id' => $mechanic->id,
        ])->assertOk();

        // Edit penuh tidak bisa mengosongkan mekanik order yang dikerjakan.
        $this->putJson(route('service-orders.update', $order->id), $this->orderPayload([
            'mechanic_id' => null,
        ]))->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');

        // Order lama yang terlanjur dikerjakan tanpa mekanik tidak bisa
        // lanjut siap diambil atau selesai sebelum mekanik dipilih.
        $legacyId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-P1-LEGACY', 'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id, 'status' => 'in_progress',
            'odometer_km' => 15000, 'total' => 0, 'grand_total' => 0,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach (['ready_to_pickup', 'completed'] as $status) {
            $this->postJson(route('service-orders.update-status', $legacyId), ['status' => $status])
                ->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');
        }
        $this->assertSame('in_progress', ServiceOrder::find($legacyId)->status);
    }

    #[Test]
    public function komisi_dihitung_ulang_saat_mekanik_ditetapkan_diganti_dan_dikunci_saat_selesai(): void
    {
        $mechanicA = $this->mechanic('Mekanik A', 10);
        $mechanicB = $this->mechanic('Mekanik B', 20);
        // Override per mekanik untuk A menang; B memakai komisi mekaniknya
        // karena default jasa 0 tidak memblokir.
        ServiceMechanicIncentive::create([
            'service_id' => $this->service->id, 'mechanic_id' => $mechanicA->id,
            'incentive_percentage' => 15,
        ]);
        $this->assertSame(20.0, WorkshopPricingService::resolveIncentivePercentage(
            $this->service->load('mechanicIncentives'), $mechanicB
        ));

        $this->postJson(route('service-orders.store'), $this->orderPayload())->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->assertSame(0, (int) $order->details()->first()->incentive_amount);
        $this->assertSame(100000, (int) $order->grand_total);

        // Ditetapkan saat mulai dikerjakan: komisi A 15% dari override,
        // harga tagihan konsumen tetap sama.
        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress', 'mechanic_id' => $mechanicA->id,
        ])->assertOk();
        $order->refresh();
        $this->assertSame(15000, (int) $order->details()->first()->incentive_amount);
        $this->assertSame(100000, (int) $order->grand_total);

        // Diganti ke B: komisi ikut mekanik terakhir, pergantian tercatat.
        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress', 'mechanic_id' => $mechanicB->id,
        ])->assertOk();
        $order->refresh();
        $this->assertSame($mechanicB->id, (int) $order->mechanic_id);
        $this->assertSame(20000, (int) $order->details()->first()->incentive_amount);
        $this->assertSame(100000, (int) $order->grand_total);
        $this->assertDatabaseHas('service_order_status_histories', [
            'service_order_id' => $order->id,
            'notes' => 'Mekanik diganti dari Mekanik A ke Mekanik B.',
        ]);

        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'completed'])
            ->assertOk();

        // Sesudah selesai mekanik tidak bisa diganti lewat jalur mana pun.
        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'completed', 'mechanic_id' => $mechanicA->id,
        ])->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');
        $this->putJson(route('service-orders.update', $order->id), $this->orderPayload([
            'mechanic_id' => $mechanicA->id,
        ]))->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');

        // Komisi master berubah sesudah selesai tidak mengubah yang terkunci,
        // termasuk saat order selesai diedit tanpa mengganti mekanik.
        $mechanicB->update(['commission_percentage' => 50]);
        $this->putJson(route('service-orders.update', $order->id), $this->orderPayload([
            'mechanic_id' => $mechanicB->id,
        ]))->assertOk();
        $order->refresh();
        $this->assertSame(20000, (int) $order->details()->first()->incentive_amount);
        $this->assertSame(100000, (int) $order->grand_total);
    }

    #[Test]
    public function order_lama_tanpa_mekanik_tampil_sebagai_tanpa_mekanik_di_laporan(): void
    {
        $mechanic = $this->mechanic('Mekanik Laporan');
        foreach ([null, $mechanic->id] as $index => $mechanicId) {
            $orderId = DB::table('service_orders')->insertGetId([
                'order_number' => 'SO-P1-LAP-'.$index,
                'customer_id' => $this->customer->id, 'vehicle_id' => $this->vehicle->id,
                'mechanic_id' => $mechanicId, 'status' => 'completed',
                'odometer_km' => 15000, 'total' => 100000, 'grand_total' => 100000,
                'labor_cost' => 100000, 'material_cost' => 0,
                'standard_minutes_snapshot' => 60,
                'mechanic_rate_snapshot' => $mechanicId ? 50000 : null,
                'actual_finish_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('service_order_details')->insert([
                'service_order_id' => $orderId, 'service_id' => $this->service->id,
                'qty' => 1, 'price' => 100000, 'amount' => 100000,
                'final_amount' => 100000, 'incentive_percentage' => 5,
                'incentive_amount' => 5000,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        $params = ['start_date' => now()->subDay()->toDateString(), 'end_date' => now()->addDay()->toDateString()];

        $payroll = $this->get(route('reports.mechanic-payroll.index', $params))
            ->assertOk()->viewData('page')['props']['mechanics'];
        $tanpa = collect($payroll)->firstWhere('name', 'Tanpa Mekanik');
        $this->assertNotNull($tanpa);
        $this->assertSame(1, (int) $tanpa['total_orders']);
        $this->assertSame(5000, (int) $tanpa['incentive_amount']);
        $this->assertSame(60, (int) $tanpa['estimated_work_minutes']);

        $productivity = $this->get(route('reports.mechanic-productivity.index', $params))
            ->assertOk()->viewData('page')['props']['mechanics'];
        $tanpaProduktivitas = collect($productivity)->firstWhere('name', 'Tanpa Mekanik');
        $this->assertNotNull($tanpaProduktivitas);
        $this->assertSame(1, (int) $tanpaProduktivitas['total_orders']);
        $this->assertSame(100000, (int) $tanpaProduktivitas['total_revenue']);
    }
}
