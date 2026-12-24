<?php

namespace Tests\Feature\Dashboard;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class DashboardQueueTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $mechanicId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::create(2026, 12, 13, 10, 0, 0));

        foreach (['dashboard-access', 'part-sales-access', 'appointments-access', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'part-sales-access', 'appointments-access', 'reports-access']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId,
            'plate_number' => 'AG 1234 XX',
            'brand' => 'Honda',
            'model' => 'Beat',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy',
            'status' => 'active',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    #[Test]
    public function dashboard_uses_queue_and_honest_daily_finance_definitions(): void
    {
        $this->insertServiceOrder('SO-TODAY', 'completed', [
            'actual_finish_at' => '2026-12-13 09:00:00',
            'grand_total' => 200000,
            'total' => 200000,
            'paid_amount' => 200000,
            'created_at' => '2026-12-12 08:00:00',
            'updated_at' => '2026-12-12 09:00:00',
        ]);
        // Order lama tanpa tanggal siap/selesai diakui pada tanggal
        // dibuat yang stabil, bukan updated_at yang bergeser tiap edit
        // (Paket 3 audit laporan), jadi 70rb ini masuk 12 Desember.
        $this->insertServiceOrder('SO-LEGACY-TODAY', 'completed', [
            'actual_finish_at' => null,
            'grand_total' => 70000,
            'labor_cost' => 50000,
            'material_cost' => 20000,
            'total' => 70000,
            'paid_amount' => 70000,
            'created_at' => '2026-12-12 08:00:00',
            'updated_at' => '2026-12-13 08:30:00',
        ]);
        $this->insertServiceOrder('SO-YESTERDAY-EDITED-TODAY', 'completed', [
            'actual_finish_at' => '2026-12-12 15:00:00',
            'grand_total' => 300000,
            'total' => 300000,
            'paid_amount' => 100000,
            'created_at' => '2026-12-11 08:00:00',
            'updated_at' => '2026-12-13 09:30:00',
        ]);
        $this->insertServiceOrder('SO-TREND-START', 'completed', [
            'actual_finish_at' => '2026-11-30 10:00:00',
            'grand_total' => 50000,
            'total' => 50000,
            'paid_amount' => 50000,
            'created_at' => '2026-11-30 08:00:00',
            'updated_at' => '2026-11-30 10:00:00',
        ]);
        $this->insertServiceOrder('SO-OUTSIDE-TREND', 'completed', [
            'actual_finish_at' => '2026-11-29 10:00:00',
            'grand_total' => 999000,
            'total' => 999000,
            'paid_amount' => 999000,
            'created_at' => '2026-11-29 08:00:00',
            'updated_at' => '2026-11-29 10:00:00',
        ]);
        $this->insertServiceOrder('SO-PENDING', 'pending', [
            'created_at' => '2026-12-10 08:00:00',
            'updated_at' => '2026-12-10 08:00:00',
        ]);
        $this->insertServiceOrder('SO-IN-PROGRESS', 'in_progress', [
            'created_at' => '2026-12-09 08:00:00',
            'updated_at' => '2026-12-12 08:00:00',
        ]);
        $this->insertServiceOrder('SO-READY-PICKUP', 'ready_to_pickup', [
            'created_at' => '2026-12-08 08:00:00',
            'updated_at' => '2026-12-12 06:00:00',
        ]);

        $this->insertPartSale('PS-TODAY', 'completed', [
            'sale_date' => '2026-12-13',
            'grand_total' => 150000,
            'subtotal' => 150000,
            'paid_amount' => 150000,
        ]);
        $this->insertPartSale('PS-TWO-DAYS-AGO', 'completed', [
            'sale_date' => '2026-12-11',
            'grand_total' => 40000,
            'subtotal' => 40000,
            'paid_amount' => 40000,
            'created_at' => '2026-12-11 08:00:00',
            'updated_at' => '2026-12-11 08:00:00',
        ]);
        $this->insertPartSale('PS-READY', 'ready_to_notify', [
            'updated_at' => '2026-12-12 07:00:00',
        ]);
        $this->insertPartSale('PS-WAITING-PICKUP', 'waiting_pickup', [
            'updated_at' => '2026-12-11 07:00:00',
        ]);
        $this->insertPartSale('PS-WAITING-STOCK', 'waiting_stock');

        $this->insertAppointment('2026-12-13 09:00:00', 'confirmed');
        $this->insertAppointment('2026-12-13 11:00:00', 'scheduled');
        $this->insertAppointment('2026-12-13 13:00:00', 'cancelled');
        $this->insertAppointment('2026-12-14 09:00:00', 'confirmed');

        $this->insertCashTransaction('income', 80000, '2026-12-13 08:00:00');
        $this->insertCashTransaction('income', 20000, null, '2026-12-13 08:15:00');
        $this->insertCashTransaction('income', 90000, '2026-12-12 08:00:00');
        $this->insertCashTransaction('expense', 30000, '2026-12-13 08:30:00');

        $this->actingAs($this->user)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Index')
                ->where('workshop.pendingOrders', 1)
                ->where('workshop.inProgressOrders', 1)
                ->where('workshop.readyPickupOrders', 1)
                ->where('workshop.readyPickupSales', 2)
                ->where('workshop.readyPickupTotal', 3)
                ->where('workshop.waitingStockSales', 1)
                ->where('workshop.appointmentsToday', 2)
                ->where('workshop.todayAppointments.0.scheduled_at', '2026-12-13 09:00:00')
                ->where('workshop.todayAppointments.1.status', 'scheduled')
                ->where('workshop.completedOrdersToday', 2)
                ->where('workshop.todayServiceRevenue', 200000)
                ->where('workshop.todayPartRevenue', 150000)
                ->where('workshop.todayRevenue', 350000)
                ->where('workshop.cashInToday', 100000)
                ->where('workshop.outstandingAmount', 200000)
                ->where('workshop.outstandingCount', 1)
                ->where('workshop.priorityQueue.0.reference', 'PS-READY')
                ->where('workshop.priorityQueue.1.reference', 'SO-READY-PICKUP')
                ->where('workshop.priorityQueue.1.status', 'ready_to_pickup')
                ->where('workshop.priorityQueue.2.reference', 'PS-WAITING-PICKUP')
                ->where('workshop.priorityQueue.3.reference', 'SO-PENDING')
                ->where('workshop.priorityQueue.4.reference', 'SO-IN-PROGRESS')
                ->has('revenueTrend', 14)
                ->where('revenueTrend.0.date', '2026-11-30')
                ->where('revenueTrend.0.total', 50000)
                ->where('revenueTrend.1.date', '2026-12-01')
                ->where('revenueTrend.1.total', 0)
                ->where('revenueTrend.11.date', '2026-12-11')
                ->where('revenueTrend.11.part_total', 40000)
                ->where('revenueTrend.12.date', '2026-12-12')
                ->where('revenueTrend.12.service_total', 370000)
                ->where('revenueTrend.13.date', '2026-12-13')
                ->where('revenueTrend.13.total', 350000)
            );
    }

    #[Test]
    public function part_sales_combined_ready_filter_returns_both_pickup_statuses(): void
    {
        $this->insertPartSale('PS-READY', 'ready_to_notify');
        $this->insertPartSale('PS-WAITING-PICKUP', 'waiting_pickup');
        $this->insertPartSale('PS-DRAFT', 'draft');

        $this->actingAs($this->user)
            ->get(route('part-sales.index', ['status' => 'ready_or_waiting_pickup']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Parts/Sales/Index')
                ->where('filters.status', 'ready_or_waiting_pickup')
                ->has('sales.data', 2)
                ->where('sales.data.0.sale_number', 'PS-READY')
                ->where('sales.data.1.sale_number', 'PS-WAITING-PICKUP')
            );
    }

    #[Test]
    public function appointment_calendar_accepts_a_selected_date(): void
    {
        $this->insertAppointment('2026-12-13 09:00:00', 'confirmed');

        $this->actingAs($this->user)
            ->get(route('appointments.calendar', ['date' => '2026-12-13']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Appointments/Calendar')
                ->where('selected_date', '2026-12-13')
                ->where('year', 2026)
                ->where('month', 12)
            );

        $this->actingAs($this->user)
            ->get(route('appointments.calendar', ['date' => '2026-02-31']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('selected_date', null)
            );
    }

    #[Test]
    public function dashboard_periods_use_calendar_ranges_and_same_definitions(): void
    {
        // Hari ini 2026-12-13: bulan mulai 1 Des, kuartal mulai 1 Okt,
        // tahun berjalan mulai 1 Jan.
        foreach ([
            ['SO-PERIOD-TODAY', '2026-12-13 09:00:00', 100000],
            ['SO-PERIOD-MONTH', '2026-12-02 09:00:00', 50000],
            ['SO-PERIOD-QUARTER', '2026-11-15 09:00:00', 30000],
            ['SO-PERIOD-YEAR', '2026-03-10 09:00:00', 20000],
            ['SO-PERIOD-LAST-YEAR', '2025-12-20 09:00:00', 999000],
        ] as [$number, $finishedAt, $total]) {
            $this->insertServiceOrder($number, 'completed', [
                'actual_finish_at' => $finishedAt,
                'grand_total' => $total,
                'total' => $total,
                'paid_amount' => $total,
                'created_at' => $finishedAt,
                'updated_at' => $finishedAt,
            ]);
        }
        $this->insertAppointment('2026-12-13 09:00:00', 'confirmed');
        $this->insertAppointment('2026-12-05 09:00:00', 'scheduled');
        $this->insertAppointment('2026-10-05 09:00:00', 'scheduled');

        $this->actingAs($this->user)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workshop.periods.hari-ini.start', '2026-12-13')
                ->where('workshop.periods.hari-ini.revenue', 100000)
                ->where('workshop.periods.hari-ini.completedOrders', 1)
                ->where('workshop.periods.hari-ini.appointments', 1)
                ->where('workshop.periods.bulan-ini.start', '2026-12-01')
                ->where('workshop.periods.bulan-ini.revenue', 150000)
                ->where('workshop.periods.bulan-ini.completedOrders', 2)
                ->where('workshop.periods.bulan-ini.appointments', 2)
                ->where('workshop.periods.kuartal-ini.start', '2026-10-01')
                ->where('workshop.periods.kuartal-ini.revenue', 180000)
                ->where('workshop.periods.kuartal-ini.appointments', 3)
                ->where('workshop.periods.tahun-berjalan.start', '2026-01-01')
                ->where('workshop.periods.tahun-berjalan.revenue', 200000)
                ->where('workshop.periods.tahun-berjalan.completedOrders', 4)
            );
    }

    #[Test]
    public function dashboard_periods_never_send_revenue_to_cashier(): void
    {
        $cashier = User::factory()->create();
        $cashier->givePermissionTo('dashboard-access');

        $this->actingAs($cashier)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('workshop.periods.hari-ini.revenue')
                ->missing('workshop.periods.bulan-ini.serviceRevenue')
                ->missing('workshop.periods.tahun-berjalan.partRevenue')
                ->has('workshop.periods.bulan-ini.penerimaan')
            );
    }

    private function insertServiceOrder(string $number, string $status, array $overrides = []): void
    {
        DB::table('service_orders')->insert(array_merge([
            'order_number' => $number,
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'status' => $status,
            'actual_finish_at' => null,
            'total' => 0,
            'labor_cost' => 0,
            'material_cost' => 0,
            'grand_total' => 0,
            'paid_amount' => 0,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 08:00:00',
        ], $overrides));
    }

    private function insertPartSale(string $number, string $status, array $overrides = []): void
    {
        DB::table('part_sales')->insert(array_merge([
            'sale_number' => $number,
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-13',
            'status' => $status,
            'subtotal' => 0,
            'grand_total' => 0,
            'paid_amount' => 0,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 08:00:00',
        ], $overrides));
    }

    private function insertAppointment(string $scheduledAt, string $status): void
    {
        DB::table('appointments')->insert([
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'scheduled_at' => $scheduledAt,
            'status' => $status,
            'created_at' => '2026-12-12 08:00:00',
            'updated_at' => '2026-12-12 08:00:00',
        ]);
    }

    private function insertCashTransaction(
        string $type,
        int $amount,
        ?string $happenedAt,
        ?string $createdAt = null,
    ): void {
        $createdAt ??= $happenedAt ?? '2026-12-13 08:00:00';

        DB::table('cash_transactions')->insert([
            'transaction_type' => $type,
            'amount' => $amount,
            'source' => 'manual-entry',
            'description' => 'Transaksi dummy dashboard',
            'happened_at' => $happenedAt,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
    }
}
