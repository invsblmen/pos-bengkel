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

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update', 'customers-create', 'vehicles-create'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update', 'customers-create', 'vehicles-create']);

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
    public function local_search_matches_plate_across_spacing_and_dash_formats(): void
    {
        // Plat tersimpan ringkas; ketikan berspasi, berstrip, dan huruf
        // kecil harus menemukan kendaraan yang sama.
        foreach (['AG1234XX', 'AG 1234 XX', 'ag-1234-xx', 'AG1234 XX'] as $query) {
            $this->actingAs($this->user)
                ->getJson(route('service-orders.local-search', ['q' => $query]))
                ->assertOk()
                ->assertJsonPath('data.0.vehicle_id', $this->vehicleId)
                ->assertJsonPath('data.0.plate_number', 'AG1234XX');
        }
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

    private function insertOrder(string $number, string $status, int $odometerKm, ?int $vehicleId = null): int
    {
        return DB::table('service_orders')->insertGetId([
            'order_number' => $number,
            'customer_id' => $this->customerId,
            'vehicle_id' => $vehicleId ?? $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'status' => $status,
            'odometer_km' => $odometerKm,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-13 08:00:00',
            'updated_at' => '2026-12-13 08:00:00',
        ]);
    }

    #[Test]
    public function odometer_below_previous_is_rejected_and_equal_or_higher_is_allowed(): void
    {
        $this->insertOrder('SO-KM-LAMA', 'completed', 20000);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['odometer_km' => 19999]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('odometer_km');
        $this->assertSame(1, ServiceOrder::count());

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['odometer_km' => 20000]))
            ->assertOk();
    }

    #[Test]
    public function editing_an_order_does_not_compare_odometer_with_itself(): void
    {
        $this->insertOrder('SO-KM-SEBELUM', 'completed', 10000);
        $orderId = $this->insertOrder('SO-KM-EDIT', 'pending', 20000);

        // Menurunkan dari catatan sendiri tetap boleh selama tidak di
        // bawah order lain; di bawah order lain ditolak tanpa mengubah data.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['odometer_km' => 15000]))
            ->assertOk();
        $this->assertSame(15000, ServiceOrder::find($orderId)->odometer_km);

        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['odometer_km' => 9999]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('odometer_km');
        $this->assertSame(15000, ServiceOrder::find($orderId)->odometer_km);
    }

    #[Test]
    public function completing_with_final_odometer_below_initial_is_rejected(): void
    {
        $orderId = $this->insertOrder('SO-KM-AKHIR', 'in_progress', 20000);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), [
                'status' => 'completed', 'odometer_km' => 19999,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('odometer_km');
        $this->assertSame('in_progress', ServiceOrder::find($orderId)->status);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), [
                'status' => 'completed', 'odometer_km' => 20000,
            ])
            ->assertOk();
    }

    #[Test]
    public function second_active_order_for_same_vehicle_is_rejected_in_store_and_quick_intake(): void
    {
        $this->insertOrder('SO-AKTIF-1', 'in_progress', 15000);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['odometer_km' => 16000]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('vehicle_id');

        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), [
                'customer_name' => 'Pelanggan Dummy',
                'customer_phone' => '+6281234567890',
                'plate_number' => 'AG1234XX',
                'odometer_km' => 16000,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('vehicle_id');

        $this->assertSame(1, ServiceOrder::count());
    }

    #[Test]
    public function vehicle_with_completed_or_cancelled_order_can_be_ordered_again(): void
    {
        $this->insertOrder('SO-SELESAI', 'completed', 15000);
        $this->insertOrder('SO-BATAL', 'cancelled', 15000);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['odometer_km' => 16000]))
            ->assertOk();
    }

    #[Test]
    public function editing_active_order_itself_is_allowed_but_moving_to_busy_vehicle_is_rejected(): void
    {
        $orderId = $this->insertOrder('SO-AKTIF-EDIT', 'in_progress', 15000);
        $otherVehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG9999YY',
            'brand' => 'Honda', 'model' => 'Vario',
            'created_at' => '2026-12-13 08:00:00', 'updated_at' => '2026-12-13 08:00:00',
        ]);
        $this->insertOrder('SO-AKTIF-LAIN', 'ready_to_pickup', 9000, $otherVehicleId);

        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['odometer_km' => 15000]))
            ->assertOk();

        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload([
                'vehicle_id' => $otherVehicleId, 'odometer_km' => 10000,
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('vehicle_id');
        $this->assertSame($this->vehicleId, ServiceOrder::find($orderId)->vehicle_id);
    }

    #[Test]
    public function saving_sdms_identity_locally_returns_shapes_the_form_can_read(): void
    {
        // Jalur "Simpan sebagai Data Lokal": pelanggan baru lalu
        // kendaraan baru. Bentuk respons keduanya dibaca formulir;
        // kendaraan membalas { success, message, data } dengan relasi
        // customer dan vehicle_type seperti prop halaman.
        $customerResponse = $this->actingAs($this->user)
            ->postJson(route('customers.storeAjax'), [
                'name' => 'Pelanggan Contoh SDMS',
                'phone' => '081299988877',
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('customer.name', 'Pelanggan Contoh SDMS')
            ->assertJsonPath('customer.phone', '081299988877');

        $customerId = $customerResponse->json('customer.id');
        $this->assertNotEmpty($customerId);

        $this->actingAs($this->user)
            ->postJson(route('vehicles.store'), [
                'customer_id' => $customerId,
                'plate_number' => 'AG3912CH',
                'brand' => 'Honda',
                'model' => 'Beat Street',
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.plate_number', 'AG3912CH')
            ->assertJsonPath('data.brand', 'Honda')
            ->assertJsonPath('data.model', 'Beat Street')
            ->assertJsonPath('data.customer_id', $customerId)
            ->assertJsonPath('data.customer.id', $customerId)
            ->assertJsonPath('data.customer.name', 'Pelanggan Contoh SDMS')
            ->assertJsonPath('data.vehicle_type', null);
    }
}
