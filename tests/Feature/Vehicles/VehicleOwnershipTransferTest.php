<?php

namespace Tests\Feature\Vehicles;

use App\Models\Appointment;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WarrantyRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

// Motor pindah tangan (keputusan Dany 2026-12-18): garansi aktif dan
// appointment mendatang ikut pemilik baru, tanggal pindah dicatat,
// order lama tetap atas nama pemilik saat itu.
class VehicleOwnershipTransferTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Customer $oldOwner;

    private Customer $newOwner;

    private Vehicle $vehicle;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::create(2026, 12, 18, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['vehicles-access', 'vehicles-edit', 'customers-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['vehicles-access', 'vehicles-edit']);

        $this->oldOwner = Customer::create(['name' => 'Pemilik Lama', 'phone' => '081100000001']);
        $this->newOwner = Customer::create(['name' => 'Pemilik Baru', 'phone' => '081100000002']);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->oldOwner->id,
            'plate_number' => 'AG1234XYZ',
            'brand' => 'Honda',
            'model' => 'Beat',
        ]);
    }

    private function warranty(string $status, string $endDate): WarrantyRegistration
    {
        return WarrantyRegistration::create([
            'warrantable_type' => Vehicle::class,
            'warrantable_id' => $this->vehicle->id,
            'source_type' => 'service_order',
            'source_id' => 1,
            'customer_id' => $this->oldOwner->id,
            'vehicle_id' => $this->vehicle->id,
            'warranty_period_days' => 365,
            'warranty_start_date' => '2026-01-01',
            'warranty_end_date' => $endDate,
            'status' => $status,
            'quantity' => 1,
            'claimed_quantity' => 0,
        ]);
    }

    private function appointment(string $status): Appointment
    {
        return Appointment::create([
            'customer_id' => $this->oldOwner->id,
            'vehicle_id' => $this->vehicle->id,
            'deliverer_name' => 'Pengantar Dummy',
            'deliverer_phone' => '081100000003',
            'scheduled_at' => '2026-12-20 09:00:00',
            'status' => $status,
        ]);
    }

    #[Test]
    public function transfer_moves_active_warranty_and_upcoming_appointment_and_records_history(): void
    {
        $activeWarranty = $this->warranty('active', '2027-06-01');
        $claimedWarranty = $this->warranty('claimed', '2027-06-01');
        $expiredWarranty = $this->warranty('expired', '2026-06-01');
        $scheduled = $this->appointment(Appointment::STATUS_SCHEDULED);
        $confirmed = $this->appointment(Appointment::STATUS_CONFIRMED);
        $completed = $this->appointment(Appointment::STATUS_COMPLETED);
        $oldOrder = ServiceOrder::create([
            'order_number' => 'SO-DUMMY-1',
            'customer_id' => $this->oldOwner->id,
            'vehicle_id' => $this->vehicle->id,
            'status' => 'completed',
        ]);

        $response = $this->actingAs($this->user)->postJson(
            route('vehicles.transfer-ownership', $this->vehicle),
            [
                'new_customer_id' => $this->newOwner->id,
                'transferred_on' => '2026-12-15',
                'notes' => 'Dijual ke tetangga.',
            ]
        );

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.vehicle.customer.id', $this->newOwner->id)
            ->assertJsonPath('data.ownership_history.previous_customer_id', $this->oldOwner->id)
            ->assertJsonPath('data.ownership_history.new_customer_id', $this->newOwner->id)
            ->assertJsonPath('data.ownership_history.transferred_on', '2026-12-15')
            ->assertJsonPath('data.ownership_history.recorded_by', $this->user->id)
            ->assertJsonPath('data.warranties_moved', 1)
            ->assertJsonPath('data.appointments_moved', 2);

        $this->vehicle->refresh();
        $this->assertSame($this->newOwner->id, $this->vehicle->customer_id);
        $this->assertSame('Pemilik Lama', $this->vehicle->previous_owner);

        $this->assertSame($this->newOwner->id, $activeWarranty->fresh()->customer_id);
        $this->assertSame($this->oldOwner->id, $claimedWarranty->fresh()->customer_id);
        $this->assertSame($this->oldOwner->id, $expiredWarranty->fresh()->customer_id);

        $this->assertSame($this->newOwner->id, $scheduled->fresh()->customer_id);
        $this->assertSame($this->newOwner->id, $confirmed->fresh()->customer_id);
        $this->assertSame('Pengantar Dummy', $scheduled->fresh()->deliverer_name);
        $this->assertSame($this->oldOwner->id, $completed->fresh()->customer_id);

        // Order lama tetap atas nama pemilik saat itu.
        $this->assertSame($this->oldOwner->id, $oldOrder->fresh()->customer_id);

        $history = $this->vehicle->ownershipHistories()->sole();
        $this->assertSame($this->oldOwner->id, $history->previous_customer_id);
        $this->assertSame($this->newOwner->id, $history->new_customer_id);
        $this->assertSame('2026-12-15', $history->transferred_on->toDateString());
        $this->assertSame($this->user->id, $history->recorded_by);
        $this->assertSame('Dijual ke tetangga.', $history->notes);
    }

    #[Test]
    public function show_payload_includes_ownership_history(): void
    {
        $this->actingAs($this->user)->postJson(
            route('vehicles.transfer-ownership', $this->vehicle),
            ['new_customer_id' => $this->newOwner->id, 'transferred_on' => '2026-12-15']
        )->assertOk();

        $this->actingAs($this->user)
            ->get(route('vehicles.show', $this->vehicle))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vehicles/Show')
                ->where('vehicle.customer.id', $this->newOwner->id)
                ->has('ownership_histories', 1)
                ->where('ownership_histories.0.transferred_on', '2026-12-15')
                ->where('ownership_histories.0.previous_customer.name', 'Pemilik Lama')
                ->where('ownership_histories.0.new_customer.name', 'Pemilik Baru')
                ->where('ownership_histories.0.recorded_by.id', $this->user->id));
    }

    #[Test]
    public function transfer_rejects_same_owner_future_date_and_missing_permission(): void
    {
        $this->actingAs($this->user)->postJson(
            route('vehicles.transfer-ownership', $this->vehicle),
            ['new_customer_id' => $this->oldOwner->id, 'transferred_on' => '2026-12-15']
        )->assertUnprocessable()->assertJsonValidationErrors('new_customer_id');

        $this->actingAs($this->user)->postJson(
            route('vehicles.transfer-ownership', $this->vehicle),
            ['new_customer_id' => $this->newOwner->id, 'transferred_on' => '2026-12-19']
        )->assertUnprocessable()->assertJsonValidationErrors('transferred_on');

        $viewer = User::factory()->create();
        $viewer->givePermissionTo('vehicles-access');
        $this->actingAs($viewer)->postJson(
            route('vehicles.transfer-ownership', $this->vehicle),
            ['new_customer_id' => $this->newOwner->id, 'transferred_on' => '2026-12-15']
        )->assertForbidden();

        $this->assertSame($this->oldOwner->id, $this->vehicle->fresh()->customer_id);
        $this->assertDatabaseCount('vehicle_ownership_histories', 0);
    }

    #[Test]
    public function plain_update_cannot_change_owner_without_history(): void
    {
        $this->actingAs($this->user)->putJson(
            route('vehicles.update', $this->vehicle),
            [
                'customer_id' => $this->newOwner->id,
                'plate_number' => 'AG1234XYZ',
                'brand' => 'Honda',
                'model' => 'Beat',
            ]
        )->assertUnprocessable()->assertJsonValidationErrors('customer_id');

        $this->assertSame($this->oldOwner->id, $this->vehicle->fresh()->customer_id);
    }
}
