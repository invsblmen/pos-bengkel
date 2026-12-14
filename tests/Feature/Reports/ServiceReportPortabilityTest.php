<?php

namespace Tests\Feature\Reports;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Laporan ServiceReportController memakai ekspresi SQL sadar-driver:
 * MySQL di produksi, SQLite di test/CI/lab. Test ini mengunci jalur
 * SQLite agar halaman laporan tidak 500 di luar MySQL.
 */
class ServiceReportPortabilityTest extends TestCase
{
    use RefreshDatabase;

    private User $authorizedUser;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::create(['name' => 'reports-access', 'guard_name' => 'web']);
        $this->authorizedUser = User::factory()->create();
        $this->authorizedUser->givePermissionTo('reports-access');

        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Budi Santoso',
            'created_at' => '2026-04-01 08:00:00',
            'updated_at' => '2026-04-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId,
            'plate_number' => 'B 1234 CD',
            'created_at' => '2026-04-01 08:00:00',
            'updated_at' => '2026-04-01 08:00:00',
        ]);

        // Selesai di dalam rentang laporan; paid_amount tanpa
        // payment_records adalah penerimaan lama tak terperinci.
        DB::table('service_orders')->insert([
            'order_number' => 'SO-TEST-001',
            'customer_id' => $customerId,
            'vehicle_id' => $vehicleId,
            'status' => 'completed',
            'payment_status' => 'paid',
            'paid_amount' => 150000,
            'total' => 150000,
            'grand_total' => 150000,
            'labor_cost' => 100000,
            'material_cost' => 50000,
            'actual_finish_at' => '2026-04-10 09:30:00',
            'created_at' => '2026-03-01 08:00:00',
            'updated_at' => '2026-04-10 09:30:00',
        ]);

        DB::table('cash_transactions')->insert([
            'transaction_type' => 'income',
            'amount' => 50000,
            'description' => 'Kas masuk manual',
            'source' => 'manual',
            'happened_at' => '2026-04-10 10:00:00',
            'created_at' => '2026-04-10 10:00:00',
            'updated_at' => '2026-04-10 10:00:00',
        ]);
    }

    #[Test]
    public function overall_report_runs_and_separates_legacy_receipts(): void
    {
        $this->actingAs($this->authorizedUser)
            ->get(route('reports.overall.index', [
                'start_date' => '2026-04-01',
                'end_date' => '2026-04-30',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/Overall')
                ->where('summary.service_revenue', 150000)
                ->where('summary.pendapatan', 150000)
                ->where('summary.penerimaan_tunai', 0)
                ->where('summary.penerimaan_lama_tak_terperinci.total_masuk', 150000)
                ->where('summary.cash_in', 50000)
                ->where('summary.transaction_count', 1)
                ->where('transactions.data.0.reference', 'CASH-000001')
            );
    }

    #[Test]
    public function daily_finance_report_runs_on_sqlite(): void
    {
        $this->actingAs($this->authorizedUser)
            ->get(route('reports.daily-finance.index', ['date' => '2026-04-10']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/DailyFinance')
                ->where('summary.pendapatan', 150000)
                ->where('summary.penerimaan_tunai', 0)
                ->where('summary.money_in', 50000)
                ->where('summary.money_out', 0)
                ->where('summary.saldo_buku_penerimaan_akhir', 50000)
                ->where('summary.transaction_count', 1)
            );
    }

    #[Test]
    public function revenue_report_monthly_runs_on_sqlite(): void
    {
        $this->actingAs($this->authorizedUser)
            ->get(route('reports.service-revenue.index', [
                'start_date' => '2026-04-01',
                'end_date' => '2026-04-30',
                'period' => 'monthly',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/ServiceRevenue')
                ->where('summary.total_revenue', 150000)
                ->where('report_data.0.year', 2026)
                ->where('report_data.0.month', 4)
            );
    }
}
