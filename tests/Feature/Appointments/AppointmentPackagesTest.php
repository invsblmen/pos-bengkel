<?php

namespace Tests\Feature\Appointments;

use App\Events\AppointmentCreated;
use App\Models\Appointment;
use App\Models\BusinessProfile;
use App\Models\Customer;
use App\Models\Mechanic;
use App\Models\Service;
use App\Models\ServiceOrder;
use App\Models\ServiceVehiclePrice;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleType;
use App\Models\WhatsAppOutboundMessage;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

// Enam paket Appointment: slot/kapasitas, identitas, lifecycle,
// check-in ke Order Service, permission pendukung, WhatsApp, settings.
class AppointmentPackagesTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private BusinessProfile $profile;

    protected function setUp(): void
    {
        parent::setUp();

        // Rabu 16 Desember 2026 pukul 08.00 WIB.
        $this->travelTo(Carbon::create(2026, 12, 16, 8, 0, 0, 'Asia/Jakarta'));
        config(['whatsapp.enabled' => false]);

        foreach ([
            'appointments-access', 'appointments-create', 'appointments-update',
            'appointments-delete', 'service-orders-create', 'service-orders-access',
            'service-orders-update', 'payment-settings-access', 'reports-access',
            'customers-access', 'dashboard-access',
        ] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo([
            'appointments-access', 'appointments-create', 'appointments-update',
            'appointments-delete', 'service-orders-create', 'service-orders-access',
            'service-orders-update', 'payment-settings-access', 'dashboard-access',
        ]);

        $this->profile = BusinessProfile::create([
            'business_name' => 'Bengkel Dummy',
            'business_address' => 'Jalan Dummy 1',
            'appointment_open_time' => '09:00',
            'appointment_close_time' => '17:00',
            'appointment_slot_minutes' => 60,
            'appointment_capacity_per_slot' => 2,
            'appointment_closed_weekdays' => [],
            'appointment_holidays' => [],
        ]);
    }

    private function userWith(array $permissions): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        return $user;
    }

    private function customer(array $overrides = []): Customer
    {
        return Customer::create([
            'name' => 'Pemilik Dummy',
            'phone' => '081200000001',
            ...$overrides,
        ]);
    }

    private function vehicle(Customer $customer, array $overrides = []): Vehicle
    {
        return Vehicle::create([
            'customer_id' => $customer->id,
            'plate_number' => 'AG1234XX',
            'brand' => 'Honda',
            'model' => 'Beat',
            ...$overrides,
        ]);
    }

    private function guestBooking(array $overrides = []): array
    {
        return [
            'guest_name' => 'Tamu Dummy',
            'guest_phone' => '081200000002',
            'plate_number' => 'AG 5678 YY',
            'scheduled_at' => '2026-12-17 09:00:00',
            ...$overrides,
        ];
    }

    private function storeGuest(array $overrides = [])
    {
        return $this->actingAs($this->user)
            ->postJson(route('appointments.store'), $this->guestBooking($overrides));
    }

    private function directAppointment(array $overrides = []): Appointment
    {
        return Appointment::create([
            'guest_name' => 'Tamu Dummy',
            'guest_phone' => '081200000002',
            'plate_number' => 'AG5678YY',
            'scheduled_at' => '2026-12-17 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
            ...$overrides,
        ]);
    }

    #[Test]
    public function slot_capacity_blocks_second_booking_sequentially(): void
    {
        $this->profile->update(['appointment_capacity_per_slot' => 1]);

        $this->actingAs($this->user)
            ->getJson(route('appointments.available-slots', ['date' => '2026-12-17']))
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.closed', false)
            ->assertJsonPath('data.slots.0.time', '09:00')
            ->assertJsonPath('data.slots.0.remaining', 1)
            ->assertJsonPath('data.slots.0.available', true);

        $this->storeGuest()->assertOk()
            ->assertJsonPath('data.status', 'scheduled')
            ->assertJsonPath('data.plate_number', 'AG5678YY');

        // Perebutan slot terakhir yang sama secara sekuensial ditolak.
        $this->storeGuest(['plate_number' => 'AG9999ZZ'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('scheduled_at');

        $this->actingAs($this->user)
            ->getJson(route('appointments.available-slots', ['date' => '2026-12-17']))
            ->assertJsonPath('data.slots.0.remaining', 0)
            ->assertJsonPath('data.slots.0.available', false)
            ->assertJsonPath('data.slots.1.available', true);

        // Slot lain tetap bisa, batal/selesai tidak memakan kapasitas.
        $this->storeGuest(['plate_number' => 'AG9999ZZ', 'scheduled_at' => '2026-12-17 10:00:00'])
            ->assertOk();
        Appointment::where('plate_number', 'AG5678YY')->update(['status' => 'cancelled']);
        $this->storeGuest(['plate_number' => 'AG1111AA'])->assertOk();
    }

    #[Test]
    public function slot_rejects_holiday_closed_weekday_past_misaligned_and_outside_hours(): void
    {
        $this->profile->update([
            'appointment_holidays' => ['2026-12-18'],
            'appointment_closed_weekdays' => [0], // Minggu
        ]);

        $this->actingAs($this->user)
            ->getJson(route('appointments.available-slots', ['date' => '2026-12-18']))
            ->assertOk()
            ->assertJsonPath('data.closed', true)
            ->assertJsonPath('data.slots', []);

        $this->storeGuest(['scheduled_at' => '2026-12-18 09:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');
        // 20 Desember 2026 hari Minggu.
        $this->storeGuest(['scheduled_at' => '2026-12-20 09:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');
        // Lampau hari ini (sekarang 08.00).
        $this->storeGuest(['scheduled_at' => '2026-12-16 07:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');
        // Tidak sejajar interval 60 menit dari jam buka.
        $this->storeGuest(['scheduled_at' => '2026-12-17 09:30:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');
        // Di luar jam operasional.
        $this->storeGuest(['scheduled_at' => '2026-12-17 17:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');
        $this->storeGuest(['scheduled_at' => '2026-12-17 08:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('scheduled_at');

        $this->assertSame(0, Appointment::count());
    }

    #[Test]
    public function identity_rules_protect_recorded_owner_and_require_guest_identity(): void
    {
        $owner = $this->customer();
        $vehicle = $this->vehicle($owner);
        $other = $this->customer(['name' => 'Orang Lain', 'phone' => '081200000003']);

        // Tamu tanpa telepon ditolak per field.
        $this->storeGuest(['guest_phone' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('guest_phone');
        // Plat tercatat tidak boleh ditempelkan ke tamu/pelanggan lain.
        $this->storeGuest(['plate_number' => 'ag 1234-xx'])
            ->assertUnprocessable()->assertJsonValidationErrors('plate_number');
        $this->actingAs($this->user)->postJson(route('appointments.store'), [
            'customer_id' => $other->id,
            'plate_number' => 'AG1234XX',
            'scheduled_at' => '2026-12-17 09:00:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('plate_number');
        // Kendaraan bukan milik pelanggan terpilih.
        $this->actingAs($this->user)->postJson(route('appointments.store'), [
            'customer_id' => $other->id,
            'vehicle_id' => $vehicle->id,
            'scheduled_at' => '2026-12-17 09:00:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('vehicle_id');
        // Pelanggan tercatat tanpa kendaraan dan tanpa plat.
        $this->actingAs($this->user)->postJson(route('appointments.store'), [
            'customer_id' => $owner->id,
            'scheduled_at' => '2026-12-17 09:00:00',
        ])->assertUnprocessable()->assertJsonValidationErrors('plate_number');

        // Plat milik sendiri menautkan kendaraan tercatat, plat dinormalisasi.
        $response = $this->actingAs($this->user)->postJson(route('appointments.store'), [
            'customer_id' => $owner->id,
            'plate_number' => 'ag.1234 xx',
            'deliverer_name' => 'Pengantar Dummy',
            'deliverer_phone' => '081200000004',
            'scheduled_at' => '2026-12-17 09:00:00',
        ])->assertOk();
        $response->assertJsonPath('data.vehicle.id', $vehicle->id)
            ->assertJsonPath('data.plate_number', 'AG1234XX')
            ->assertJsonPath('data.guest_name', null)
            ->assertJsonPath('data.deliverer_name', 'Pengantar Dummy');

        // Jasa nonaktif tidak boleh dipilih.
        $inactive = Service::create(['code' => 'JASA-MATI', 'title' => 'Jasa Mati', 'price' => 1000, 'status' => 'inactive']);
        $this->storeGuest(['service_id' => $inactive->id, 'scheduled_at' => '2026-12-17 10:00:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('service_id');
    }

    #[Test]
    public function mechanic_is_always_null_and_never_in_payload(): void
    {
        $mechanic = Mechanic::create([
            'name' => 'Mekanik Dummy',
            'status' => 'active',
            'hourly_rate' => 99999,
            'commission_percentage' => 33,
        ]);

        $response = $this->storeGuest(['mechanic_id' => $mechanic->id])->assertOk();
        $appointment = Appointment::firstOrFail();
        $this->assertNull($appointment->mechanic_id);

        $keys = array_keys($response->json('data'));
        $this->assertSame([
            'id', 'status', 'scheduled_at', 'customer', 'vehicle', 'service',
            'service_order', 'guest_name', 'guest_phone', 'plate_number',
            'deliverer_name', 'deliverer_phone', 'complaint', 'notes',
            'cancellation_reason', 'checked_in_at', 'no_show_at', 'cancelled_at',
            'status_changed_at', 'updated_at', 'whatsapp',
        ], $keys);
        $this->assertStringNotContainsString('mechanic', $response->getContent());
        $this->assertStringNotContainsString('commission', $response->getContent());
        $this->assertStringNotContainsString('99999', $response->getContent());
    }

    #[Test]
    public function lifecycle_transitions_cancel_reason_destroy_and_stale_edit(): void
    {
        $appointment = $this->directAppointment();

        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'confirmed']
        )->assertOk()->assertJsonPath('data.status', 'confirmed');
        $this->assertNotNull($appointment->fresh()->status_changed_at);
        $this->assertSame($this->user->id, $appointment->fresh()->status_changed_by);

        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'scheduled']
        )->assertOk();

        // checked_in/completed tidak bisa manual.
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'checked_in']
        )->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'completed']
        )->assertUnprocessable()->assertJsonValidationErrors('status');

        // Batal wajib alasan.
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'cancelled']
        )->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'cancelled', 'reason' => 'Pelanggan berubah pikiran']
        )->assertOk()
            ->assertJsonPath('data.cancellation_reason', 'Pelanggan berubah pikiran');
        $this->assertNotNull($appointment->fresh()->cancelled_at);

        // Terminal: tidak bisa hidup lagi, tidak bisa diedit, tidak bisa dihapus.
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $appointment->id),
            ['status' => 'confirmed']
        )->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->actingAs($this->user)->get(route('appointments.edit', $appointment->id))
            ->assertRedirect(route('appointments.index'))
            ->assertSessionHas('error');
        $this->actingAs($this->user)->deleteJson(route('appointments.destroy', $appointment->id))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('appointment');
        $this->assertDatabaseHas('appointments', ['id' => $appointment->id, 'status' => 'cancelled']);

        // no_show terminal dan tercatat waktunya.
        $noShow = $this->directAppointment(['plate_number' => 'AG2222BB']);
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $noShow->id),
            ['status' => 'no_show']
        )->assertOk();
        $this->assertNotNull($noShow->fresh()->no_show_at);
        $this->actingAs($this->user)->patchJson(
            route('appointments.updateStatus', $noShow->id),
            ['status' => 'scheduled']
        )->assertUnprocessable();

        // Edit basi (expected_updated_at tidak cocok) ditolak.
        $editable = $this->directAppointment(['plate_number' => 'AG3333CC']);
        $payload = $this->guestBooking([
            'plate_number' => 'AG3333CC',
            'expected_updated_at' => '2026-01-01 00:00:00',
        ]);
        $this->actingAs($this->user)->putJson(route('appointments.update', $editable->id), $payload)
            ->assertUnprocessable()->assertJsonValidationErrors('expected_updated_at');

        $payload['expected_updated_at'] = $editable->updated_at->format('Y-m-d H:i:s');
        $payload['scheduled_at'] = '2026-12-17 11:00:00';
        $this->actingAs($this->user)->putJson(route('appointments.update', $editable->id), $payload)
            ->assertOk()->assertJsonPath('data.scheduled_at', '2026-12-17 11:00:00');
    }

    #[Test]
    public function check_in_prefills_creates_order_with_initial_service_and_is_idempotent(): void
    {
        $owner = $this->customer();
        $type = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS', 'is_active' => true]);
        $vehicle = $this->vehicle($owner, ['vehicle_type_id' => $type->id]);
        $service = Service::create([
            'code' => 'SERVIS-RINGAN', 'title' => 'Servis Ringan', 'price' => 50000,
            'est_time_minutes' => 45, 'status' => 'active',
        ]);
        ServiceVehiclePrice::create([
            'service_id' => $service->id, 'vehicle_type_id' => $type->id, 'price' => 75000,
        ]);
        $mechanic = Mechanic::create(['name' => 'Mekanik Dummy', 'status' => 'active']);

        $appointment = $this->directAppointment([
            'customer_id' => $owner->id,
            'vehicle_id' => $vehicle->id,
            'service_id' => $service->id,
            'guest_name' => null,
            'guest_phone' => null,
            'plate_number' => 'AG1234XX',
            'complaint' => 'Mesin brebet',
            'scheduled_at' => '2026-12-16 09:00:00',
        ]);

        $this->actingAs($this->user)->get(route('appointments.check-in', $appointment->id))
            ->assertRedirect(route('service-orders.quick-intake.create', ['appointment_id' => $appointment->id]));

        $this->actingAs($this->user)
            ->get(route('service-orders.quick-intake.create', ['appointment_id' => $appointment->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/QuickIntake')
                ->where('appointment.id', $appointment->id)
                ->where('appointment.service.price', 75000)
                ->where('active_order', null));

        $payload = [
            'appointment_id' => $appointment->id,
            'customer_name' => 'Pengantar Dummy',
            'customer_phone' => '081200000004',
            'plate_number' => 'AG1234XX',
            'odometer_km' => 12000,
            'complaint' => 'Mesin brebet',
            'deliverer_name' => 'Pengantar Dummy',
            'deliverer_phone' => '081200000004',
        ];
        $response = $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), $payload)
            ->assertOk();
        $orderId = $response->json('data.id');

        $order = ServiceOrder::findOrFail($orderId);
        $this->assertSame('pending', $order->status);
        $this->assertSame($owner->id, $order->customer_id);
        $this->assertSame('Pemilik Dummy', $order->customer->name);
        $this->assertStringContainsString('Mesin brebet', $order->notes);
        $this->assertStringContainsString('Jasa awal: Servis Ringan', $order->notes);
        $this->assertStringContainsString('Pengantar: Pengantar Dummy', $order->notes);
        $detail = $order->details()->firstOrFail();
        $this->assertSame($service->id, $detail->service_id);
        $this->assertSame(1, (int) $detail->qty);
        $this->assertSame(75000, (int) $detail->price);
        $this->assertSame(75000, (int) $detail->amount);
        $this->assertSame(75000, (int) $detail->final_amount);
        $this->assertSame(75000, (int) $order->labor_cost);

        $appointment->refresh();
        $this->assertSame(Appointment::STATUS_CHECKED_IN, $appointment->status);
        $this->assertSame($order->id, $appointment->service_order_id);
        $this->assertNotNull($appointment->checked_in_at);

        // Simpan ganda idempoten: order yang sama, tidak ada order baru.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), $payload)
            ->assertOk()->assertJsonPath('data.id', $order->id);
        $this->assertSame(1, ServiceOrder::count());

        // Check-in ulang mengarah ke order.
        $this->actingAs($this->user)->get(route('appointments.check-in', $appointment->id))
            ->assertRedirect(route('service-orders.show', $order->id));

        // Status booking mengikuti order: selesai, lalu dibuka lagi.
        $this->actingAs($this->user)->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress', 'mechanic_id' => $mechanic->id,
        ])->assertOk();
        $this->actingAs($this->user)->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'completed',
        ])->assertOk();
        $this->assertSame(Appointment::STATUS_COMPLETED, $appointment->fresh()->status);

        $this->actingAs($this->user)->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'in_progress',
        ])->assertOk();
        $this->assertSame(Appointment::STATUS_CHECKED_IN, $appointment->fresh()->status);
    }

    #[Test]
    public function check_in_guest_creates_owner_and_active_order_blocks(): void
    {
        $appointment = $this->directAppointment([
            'scheduled_at' => '2026-12-16 09:00:00',
            'complaint' => 'Ganti oli',
        ]);

        $response = $this->actingAs($this->user)->postJson(route('service-orders.quick-intake.store'), [
            'appointment_id' => $appointment->id,
            'customer_name' => 'Tamu Dummy',
            'customer_phone' => '081200000002',
            'plate_number' => 'AG5678YY',
            'odometer_km' => 5000,
            'deliverer_name' => 'Saudara Tamu',
            'deliverer_phone' => '081200000009',
        ])->assertOk();

        $order = ServiceOrder::findOrFail($response->json('data.id'));
        $this->assertSame('Tamu Dummy', $order->customer->name);
        $this->assertSame('AG5678YY', $order->vehicle->plate_number);
        $this->assertStringContainsString('Pengantar: Saudara Tamu', $order->notes);

        // Kendaraan yang sama masih punya order aktif: booking lain
        // hari ini untuk plat itu tidak bisa check-in menjadi order ganda.
        $second = $this->directAppointment([
            'scheduled_at' => '2026-12-16 10:00:00',
            'guest_name' => 'Tamu Dummy',
        ]);
        $this->actingAs($this->user)
            ->get(route('service-orders.quick-intake.create', ['appointment_id' => $second->id]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('active_order.id', $order->id));
        $this->actingAs($this->user)->postJson(route('service-orders.quick-intake.store'), [
            'appointment_id' => $second->id,
            'customer_name' => 'Tamu Dummy',
            'customer_phone' => '081200000002',
            'plate_number' => 'AG5678YY',
            'odometer_km' => 5100,
        ])->assertUnprocessable()->assertJsonValidationErrors('vehicle_id');
        $this->assertSame(Appointment::STATUS_SCHEDULED, $second->fresh()->status);
        $this->assertNull($second->fresh()->service_order_id);

        // Order batal membuat booking ikut batal.
        $this->actingAs($this->user)->postJson(route('service-orders.update-status', $order->id), [
            'status' => 'cancelled', 'audit_reason' => 'Batal dummy',
        ])->assertOk();
        $this->assertSame(Appointment::STATUS_CANCELLED, $appointment->fresh()->status);
        $this->assertNotNull($appointment->fresh()->cancelled_at);
    }

    #[Test]
    public function check_in_rejects_other_day_and_final_booking(): void
    {
        $tomorrow = $this->directAppointment();
        $this->actingAs($this->user)->get(route('appointments.check-in', $tomorrow->id))
            ->assertSessionHas('error');
        $this->actingAs($this->user)->postJson(route('service-orders.quick-intake.store'), [
            'appointment_id' => $tomorrow->id,
            'customer_name' => 'Tamu Dummy',
            'customer_phone' => '081200000002',
            'plate_number' => 'AG5678YY',
            'odometer_km' => 1000,
        ])->assertUnprocessable()->assertJsonValidationErrors('appointment_id');
    }

    #[Test]
    public function supporting_permissions_follow_booking_cashier(): void
    {
        $owner = $this->customer();
        $this->vehicle($owner);
        $service = Service::create(['code' => 'SERVIS-RINGAN', 'title' => 'Servis Ringan', 'price' => 50000, 'status' => 'active']);
        $appointment = $this->directAppointment(['scheduled_at' => '2026-12-16 09:00:00']);

        // Hanya-lihat: daftar bisa, aksi dan pendukung tidak.
        $viewer = $this->userWith(['appointments-access']);
        $this->actingAs($viewer)->get(route('appointments.index'))->assertOk();
        $this->actingAs($viewer)->postJson(route('appointments.store'), $this->guestBooking())
            ->assertForbidden();
        $this->actingAs($viewer)->getJson(route('appointments.available-slots', ['date' => '2026-12-17']))
            ->assertForbidden();
        $this->actingAs($viewer)->getJson(route('appointments.create'))->assertForbidden();
        $this->actingAs($viewer)->postJson(route('whatsapp.messages.reminder', $appointment->id))
            ->assertForbidden();
        $this->actingAs($viewer)->getJson(route('catalog.search.customers', ['q' => 'Pemilik']))
            ->assertForbidden();
        $this->actingAs($viewer)->getJson(route('catalog.search.services', ['q' => 'Servis']))
            ->assertForbidden();

        // Kasir booking saja: katalog, pencarian, tambah pelanggan cepat,
        // dan slot bisa dipakai tanpa permission modul lain.
        $cashier = $this->userWith(['appointments-create', 'appointments-update']);
        $this->actingAs($cashier)->getJson(route('catalog.search.customers', ['q' => 'Pemilik']))
            ->assertOk()
            ->assertJsonPath('data.0.vehicles.0.plate_number', 'AG1234XX')
            ->assertJsonPath('data.0.vehicles.0.customer_id', $owner->id);
        $this->actingAs($cashier)->getJson(route('catalog.search.services', ['q' => 'Servis']))
            ->assertOk()->assertJsonPath('data.0.id', $service->id);
        $this->actingAs($cashier)->getJson(route('customers.search', ['q' => 'AG1234']))
            ->assertOk()->assertJsonPath('data.0.vehicles.0.plate_number', 'AG1234XX');
        $this->actingAs($cashier)->postJson(route('customers.storeAjax'), [
            'name' => 'Pelanggan Cepat', 'phone' => '081200000777',
        ])->assertOk()->assertJsonPath('customer.vehicles', []);
        $this->actingAs($cashier)->getJson(route('appointments.available-slots', ['date' => '2026-12-17']))
            ->assertOk();

        // Pengingat manual bukan lagi milik laporan.
        $reporter = $this->userWith(['reports-access']);
        $this->actingAs($reporter)->postJson(route('whatsapp.messages.reminder', $appointment->id))
            ->assertForbidden();

        // Check-in butuh kedua permission.
        $onlyUpdate = $this->userWith(['appointments-update']);
        $this->actingAs($onlyUpdate)->getJson(route('appointments.check-in', $appointment->id))
            ->assertForbidden();
        $onlyOrder = $this->userWith(['service-orders-create']);
        $this->actingAs($onlyOrder)->getJson(route('appointments.check-in', $appointment->id))
            ->assertForbidden();
        $both = $this->userWith(['appointments-update', 'service-orders-create']);
        $this->actingAs($both)->get(route('appointments.check-in', $appointment->id))
            ->assertRedirect(route('service-orders.quick-intake.create', ['appointment_id' => $appointment->id]));
    }

    #[Test]
    public function whatsapp_created_rescheduled_cancelled_manual_and_h_minus_one_dedupe(): void
    {
        config(['whatsapp.enabled' => true, 'whatsapp.notifications.appointment' => true]);
        Queue::fake();

        $response = $this->storeGuest(['complaint' => 'Rem bunyi'])->assertOk();
        $appointment = Appointment::firstOrFail();

        $created = WhatsAppOutboundMessage::where('event_type', 'appointment.created')->firstOrFail();
        $this->assertSame('queued', $created->status);
        $this->assertSame('081200000002', $created->phone);
        $this->assertStringContainsString('AG5678YY', $created->message);
        $this->assertStringContainsString('jam kedatangan', $created->message);
        $this->assertStringContainsString('Rem bunyi', $created->message);
        $this->assertStringNotContainsString('Mekanik', $created->message);
        $this->assertStringNotContainsString('SCHEDULED', $created->message);
        $response->assertJsonPath('data.whatsapp.event_type', 'appointment.created');

        // Antre ulang jenis+jadwal yang sama tidak dobel.
        app(\App\Services\WhatsAppMessageService::class)
            ->queueAppointmentMessage($appointment, 'created');
        $this->assertSame(1, WhatsAppOutboundMessage::where('event_type', 'appointment.created')->count());

        // Jadwal ulang berkabar, edit tanpa ganti jadwal tidak.
        $payload = $this->guestBooking([
            'complaint' => 'Rem bunyi',
            'expected_updated_at' => $appointment->updated_at->format('Y-m-d H:i:s'),
        ]);
        $this->actingAs($this->user)->putJson(route('appointments.update', $appointment->id), $payload)
            ->assertOk();
        $this->assertSame(0, WhatsAppOutboundMessage::where('event_type', 'appointment.rescheduled')->count());

        $payload['scheduled_at'] = '2026-12-17 11:00:00';
        $payload['expected_updated_at'] = $appointment->fresh()->updated_at->format('Y-m-d H:i:s');
        $this->actingAs($this->user)->putJson(route('appointments.update', $appointment->id), $payload)
            ->assertOk();
        $this->assertSame(1, WhatsAppOutboundMessage::where('event_type', 'appointment.rescheduled')->count());

        // Pengingat manual unik per klik.
        $this->actingAs($this->user)->postJson(route('whatsapp.messages.reminder', $appointment->id))->assertOk();
        $this->actingAs($this->user)->postJson(route('whatsapp.messages.reminder', $appointment->id))->assertOk();
        $this->assertSame(2, WhatsAppOutboundMessage::where('event_type', 'appointment.manual')->count());

        // H-1 tepat besok: booking ini besok 11.00, booking lusa tidak,
        // booking besok yang batal tidak.
        $this->directAppointment([
            'plate_number' => 'AG4444DD',
            'scheduled_at' => '2026-12-18 09:00:00',
        ]);
        $this->directAppointment([
            'plate_number' => 'AG5555EE',
            'scheduled_at' => '2026-12-17 13:00:00',
            'status' => Appointment::STATUS_CANCELLED,
        ]);
        $this->artisan('whatsapp:send-appointment-reminders', ['--days' => 1])->assertSuccessful();
        $reminders = WhatsAppOutboundMessage::where('event_type', 'appointment.reminder')->get();
        $this->assertCount(1, $reminders);
        $this->assertSame($appointment->id, $reminders->first()->related_id);

        // Jalan lagi: dedupe per jadwal, tidak dobel.
        $this->artisan('whatsapp:send-appointment-reminders', ['--days' => 1])->assertSuccessful();
        $this->assertSame(1, WhatsAppOutboundMessage::where('event_type', 'appointment.reminder')->count());

        // Batal berkabar beserta alasannya.
        $this->actingAs($this->user)->patchJson(route('appointments.updateStatus', $appointment->id), [
            'status' => 'cancelled', 'reason' => 'Motor sudah beres di tempat lain',
        ])->assertOk();
        $cancelled = WhatsAppOutboundMessage::where('event_type', 'appointment.cancelled')->firstOrFail();
        $this->assertStringContainsString('dibatalkan', $cancelled->message);
        $this->assertStringContainsString('Motor sudah beres di tempat lain', $cancelled->message);
    }

    #[Test]
    public function whatsapp_disabled_never_blocks_booking_and_records_failed(): void
    {
        // Toggle kabar booking menyala, WhatsApp global mati.
        config(['whatsapp.notifications.appointment' => true]);
        $this->storeGuest()->assertOk()
            ->assertJsonPath('data.whatsapp.status', 'failed');
        $outbound = WhatsAppOutboundMessage::firstOrFail();
        $this->assertSame('failed', $outbound->status);
        $this->assertNotNull($outbound->error_message);
    }

    #[Test]
    public function fresh_profile_defaults_match_workshop_hours_and_slots(): void
    {
        // Instalasi baru/reset: bawaan selaras jam bengkel di website.
        $this->profile->delete();
        $profile = BusinessProfile::current();
        $this->assertSame('07:30', $profile->appointment_open_time);
        $this->assertSame('16:30', $profile->appointment_close_time);
        $this->assertSame(60, $profile->appointment_slot_minutes);
        $this->assertSame(2, $profile->appointment_capacity_per_slot);
        $this->assertSame([], $profile->appointment_closed_weekdays);
        $this->assertSame([], $profile->appointment_holidays);

        // Kolom lama yang kosong memakai bawaan yang sama.
        $profile->appointment_open_time = '';
        $profile->appointment_close_time = '';
        $settings = $profile->appointmentSettings();
        $this->assertSame('07:30', $settings['appointment_open_time']);
        $this->assertSame('16:30', $settings['appointment_close_time']);

        $slots = $this->actingAs($this->user)
            ->getJson(route('appointments.available-slots', ['date' => '2026-12-17']))
            ->assertOk()
            ->json('data.slots');
        $this->assertSame('07:30', $slots[0]['time']);
        $this->assertSame('15:30', $slots[array_key_last($slots)]['time']);
    }

    #[Test]
    public function appointment_settings_validation_and_profile_payload(): void
    {
        $this->actingAs($this->user)->get(route('settings.business-profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('profile.appointment_open_time', '09:00')
                ->where('profile.appointment_close_time', '17:00')
                ->where('profile.appointment_slot_minutes', 60)
                ->where('profile.appointment_capacity_per_slot', 2)
                ->where('profile.appointment_closed_weekdays', [])
                ->where('profile.appointment_holidays', []));

        $base = ['business_name' => 'Bengkel Dummy'];
        $this->actingAs($this->user)->putJson(route('settings.business-profile.update'), [
            ...$base,
            'appointment_open_time' => '08:00',
            'appointment_close_time' => '16:00',
            'appointment_slot_minutes' => 30,
            'appointment_capacity_per_slot' => 3,
            'appointment_closed_weekdays' => [0],
            'appointment_holidays' => ['2026-12-25'],
        ])->assertOk()
            ->assertJsonPath('data.appointment_slot_minutes', 30)
            ->assertJsonPath('data.appointment_closed_weekdays', [0]);

        $invalid = [
            ['appointment_open_time' => '16:00', 'appointment_close_time' => '16:00'],
            ['appointment_slot_minutes' => 45],
            ['appointment_capacity_per_slot' => 0],
            ['appointment_capacity_per_slot' => 51],
            ['appointment_closed_weekdays' => [7]],
            ['appointment_closed_weekdays' => [0, 0]],
            ['appointment_holidays' => ['2026-12-25', '2026-12-25']],
            ['appointment_holidays' => ['25-12-2026']],
            ['appointment_open_time' => 'pagi'],
        ];
        foreach ($invalid as $fields) {
            $this->actingAs($this->user)->putJson(route('settings.business-profile.update'), [
                ...$base, ...$fields,
            ])->assertUnprocessable();
        }

        $noPermission = $this->userWith(['appointments-access']);
        $this->actingAs($noPermission)->putJson(route('settings.business-profile.update'), $base)
            ->assertForbidden();
    }

    #[Test]
    public function index_filters_ordering_stats_calendar_and_create_payloads(): void
    {
        $past = $this->directAppointment([
            'plate_number' => 'AG1000AA', 'scheduled_at' => '2026-12-15 09:00:00',
            'status' => Appointment::STATUS_COMPLETED,
        ]);
        $today = $this->directAppointment([
            'plate_number' => 'AG2000BB', 'scheduled_at' => '2026-12-16 09:00:00',
            'status' => Appointment::STATUS_CHECKED_IN,
        ]);
        $tomorrow = $this->directAppointment([
            'plate_number' => 'AG3000CC', 'scheduled_at' => '2026-12-17 09:00:00',
        ]);
        $cancelledFuture = $this->directAppointment([
            'plate_number' => 'AG4000DD', 'scheduled_at' => '2026-12-19 09:00:00',
            'status' => Appointment::STATUS_CANCELLED,
        ]);
        $overdue = $this->directAppointment([
            'plate_number' => 'AG5000EE', 'scheduled_at' => '2026-12-14 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
        ]);

        $this->actingAs($this->user)->get(route('appointments.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Appointments/Index')
                // Aktif hari ini/mendatang terdekat dulu, lalu final/lewat terbaru.
                ->where('appointments.data.0.id', $today->id)
                ->where('appointments.data.1.id', $tomorrow->id)
                ->where('appointments.data.2.id', $cancelledFuture->id)
                ->where('appointments.data.3.id', $past->id)
                ->where('appointments.data.4.id', $overdue->id)
                ->where('stats.today', 1)
                ->where('stats.upcoming', 1)
                ->where('stats.checked_in', 1)
                ->where('stats.cancelled', 1)
                ->where('stats.completed', 1)
                ->where('stats.overdue', 1)
                ->where('filters.per_page', 20)
                ->missing('mechanics'));

        $this->actingAs($this->user)->get(route('appointments.index', [
            'search' => 'AG3000', 'status' => 'scheduled',
            'date_from' => '2026-12-17', 'date_to' => '2026-12-17', 'per_page' => 10,
        ]))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('appointments.data', 1)
                ->where('appointments.data.0.id', $tomorrow->id)
                ->where('filters.search', 'AG3000')
                ->where('filters.per_page', 10));

        $this->actingAs($this->user)->get(route('appointments.calendar', ['date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Appointments/Calendar')
                ->where('selected_date', '2026-12-17')
                ->where('settings.appointment_capacity_per_slot', 2)
                ->has('stats')
                ->missing('mechanics'));

        $this->actingAs($this->user)->get(route('appointments.create', ['date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Appointments/Create')
                ->where('appointment', null)
                ->where('selected_date', '2026-12-17')
                ->where('settings.appointment_open_time', '09:00'));
        $this->actingAs($this->user)->get(route('appointments.create', ['date' => '2026-02-31']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('selected_date', null));

        $this->actingAs($this->user)->get(route('appointments.edit', $tomorrow->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Appointments/Edit')
                ->where('appointment.id', $tomorrow->id)
                ->where('settings.appointment_slot_minutes', 60)
                ->missing('mechanics'));
    }

    #[Test]
    public function ics_escapes_uses_utc_cancelled_status_and_workshop_location(): void
    {
        $appointment = $this->directAppointment([
            'scheduled_at' => '2026-12-17 09:00:00',
            'status' => Appointment::STATUS_CANCELLED,
            'complaint' => "Rem, bunyi; keras\nsekali",
            'cancellation_reason' => 'Batal, berubah pikiran',
        ]);

        $response = $this->actingAs($this->user)
            ->get(route('appointments.export', $appointment->id))
            ->assertOk();
        $ics = $response->getContent();

        // 09.00 WIB = 02.00 UTC, durasi slot 60 menit.
        $this->assertStringContainsString('DTSTART:20261217T020000Z', $ics);
        $this->assertStringContainsString('DTEND:20261217T030000Z', $ics);
        $this->assertStringContainsString('STATUS:CANCELLED', $ics);
        $this->assertStringContainsString('LOCATION:Bengkel Dummy\\, Jalan Dummy 1', $ics);
        $this->assertStringContainsString('Rem\\, bunyi\\; keras\\nsekali', $ics);
        $this->assertStringNotContainsString('Mekanik', $ics);
        $this->assertStringNotContainsString('ORGANIZER', $ics);
    }

    #[Test]
    public function dashboard_today_includes_checked_in_without_mechanic(): void
    {
        $this->directAppointment([
            'plate_number' => 'AG6000FF', 'scheduled_at' => '2026-12-16 09:00:00',
            'status' => Appointment::STATUS_CHECKED_IN,
        ]);
        $this->directAppointment([
            'plate_number' => 'AG7000GG', 'scheduled_at' => '2026-12-16 10:00:00',
            'status' => Appointment::STATUS_CANCELLED,
        ]);

        $response = $this->actingAs($this->user)->get(route('dashboard'))->assertOk();
        $response->assertInertia(fn (Assert $page) => $page
            ->where('workshop.appointmentsToday', 1)
            ->where('workshop.todayAppointments.0.status', 'checked_in')
            ->where('workshop.todayAppointments.0.customer', 'Tamu Dummy')
            ->where('workshop.todayAppointments.0.vehicle', 'AG6000FF')
            ->missing('workshop.todayAppointments.0.mechanic'));
    }

    #[Test]
    public function broadcast_event_is_private_with_minimal_payload(): void
    {
        $event = new AppointmentCreated([
            'id' => 7,
            'status' => 'scheduled',
            'scheduled_at' => '2026-12-17 09:00:00',
            'notes' => 'tidak boleh disiarkan',
            'guest_phone' => '081200000002',
        ]);

        $channels = $event->broadcastOn();
        $this->assertCount(1, $channels);
        $this->assertInstanceOf(PrivateChannel::class, $channels[0]);
        $this->assertSame('private-workshop.appointments', $channels[0]->name);
        $this->assertSame([
            'id' => 7,
            'status' => 'scheduled',
            'scheduled_at' => '2026-12-17 09:00:00',
        ], $event->broadcastWith());
    }
}
