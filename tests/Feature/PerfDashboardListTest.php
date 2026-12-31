<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket percepat Dashboard + list Order Servis: cache agregat
 * keuangan 60 detik, urutan antrean tanpa filesort, papan kanban
 * malas, dan shared auth ramping.
 */
class PerfDashboardListTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        foreach (['dashboard-access', 'reports-access', 'service-orders-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'service-orders-access']);

        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 1 PF',
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        $rows = [
            ['id' => 1, 'status' => 'completed', 'created_at' => '2026-12-01 08:00:00'],
            ['id' => 2, 'status' => 'completed', 'created_at' => '2026-12-02 08:00:00'],
            ['id' => 3, 'status' => 'pending', 'created_at' => '2026-12-03 08:00:00'],
            ['id' => 4, 'status' => 'ready_to_pickup', 'created_at' => '2026-12-04 08:00:00'],
            ['id' => 5, 'status' => 'cancelled', 'created_at' => '2026-12-05 08:00:00'],
            ['id' => 6, 'status' => 'in_progress', 'created_at' => '2026-12-06 08:00:00'],
        ];
        DB::table('service_orders')->insert(array_map(fn ($r) => array_merge([
            'order_number' => 'PERF-' . $r['id'],
            'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
            'payment_status' => 'unpaid', 'total' => 1000, 'grand_total' => 1000,
            'actual_finish_at' => $r['created_at'], 'ready_to_pickup_at' => $r['created_at'],
            'updated_at' => $r['created_at'],
        ], $r), $rows));
    }

    #[Test]
    public function urutan_antrean_sama_dan_papan_malas(): void
    {
        $this->actingAs($this->user)->get(route('service-orders.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('orders.total', 6)
                ->where('orders.data.0.id', 4)
                ->where('orders.data.1.id', 3)
                ->where('orders.data.2.id', 6)
                ->where('orders.data.3.id', 2)
                ->where('orders.data.4.id', 1)
                ->where('orders.data.5.id', 5)
                ->where('board', null)
            );

        // Toggle eksplisit view=table: tabel terisi, papan tidak dihitung.
        $this->actingAs($this->user)->get(route('service-orders.index', ['view' => 'table']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('orders.total', 6)
                ->where('board', null)
            );

        $this->actingAs($this->user)->get(route('service-orders.index', ['view' => 'kanban']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('orders', null)
                ->where('board.counts.pending', 1)
                ->where('board.counts.ready_to_pickup', 1)
                ->where('board.totals.pending', 1000)
                ->missing('board.columns.pending.0.details')
                ->where('board.columns.pending.0.details_subtotal', 0)
            );
    }

    #[Test]
    public function agregat_keuangan_dashboard_di_cache_60_detik(): void
    {
        Cache::flush();
        $first = $this->actingAs($this->user)->get(route('dashboard'))->assertOk();
        $first->assertInertia(fn (Assert $page) => $page
            ->where('workshop.periods.hari-ini.completedOrders', 0)
        );

        // Order selesai hari ini sesudah cache terisi: completedOrdersToday
        // kini dari periode ter-cache, boleh telat semenit seperti keuangan.
        DB::table('service_orders')->where('id', 1)->update([
            'actual_finish_at' => '2026-12-28 09:00:00',
            'updated_at' => '2026-12-28 09:00:00',
        ]);
        $this->actingAs($this->user)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workshop.periods.hari-ini.completedOrders', 0)
                ->where('workshop.completedOrdersToday', 0)
            );
    }

    #[Test]
    public function shared_auth_ramping_tanpa_relasi_permission(): void
    {
        $this->actingAs($this->user)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('auth.user.name', $this->user->name)
                ->where('auth.permissions.dashboard-access', true)
                ->missing('auth.user.roles.0.permissions')
                ->missing('auth.user.password')
            );
    }

    #[Test]
    public function prop_mechanics_array_polos_bukan_collection(): void
    {
        // Regresi live: mechanics dari cache database kembali sebagai
        // kelas tak lengkap, JSON objek, mechanics.map gagal. Prop
        // wajib array polos berisi array id/name.
        DB::table('mechanics')->insert([
            'name' => 'Mekanik Dummy', 'status' => 'active',
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        Cache::flush();
        $this->actingAs($this->user)->get(route('service-orders.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.0.name', 'Mekanik Dummy')
            );
        // Nilai tersimpan di cache wajib array polos, bukan Collection:
        // cache database mengembalikan Collection sebagai kelas tak
        // lengkap sehingga JSON prop jadi objek dan .map gagal.
        $cached = Cache::get('service-orders:mechanics');
        $this->assertIsArray($cached);
        $this->assertTrue(array_is_list($cached));
        $this->assertSame('Mekanik Dummy', $cached[0]['name']);
        // Kunjungan kedua membaca dari cache: bentuk tetap array.
        $this->actingAs($this->user)->get(route('service-orders.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.0.name', 'Mekanik Dummy')
            );
    }
}
