<?php

namespace Tests\Feature\Dashboard;

use App\Models\Customer;
use App\Models\Part;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Pencarian global Cmd+K: rute cukup login, tetapi tiap kelompok
 * hasil digerbang permission modulnya di controller.
 */
class GlobalSearchTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'service-orders-access', 'vehicles-access',
        'customers-access', 'parts-access',
    ];

    private function userWith(string ...$permissions): User
    {
        foreach (self::PERMISSIONS as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function seedMatchingData(): array
    {
        $customer = Customer::create([
            'name' => 'Bengkel Dummy',
            'phone' => '0812-3456-7890',
            'identity_number' => '3500000000000001',
        ]);
        $vehicle = Vehicle::create([
            'customer_id' => $customer->id,
            'brand' => 'Honda',
            'model' => 'Beat Dummy',
            'plate_number' => 'AG 3912 CH',
        ]);
        $order = ServiceOrder::create([
            'order_number' => 'SO-DUMMY-001',
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => ServiceOrder::STATUS_PENDING,
        ]);
        $part = Part::create([
            'name' => 'Kampas Dummy',
            'part_number' => 'DUMMY-001',
            'buy_price' => 30000,
            'sell_price' => 50000,
            'stock' => 5,
            'status' => 'active',
        ]);

        return compact('customer', 'vehicle', 'order', 'part');
    }

    private function groupKeys($response): array
    {
        return array_column($response->json('data.groups'), 'key');
    }

    #[Test]
    public function tamu_ditolak(): void
    {
        $this->getJson(route('global-search', ['q' => 'dummy']))
            ->assertUnauthorized();
    }

    #[Test]
    public function pengguna_berpermission_menerima_semua_kelompoknya(): void
    {
        $data = $this->seedMatchingData();
        $user = $this->userWith(...self::PERMISSIONS);

        $response = $this->actingAs($user)
            ->getJson(route('global-search', ['q' => 'dummy']))
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSame(['orders', 'vehicles', 'customers', 'parts'], $this->groupKeys($response));
        $groups = collect($response->json('data.groups'))->keyBy('key');
        $this->assertSame($data['order']->id, $groups['orders']['items'][0]['id']);
        $this->assertSame(route('service-orders.show', $data['order']->id), $groups['orders']['items'][0]['url']);
        $this->assertSame(route('vehicles.show', $data['vehicle']->id), $groups['vehicles']['items'][0]['url']);
        $this->assertSame(route('customers.show', $data['customer']->id), $groups['customers']['items'][0]['url']);
        $this->assertSame(route('parts.show', $data['part']->id), $groups['parts']['items'][0]['url']);
        // Field sensitif tidak ikut terkirim.
        $this->assertStringNotContainsString('3500000000000001', $response->getContent());
        $this->assertStringNotContainsString('30000', $response->getContent());
    }

    #[Test]
    public function tanpa_permission_modul_kelompok_tidak_dikirim(): void
    {
        $this->seedMatchingData();

        $response = $this->actingAs($this->userWith('customers-access'))
            ->getJson(route('global-search', ['q' => 'dummy']))
            ->assertOk();

        $this->assertSame(['customers'], $this->groupKeys($response));

        $response = $this->actingAs($this->userWith())
            ->getJson(route('global-search', ['q' => 'dummy']))
            ->assertOk()
            ->assertJsonPath('data.groups', []);
    }

    #[Test]
    public function super_admin_menerima_semua_kelompok(): void
    {
        $this->seedMatchingData();
        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        $user = $this->userWith();
        $user->assignRole('super-admin');

        $response = $this->actingAs($user)
            ->getJson(route('global-search', ['q' => 'dummy']))
            ->assertOk();

        $this->assertSame(['orders', 'vehicles', 'customers', 'parts'], $this->groupKeys($response));
    }

    #[Test]
    public function query_pendek_dan_kosong_hasil_kosong(): void
    {
        $this->seedMatchingData();
        $user = $this->userWith(...self::PERMISSIONS);

        foreach (['', 'd', ' '] as $q) {
            $this->actingAs($user)
                ->getJson(route('global-search', ['q' => $q]))
                ->assertOk()
                ->assertJsonPath('data.groups', []);
        }
    }

    #[Test]
    public function plat_tanpa_spasi_menemukan_kendaraan_dan_order(): void
    {
        $data = $this->seedMatchingData();
        $user = $this->userWith('vehicles-access', 'service-orders-access');

        $response = $this->actingAs($user)
            ->getJson(route('global-search', ['q' => 'ag3912ch']))
            ->assertOk();

        $groups = collect($response->json('data.groups'))->keyBy('key');
        $this->assertSame($data['vehicle']->id, $groups['vehicles']['items'][0]['id']);
        $this->assertSame('AG 3912 CH', $groups['vehicles']['items'][0]['label']);
        $this->assertSame($data['order']->id, $groups['orders']['items'][0]['id']);
    }

    #[Test]
    public function hasil_terbatas_lima_per_kelompok(): void
    {
        for ($i = 0; $i < 8; $i++) {
            Customer::create(['name' => "Pelanggan Dummy {$i}", 'phone' => "08120000000{$i}"]);
            Part::create([
                'name' => "Part Dummy {$i}",
                'part_number' => "DUMMY-00{$i}",
                'buy_price' => 1000,
                'sell_price' => 2000,
                'stock' => 1,
                'status' => 'active',
            ]);
        }
        $user = $this->userWith('customers-access', 'parts-access');

        $response = $this->actingAs($user)
            ->getJson(route('global-search', ['q' => 'dummy']))
            ->assertOk();

        foreach ($response->json('data.groups') as $group) {
            $this->assertCount(5, $group['items'], "Kelompok {$group['key']} melebihi batas");
        }
    }
}
