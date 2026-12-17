<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Contoh satu hari definisi keuangan 2026-12-14: servis lunas tunai
 * 200rb selesai, DP QRIS 100rb dari 300rb dikerjakan, part selesai
 * 150rb dibayar 50rb modal 90rb, pembelian 400rb dibayar.
 * Pendapatan 350rb, tertunggak 100rb part, uang muka 100rb, laba 60rb.
 */
class FinancialDefinitionsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $mechanicId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::create(2026, 12, 14, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['dashboard-access', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId,
            'plate_number' => 'AG 1234 XX',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Snapshot',
            'status' => 'active',
            'hourly_rate' => 999999,
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);

        $this->seedOneDayScenario();
    }

    #[Test]
    public function dashboard_uses_approved_financial_definitions(): void
    {
        $this->actingAs($this->user)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Index')
                ->where('workshop.todayRevenue', 350000)
                ->where('workshop.todayServiceRevenue', 200000)
                ->where('workshop.todayPartRevenue', 150000)
                ->where('workshop.paymentRecordsAvailable', true)
                ->where('workshop.penerimaanTunaiHariIni', 250000)
                ->where('workshop.penerimaanNonTunaiHariIni', 100000)
                ->where('workshop.kembalianHariIni', 50000)
                ->where('workshop.tunaiDiterimaHariIni', 300000)
                ->where('workshop.pembayaranSupplierHariIni', 400000)
                ->where('workshop.penerimaanLamaTakTerperinci', 80000)
                ->where('workshop.saldoLaciFisik', 250000)
                ->where('workshop.outstandingAmount', 100000)
                ->where('workshop.outstandingCount', 1)
                ->where('workshop.tertunggak.part', 100000)
                ->where('workshop.uangMukaAmount', 100000)
                ->where('workshop.utangSupplierAmount', 0)
                ->where('revenueTrend.13.total', 350000)
            );
    }

    #[Test]
    public function daily_and_overall_separate_pendapatan_penerimaan_and_book_balance(): void
    {
        $this->actingAs($this->user)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-14']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/DailyFinance')
                ->where('summary.pendapatan', 350000)
                ->where('summary.penerimaan_tunai', 250000)
                ->where('summary.penerimaan_non_tunai', 100000)
                ->where('summary.kembalian', 50000)
                ->where('summary.pembayaran_supplier', 400000)
                ->where('summary.money_in', 350000)
                ->where('summary.money_out', 400000)
                ->where('summary.saldo_buku_penerimaan_akhir', -50000)
                ->where('summary.saldo_laci_fisik', 250000)
                ->where('summary.penerimaan_lama_tak_terperinci.total_masuk', 80000)
                ->where('summary.transaction_count', 4)
            );

        $this->actingAs($this->user)
            ->get(route('reports.overall.index', [
                'start_date' => '2026-12-14',
                'end_date' => '2026-12-14',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/Overall')
                ->where('summary.pendapatan', 350000)
                ->where('summary.service_revenue', 200000)
                ->where('summary.part_revenue', 150000)
                ->where('summary.penerimaan_tunai', 250000)
                ->where('summary.penerimaan_non_tunai', 100000)
                ->where('summary.pembayaran_supplier', 400000)
                ->where('summary.money_in', 350000)
                ->where('summary.money_out', 400000)
                ->where('summary.net_cash_flow', -50000)
                ->where('summary.transaction_count', 4)
            );
    }

    #[Test]
    public function outstanding_report_separates_tertunggak_uang_muka_and_utang_supplier(): void
    {
        $this->actingAs($this->user)
            ->get(route('reports.outstanding-payments.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/OutstandingPayments')
                ->where('summary.total_outstanding', 100000)
                ->where('summary.count_outstanding', 1)
                ->where('summary.tertunggak.part', 100000)
                ->where('summary.uang_muka.total', 100000)
                ->where('summary.utang_supplier.total', 0)
                ->where('partSales.data.0.outstanding_amount', 100000)
            );
    }

    #[Test]
    public function part_profit_only_counts_delivered_sales_with_recorded_fifo_cost(): void
    {
        $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index', [
                'start_date' => '2026-12-14',
                'end_date' => '2026-12-14',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/PartSalesProfit')
                ->where('summary.total_revenue', 150000)
                ->where('summary.total_cost', 90000)
                ->where('summary.total_profit', 60000)
                ->where('summary.profit_margin', 40)
                ->where('summary.orders_count', 1)
                ->where('transactions.data.0.total_profit', 60000)
            );
    }

    #[Test]
    public function payroll_uses_locked_snapshot_even_when_master_changes(): void
    {
        // Master berubah sesudah order selesai; snapshot tidak ikut berubah.
        DB::table('mechanics')->where('id', $this->mechanicId)->update(['hourly_rate' => 777]);
        DB::table('services')->update(['est_time_minutes' => 5]);

        $this->actingAs($this->user)
            ->get(route('reports.mechanic-payroll.index', [
                'start_date' => '2026-12-14',
                'end_date' => '2026-12-14',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/MechanicPayroll')
                ->where('mechanics.0.name', 'Mekanik Snapshot')
                ->where('mechanics.0.standard_minutes_snapshot', 120)
                ->where('mechanics.0.mechanic_rate_snapshot', 50000)
                ->where('mechanics.0.base_salary', 100000)
                ->where('mechanics.0.incentive_amount', 10000)
                ->where('mechanics.0.take_home_pay', 110000)
                ->where('mechanics.0.estimasi_lama', false)
            );
    }

    #[Test]
    public function dashboard_is_honest_when_payment_records_table_is_absent(): void
    {
        Schema::dropIfExists('payment_records');

        $this->actingAs($this->user)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workshop.paymentRecordsAvailable', false)
                ->where('workshop.penerimaanTunaiHariIni', null)
                ->where('workshop.penerimaanNonTunaiHariIni', null)
                // Semua paid_amount non-batal jadi tak terperinci.
                ->where('workshop.penerimaanLamaTakTerperinci', 430000)
                ->where('workshop.todayRevenue', 350000)
            );
    }

    private function seedOneDayScenario(): void
    {
        $serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-DUMMY',
            'title' => 'Servis Dummy',
            'est_time_minutes' => 999,
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);

        // Servis selesai lunas tunai 200rb, kembalian 50rb terpisah.
        $completedOrderId = $this->insertServiceOrder('SO-LUNAS', 'completed', [
            'mechanic_id' => $this->mechanicId,
            'actual_finish_at' => '2026-12-14 09:00:00',
            'total' => 200000,
            'labor_cost' => 200000,
            'grand_total' => 200000,
            'paid_amount' => 200000,
            'standard_minutes_snapshot' => 120,
            'mechanic_rate_snapshot' => 50000,
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $completedOrderId,
            'service_id' => $serviceId,
            'qty' => 1,
            'price' => 200000,
            'final_amount' => 200000,
            'incentive_amount' => 10000,
            'created_at' => '2026-12-14 09:00:00',
            'updated_at' => '2026-12-14 09:00:00',
        ]);
        $this->insertPaymentRecord('App\\Models\\ServiceOrder', $completedOrderId, 'in', 'cash', [
            'applied_amount' => 200000,
            'cash_received' => 250000,
            'change_amount' => 50000,
            'paid_at' => '2026-12-14 09:05:00',
        ]);

        // DP QRIS 100rb dari 300rb, masih dikerjakan: uang muka.
        $inProgressOrderId = $this->insertServiceOrder('SO-DP', 'in_progress', [
            'total' => 300000,
            'grand_total' => 300000,
            'paid_amount' => 100000,
        ]);
        $this->insertPaymentRecord('App\\Models\\ServiceOrder', $inProgressOrderId, 'in', 'credit', [
            'non_cash_method' => 'qris',
            'applied_amount' => 100000,
            'non_cash_amount' => 100000,
            'paid_at' => '2026-12-14 08:30:00',
        ]);

        // Penerimaan lama tanpa record: tak terperinci, bukan hari ini.
        $this->insertServiceOrder('SO-LAMA', 'completed', [
            'actual_finish_at' => '2026-12-13 15:00:00',
            'total' => 80000,
            'grand_total' => 80000,
            'paid_amount' => 80000,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 15:00:00',
        ]);

        // Part selesai 150rb dibayar 50rb, modal FIFO 90rb.
        $part = Part::factory()->create(['name' => 'Part Dummy']);
        $partSaleId = $this->insertPartSale('PS-SELESAI', 'completed', [
            'subtotal' => 150000,
            'grand_total' => 150000,
            'paid_amount' => 50000,
        ]);
        DB::table('part_sale_details')->insert([
            'part_sale_id' => $partSaleId,
            'part_id' => $part->id,
            'quantity' => 1,
            'cost_price' => 90000,
            'selling_price' => 150000,
            'final_amount' => 150000,
            'created_at' => '2026-12-14 09:30:00',
            'updated_at' => '2026-12-14 09:30:00',
        ]);
        $this->insertPaymentRecord('App\\Models\\PartSale', $partSaleId, 'in', 'cash', [
            'applied_amount' => 50000,
            'cash_received' => 50000,
            'paid_at' => '2026-12-14 09:35:00',
        ]);

        // Penjualan batal tidak masuk pendapatan/laba.
        $cancelledSaleId = $this->insertPartSale('PS-BATAL', 'cancelled', [
            'subtotal' => 999000,
            'grand_total' => 999000,
            'paid_amount' => 0,
        ]);
        DB::table('part_sale_details')->insert([
            'part_sale_id' => $cancelledSaleId,
            'part_id' => $part->id,
            'quantity' => 1,
            'cost_price' => 1000,
            'selling_price' => 999000,
            'final_amount' => 999000,
            'created_at' => '2026-12-14 09:40:00',
            'updated_at' => '2026-12-14 09:40:00',
        ]);

        // Pembelian diterima 400rb dibayar penuh ke supplier.
        $supplier = Supplier::factory()->create(['name' => 'Supplier Dummy']);
        $purchaseId = DB::table('part_purchases')->insertGetId([
            'purchase_number' => 'PUR-400',
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14',
            'status' => 'received',
            'total_amount' => 400000,
            'grand_total' => 400000,
            'paid_amount' => 400000,
            'created_at' => '2026-12-14 07:00:00',
            'updated_at' => '2026-12-14 07:00:00',
        ]);
        $this->insertPaymentRecord('App\\Models\\PartPurchase', $purchaseId, 'out', 'cash', [
            'applied_amount' => 400000,
            'cash_received' => 400000,
            'paid_at' => '2026-12-14 07:30:00',
        ]);

        // Saldo laci fisik: 2 x 100rb + 1 x 50rb.
        DB::table('cash_drawer_denominations')
            ->join('cash_denominations', 'cash_denominations.id', '=', 'cash_drawer_denominations.denomination_id')
            ->where('cash_denominations.value', 100000)
            ->update(['cash_drawer_denominations.quantity' => 2]);
        DB::table('cash_drawer_denominations')
            ->join('cash_denominations', 'cash_denominations.id', '=', 'cash_drawer_denominations.denomination_id')
            ->where('cash_denominations.value', 50000)
            ->update(['cash_drawer_denominations.quantity' => 1]);
    }

    private function insertServiceOrder(string $number, string $status, array $overrides = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number,
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'status' => $status,
            'total' => 0,
            'labor_cost' => 0,
            'material_cost' => 0,
            'grand_total' => 0,
            'paid_amount' => 0,
            'created_at' => '2026-12-14 08:00:00',
            'updated_at' => '2026-12-14 08:00:00',
        ], $overrides));
    }

    private function insertPartSale(string $number, string $status, array $overrides = []): int
    {
        return DB::table('part_sales')->insertGetId(array_merge([
            'sale_number' => $number,
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => $status,
            'subtotal' => 0,
            'grand_total' => 0,
            'paid_amount' => 0,
            'created_at' => '2026-12-14 08:00:00',
            'updated_at' => '2026-12-14 08:00:00',
        ], $overrides));
    }

    private function insertPaymentRecord(
        string $payableType,
        int $payableId,
        string $direction,
        string $method,
        array $overrides = [],
    ): void {
        DB::table('payment_records')->insert(array_merge([
            'payable_type' => $payableType,
            'payable_id' => $payableId,
            'direction' => $direction,
            'method' => $method,
            'non_cash_method' => null,
            'applied_amount' => 0,
            'cash_received' => 0,
            'change_amount' => 0,
            'non_cash_amount' => 0,
            'manual_rounding_amount' => 0,
            'created_by' => $this->user->id,
            'paid_at' => '2026-12-14 08:00:00',
            'created_at' => '2026-12-14 08:00:00',
            'updated_at' => '2026-12-14 08:00:00',
        ], $overrides));
    }
}
