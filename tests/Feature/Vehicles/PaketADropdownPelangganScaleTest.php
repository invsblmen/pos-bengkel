<?php

namespace Tests\Feature\Vehicles;

use App\Models\User;
use App\Models\Vehicle;
use App\Models\WhatsAppOutboundMessage;
use App\Models\WhatsAppSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Sisa Paket A: buat/edit kendaraan dan halaman Kirim Pesan WhatsApp
 * tidak memuat semua pelanggan; pesan dedupe tidak bisa dikirim ulang.
 */
class PaketADropdownPelangganScaleTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['vehicles-access', 'vehicles-create', 'vehicles-edit', 'whatsapp-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['vehicles-access', 'vehicles-create', 'vehicles-edit', 'whatsapp-access']);

        $now = '2026-12-28 08:00:00';
        for ($i = 1; $i <= 30; $i++) {
            $customerId = DB::table('customers')->insertGetId([
                'name' => "Pelanggan Dummy {$i}",
                'phone' => '0812000000'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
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
    public function vehicle_create_props_do_not_load_all_customers(): void
    {
        $this->actingAs($this->user)
            ->get(route('vehicles.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vehicles/Create')
                ->has('customers', 0));
    }

    #[Test]
    public function vehicle_edit_props_only_carry_selected_owner(): void
    {
        $this->actingAs($this->user)
            ->get(route('vehicles.edit', $this->vehicleId))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vehicles/Edit')
                ->has('customers', 1)
                ->where('customers.0.id', $this->customerId));
    }

    #[Test]
    public function customer_search_is_bounded_for_vehicle_and_whatsapp_roles(): void
    {
        $this->actingAs($this->user)
            ->getJson(route('customers.search', ['q' => 'Pelanggan Dummy', 'limit' => 5]))
            ->assertOk()
            ->assertJsonCount(5, 'data');
    }

    #[Test]
    public function whatsapp_messages_props_do_not_load_all_customers(): void
    {
        $this->actingAs($this->user)
            ->get(route('whatsapp.messages.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/WhatsApp/Manage')
                ->has('customers', 0)
                ->where('summary.customers', 30));
    }

    #[Test]
    public function dedupe_message_cannot_be_retried_but_plain_failed_can(): void
    {
        Queue::fake();
        WhatsAppSetting::query()->updateOrCreate(
            ['id' => 1],
            ['enabled' => true, 'notify_service_order' => true]
        );

        $dedupe = WhatsAppOutboundMessage::create([
            'event_type' => 'appointment.reminder',
            'phone' => '081200000001',
            'message' => 'Pengingat dummy',
            'status' => 'failed',
            'dedupe_key' => 'appointment:1:reminder:2026-12-28',
        ]);
        $plain = WhatsAppOutboundMessage::create([
            'event_type' => 'whatsapp.promo',
            'phone' => '081200000002',
            'message' => 'Promo dummy',
            'status' => 'failed',
        ]);

        $this->actingAs($this->user)
            ->post(route('whatsapp.logs.retry', $dedupe->id))
            ->assertSessionHasErrors('retry');
        $this->assertSame('failed', $dedupe->fresh()->status);

        $this->actingAs($this->user)
            ->post(route('whatsapp.logs.retry', $plain->id))
            ->assertSessionHasNoErrors();
        $this->assertSame('queued', $plain->fresh()->status);
    }
}
