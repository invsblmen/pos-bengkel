<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Skala sesudah impor riwayat penuh: puluhan ribu detail tidak boleh
 * dimuat ke memori PHP oleh Laba Sparepart maupun Dashboard.
 */
class LabaDashboardSkalaTest extends TestCase
{
    use RefreshDatabase;

    private const ROWS = 75000;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['reports-access', 'dashboard-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['reports-access', 'dashboard-access']);

        $part = Part::factory()->create(['name' => 'Part Skala', 'part_number' => 'SKALA-1']);
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Skala Dummy',
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 1 SK',
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);

        // 75 ribu penjualan langsung + 75 ribu order servis (150 ribu detail), masing
        // masing satu detail part: revenue 150, modal 100 per detail.
        foreach (array_chunk(range(1, self::ROWS), 2000) as $chunk) {
            DB::table('part_sales')->insert(array_map(fn ($i) => [
                'id' => $i,
                'sale_number' => 'SKALA-PS-' . $i,
                'status' => 'completed',
                'subtotal' => 150, 'grand_total' => 150, 'paid_amount' => 150,
                'sale_date' => '2026-12-20', 'delivered_at' => '2026-12-20 09:00:00',
                'created_at' => '2026-12-20 09:00:00', 'updated_at' => '2026-12-20 09:00:00',
            ], $chunk));
            DB::table('part_sale_details')->insert(array_map(fn ($i) => [
                'part_sale_id' => $i, 'part_id' => $part->id,
                'quantity' => 1, 'cost_price' => 100, 'selling_price' => 150,
                'created_at' => '2026-12-20 09:00:00', 'updated_at' => '2026-12-20 09:00:00',
            ], $chunk));
            DB::table('service_orders')->insert(array_map(fn ($i) => [
                'id' => $i,
                'order_number' => 'SKALA-SO-' . $i,
                'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
                'status' => 'completed',
                'total' => 150, 'grand_total' => 150, 'paid_amount' => 150,
                'ready_to_pickup_at' => '2026-12-20 09:00:00',
                'actual_finish_at' => '2026-12-20 10:00:00',
                'created_at' => '2026-12-20 08:00:00', 'updated_at' => '2026-12-20 10:00:00',
            ], $chunk));
            DB::table('service_order_details')->insert(array_map(fn ($i) => [
                'service_order_id' => $i, 'part_id' => $part->id,
                'qty' => 1, 'cost_price' => 100, 'selling_price' => 150,
                'price' => 150, 'amount' => 150, 'final_amount' => 150,
                'created_at' => '2026-12-20 08:00:00', 'updated_at' => '2026-12-20 08:00:00',
            ], $chunk));
        }
    }

    #[Test]
    public function laba_sparepart_agregat_sql_tanpa_memuat_semua_baris(): void
    {
        $memoryBefore = memory_get_usage(true);
        $start = microtime(true);

        $response = $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index'))
            ->assertOk();

        $elapsed = microtime(true) - $start;
        $memoryDelta = memory_get_usage(true) - $memoryBefore;

        $props = $response->viewData('page')['props'];
        $this->assertSame(self::ROWS * 2 * 150, $props['summary']['total_revenue']);
        $this->assertSame(self::ROWS * 2 * 100, $props['summary']['total_cost']);
        $this->assertSame(self::ROWS * 2 * 50, $props['summary']['total_profit']);
        $this->assertSame(self::ROWS * 2, $props['summary']['orders_count']);
        $this->assertSame(self::ROWS * 150, $props['summary']['by_source']['part_sale']['total_revenue']);
        $this->assertSame(self::ROWS * 150, $props['summary']['by_source']['service_order']['total_revenue']);
        $this->assertSame(self::ROWS * 2, $props['transactions']['total']);
        $this->assertCount(15, $props['transactions']['data']);
        $this->assertLessThan(5, $elapsed, 'Laba Sparepart skala 150 ribu detail terlalu lambat: ' . $elapsed);
        $this->assertLessThan(64 * 1024 * 1024, $memoryDelta, 'Laba Sparepart memuat terlalu banyak ke memori');
    }

    #[Test]
    public function dashboard_query_terbatas_dan_periode_benar_pada_skala_besar(): void
    {
        $queries = 0;
        DB::listen(function () use (&$queries) {
            $queries++;
        });
        $start = microtime(true);

        $response = $this->actingAs($this->user)
            ->get(route('dashboard'))
            ->assertOk();

        $elapsed = microtime(true) - $start;
        $props = $response->viewData('page')['props'];

        // Periode bulan ini memuat seluruh data skala 20 Des.
        $this->assertSame(self::ROWS, $props['workshop']['periods']['bulan-ini']['completedOrders']);
        $this->assertSame(self::ROWS * 150, $props['workshop']['periods']['bulan-ini']['serviceRevenue']);
        $this->assertSame(self::ROWS * 150, $props['workshop']['periods']['bulan-ini']['partRevenue']);
        $this->assertSame(0, $props['workshop']['periods']['hari-ini']['completedOrders']);
        $this->assertLessThan(80, $queries, 'Dashboard menjalankan terlalu banyak query');
        $this->assertLessThan(10, $elapsed, 'Dashboard skala besar terlalu lambat');
    }
}
