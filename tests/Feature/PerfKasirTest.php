<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Optimasi alur kasir: kolom generated terindeks untuk plat dan
 * tanggal pengakuan pendapatan, pencarian list lewat subquery, dan
 * cache count antrean berbentuk array polos.
 */
class PerfKasirTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['dashboard-access', 'reports-access', 'service-orders-access', 'service-orders-create'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'service-orders-access', 'service-orders-create']);
    }

    private function seedOrder(array $order = [], string $plate = 'AG 3912 CH'): array
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081200000001',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => $plate,
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $orderId = DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => 'SO-KASIR-1',
            'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
            'status' => 'completed', 'payment_status' => 'unpaid',
            'total' => 100000, 'grand_total' => 100000, 'paid_amount' => 0,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-20 08:00:00',
            'actual_finish_at' => '2026-12-10 08:00:00', 'ready_to_pickup_at' => null,
        ], $order));

        return [$customerId, $vehicleId, $orderId];
    }

    #[Test]
    public function kolom_generated_plat_dan_pendapatan_sama_dengan_ekspresi_lama(): void
    {
        [, $vehicleId, $orderId] = $this->seedOrder();

        $this->assertSame('AG3912CH', DB::table('vehicles')->where('id', $vehicleId)->value('plate_normalized'));
        // ready_to_pickup_at kosong: pendapatan diakui actual_finish_at.
        $this->assertSame('2026-12-10 08:00:00', DB::table('service_orders')->where('id', $orderId)->value('revenue_at'));
        $this->assertSame('2026-12-10 08:00:00', DB::table('service_orders')->where('id', $orderId)->value('finish_at'));
    }

    #[Test]
    public function pencarian_lokal_plat_tanpa_spasi_menemukan_kendaraan(): void
    {
        $this->seedOrder();

        $this->actingAs($this->user)
            ->getJson(route('service-orders.local-search', ['q' => 'AG3912CH']))
            ->assertOk()
            ->assertJsonPath('data.0.plate_number', 'AG 3912 CH');
    }

    #[Test]
    public function pencarian_list_order_nama_dan_plat_tetap_cocok(): void
    {
        $this->seedOrder();

        foreach (['Pelanggan Dummy', 'AG3912', 'Beat'] as $search) {
            $this->actingAs($this->user)
                ->get(route('service-orders.index', ['search' => $search]))
                ->assertOk()
                ->assertInertia(fn ($page) => $page
                    ->where('orders.total', 1)
                    ->where('orders.data.0.order_number', 'SO-KASIR-1'));
        }
    }

    #[Test]
    public function cache_count_antrean_array_polos(): void
    {
        $this->seedOrder();

        $this->actingAs($this->user)->get(route('service-orders.index'))->assertOk();

        $key = 'service-orders:queue-counts:' . md5(json_encode([]));
        $cached = Cache::get($key);
        $this->assertIsArray($cached);
        $this->assertSame(1, $cached['completed'] ?? null);
    }
}
