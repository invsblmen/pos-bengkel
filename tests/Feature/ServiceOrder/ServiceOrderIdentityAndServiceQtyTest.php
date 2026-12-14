<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Perbaikan pembuatan Order Service 2026-12-14: jasa satu per jenis,
 * dan data SDMS yang disimpan lokal harus lengkap (field kosong
 * dilengkapi, data lokal terisi tidak ditimpa).
 */
class ServiceOrderIdentityAndServiceQtyTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $serviceId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update']);

        $now = '2026-12-14 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG1234XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => $now, 'updated_at' => $now,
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
    public function duplicate_service_is_rejected_on_create(): void
    {
        $item = $this->payload()['items'][0];

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['items' => [$item, $item]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');
        $this->assertSame(0, ServiceOrder::count());
    }

    #[Test]
    public function service_qty_above_one_is_rejected_on_create_and_update(): void
    {
        $item = [...$this->payload()['items'][0], 'service_qty' => 2];

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload(['items' => [$item]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.service_qty');

        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-QTY-EDIT', 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'status' => 'pending', 'odometer_km' => 15000,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0, 'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-14 08:00:00', 'updated_at' => '2026-12-14 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['items' => [$item]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.service_qty');
    }

    #[Test]
    public function old_order_with_duplicate_service_stays_editable_but_cannot_gain_another(): void
    {
        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-DOBEL-LAMA', 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'status' => 'pending', 'odometer_km' => 15000,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0, 'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-14 08:00:00', 'updated_at' => '2026-12-14 08:00:00',
        ]);
        foreach ([1, 2] as $ignored) {
            DB::table('service_order_details')->insert([
                'service_order_id' => $orderId, 'service_id' => $this->serviceId,
                'qty' => 1, 'price' => 100000, 'amount' => 100000, 'final_amount' => 100000,
                'created_at' => '2026-12-14 08:00:00', 'updated_at' => '2026-12-14 08:00:00',
            ]);
        }
        $item = $this->payload()['items'][0];

        // Dobel lama dipertahankan apa adanya, total tidak berubah diam-diam.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['items' => [$item, $item]]))
            ->assertOk();
        $this->assertSame(2, ServiceOrder::find($orderId)->details()->where('service_id', $this->serviceId)->count());

        // Menambah dobel ketiga ditolak.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->payload(['items' => [$item, $item, $item]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');
    }

    private function sdmsIdentity(array $customer = [], array $vehicle = []): array
    {
        return [
            'customer' => array_merge([
                'name' => 'Pelanggan SDMS Dummy',
                'phone' => '081299988877',
                'email' => 'pelanggan.dummy@example.test',
                'address' => 'Jl. Contoh No. 1, Tambakrejo, Gurah',
                'city' => 'KAB. KEDIRI',
                'birth_date' => '1990-05-17',
                'identity_number' => '3506000000000001',
            ], $customer),
            'vehicle' => array_merge([
                'plate_number' => 'AG3912CH',
                'brand' => 'Honda',
                'model' => 'Vario 125',
                'year' => 2022,
                'color' => 'Hitam',
                'chassis_number' => 'MH1DUMMYCHASSIS01',
                'engine_number' => 'DUMMYENGINE01',
                'type_label' => 'Vario 125',
            ], $vehicle),
        ];
    }

    #[Test]
    public function sdms_identity_is_saved_complete_to_local_customer_and_vehicle(): void
    {
        DB::table('vehicle_types')->insert([
            'brand' => 'Honda', 'model' => 'Vario', 'variant' => '125', 'is_active' => true,
            'created_at' => '2026-12-14 08:00:00', 'updated_at' => '2026-12-14 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.save-identity'), $this->sdmsIdentity())
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.customer.email', 'pelanggan.dummy@example.test')
            ->assertJsonPath('data.vehicle.plate_number', 'AG3912CH')
            ->assertJsonPath('data.vehicle.chassis_number', 'MH1DUMMYCHASSIS01');

        $customer = Customer::where('phone', '081299988877')->firstOrFail();
        $this->assertSame('Jl. Contoh No. 1, Tambakrejo, Gurah', $customer->address);
        $this->assertSame('KAB. KEDIRI', $customer->city);
        $this->assertSame('1990-05-17', $customer->birth_date->format('Y-m-d'));
        $this->assertSame('KTP', $customer->identity_type);
        $this->assertSame('3506000000000001', $customer->identity_number);

        $vehicle = Vehicle::where('plate_number', 'AG3912CH')->firstOrFail();
        $this->assertSame($customer->id, $vehicle->customer_id);
        $this->assertSame(2022, $vehicle->year);
        $this->assertSame(2022, $vehicle->manufacture_year);
        $this->assertSame('Hitam', $vehicle->color);
        $this->assertSame('DUMMYENGINE01', $vehicle->engine_number);
        $this->assertNotNull($vehicle->vehicle_type_id);
    }

    #[Test]
    public function sdms_identity_fills_empty_local_fields_without_overwriting_filled_ones(): void
    {
        // Data lokal sudah terisi sebagian dan terkoreksi; SDMS hanya
        // melengkapi yang kosong.
        Customer::whereKey($this->customerId)->update([
            'name' => 'Nama Terkoreksi Lokal',
            'email' => 'terkoreksi@example.test',
            'address' => null,
            'city' => null,
            'identity_number' => null,
        ]);
        Vehicle::whereKey($this->vehicleId)->update([
            'color' => 'Merah Lokal',
            'year' => null,
            'chassis_number' => null,
            'engine_number' => 'MESINLOKAL01',
        ]);

        $identity = $this->sdmsIdentity(
            ['name' => 'Nama SDMS', 'phone' => '+6281234567890'],
            ['plate_number' => 'AG 1234 XX', 'model' => 'Beat'],
        );

        $this->actingAs($this->user)
            ->postJson(route('service-orders.save-identity'), $identity)
            ->assertOk()
            ->assertJsonPath('data.customer.id', $this->customerId)
            ->assertJsonPath('data.vehicle.id', $this->vehicleId);

        $customer = Customer::findOrFail($this->customerId);
        $this->assertSame('Nama Terkoreksi Lokal', $customer->name);
        $this->assertSame('terkoreksi@example.test', $customer->email);
        $this->assertSame('Jl. Contoh No. 1, Tambakrejo, Gurah', $customer->address);
        $this->assertSame('KAB. KEDIRI', $customer->city);
        $this->assertSame('3506000000000001', $customer->identity_number);

        $vehicle = Vehicle::findOrFail($this->vehicleId);
        $this->assertSame('Merah Lokal', $vehicle->color);
        $this->assertSame('MESINLOKAL01', $vehicle->engine_number);
        $this->assertSame(2022, $vehicle->year);
        $this->assertSame('MH1DUMMYCHASSIS01', $vehicle->chassis_number);
        $this->assertSame(1, Customer::count());
        $this->assertSame(1, Vehicle::count());
    }

    #[Test]
    public function quick_intake_saves_sdms_extras_and_fills_empty_fields_only(): void
    {
        Vehicle::whereKey($this->vehicleId)->update(['color' => null, 'chassis_number' => null]);
        Customer::whereKey($this->customerId)->update(['address' => null]);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), [
                'customer_name' => 'Nama SDMS',
                'customer_phone' => '081234567890',
                'plate_number' => 'AG1234XX',
                'vehicle_brand' => 'Honda',
                'vehicle_model' => 'Beat',
                'odometer_km' => 16000,
                'identity' => [
                    'customer' => [
                        'email' => 'pelanggan.dummy@example.test',
                        'address' => 'Jl. Contoh No. 1, Tambakrejo, Gurah',
                        'city' => 'KAB. KEDIRI',
                        'identity_number' => '3506000000000001',
                    ],
                    'vehicle' => [
                        'year' => 2022,
                        'color' => 'Hitam',
                        'chassis_number' => 'MH1DUMMYCHASSIS01',
                        'engine_number' => 'DUMMYENGINE01',
                    ],
                ],
                // Pengguna tidak mengoreksi field inti apa pun.
                'edited_fields' => [],
            ])
            ->assertOk();

        $customer = Customer::findOrFail($this->customerId);
        $this->assertSame('Pelanggan Dummy', $customer->name);
        $this->assertSame('Jl. Contoh No. 1, Tambakrejo, Gurah', $customer->address);
        $this->assertSame('3506000000000001', $customer->identity_number);

        $vehicle = Vehicle::findOrFail($this->vehicleId);
        $this->assertSame('Hitam', $vehicle->color);
        $this->assertSame('MH1DUMMYCHASSIS01', $vehicle->chassis_number);
        $this->assertSame(16000, ServiceOrder::firstOrFail()->odometer_km);
    }
}
