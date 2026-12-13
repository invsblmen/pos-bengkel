<?php

namespace Tests\Feature\VehicleType;

use App\Models\Part;
use App\Models\ServiceCategory;
use App\Models\User;
use App\Models\VehicleType;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Master tipe motor dan penandaan kesesuaian: CRUD berpermission,
 * duplikat ditolak ramah, nonaktif tidak memutus relasi, dan form
 * part/jasa menyimpan alias, kesesuaian, serta harga khusus tipe.
 */
class VehicleTypeMasterTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'vehicle-types-access', 'vehicle-types-create', 'vehicle-types-update', 'vehicle-types-delete',
            'parts-create', 'services-create',
        ] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());
    }

    #[Test]
    public function master_crud_search_and_duplicate_validation(): void
    {
        $this->actingAs($this->user)
            ->post(route('vehicle-types.store'), [
                'brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS',
                'year_from' => 2020, 'year_to' => null, 'is_active' => true,
            ])
            ->assertRedirect(route('vehicle-types.index'));
        $type = VehicleType::firstOrFail();

        // Duplikat kombinasi sama ditolak dengan pesan ramah.
        $this->actingAs($this->user)
            ->post(route('vehicle-types.store'), [
                'brand' => 'honda', 'model' => 'beat', 'variant' => 'cbs', 'year_from' => 2020,
            ])
            ->assertSessionHasErrors('model');
        $this->assertSame(1, VehicleType::count());

        // Tahun akhir sebelum tahun awal ditolak.
        $this->actingAs($this->user)
            ->post(route('vehicle-types.store'), [
                'brand' => 'Yamaha', 'model' => 'Mio', 'year_from' => 2022, 'year_to' => 2020,
            ])
            ->assertSessionHasErrors('year_to');

        $this->actingAs($this->user)
            ->put(route('vehicle-types.update', $type), [
                'brand' => 'Honda', 'model' => 'Beat', 'variant' => 'Deluxe',
                'year_from' => 2020, 'year_to' => 2024, 'is_active' => true,
            ])
            ->assertRedirect(route('vehicle-types.index'));
        $this->assertSame('Deluxe', $type->fresh()->variant);

        $this->actingAs($this->user)
            ->get(route('vehicle-types.index', ['q' => 'deluxe']))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard/VehicleTypes/Index')
                ->has('types.data', 1)
                ->where('types.data.0.vehicles_count', 0));
    }

    #[Test]
    public function deactivating_keeps_existing_relations(): void
    {
        $type = VehicleType::create(['brand' => 'Honda', 'model' => 'Vario', 'variant' => '125']);
        $part = Part::create(['name' => 'Kampas Rem', 'sell_price' => 50000, 'stock' => 3, 'status' => 'active']);
        $part->vehicleTypes()->attach($type->id);

        $this->actingAs($this->user)
            ->delete(route('vehicle-types.destroy', $type))
            ->assertRedirect(route('vehicle-types.index'));

        $this->assertFalse($type->fresh()->is_active);
        $this->assertSame(1, VehicleType::count());
        $this->assertTrue($part->vehicleTypes()->whereKey($type->id)->exists());
    }

    #[Test]
    public function without_permission_master_is_forbidden(): void
    {
        $outsider = User::factory()->create();
        $type = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat']);

        // Tanpa permission, middleware menolak dan mengembalikan dengan
        // pesan error (pola aplikasi untuk halaman non-JSON).
        foreach ([
            fn () => $this->actingAs($outsider)->get(route('vehicle-types.index')),
            fn () => $this->actingAs($outsider)->post(route('vehicle-types.store'), ['brand' => 'X', 'model' => 'Y']),
            fn () => $this->actingAs($outsider)->put(route('vehicle-types.update', $type), ['brand' => 'X', 'model' => 'Y']),
            fn () => $this->actingAs($outsider)->delete(route('vehicle-types.destroy', $type)),
        ] as $attempt) {
            $attempt()->assertRedirect()->assertSessionHas('error');
        }
        $this->assertSame(1, VehicleType::count());
        $this->assertTrue($type->fresh()->is_active);
    }

    #[Test]
    public function part_form_saves_aliases_and_compatibility(): void
    {
        $type = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS']);

        $this->actingAs($this->user)
            ->post(route('parts.store'), [
                'name' => 'Baut Bodi',
                'sell_price' => 2000,
                'stock' => 100,
                'aliases' => ['baut klip', 'baut plastik'],
                'vehicle_type_ids' => [$type->id],
            ])
            ->assertRedirect();

        $part = Part::where('name', 'Baut Bodi')->firstOrFail();
        $this->assertNotEmpty($part->local_code);
        $this->assertSame(['baut klip', 'baut plastik'], $part->aliases()->pluck('alias')->all());
        $this->assertTrue($part->vehicleTypes()->whereKey($type->id)->exists());
    }

    #[Test]
    public function service_form_saves_compatibility_and_type_prices(): void
    {
        $category = ServiceCategory::create(['name' => 'Servis Berkala']);
        $beat = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS']);
        $vario = VehicleType::create(['brand' => 'Honda', 'model' => 'Vario', 'variant' => '160']);

        $this->actingAs($this->user)
            ->post(route('services.store'), [
                'service_category_id' => $category->id,
                'name' => 'Tune-Up',
                'price' => 100000,
                'duration' => 60,
                'complexity_level' => 'simple',
                'status' => 'active',
                'incentive_mode' => 'same',
                'vehicle_type_ids' => [$beat->id, $vario->id],
                'vehicle_prices' => [
                    ['vehicle_type_id' => $beat->id, 'price' => 80000],
                    ['vehicle_type_id' => $beat->id, 'price' => 85000],
                    ['vehicle_type_id' => $vario->id, 'price' => 120000],
                ],
            ])
            ->assertRedirect();

        $service = \App\Models\Service::where('title', 'Tune-Up')->firstOrFail();
        $this->assertSame(2, $service->vehicleTypes()->count());
        // Satu tipe hanya satu harga khusus, baris ganda diabaikan.
        $this->assertSame(2, $service->vehiclePrices()->count());
        $this->assertSame(80000, (int) $service->vehiclePrices()->where('vehicle_type_id', $beat->id)->value('price'));
        $this->assertSame(120000, $service->priceForVehicleType($vario->id));
        $this->assertSame(100000, $service->priceForVehicleType(null));
    }
}
