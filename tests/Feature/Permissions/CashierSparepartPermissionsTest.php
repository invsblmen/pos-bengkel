<?php

namespace Tests\Feature\Permissions;

use App\Models\AuditLog;
use App\Models\CashDenomination;
use App\Models\CashTransaction;
use App\Models\Customer;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\PartStockMovement;
use App\Models\Service;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Paket permission kasir sparepart penuh, keputusan Dany 2026-12-31:
 * pembelian, opname hitung+ajukan, utang supplier; tanpa laporan
 * manajerial, ekspor, koreksi kas langsung, dan persetujuan opname.
 */
class CashierSparepartPermissionsTest extends TestCase
{
    use RefreshDatabase;

    private const CASHIER_PERMISSIONS = [
        'dashboard-access', 'customers-access', 'customers-create', 'customers-edit',
        'vehicles-access', 'vehicles-create', 'vehicles-edit',
        'appointments-access', 'appointments-create', 'appointments-update',
        'services-access', 'mechanics-access',
        'service-orders-access', 'service-orders-create', 'service-orders-update',
        'part-sales-access', 'part-sales-create', 'part-sales-show', 'part-sales-edit',
        'part-sales-warranty-claim', 'vouchers-use',
        'parts-access', 'parts-create', 'parts-update', 'part-categories-access',
        'suppliers-access', 'suppliers-create', 'suppliers-update',
        'part-purchases-access', 'part-purchases-create', 'part-purchases-update',
        'part-purchases-return', 'parts-stock-access', 'parts-stock-in',
        'parts-stock-out', 'parts-stock-adjust', 'parts-stock-opname',
        'part-stock-history-access', 'cash-management-access',
        'cash-management-record', 'cash-management-correction-request',
        'sdms.batch.view', 'sdms.batch.create', 'sdms.sync.retry',
    ];

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(RoleSeeder::class);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->cashier = User::factory()->create(['name' => 'Kasir Dummy']);
        $this->cashier->assignRole('cashier');
        $this->travelTo('2026-12-31 10:00:00');
    }

    #[Test]
    public function seed_kasir_persis_paket_final_idempoten_dan_mencabut_ekstra(): void
    {
        $role = Role::where('name', 'cashier')->firstOrFail();
        $this->assertSame(
            collect(self::CASHIER_PERMISSIONS)->sort()->values()->all(),
            $role->permissions->pluck('name')->sort()->values()->all()
        );

        // Permission ekstra manual tercabut saat seeder jalan lagi.
        $role->givePermissionTo('reports-access');
        $this->seed(RoleSeeder::class);
        $this->seed(RoleSeeder::class);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->assertFalse($this->cashier->fresh()->can('reports-access'));
        $this->assertSame(
            collect(self::CASHIER_PERMISSIONS)->sort()->values()->all(),
            Role::where('name', 'cashier')->firstOrFail()->permissions->pluck('name')->sort()->values()->all()
        );

        $super = Role::where('name', 'super-admin')->firstOrFail();
        $this->assertSame(Permission::count(), $super->permissions->count());
        foreach (['parts-stock-opname-approve', 'cash-management-correction-approve', 'service-orders-cancel-paid'] as $permission) {
            $this->assertTrue($super->hasPermissionTo($permission), $permission);
            $this->assertFalse($role->fresh()->hasPermissionTo($permission), $permission);
        }
    }

    #[Test]
    public function kasir_bisa_membuka_halaman_operasional_sparepart(): void
    {
        foreach ([
            'dashboard', 'customers.index', 'vehicles.index', 'appointments.calendar',
            'service-orders.index', 'part-sales.index', 'part-purchases.index',
            'suppliers.index', 'parts.index', 'part-stock-history.index',
            'part-stock-opname.index', 'cash-management.index', 'services.index',
            'mechanics.index',
        ] as $route) {
            $this->actingAs($this->cashier)->get(route($route))->assertOk();
        }
    }

    #[Test]
    public function kasir_ditolak_area_manajerial_dan_ekspor(): void
    {
        $voucher = \App\Models\Voucher::create(['code' => 'DUMMY-KASIR', 'name' => 'Voucher Dummy', 'is_active' => true, 'discount_type' => 'fixed', 'discount_value' => 1000]);
        $this->actingAs($this->cashier)->getJson(route('vouchers.usages.index', $voucher))->assertForbidden();
        $this->actingAs($this->cashier)->getJson(route('vouchers.usages.export', $voucher))->assertForbidden();
        foreach ([
            'reports.overall.index', 'reports.daily-finance.index',
            'reports.service-revenue.index', 'reports.mechanic-payroll.index',
            'reports.part-sales-profit.index', 'reports.parts-inventory.index',
            'reports.outstanding-payments.index', 'audit-logs.index',
            'users.index', 'roles.index', 'permissions.index',
            'settings.payments.edit', 'settings.business-profile.edit',
            'whatsapp.settings.edit', 'whatsapp.logs.index', 'sdms.auth.index',
            'vouchers.index',
            'part-purchases.export', 'part-sales.export',
            'part-sales.warranties.export', 'part-stock-history.export',
            'services.export', 'mechanics.performance.export', 'imports.index',
        ] as $route) {
            $this->actingAs($this->cashier)->getJson(route($route))->assertForbidden();
        }
    }

    #[Test]
    public function kasir_pembelian_terima_sebagian_bayar_utang_dan_retur_beralasan(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Kasir Dummy']);
        $part = Part::create([
            'part_number' => 'DUMMY-KASIR-1', 'name' => 'Kampas Kasir Dummy',
            'buy_price' => 30000, 'sell_price' => 50000, 'stock' => 0, 'status' => 'active',
        ]);

        $this->actingAs($this->cashier)->postJson(route('part-purchases.store'), [
            'supplier_id' => $supplier->id, 'purchase_date' => '2026-12-31',
            'due_date' => '2027-01-15', 'status' => 'ordered',
            'payment_method' => 'credit', 'applied_amount' => 0,
            'idempotency_key' => 'kasir-beli-1',
            'items' => [['part_id' => $part->id, 'quantity' => 4, 'unit_price' => 30000, 'margin_type' => 'percent', 'margin_value' => 20]],
        ])->assertSuccessful();
        $purchase = PartPurchase::firstOrFail();
        $detail = $purchase->details->firstOrFail();

        // Utang supplier terlihat kasir di master supplier.
        $this->actingAs($this->cashier)->get(route('suppliers.show', $supplier->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('can_view_managerial', true)->etc());

        // Terima sebagian 3 dari 4.
        $this->actingAs($this->cashier)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received', 'actual_delivery_date' => '2026-12-31',
            'items' => [['detail_id' => $detail->id, 'quantity' => 3, 'expected_received_quantity' => 0]],
        ])->assertSuccessful();
        $this->assertSame(3, (int) $part->fresh()->stock);

        // Bayar utang supplier sebagian.
        $this->actingAs($this->cashier)->postJson(route('part-purchases.update-payment', $purchase->id), [
            'applied_amount' => 30000, 'payment_method' => 'mixed',
            'transfer_destination' => 'transfer',
            'payment_meta' => ['non_cash_method' => 'transfer', 'non_cash_amount' => 30000],
        ])->assertSuccessful();
        $this->assertSame(30000, (int) $purchase->fresh()->paid_amount);

        // Retur tanpa alasan ditolak, beralasan berhasil dan tercatat audit.
        $this->actingAs($this->cashier)->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), [
            'quantity' => 1, 'reason' => '', 'idempotency_key' => 'retur-kasir-kosong',
        ])->assertUnprocessable();
        $this->actingAs($this->cashier)->postJson(route('part-purchases.details.return', [$purchase->id, $detail->id]), [
            'quantity' => 1, 'reason' => 'Barang rusak dummy', 'idempotency_key' => 'retur-kasir-1',
        ])->assertSuccessful();
        $this->assertSame(2, (int) $part->fresh()->stock);
        $this->assertTrue(AuditLog::where('actor_id', $this->cashier->id)
            ->where('reason', 'Barang rusak dummy')->exists());

        // Koreksi detail tetap bukan kasir.
        $this->actingAs($this->cashier)->postJson(route('part-purchases.details.correct', [$purchase->id, $detail->id]), [
            'quantity' => 2, 'unit_price' => 29000, 'reason' => 'Coba koreksi dummy',
            'idempotency_key' => 'koreksi-kasir-1',
        ])->assertForbidden();
    }

    #[Test]
    public function kasir_opname_hitung_ajukan_tetapi_tidak_menyetujui_sendiri(): void
    {
        $part = Part::create([
            'part_number' => 'DUMMY-OPNAME-1', 'name' => 'Part Opname Dummy',
            'buy_price' => 10000, 'sell_price' => 15000, 'stock' => 10,
            'rack_location' => 'A1', 'status' => 'active',
        ]);
        $this->actingAs($this->cashier)->post(route('part-stock-opname.store'), ['rack_location' => 'A1'])
            ->assertRedirect();
        $session = \App\Models\StockOpnameSession::firstOrFail();
        $this->actingAs($this->cashier)->post(route('part-stock-opname.count', $session), [
            'part_id' => $part->id, 'counted_stock' => 8, 'reason_code' => 'hilang', 'notes' => 'Selisih dummy',
        ])->assertRedirect();

        // Ajukan selisih tanpa alasan ditolak server.
        $this->actingAs($this->cashier)->postJson(route('part-stock-opname.submit', $session), [])
            ->assertUnprocessable();
        $this->actingAs($this->cashier)->post(route('part-stock-opname.submit', $session), [
            'audit_reason' => 'Selisih hitung dummy',
        ])->assertRedirect();
        $this->assertSame('pending_approval', $session->fresh()->status);
        $this->assertTrue(AuditLog::where('actor_id', $this->cashier->id)
            ->where('reason', 'Selisih hitung dummy')->exists());

        $this->actingAs($this->cashier)->postJson(route('part-stock-opname.approve', $session), [
            'audit_reason' => 'Setujui sendiri dummy',
        ])->assertForbidden();
        $this->assertSame(10, (int) $part->fresh()->stock);
    }

    #[Test]
    public function kasir_stok_masuk_keluar_beralasan_dan_reverse(): void
    {
        $part = Part::create([
            'part_number' => 'DUMMY-STOK-1', 'name' => 'Part Stok Dummy',
            'buy_price' => 10000, 'sell_price' => 15000, 'stock' => 5, 'status' => 'active',
        ]);
        $this->actingAs($this->cashier)->post(route('parts.stock.in.store'), [
            'part_id' => $part->id, 'qty' => 2, 'unit_price' => 10000,
            'reason_code' => 'stok_awal', 'notes' => 'Masuk dummy',
        ])->assertRedirect();
        $this->assertSame(7, (int) $part->fresh()->stock);

        // Keluar tanpa catatan alasan ditolak.
        $this->actingAs($this->cashier)->postJson(route('parts.stock.out.store'), [
            'part_id' => $part->id, 'qty' => 1, 'reason_code' => 'rusak', 'notes' => '',
        ])->assertUnprocessable();
        $this->actingAs($this->cashier)->post(route('parts.stock.out.store'), [
            'part_id' => $part->id, 'qty' => 1, 'reason_code' => 'rusak', 'notes' => 'Rusak dummy',
        ])->assertRedirect();
        $this->assertSame(6, (int) $part->fresh()->stock);

        $movement = PartStockMovement::where('part_id', $part->id)->latest('id')->firstOrFail();
        $this->actingAs($this->cashier)->postJson(route('part-stock-history.reverse', $movement), ['reason' => ''])
            ->assertUnprocessable();
        $this->actingAs($this->cashier)->post(route('part-stock-history.reverse', $movement), [
            'reason' => 'Salah catat dummy',
        ])->assertRedirect();
        $this->assertSame(7, (int) $part->fresh()->stock);
    }

    #[Test]
    public function kasir_kas_catat_dan_minta_koreksi_tetapi_tidak_koreksi_langsung(): void
    {
        $denomination = CashDenomination::firstOrCreate(['value' => 20000], ['is_active' => true]);
        $this->actingAs($this->cashier)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas kasir dummy', 'target_amount' => 20000,
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1]],
        ])->assertOk();
        $original = CashTransaction::firstOrFail();

        $this->actingAs($this->cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Nominal dummy salah',
        ])->assertOk();

        // Koreksi langsung, tolak permintaan, aliran pemilik, Cocokkan Laci: 403.
        $this->actingAs($this->cashier)->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Koreksi sendiri dummy',
        ])->assertForbidden();
        $this->actingAs($this->cashier)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => 'Tolak sendiri dummy',
        ])->assertForbidden();
        $this->actingAs($this->cashier)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'owner_deposit',
            'description' => 'Setoran pemilik dummy', 'target_amount' => 20000,
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1]],
        ])->assertForbidden();
        $this->actingAs($this->cashier)->postJson(route('cash-management.stock.update'), [
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1, 'expected_quantity' => 1]],
        ])->assertForbidden();
    }

    #[Test]
    public function kasir_booking_check_in_kendaraan_pelanggan_dan_voucher(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Kasir Dummy', 'phone' => '081200000001']);
        $this->actingAs($this->cashier)->patch(route('customers.update', $customer), [
            'name' => 'Pelanggan Kasir Dummy', 'phone' => '081200000002',
        ])->assertRedirect();
        $this->assertSame('081200000002', $customer->fresh()->phone);

        $this->actingAs($this->cashier)->postJson(route('vehicles.store'), [
            'customer_id' => $customer->id, 'plate_number' => 'AG1234XY',
            'brand' => 'Honda', 'model' => 'Beat',
        ])->assertSuccessful();
        $vehicle = Vehicle::firstOrFail();
        $this->actingAs($this->cashier)->patch(route('vehicles.update', $vehicle), [
            'customer_id' => $customer->id, 'plate_number' => 'AG1234XZ',
            'brand' => 'Honda', 'model' => 'Beat',
        ])->assertRedirect();

        $appointment = \App\Models\Appointment::create([
            'customer_id' => $customer->id, 'vehicle_id' => $vehicle->id,
            'plate_number' => 'AG1234XZ', 'complaint' => 'Servis berkala dummy',
            'scheduled_at' => '2026-12-31 09:00:00',
            'status' => \App\Models\Appointment::STATUS_SCHEDULED,
        ]);
        $this->actingAs($this->cashier)->get(route('appointments.check-in', $appointment->id))
            ->assertRedirect();

        // Pakai voucher boleh, mengelola voucher tidak.
        // Kode tidak ada memberi 422 validasi, bukan 403 permission.
        $this->actingAs($this->cashier)->postJson(route('vouchers.preview'), [
            'code' => 'TIDAKADA', 'items' => [],
        ])->assertUnprocessable();
        $this->actingAs($this->cashier)->getJson(route('vouchers.index'))->assertForbidden();
    }

    #[Test]
    public function diskon_manual_order_dan_penjualan_wajib_beralasan_tercatat_audit(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Diskon Dummy']);
        $service = Service::create(['code' => 'JASA-DISKON-DUMMY', 'title' => 'Jasa Diskon Dummy', 'price' => 100000, 'status' => 'active']);
        $payload = [
            'submission_token' => 'kasir-diskon-1', 'customer_id' => $customer->id,
            'odometer_km' => 1000, 'status' => 'pending',
            'items' => [['service_id' => $service->id, 'service_qty' => 1]],
            'discount_type' => 'fixed', 'discount_value' => 10000,
        ];
        $this->actingAs($this->cashier)->postJson(route('service-orders.store'), $payload)
            ->assertUnprocessable()->assertJsonValidationErrors('audit_reason');
        $this->actingAs($this->cashier)->postJson(route('service-orders.store'), $payload + [
            'audit_reason' => 'Langganan dummy',
        ])->assertSuccessful();
        $this->assertTrue(AuditLog::where('actor_id', $this->cashier->id)
            ->where('reason', 'Langganan dummy')->exists());

        $part = Part::create([
            'part_number' => 'DUMMY-DISKON-1', 'name' => 'Part Diskon Dummy',
            'buy_price' => 30000, 'sell_price' => 50000, 'stock' => 5, 'status' => 'active',
        ]);
        $salePayload = [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-31',
            'status' => 'completed', 'payment_method' => 'mixed', 'applied_amount' => 45000,
            'transfer_destination' => 'transfer',
            'payment_meta' => ['non_cash_method' => 'transfer', 'non_cash_amount' => 45000],
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50000]],
            'discount_type' => 'fixed', 'discount_value' => 5000,
        ];
        $this->actingAs($this->cashier)->postJson(route('part-sales.store'), $salePayload)
            ->assertUnprocessable()->assertJsonValidationErrors('audit_reason');
        $this->actingAs($this->cashier)->postJson(route('part-sales.store'), $salePayload + [
            'audit_reason' => 'Promo dummy',
        ])->assertSuccessful();
        $this->assertTrue(AuditLog::where('actor_id', $this->cashier->id)
            ->where('reason', 'Promo dummy')->exists());
    }

    #[Test]
    public function batal_order_tanpa_pembayaran_beralasan_ber_dp_hanya_manajerial(): void
    {
        $plain = ServiceOrder::create([
            'order_number' => 'SO-KASIR-1', 'status' => 'pending', 'odometer_km' => 10,
            'total' => 100000, 'paid_amount' => 0,
        ]);
        $this->actingAs($this->cashier)->postJson(route('service-orders.update-status', $plain->id), [
            'status' => 'cancelled',
        ])->assertUnprocessable();
        $this->actingAs($this->cashier)->postJson(route('service-orders.update-status', $plain->id), [
            'status' => 'cancelled', 'audit_reason' => 'Pelanggan batal dummy',
        ])->assertSuccessful();
        $this->assertSame('cancelled', $plain->fresh()->status);

        $paid = ServiceOrder::create([
            'order_number' => 'SO-KASIR-2', 'status' => 'pending', 'odometer_km' => 10,
            'total' => 100000, 'paid_amount' => 50000,
        ]);
        $this->actingAs($this->cashier)->postJson(route('service-orders.update-status', $paid->id), [
            'status' => 'cancelled', 'audit_reason' => 'Batal ber-DP dummy',
        ])->assertForbidden();
        $this->assertSame('pending', $paid->fresh()->status);

        $manager = User::factory()->create();
        $manager->givePermissionTo(['service-orders-update', 'service-orders-cancel-paid']);
        $this->actingAs($manager)->postJson(route('service-orders.update-status', $paid->id), [
            'status' => 'cancelled', 'audit_reason' => 'Batal ber-DP disetujui dummy',
        ])->assertSuccessful();
        $this->assertSame('cancelled', $paid->fresh()->status);
    }

    #[Test]
    public function kasir_tidak_bisa_hapus_master_atau_transaksi(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Hapus Dummy']);
        $part = Part::create(['name' => 'Part Hapus Dummy', 'sell_price' => 1000, 'stock' => 1]);
        $supplier = Supplier::create(['name' => 'Supplier Hapus Dummy']);
        $sale = PartSale::create([
            'sale_number' => 'SAL-KASIR-HAPUS', 'sale_date' => '2026-12-31',
            'status' => 'draft', 'grand_total' => 1000,
        ]);
        $this->actingAs($this->cashier)->deleteJson(route('customers.destroy', $customer))->assertForbidden();
        $this->actingAs($this->cashier)->deleteJson(route('parts.destroy', $part->id))->assertForbidden();
        $this->actingAs($this->cashier)->deleteJson(route('suppliers.destroy', $supplier->id))->assertForbidden();
        $this->actingAs($this->cashier)->deleteJson(route('part-sales.destroy', $sale))->assertForbidden();
    }
}
