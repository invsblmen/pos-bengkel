<?php

namespace Tests\Feature\Customers;

use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class CustomerVehicleDeleteTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['customers-delete', 'vehicles-delete'] as $permission) {
            Permission::create(['name' => $permission]);
        }

        $this->user = User::create([
            'name' => 'Kasir Uji',
            'email' => 'kasir-uji@example.com',
            'password' => bcrypt('password'),
        ]);
        $this->user->givePermissionTo(['customers-delete', 'vehicles-delete']);
    }

    private function makeCustomer(string $phone = '081200000001'): Customer
    {
        return Customer::create(['name' => 'Pelanggan Uji', 'phone' => $phone]);
    }

    private function makeVehicle(Customer $customer, string $plate = 'AG3912CH'): Vehicle
    {
        return Vehicle::create([
            'customer_id' => $customer->id,
            'brand' => 'Honda',
            'model' => 'Beat',
            'plate_number' => $plate,
        ]);
    }

    #[Test]
    public function customer_with_vehicle_cannot_be_deleted_and_data_stays_intact(): void
    {
        $customer = $this->makeCustomer();
        $vehicle = $this->makeVehicle($customer);

        $this->actingAs($this->user)
            ->from(route('customers.index'))
            ->delete(route('customers.destroy', $customer->id))
            ->assertSessionHasErrors('customer');

        $this->assertDatabaseHas('customers', ['id' => $customer->id]);
        $this->assertDatabaseHas('vehicles', ['id' => $vehicle->id, 'customer_id' => $customer->id]);
    }

    #[Test]
    public function vehicle_with_service_order_cannot_be_deleted(): void
    {
        $customer = $this->makeCustomer();
        $vehicle = $this->makeVehicle($customer);
        ServiceOrder::create([
            'order_number' => 'SO-HAPUS-001',
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => 'completed',
            'labor_cost' => 0,
            'material_cost' => 0,
            'total' => 0,
            'discount_type' => 'none',
            'discount_value' => 0,
            'discount_amount' => 0,
            'tax_type' => 'none',
            'tax_value' => 0,
            'tax_amount' => 0,
            'grand_total' => 0,
        ]);

        $this->actingAs($this->user)
            ->from(route('vehicles.index'))
            ->delete(route('vehicles.destroy', $vehicle->id))
            ->assertSessionHasErrors('vehicle');

        $this->assertDatabaseHas('vehicles', ['id' => $vehicle->id]);
        $this->assertDatabaseHas('service_orders', ['vehicle_id' => $vehicle->id]);
    }

    #[Test]
    public function clean_vehicle_can_be_deleted(): void
    {
        $vehicle = $this->makeVehicle($this->makeCustomer());

        $this->actingAs($this->user)
            ->delete(route('vehicles.destroy', $vehicle->id))
            ->assertRedirect(route('vehicles.index'));

        $this->assertDatabaseMissing('vehicles', ['id' => $vehicle->id]);
    }

    #[Test]
    public function deleting_already_deleted_records_does_not_404(): void
    {
        $this->actingAs($this->user)
            ->delete(route('vehicles.destroy', 999999))
            ->assertRedirect(route('vehicles.index'))
            ->assertSessionHas('success');

        $this->actingAs($this->user)
            ->delete(route('customers.destroy', 999999))
            ->assertRedirect(route('customers.index'))
            ->assertSessionHas('success');
    }

    #[Test]
    public function clean_customer_can_be_deleted(): void
    {
        $customer = $this->makeCustomer();

        $this->actingAs($this->user)
            ->delete(route('customers.destroy', $customer->id))
            ->assertRedirect(route('customers.index'));

        $this->assertDatabaseMissing('customers', ['id' => $customer->id]);
    }
}
