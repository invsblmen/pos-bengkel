<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Buat/Edit order servis tidak memuat semua pelanggan/kendaraan:
 * props hanya yang terpilih, pilihan lain lewat pencarian berbatas.
 */
class ServiceOrderPickerScaleTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update']);

        $now = '2026-12-28 08:00:00';
        for ($i = 1; $i <= 30; $i++) {
            $customerId = DB::table('customers')->insertGetId([
                'name' => "Pelanggan Dummy {$i}", 'phone' => '0812000000'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'created_at' => $now, 'updated_at' => $now,
            ]);
            $vehicleId = DB::table('vehicles')->insertGetId([
                'customer_id' => $customerId, 'plate_number' => 'AG'.(1000 + $i).'XX',
                'brand' => 'Honda', 'model' => 'Beat',
                'created_at' => $now, 'updated_at' => $now,
            ]);
            if ($i === 1) {
                $this->customerId = $customerId;
                $this->vehicleId = $vehicleId;
            }
        }
    }

    #[Test]
    public function create_props_do_not_load_all_customers_and_vehicles(): void
    {
        $this->actingAs($this->user)
            ->get(route('service-orders.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/Create')
                ->has('customers', 0)
                ->has('vehicles', 0));
    }

    #[Test]
    public function edit_props_only_carry_selected_customer_and_vehicle(): void
    {
        $order = ServiceOrder::create([
            'order_number' => 'SO-DUMMY-1',
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'status' => 'pending',
            'total' => 0,
        ]);

        $this->actingAs($this->user)
            ->get(route('service-orders.edit', $order->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/Edit')
                ->has('customers', 1)
                ->where('customers.0.id', $this->customerId)
                ->has('vehicles', 1)
                ->where('vehicles.0.id', $this->vehicleId));
    }

    #[Test]
    public function customer_search_is_bounded_for_service_order_roles(): void
    {
        $this->actingAs($this->user)
            ->getJson(route('customers.search', ['q' => 'Pelanggan Dummy', 'limit' => 5]))
            ->assertOk()
            ->assertJsonCount(5, 'data');
    }

    #[Test]
    public function vehicle_local_search_is_bounded_and_open_to_update_role(): void
    {
        $response = $this->actingAs($this->user)
            ->getJson(route('service-orders.local-search', ['q' => 'AG10']))
            ->assertOk();

        $this->assertLessThanOrEqual(8, count($response->json('data')));
        $this->assertNotEmpty($response->json('data'));
    }
}
