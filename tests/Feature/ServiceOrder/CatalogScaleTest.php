<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\Part;
use App\Models\Service;
use App\Models\User;
use App\Models\VehicleType;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Fondasi skala katalog: pencarian server part/jasa terbatas hasil,
 * kesesuaian tipe motor, harga jasa khusus tipe, part generik berkode
 * lokal, dan alias nama pasaran.
 */
class CatalogScaleTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private VehicleType $beat;

    private VehicleType $vario;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::create(['name' => 'service-orders-create', 'guard_name' => 'web']);
        $this->user = User::factory()->create();
        $this->user->givePermissionTo('service-orders-create');

        $this->beat = VehicleType::create(['brand' => 'Honda', 'model' => 'Beat', 'variant' => 'CBS']);
        $this->vario = VehicleType::create(['brand' => 'Honda', 'model' => 'Vario', 'variant' => '125']);
    }

    private function part(array $attrs = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Part Dummy',
            'sell_price' => 50000,
            'stock' => 5,
            'status' => 'active',
        ], $attrs));
    }

    private function searchParts(array $params)
    {
        return $this->actingAs($this->user)
            ->getJson(route('catalog.search.parts', $params))
            ->assertOk()
            ->json('data');
    }

    #[Test]
    public function exact_code_wins_and_code_search_tolerates_strip_and_space(): void
    {
        $exact = $this->part(['name' => 'Kampas Rem Depan', 'part_number' => '06430-KVB-T01']);
        $this->part(['name' => 'Kampas Rem Belakang', 'part_number' => '06430-KVB-T02']);

        $data = $this->searchParts(['q' => '06430 kvb t01']);
        $this->assertSame($exact->id, $data[0]['id']);
        $this->assertSame('06430-KVB-T01', $data[0]['code']);

        $partial = $this->searchParts(['q' => 'kvbt02']);
        $this->assertSame('06430-KVB-T02', $partial[0]['code']);
    }

    #[Test]
    public function market_name_alias_is_found(): void
    {
        $part = $this->part(['name' => 'Pad Set, Front Brake', 'part_number' => '06455-KVB-901']);
        $part->aliases()->create(['alias' => 'kampas rem depan']);

        $data = $this->searchParts(['q' => 'kampas rem']);
        $this->assertSame($part->id, $data[0]['id']);
        $this->assertSame('kampas rem depan', $data[0]['matched_alias']);
    }

    #[Test]
    public function generic_part_without_part_number_gets_local_code_and_is_searchable(): void
    {
        $bolt = $this->part(['name' => 'Baut Bodi 5x16', 'part_number' => null]);
        $this->assertNotEmpty($bolt->fresh()->local_code);
        $this->assertStringStartsWith('GEN-', $bolt->fresh()->local_code);

        $byCode = $this->searchParts(['q' => $bolt->fresh()->local_code]);
        $this->assertSame($bolt->id, $byCode[0]['id']);

        $byName = $this->searchParts(['q' => 'baut bodi']);
        $this->assertSame($bolt->id, $byName[0]['id']);
    }

    #[Test]
    public function compatibility_filter_hides_other_type_but_keeps_universal(): void
    {
        $beatPart = $this->part(['name' => 'Belt Beat', 'part_number' => '23100-KZL-931']);
        $beatPart->vehicleTypes()->sync([$this->beat->id]);
        $varioPart = $this->part(['name' => 'Belt Vario', 'part_number' => '23100-K35-V01']);
        $varioPart->vehicleTypes()->sync([$this->vario->id]);
        $universal = $this->part(['name' => 'Belt Universal', 'part_number' => null]);

        $data = $this->searchParts(['q' => 'belt', 'vehicle_type_id' => $this->beat->id]);
        $ids = array_column($data, 'id');
        $this->assertContains($beatPart->id, $ids);
        $this->assertContains($universal->id, $ids);
        $this->assertNotContains($varioPart->id, $ids);

        $byId = collect($data)->keyBy('id');
        $this->assertSame('compatible', $byId[$beatPart->id]['compatibility']);
        $this->assertSame('universal', $byId[$universal->id]['compatibility']);

        $all = $this->searchParts([
            'q' => 'belt',
            'vehicle_type_id' => $this->beat->id,
            'compatible_only' => 0,
        ]);
        $this->assertContains($varioPart->id, array_column($all, 'id'));
        $this->assertSame(
            'incompatible',
            collect($all)->keyBy('id')[$varioPart->id]['compatibility']
        );
    }

    #[Test]
    public function part_search_limit_is_enforced(): void
    {
        for ($i = 1; $i <= 25; $i++) {
            $this->part(['name' => "Filter Dummy {$i}", 'part_number' => "FILTER-{$i}"]);
        }

        $this->assertCount(20, $this->searchParts(['q' => 'filter dummy']));
        $this->assertCount(5, $this->searchParts(['q' => 'filter dummy', 'limit' => 5]));

        $this->actingAs($this->user)
            ->getJson(route('catalog.search.parts', ['q' => 'filter', 'limit' => 100]))
            ->assertUnprocessable();
    }

    #[Test]
    public function service_search_uses_type_price_over_base_price(): void
    {
        $service = Service::create([
            'code' => 'SVC-TUNE', 'title' => 'Tune-Up Dummy', 'price' => 100000, 'status' => 'active',
        ]);
        $service->vehiclePrices()->create([
            'vehicle_type_id' => $this->beat->id,
            'price' => 80000,
        ]);

        $beat = $this->actingAs($this->user)
            ->getJson(route('catalog.search.services', [
                'q' => 'tune', 'vehicle_type_id' => $this->beat->id,
            ]))
            ->assertOk()->json('data');
        $this->assertSame(80000, $beat[0]['price']);
        $this->assertSame(100000, $beat[0]['base_price']);
        $this->assertTrue($beat[0]['has_type_price']);

        $vario = $this->actingAs($this->user)
            ->getJson(route('catalog.search.services', [
                'q' => 'tune', 'vehicle_type_id' => $this->vario->id,
            ]))
            ->assertOk()->json('data');
        $this->assertSame(100000, $vario[0]['price']);
    }

    #[Test]
    public function service_search_without_vehicle_type_has_no_mysql_order_by_zero(): void
    {
        Service::create([
            'code' => 'SVC-OLI', 'title' => 'Ganti Oli Dummy', 'price' => 50000, 'status' => 'active',
        ]);

        // MySQL menolak ORDER BY 0 (dianggap kolom), SQLite meloloskannya.
        $queries = [];
        DB::listen(function ($query) use (&$queries) {
            $queries[] = $query->sql;
        });

        $this->actingAs($this->user)
            ->getJson(route('catalog.search.services'))
            ->assertOk()
            ->assertJsonPath('data.0.title', 'Ganti Oli Dummy');

        foreach ($queries as $sql) {
            $this->assertDoesNotMatchRegularExpression('/order\s+by\s+0\b/i', $sql);
        }
    }

    #[Test]
    public function catalog_search_requires_permission(): void
    {
        $stranger = User::factory()->create();

        $this->actingAs($stranger)
            ->getJson(route('catalog.search.parts', ['q' => 'belt']))
            ->assertForbidden();
        $this->actingAs($stranger)
            ->getJson(route('catalog.search.services', ['q' => 'tune']))
            ->assertForbidden();
    }
}
