<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Alur lapangan formulir Order Service: jasa di awal, part menyusul,
 * mekanik ditentukan saat mulai dikerjakan, pembayaran pilihan.
 */
class ServiceOrderFormFlowTest extends TestCase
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

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update']);

        $now = '2026-12-13 08:00:00';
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
            'name' => 'Mekanik Dummy', 'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-DUMMY', 'title' => 'Servis Berkala Dummy', 'price' => 100000,
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'submission_token' => 'token-'.uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'items' => [[
                'service_id' => $this->serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]],
        ], $overrides);
    }

    #[Test]
    public function order_can_be_created_pending_without_mechanic_or_parts(): void
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['status' => 'pending']))
            ->assertOk();

        $order = ServiceOrder::first();
        $this->assertSame('pending', $order->status);
        $this->assertNull($order->mechanic_id);
        $this->assertNull($order->actual_start_at);
    }

    #[Test]
    public function order_created_in_progress_requires_mechanic_and_records_start_time(): void
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['status' => 'in_progress']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('mechanic_id');

        $this->travelTo('2026-12-13 09:30:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload([
                'status' => 'in_progress',
                'mechanic_id' => $this->mechanicId,
            ]))
            ->assertOk();

        $order = ServiceOrder::first();
        $this->assertSame('in_progress', $order->status);
        $this->assertSame($this->mechanicId, $order->mechanic_id);
        $this->assertSame('2026-12-13 09:30:00', $order->actual_start_at->format('Y-m-d H:i:s'));
    }

    #[Test]
    public function initial_status_outside_pending_and_in_progress_is_rejected(): void
    {
        foreach (['ready_to_pickup', 'completed', 'cancelled'] as $status) {
            $this->actingAs($this->user)
                ->postJson(route('service-orders.store'), $this->payload(['status' => $status]))
                ->assertUnprocessable()
                ->assertJsonValidationErrors('status');
        }
        $this->assertSame(0, ServiceOrder::count());
    }

    #[Test]
    public function starting_work_can_assign_mechanic_in_the_same_request(): void
    {
        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-FLOW-1',
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'status' => 'pending',
            'odometer_km' => 15000,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 08:00:00',
        ]);

        // Mekanik tidak dikenal ditolak dan status tidak berubah.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), [
                'status' => 'in_progress', 'mechanic_id' => 999999,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('mechanic_id');
        $this->assertSame('pending', ServiceOrder::find($orderId)->status);

        $this->travelTo('2026-12-13 10:00:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), [
                'status' => 'in_progress', 'mechanic_id' => $this->mechanicId,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.mechanic_id', $this->mechanicId);

        $order = ServiceOrder::find($orderId);
        $this->assertSame('2026-12-13 10:00:00', $order->actual_start_at->format('Y-m-d H:i:s'));
    }

    #[Test]
    public function starting_work_without_mechanic_id_keeps_existing_mechanic(): void
    {
        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-FLOW-2',
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'status' => 'pending',
            'odometer_km' => 15000,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), ['status' => 'in_progress'])
            ->assertOk();

        $this->assertSame($this->mechanicId, ServiceOrder::find($orderId)->mechanic_id);
    }
}
