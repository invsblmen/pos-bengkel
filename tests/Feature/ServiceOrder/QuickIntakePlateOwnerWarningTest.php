<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\Appointment;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

// Peringatan kasir Penerimaan Cepat: nama/telepon tamu berbeda dari
// pemilik tercatat plat. Dedup tetap mempertahankan pemilik plat.
class QuickIntakePlateOwnerWarningTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Customer $owner;

    private Vehicle $vehicle;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::create(2026, 12, 16, 8, 0, 0, 'Asia/Jakarta'));
        config(['whatsapp.enabled' => false]);

        foreach (['service-orders-create', 'service-orders-access', 'dashboard-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-create', 'service-orders-access', 'dashboard-access']);

        $this->owner = Customer::create([
            'name' => 'Pemilik Dummy',
            'phone' => '081200000001',
        ]);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->owner->id,
            'plate_number' => 'AG1234XX',
            'brand' => 'Honda',
            'model' => 'Beat',
        ]);
    }

    #[Test]
    public function plate_owner_endpoint_returns_registered_owner_for_exact_normalized_plate(): void
    {
        $this->actingAs($this->user)
            ->getJson(route('service-orders.plate-owner', ['plate' => 'ag 1234-xx']))
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.vehicle_id', $this->vehicle->id)
            ->assertJsonPath('data.plate_number', 'AG1234XX')
            ->assertJsonPath('data.owner_name', 'Pemilik Dummy')
            ->assertJsonPath('data.owner_phone', '081200000001');
    }

    #[Test]
    public function plate_owner_endpoint_returns_null_for_partial_or_unknown_plate(): void
    {
        $this->actingAs($this->user)
            ->getJson(route('service-orders.plate-owner', ['plate' => 'AG1234']))
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->actingAs($this->user)
            ->getJson(route('service-orders.plate-owner', ['plate' => 'AG9999ZZ']))
            ->assertOk()
            ->assertJsonPath('data', null);
    }

    #[Test]
    public function plate_owner_endpoint_requires_quick_intake_permission(): void
    {
        $withoutPermission = User::factory()->create();

        $this->actingAs($withoutPermission)
            ->getJson(route('service-orders.plate-owner', ['plate' => 'AG1234XX']))
            ->assertForbidden();
    }

    #[Test]
    public function check_in_prefill_carries_registered_owner_when_guest_differs(): void
    {
        $appointment = Appointment::create([
            'guest_name' => 'Tamu Dummy',
            'guest_phone' => '081200000002',
            'plate_number' => 'AG1234XX',
            'scheduled_at' => '2026-12-16 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
        ]);

        $this->actingAs($this->user)
            ->get(route('service-orders.quick-intake.create', ['appointment_id' => $appointment->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/QuickIntake')
                ->where('appointment.guest_name', 'Tamu Dummy')
                ->where('appointment.guest_phone', '081200000002')
                ->where('registered_owner.vehicle_id', $this->vehicle->id)
                ->where('registered_owner.owner_name', 'Pemilik Dummy')
                ->where('registered_owner.owner_phone', '081200000001'));
    }

    #[Test]
    public function check_in_prefill_registered_owner_matches_owner_booking(): void
    {
        $appointment = Appointment::create([
            'customer_id' => $this->owner->id,
            'vehicle_id' => $this->vehicle->id,
            'plate_number' => 'AG1234XX',
            'scheduled_at' => '2026-12-16 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
        ]);

        $this->actingAs($this->user)
            ->get(route('service-orders.quick-intake.create', ['appointment_id' => $appointment->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/QuickIntake')
                ->where('appointment.customer.name', 'Pemilik Dummy')
                ->where('registered_owner.owner_name', 'Pemilik Dummy')
                ->where('registered_owner.owner_phone', '081200000001'));
    }

    #[Test]
    public function dedup_still_keeps_registered_owner_when_guest_name_and_phone_differ(): void
    {
        $appointment = Appointment::create([
            'guest_name' => 'Tamu Dummy',
            'guest_phone' => '081200000002',
            'plate_number' => 'AG1234XX',
            'scheduled_at' => '2026-12-16 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
        ]);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), [
                'appointment_id' => $appointment->id,
                'customer_name' => 'Tamu Dummy',
                'customer_phone' => '081200000002',
                'plate_number' => 'AG1234XX',
                'odometer_km' => 12000,
            ])
            ->assertOk();

        $order = ServiceOrder::firstOrFail();
        $this->assertSame($this->owner->id, $order->customer_id);
        $this->assertSame($this->vehicle->id, $order->vehicle_id);
        $this->assertSame('Pemilik Dummy', $this->owner->fresh()->name);
        $this->assertSame('081200000001', $this->owner->fresh()->phone);
        $this->assertSame(1, Customer::count());
        $this->assertSame(1, Vehicle::count());
    }
}
