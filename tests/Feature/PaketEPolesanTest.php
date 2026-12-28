<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket E review browser 2026-12-28: ekspor laporan mengunduh berkas,
 * filter merek/tahun kendaraan mengikuti data, pesan flash Bahasa
 * Indonesia (satu toast dari layout).
 */
class PaketEPolesanTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['reports-access', 'vehicles-access', 'customers-create', 'service-categories-create'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());
    }

    #[Test]
    public function report_exports_download_as_attachment(): void
    {
        foreach (['overall', 'daily_finance', 'revenue'] as $type) {
            $response = $this->actingAs($this->user)
                ->get(route('reports.export', ['type' => $type, 'date' => '2026-12-28']));

            $response->assertOk();
            $this->assertStringStartsWith(
                'attachment; filename=',
                (string) $response->headers->get('Content-Disposition'),
                "Ekspor {$type} harus mengunduh berkas",
            );
            $this->assertStringContainsString('text/csv', (string) $response->headers->get('Content-Type'));
        }
    }

    #[Test]
    public function vehicle_filter_options_come_from_data(): void
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081200000001',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        foreach ([['MerekBaru', 2005], ['Honda', 2024], ['', null]] as $i => [$brand, $year]) {
            DB::table('vehicles')->insert([
                'customer_id' => $customerId, 'plate_number' => "AG {$i} XX",
                'brand' => $brand, 'year' => $year,
                'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
            ]);
        }

        $props = $this->actingAs($this->user)->get(route('vehicles.index'))
            ->assertOk()->viewData('page')['props'];

        $this->assertSame(['Honda', 'MerekBaru'], $props['filterOptions']['brands']);
        $this->assertSame([2024, 2005], $props['filterOptions']['years']);
    }

    #[Test]
    public function flash_messages_are_indonesian(): void
    {
        $this->actingAs($this->user)
            ->post(route('customers.store'), ['name' => 'Pelanggan Dummy', 'phone' => '081200000002'])
            ->assertSessionHas('success', 'Pelanggan berhasil ditambahkan.');

        $this->actingAs($this->user)
            ->post(route('service-categories.store'), ['name' => 'Kategori Dummy'])
            ->assertSessionHas('success', 'Kategori jasa berhasil ditambahkan.');
    }
}
