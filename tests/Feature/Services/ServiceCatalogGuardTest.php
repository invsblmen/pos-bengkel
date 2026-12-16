<?php

namespace Tests\Feature\Services;

use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\VehicleType;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 1 audit Layanan 2026-12-16: edit jasa tidak membuang
 * kesesuaian/harga tipe, jasa nonaktif tidak bisa dipilih kasir
 * (order lama tetap bisa diedit), kompleksitas keluar dari form.
 */
class ServiceCatalogGuardTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['services-create', 'services-edit', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());

        $now = '2026-12-16 19:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG1234XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    private function makeService(string $title, string $status = 'active', array $extra = []): Service
    {
        return Service::create(array_merge([
            'code' => 'SVC-'.strtoupper(substr(md5($title), 0, 8)),
            'title' => $title,
            'price' => 100000,
            'est_time_minutes' => 60,
            'status' => $status,
            'incentive_mode' => 'same',
        ], $extra));
    }

    private function orderPayload(array $serviceIds): array
    {
        return [
            'submission_token' => 'token-'.uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'odometer_km' => 15000,
            'notes' => 'catatan dummy',
            'items' => array_map(fn ($id) => [
                'service_id' => $id,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ], $serviceIds),
        ];
    }

    #[Test]
    public function editing_name_only_preserves_vehicle_types_and_type_prices(): void
    {
        $category = ServiceCategory::create(['name' => 'Servis Berkala']);
        $beat = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS']);
        $vario = VehicleType::create(['brand' => 'Honda', 'model' => 'Vario', 'variant' => '160']);
        $service = $this->makeService('Tune-Up', 'active', [
            'service_category_id' => $category->id,
            'complexity_level' => 'hard',
        ]);
        $service->vehicleTypes()->attach([$beat->id, $vario->id]);
        $service->vehiclePrices()->create(['vehicle_type_id' => $beat->id, 'price' => 80000]);
        $service->vehiclePrices()->create(['vehicle_type_id' => $vario->id, 'price' => 120000]);

        // Form edit menerima katalog yang sudah ada, bukan kosong.
        $this->actingAs($this->user)
            ->get(route('services.edit', $service))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard/Services/Edit')
                ->has('service.vehicle_types', 2)
                ->has('service.vehicle_prices', 2)
                ->where('service.vehicle_prices', fn ($prices) => collect($prices)
                    ->pluck('price')->sort()->values()->all() === [80000, 120000]));

        // Simpan seperti form: hanya nama berubah, katalog dikirim balik
        // apa adanya, tanpa kompleksitas.
        $this->actingAs($this->user)
            ->put(route('services.update', $service), [
                'service_category_id' => $category->id,
                'name' => 'Tune-Up Lengkap',
                'price' => 100000,
                'duration' => 60,
                'status' => 'active',
                'incentive_mode' => 'same',
                'vehicle_type_ids' => [$beat->id, $vario->id],
                'vehicle_prices' => [
                    ['vehicle_type_id' => $beat->id, 'price' => 80000],
                    ['vehicle_type_id' => $vario->id, 'price' => 120000],
                ],
            ])
            ->assertRedirect();

        $fresh = $service->fresh();
        $this->assertSame('Tune-Up Lengkap', $fresh->title);
        $this->assertSame(2, $fresh->vehicleTypes()->count());
        $this->assertSame(80000, $fresh->priceForVehicleType($beat->id));
        $this->assertSame(120000, $fresh->priceForVehicleType($vario->id));
        // Nilai kompleksitas lama tidak tertimpa paksa.
        $this->assertSame('hard', $fresh->complexity_level);
    }

    #[Test]
    public function storing_service_without_complexity_succeeds(): void
    {
        $category = ServiceCategory::create(['name' => 'Servis Berkala']);

        $this->actingAs($this->user)
            ->post(route('services.store'), [
                'service_category_id' => $category->id,
                'name' => 'Ganti Oli',
                'price' => 50000,
                'duration' => 30,
                'status' => 'active',
                'incentive_mode' => 'same',
            ])
            ->assertRedirect();

        $service = Service::where('title', 'Ganti Oli')->firstOrFail();
        $this->assertSame('medium', $service->complexity_level);
    }

    #[Test]
    public function catalog_search_excludes_inactive_services(): void
    {
        $active = $this->makeService('Servis Ringan Aktif');
        $this->makeService('Servis Ringan Nonaktif', 'inactive');

        $response = $this->actingAs($this->user)
            ->getJson(route('catalog.search.services', ['q' => 'Servis Ringan']))
            ->assertOk();

        $this->assertSame([$active->id], collect($response->json('data'))->pluck('id')->all());
    }

    #[Test]
    public function new_order_with_inactive_service_is_rejected(): void
    {
        $inactive = $this->makeService('Jasa Lama Nonaktif', 'inactive');

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->orderPayload([$inactive->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');
        $this->assertSame(0, ServiceOrder::count());
    }

    #[Test]
    public function old_order_with_inactive_service_stays_editable_but_cannot_add_another_inactive(): void
    {
        $inactive = $this->makeService('Jasa Lama Nonaktif', 'inactive');
        $otherInactive = $this->makeService('Jasa Lain Nonaktif', 'inactive');
        $now = '2026-12-16 19:00:00';
        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-NONAKTIF-LAMA', 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'status' => 'pending', 'odometer_km' => 15000,
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0, 'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $orderId, 'service_id' => $inactive->id,
            'qty' => 1, 'price' => 100000, 'amount' => 100000, 'final_amount' => 100000,
            'created_at' => $now, 'updated_at' => $now,
        ]);

        // Menambah jasa nonaktif baru ke order lama ditolak.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->orderPayload([$inactive->id, $otherInactive->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        // Mengedit order lama tanpa mengganti jasanya tetap lolos.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $orderId), $this->orderPayload([$inactive->id]))
            ->assertOk();
        $order = ServiceOrder::findOrFail($orderId);
        $this->assertSame('catatan dummy', $order->notes);
        $this->assertSame(1, $order->details()->where('service_id', $inactive->id)->count());
    }
}
