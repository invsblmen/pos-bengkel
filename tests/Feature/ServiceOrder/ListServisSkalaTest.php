<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Daftar order servis skala riwayat penuh: stats satu agregat,
 * selesai hari ini rentang tanggal, urutan antrean tidak berubah.
 */
class ListServisSkalaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        Permission::create(['name' => 'service-orders-access', 'guard_name' => 'web']);

        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 1 SK',
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);

        // 60 ribu order selesai lama + campuran status aktif.
        foreach (array_chunk(range(1, 60000), 2000) as $chunk) {
            DB::table('service_orders')->insert(array_map(fn ($i) => [
                'id' => $i, 'order_number' => 'SKALA-' . $i,
                'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
                'status' => 'completed', 'payment_status' => 'paid', 'total' => 1000,
                'actual_finish_at' => '2025-06-15 09:00:00',
                'created_at' => '2025-06-15 08:00:00', 'updated_at' => '2025-06-15 09:00:00',
            ], $chunk));
        }
        $rows = [
            // Siap diambil tertua harus tampil pertama (antrean).
            ['id' => 60001, 'status' => 'ready_to_pickup', 'created_at' => '2026-12-20 08:00:00'],
            ['id' => 60002, 'status' => 'ready_to_pickup', 'created_at' => '2026-12-21 08:00:00'],
            ['id' => 60003, 'status' => 'pending', 'created_at' => '2026-12-19 08:00:00'],
            ['id' => 60004, 'status' => 'in_progress', 'created_at' => '2026-12-19 08:00:00'],
            ['id' => 60005, 'status' => 'cancelled', 'created_at' => '2026-12-19 08:00:00'],
            // Selesai hari ini via actual_finish_at.
            ['id' => 60006, 'status' => 'completed', 'actual_finish_at' => '2026-12-28 09:00:00', 'created_at' => '2026-12-28 08:00:00'],
            // Selesai hari ini via fallback updated_at.
            ['id' => 60007, 'status' => 'completed', 'actual_finish_at' => null, 'created_at' => '2026-12-27 08:00:00', 'updated_at' => '2026-12-28 09:30:00'],
            // Selesai kemarin tidak masuk hari ini.
            ['id' => 60008, 'status' => 'completed', 'actual_finish_at' => '2026-12-27 09:00:00', 'created_at' => '2026-12-27 08:00:00'],
        ];
        DB::table('service_orders')->insert(array_map(fn ($r) => array_merge([
            'order_number' => 'SKALA-' . $r['id'],
            'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
            'payment_status' => 'unpaid', 'total' => 2000,
            'actual_finish_at' => null, 'updated_at' => $r['created_at'],
        ], $r), $rows));
    }

    #[Test]
    public function list_skala_stats_dan_antrean_benar(): void
    {
        $user = User::factory()->create();
        $user->givePermissionTo('service-orders-access');

        DB::enableQueryLog();
        $start = microtime(true);
        $this->actingAs($user)->get(route('service-orders.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/Index')
                ->where('stats.pending', 1)
                ->where('stats.in_progress', 1)
                ->where('stats.ready_to_pickup', 2)
                ->where('stats.completed', 60003)
                ->where('stats.completed_today', 2)
                ->where('stats.cancelled', 1)
                ->where('stats.paid', 60000)
                ->where('orders.data.0.id', 60001)
                ->where('orders.data.1.id', 60002)
                ->where('orders.data.2.id', 60003)
                ->where('board.counts.completed', 2)
            );
        $elapsed = microtime(true) - $start;
        $queries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThan(5, $elapsed, "List skala {$elapsed} detik");
        // Termasuk auth/permission/share Inertia; PC sebelumnya 37 query.
        $this->assertLessThan(35, $queries, "Query list {$queries}");
    }
}
