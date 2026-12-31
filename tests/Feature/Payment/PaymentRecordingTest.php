<?php

namespace Tests\Feature\Payment;

use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\PaymentRecord;
use App\Models\ServiceOrder;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Buku pembayaran satu pintu: DP formulir masuk laci, klaim klien
 * diverifikasi server, batal membalik kas, opname basi ditolak.
 */
class PaymentRecordingTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $mechanicId;

    private int $serviceId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'service-orders-create', 'service-orders-update', 'service-orders-delete',
            'part-purchases-create', 'part-purchases-update',
            'part-sales-create', 'part-sales-edit',
            'cash-management-access', 'cash-management-record', 'cash-management-correction-approve', 'service-orders-cancel-paid', 'reports-access',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        foreach (['cashier', 'super-admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::pluck('name')->all());
        $this->actingAs($this->user);

        $now = '2026-12-14 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '+6281234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG1234XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy', 'hourly_rate' => 50000,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-DUMMY', 'title' => 'Servis Berkala Dummy',
            'price' => 100000, 'est_time_minutes' => 45,
            'created_at' => $now, 'updated_at' => $now,
        ]);

        foreach ([100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000] as $value) {
            $denomination = CashDenomination::firstOrCreate(['value' => $value], ['is_active' => true]);
            DB::table('cash_drawer_denominations')->updateOrInsert(
                ['denomination_id' => $denomination->id],
                ['quantity' => 0, 'created_at' => $now, 'updated_at' => $now]
            );
        }
    }

    private function denomId(int $value): int
    {
        return (int) CashDenomination::where('value', $value)->value('id');
    }

    private function setDrawer(int $value, int $quantity): void
    {
        CashDrawerDenomination::where('denomination_id', $this->denomId($value))
            ->update(['quantity' => $quantity]);
    }

    private function drawerQty(int $value): int
    {
        return (int) CashDrawerDenomination::where('denomination_id', $this->denomId($value))
            ->value('quantity');
    }

    private function breakdown(array $valueQty): array
    {
        return collect($valueQty)->map(fn ($qty, $value) => [
            'denomination_id' => $this->denomId((int) $value),
            'value' => (int) $value,
            'quantity' => $qty,
        ])->values()->all();
    }

    private function makeOrder(int $grandTotal, string $status = 'pending', int $paid = 0): ServiceOrder
    {
        return ServiceOrder::create([
            'order_number' => 'SO-TEST-' . uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'status' => $status,
            'odometer_km' => 15000,
            'total' => $grandTotal,
            'grand_total' => $grandTotal,
            'paid_amount' => $paid,
            'payment_method' => 'cash',
        ]);
    }

    #[Test]
    public function dp_cash_formulir_service_order_masuk_laci_dan_buku(): void
    {
        $this->postJson(route('service-orders.store'), [
            'submission_token' => 'token-' . uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'status' => 'pending',
            'payment_method' => 'cash',
            'applied_amount' => 50000,
            'paid_amount' => 50000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'non_cash_amount' => 0,
                'total_due' => 100000,
                'total_paid' => 50000,
            ],
            'items' => [[
                'service_id' => $this->serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]],
        ])->assertOk();

        $order = ServiceOrder::first();
        $this->assertSame(50000, (int) $order->paid_amount);
        $this->assertSame('partial', $order->payment_status);
        $this->assertSame(1, $this->drawerQty(50000));

        $record = PaymentRecord::first();
        $this->assertNotNull($record);
        $this->assertSame('in', $record->direction);
        $this->assertSame(50000, (int) $record->applied_amount);
        $this->assertSame(50000, (int) $record->cash_received);
        $this->assertNotNull($order->payment_meta['payment_received_at'] ?? null);

        $this->assertDatabaseHas('cash_transactions', [
            'transaction_type' => 'income',
            'source' => 'service-order-payment',
            'amount' => 50000,
        ]);
    }

    #[Test]
    public function dp_qris_sebagian_tanpa_menyentuh_laci(): void
    {
        $order = $this->makeOrder(100000);

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'credit',
            'transfer_destination' => 'qris',
            'applied_amount' => 30000,
            'payment_meta' => [
                'payment_method' => 'credit',
                'non_cash_method' => 'qris',
                'non_cash_amount' => 30000,
                'total_due' => 100000,
                'total_paid' => 30000,
            ],
        ])->assertOk();

        $order->refresh();
        $this->assertSame(30000, (int) $order->paid_amount);
        $this->assertSame('partial', $order->payment_status);
        $this->assertSame(0, CashTransaction::count());

        $record = PaymentRecord::first();
        $this->assertSame('credit', $record->method);
        $this->assertSame('qris', $record->non_cash_method);
        $this->assertSame(30000, (int) $record->non_cash_amount);
        $this->assertSame(0, (int) $record->cash_received);
    }

    #[Test]
    public function pembayaran_campuran_kembalian_dari_porsi_tunai(): void
    {
        $order = $this->makeOrder(75000);
        $this->setDrawer(20000, 1);
        $this->setDrawer(5000, 1);

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'mixed',
            'transfer_destination' => 'qris',
            'payment_amount' => 50000,
            'applied_amount' => 75000,
            'received_denominations' => $this->breakdown([50000 => 1]),
            'payment_meta' => [
                'payment_method' => 'mixed',
                'non_cash_method' => 'qris',
                'non_cash_amount' => 50000,
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'cash_change_amount' => 25000,
                'total_due' => 75000,
                'total_paid' => 75000,
            ],
        ])->assertOk();

        $order->refresh();
        $this->assertSame(75000, (int) $order->paid_amount);
        $this->assertSame('paid', $order->payment_status);
        // Tunai 50.000 masuk, kembalian 25.000 dari porsi tunai saja.
        $this->assertSame(1, $this->drawerQty(50000));
        $this->assertSame(0, $this->drawerQty(20000));
        $this->assertSame(0, $this->drawerQty(5000));

        $record = PaymentRecord::first();
        $this->assertSame(25000, (int) $record->change_amount);
        $this->assertSame(50000, (int) $record->non_cash_amount);
    }

    #[Test]
    public function klaim_applied_melebihi_pecahan_ditolak(): void
    {
        $order = $this->makeOrder(100000);

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 50000,
            'applied_amount' => 100000,
            'received_denominations' => $this->breakdown([50000 => 1]),
            'payment_meta' => ['payment_method' => 'cash'],
        ])->assertUnprocessable();

        $this->assertSame(0, (int) $order->fresh()->paid_amount);
        $this->assertSame(0, PaymentRecord::count());
        $this->assertSame(0, $this->drawerQty(50000));
    }

    #[Test]
    public function pembulatan_manual_berlebihan_ditolak_dan_yang_sah_diterima(): void
    {
        $order = $this->makeOrder(75300);

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 74000,
            'applied_amount' => 74000,
            'received_denominations' => $this->breakdown([50000 => 1, 20000 => 1, 2000 => 2]),
            'payment_meta' => [
                'payment_method' => 'cash',
                'manual_rounding_enabled' => true,
                'payable_total_after_manual_rounding' => 74000,
                'total_due' => 75300,
            ],
        ])->assertUnprocessable();
        $this->assertSame(75300, (int) $order->fresh()->grand_total);
        $this->assertSame(0, PaymentRecord::count());

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 75000,
            'applied_amount' => 75000,
            'received_denominations' => $this->breakdown([50000 => 1, 20000 => 1, 5000 => 1]),
            'payment_meta' => [
                'payment_method' => 'cash',
                'manual_rounding_enabled' => true,
                'payable_total_after_manual_rounding' => 75000,
                'total_due' => 75300,
            ],
        ])->assertOk();

        $order->refresh();
        $this->assertSame(75000, (int) $order->grand_total);
        $this->assertSame(75000, (int) $order->paid_amount);
        $this->assertSame(300, (int) PaymentRecord::first()->manual_rounding_amount);
    }

    #[Test]
    public function kembalian_tidak_pas_ditolak_tanpa_mutasi(): void
    {
        $order = $this->makeOrder(75000);

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 100000,
            'applied_amount' => 75000,
            'received_denominations' => $this->breakdown([100000 => 1]),
            'payment_meta' => ['payment_method' => 'cash'],
        ])->assertUnprocessable();

        $this->assertSame(0, (int) $order->fresh()->paid_amount);
        $this->assertSame(0, PaymentRecord::count());
        $this->assertSame(0, CashTransaction::count());
        $this->assertSame(0, $this->drawerQty(100000));
    }

    #[Test]
    public function batal_order_membalik_kas(): void
    {
        $order = $this->makeOrder(100000);
        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 50000,
            'applied_amount' => 50000,
            'received_denominations' => $this->breakdown([50000 => 1]),
            'payment_meta' => ['payment_method' => 'cash'],
        ])->assertOk();
        $this->assertSame(1, $this->drawerQty(50000));

        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'cancelled', 'audit_reason' => 'Batal dummy',
        ])->assertOk();

        $order->refresh();
        $this->assertSame('cancelled', $order->status);
        $this->assertSame(0, (int) $order->paid_amount);
        $this->assertSame(0, $this->drawerQty(50000));

        $reversal = PaymentRecord::where('applied_amount', '<', 0)->first();
        $this->assertNotNull($reversal);
        $this->assertSame(-50000, (int) $reversal->applied_amount);
        $this->assertNotNull($reversal->reversal_of_id);
    }

    #[Test]
    public function order_batal_tidak_bisa_dibayar(): void
    {
        $order = $this->makeOrder(100000, 'cancelled');

        $this->postJson(route('service-orders.update-payment', $order->id), [
            'payment_method' => 'cash',
            'payment_amount' => 50000,
            'applied_amount' => 50000,
            'received_denominations' => $this->breakdown([50000 => 1]),
            'payment_meta' => ['payment_method' => 'cash'],
        ])->assertUnprocessable();

        $this->assertSame(0, PaymentRecord::count());
    }

    #[Test]
    public function opname_basi_ditolak_dan_yang_cocok_tercatat_arahnya(): void
    {
        $this->setDrawer(50000, 2);

        $this->postJson(route('cash-management.stock.update'), [
            'denominations' => [[
                'denomination_id' => $this->denomId(50000),
                'quantity' => 5,
                'expected_quantity' => 1,
            ]],
        ])->assertUnprocessable();
        $this->assertSame(2, $this->drawerQty(50000));

        $this->postJson(route('cash-management.stock.update'), [
            'denominations' => [[
                'denomination_id' => $this->denomId(50000),
                'quantity' => 1,
                'expected_quantity' => 2,
            ]],
            'description' => 'Opname dummy',
        ])->assertOk();

        $this->assertSame(1, $this->drawerQty(50000));
        $transaction = CashTransaction::where('source', 'manual-stock-adjustment')->first();
        $this->assertSame(50000, (int) $transaction->amount);
        $this->assertSame(-50000, (int) $transaction->meta['net_adjustment']);
        $this->assertSame('out', $transaction->meta['direction']);
    }

    #[Test]
    public function tukar_pecahan_duplikat_digabung_dan_tidak_negatif(): void
    {
        $this->setDrawer(50000, 1);
        $this->setDrawer(10000, 2);

        // Duplikat 50.000 x1 dua baris = 100.000 keluar, stok hanya 1.
        $this->postJson(route('cash-management.exchange'), [
            'cash_out' => [
                ['denomination_id' => $this->denomId(50000), 'quantity' => 1],
                ['denomination_id' => $this->denomId(50000), 'quantity' => 1],
            ],
            'cash_in' => [
                ['denomination_id' => $this->denomId(100000), 'quantity' => 1],
            ],
        ])->assertUnprocessable();
        $this->assertSame(1, $this->drawerQty(50000));
        $this->assertSame(0, $this->drawerQty(100000));

        // Duplikat sah digabung: 10.000 x1 dua baris ditukar 20.000 x1.
        $this->postJson(route('cash-management.exchange'), [
            'cash_out' => [
                ['denomination_id' => $this->denomId(10000), 'quantity' => 1],
                ['denomination_id' => $this->denomId(10000), 'quantity' => 1],
            ],
            'cash_in' => [
                ['denomination_id' => $this->denomId(20000), 'quantity' => 1],
            ],
        ])->assertOk();
        $this->assertSame(0, $this->drawerQty(10000));
        $this->assertSame(1, $this->drawerQty(20000));
    }

    #[Test]
    public function idempotensi_dobel_tidak_dobel(): void
    {
        $order = $this->makeOrder(100000);
        $payload = [
            'payment_method' => 'cash',
            'payment_amount' => 50000,
            'applied_amount' => 50000,
            'received_denominations' => $this->breakdown([50000 => 1]),
            'payment_meta' => ['payment_method' => 'cash'],
            'idempotency_key' => 'uji-idempoten-1',
        ];

        $this->postJson(route('service-orders.update-payment', $order->id), $payload)->assertOk();
        $this->postJson(route('service-orders.update-payment', $order->id), $payload)->assertOk();

        $this->assertSame(50000, (int) $order->fresh()->paid_amount);
        $this->assertSame(1, PaymentRecord::count());
        $this->assertSame(1, $this->drawerQty(50000));
    }

    #[Test]
    public function pembelian_cash_formulir_mengurangi_laci(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Dummy']);
        $part = Part::create(['name' => 'Part Dummy', 'stock' => 0, 'sell_price' => 100000]);
        $this->setDrawer(50000, 1);
        $this->setDrawer(20000, 1);
        $this->setDrawer(5000, 1);

        $this->postJson(route('part-purchases.store'), [
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14',
            'payment_method' => 'cash',
            'applied_amount' => 75000,
            'paid_amount' => 75000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1, 20000 => 1, 5000 => 1]),
                'cash_received_total' => 75000,
                'non_cash_amount' => 0,
                'total_due' => 75000,
                'total_paid' => 75000,
            ],
            'items' => [[
                'part_id' => $part->id,
                'quantity' => 1,
                'unit_price' => 75000,
                'margin_type' => 'percent',
                'margin_value' => 0,
            ]],
        ])->assertOk();

        $purchase = PartPurchase::first();
        $this->assertSame(75000, (int) $purchase->paid_amount);
        $this->assertSame(0, $this->drawerQty(50000));
        $this->assertSame(0, $this->drawerQty(20000));
        $this->assertSame(0, $this->drawerQty(5000));

        $record = PaymentRecord::first();
        $this->assertSame('out', $record->direction);
        $this->assertSame(75000, (int) $record->applied_amount);
        $this->assertDatabaseHas('cash_transactions', [
            'transaction_type' => 'expense',
            'source' => 'part-purchase-payment',
            'amount' => 75000,
        ]);
    }

    #[Test]
    public function snapshot_gaji_terisi_saat_selesai_dan_dikosongkan_saat_dibuka(): void
    {
        $secondServiceId = DB::table('services')->insertGetId([
            'code' => 'SVC-DUMMY-2', 'title' => 'Jasa Dummy Kedua',
            'price' => 50000, 'est_time_minutes' => 30,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $order = $this->makeOrder(150000, 'in_progress');
        foreach ([$this->serviceId, $secondServiceId] as $serviceId) {
            DB::table('service_order_details')->insert([
                'service_order_id' => $order->id,
                'service_id' => $serviceId,
                'qty' => 1, 'price' => 0, 'amount' => 0, 'final_amount' => 0,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'completed',
        ])->assertOk();

        $order->refresh();
        $this->assertSame(75, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);

        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress',
        ])->assertOk();
        $order->refresh();
        $this->assertNull($order->standard_minutes_snapshot);
        $this->assertNull($order->mechanic_rate_snapshot);

        DB::table('mechanics')->where('id', $this->mechanicId)->update(['hourly_rate' => 60000]);
        $this->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'completed',
        ])->assertOk();
        $this->assertSame(60000, (int) $order->fresh()->mechanic_rate_snapshot);
    }

    #[Test]
    public function edit_menurunkan_paid_membalik_sebagian(): void
    {
        $this->setDrawer(10000, 3);
        $this->postJson(route('service-orders.store'), [
            'submission_token' => 'token-' . uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'status' => 'pending',
            'payment_method' => 'cash',
            'applied_amount' => 50000,
            'paid_amount' => 50000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'non_cash_amount' => 0,
                'total_due' => 100000,
                'total_paid' => 50000,
            ],
            'items' => [[
                'service_id' => $this->serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]],
        ])->assertOk();
        $order = ServiceOrder::first();

        $this->putJson(route('service-orders.update', $order->id), [
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'payment_method' => 'cash',
            'applied_amount' => 20000,
            'paid_amount' => 20000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([20000 => 1]),
                'cash_received_total' => 20000,
                'non_cash_amount' => 0,
                'total_due' => 100000,
                'total_paid' => 20000,
            ],
            'items' => [[
                'service_id' => $this->serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]],
        ])->assertOk();

        $this->assertSame(20000, (int) $order->fresh()->paid_amount);
        $reversal = PaymentRecord::where('applied_amount', '<', 0)->first();
        $this->assertNotNull($reversal);
        $this->assertSame(-30000, (int) $reversal->applied_amount);
        // Refund tunai 30.000 dibentuk dari stok 10.000 x3.
        $this->assertSame(0, $this->drawerQty(10000));
        $this->assertSame(1, $this->drawerQty(50000));
    }

    #[Test]
    public function settle_tanpa_payable_ditolak_dan_terikat_payable_berhasil(): void
    {
        $this->postJson(route('cash-management.sale.settle'), [
            'total_due' => 50000,
            'received' => $this->breakdown([50000 => 1]),
        ])->assertUnprocessable()->assertJson(['success' => false]);
        $this->assertSame(0, $this->drawerQty(50000));

        $order = $this->makeOrder(50000);
        $this->postJson(route('cash-management.sale.settle'), [
            'total_due' => 50000,
            'service_order_id' => $order->id,
            'received' => $this->breakdown([50000 => 1]),
        ])->assertOk()->assertJson(['success' => true]);

        $this->assertSame(50000, (int) $order->fresh()->paid_amount);
        $this->assertSame(1, $this->drawerQty(50000));
        $this->assertSame(1, PaymentRecord::count());
    }

    #[Test]
    public function transaksi_manual_nol_dan_pengeluaran_tanpa_keterangan_ditolak(): void
    {
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income',
            'description' => 'Dummy',
            'denominations' => [['denomination_id' => $this->denomId(50000), 'quantity' => 0]],
        ])->assertUnprocessable();

        $this->setDrawer(50000, 1);
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'expense',
            'denominations' => [['denomination_id' => $this->denomId(50000), 'quantity' => 1]],
        ])->assertUnprocessable();
        $this->assertSame(1, $this->drawerQty(50000));
    }

    #[Test]
    public function dp_cash_formulir_penjualan_masuk_laci(): void
    {
        $part = Part::create(['name' => 'Part Jual Dummy', 'stock' => 5, 'sell_price' => 100000]);

        $this->postJson(route('part-sales.store'), [
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => 'waiting_stock',
            'payment_method' => 'cash',
            'paid_amount' => 50000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1]),
                'cash_received_total' => 50000,
                'non_cash_amount' => 0,
                'total_due' => 100000,
                'total_paid' => 50000,
            ],
            'items' => [[
                'part_id' => $part->id,
                'quantity' => 1,
                'unit_price' => 100000,
            ]],
        ])->assertCreated();

        $sale = PartSale::first();
        $this->assertSame(50000, (int) $sale->paid_amount);
        $this->assertSame(1, $this->drawerQty(50000));
        $this->assertSame(1, PaymentRecord::where('payable_type', PartSale::class)->count());
    }

    #[Test]
    public function pembulatan_manual_formulir_tercatat_di_buku(): void
    {
        $serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-BULAT', 'title' => 'Jasa Bulat Dummy',
            'price' => 75300, 'est_time_minutes' => 30,
            'created_at' => now(), 'updated_at' => now(),
        ]);

        $this->postJson(route('service-orders.store'), [
            'submission_token' => 'token-' . uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'status' => 'pending',
            'payment_method' => 'cash',
            'applied_amount' => 75000,
            'paid_amount' => 75000,
            'payment_meta' => [
                'payment_method' => 'cash',
                'cash_breakdown' => $this->breakdown([50000 => 1, 20000 => 1, 5000 => 1]),
                'cash_received_total' => 75000,
                'non_cash_amount' => 0,
                'manual_rounding_enabled' => true,
                'payable_total_after_manual_rounding' => 75000,
                'total_due' => 75300,
                'total_paid' => 75000,
            ],
            'items' => [[
                'service_id' => $serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]],
        ])->assertOk();

        $order = ServiceOrder::first();
        $this->assertSame(75000, (int) $order->grand_total);
        $this->assertSame(75000, (int) $order->paid_amount);
        $this->assertSame(300, (int) PaymentRecord::first()->manual_rounding_amount);
    }
}
