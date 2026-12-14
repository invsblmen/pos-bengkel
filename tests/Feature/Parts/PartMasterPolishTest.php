<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Master sparepart: pencarian mengenal alias/kode lokal/barcode,
 * per_page dijepit, tombol mengikuti permission, rute stok hidup,
 * dan cek harga SDMS terbatas serta terkendali saat lambat.
 */
class PartMasterPolishTest extends TestCase
{
    use RefreshDatabase;

    private function userWith(string ...$permissions): User
    {
        foreach (['parts-access', 'parts-create', 'parts-update', 'parts-delete', 'part-categories-access', 'parts-stock-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function part(array $attrs = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Kampas Dummy',
            'part_number' => '06455-DUMMY-901',
            'buy_price' => 30000,
            'sell_price' => 50000,
            'stock' => 5,
            'status' => 'active',
        ], $attrs));
    }

    #[Test]
    public function pencarian_master_mengenal_alias_kode_lokal_barcode_dan_strip(): void
    {
        $alias = $this->part();
        $alias->aliases()->create(['alias' => 'kampas rem pasaran']);
        $generic = $this->part(['name' => 'Baut Dummy', 'part_number' => null, 'barcode' => '899000111']);
        $this->assertNotEmpty($generic->fresh()->local_code);

        $user = $this->userWith('parts-access');
        foreach (['kampas rem pasaran', $generic->fresh()->local_code, '899000111', '06455 dummy 901'] as $q) {
            $this->actingAs($user)
                ->get(route('parts.index', ['q' => $q]))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Dashboard/Parts/Index')
                    ->has('parts.data', 1));
        }

        // Kode tampil part generik adalah kode lokalnya, bukan strip.
        $this->actingAs($user)
            ->get(route('parts.index', ['q' => 'Baut Dummy']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('parts.data.0.display_code', $generic->fresh()->local_code));
    }

    #[Test]
    public function per_page_liar_dijepit_dan_prop_permission_tombol_jelas(): void
    {
        $this->part();

        $this->actingAs($this->userWith('parts-access'))
            ->get(route('parts.index', ['per_page' => 100000]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.per_page', 100)
                ->where('can.create', false)
                ->where('can.update', false)
                ->where('can.delete', false));

        $this->actingAs($this->userWith('parts-access', 'parts-create', 'parts-update', 'parts-delete'))
            ->get(route('parts.index', ['per_page' => -5]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.per_page', 10)
                ->where('can.create', true)
                ->where('can.update', true)
                ->where('can.delete', true));
    }

    #[Test]
    public function rute_stok_tidak_tertutup_rute_detail(): void
    {
        $this->actingAs($this->userWith('parts-stock-access'))
            ->get('/dashboard/parts/stock')
            ->assertRedirect(route('part-stock-history.index'));
    }

    #[Test]
    public function cek_harga_sdms_terbatas_dan_lambat_terkendali(): void
    {
        $ids = [];
        for ($i = 1; $i <= 25; $i++) {
            $ids[] = $this->part(['name' => "Part Dummy {$i}", 'part_number' => "DUMMY-{$i}"])->id;
        }

        $calls = 0;
        Http::fake(function () use (&$calls) {
            $calls++;
            throw new ConnectionException('timed out');
        });

        $response = $this->actingAs($this->userWith('parts-access'))
            ->withSession(['sdms' => ['access_token' => 'dummy', 'username' => 'dummy', 'idInternal' => 'C1002']])
            ->getJson(route('parts.sdms-price-check', ['part_ids' => $ids]))
            ->assertOk();

        $this->assertLessThanOrEqual(20, $calls);
        $response->assertJsonPath('summary.total', 20)
            ->assertJsonPath('items.0.status', 'error');
        $this->assertStringContainsString('lambat', $response->json('items.0.message'));
    }
}
