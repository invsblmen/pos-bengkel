<?php

namespace Tests\Feature\Services;

use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 2 audit Layanan 2026-12-16: filter/urutan/ringkasan/ekspor
 * daftar jasa dan kategori dari server atas seluruh hasil filter,
 * payload ramping tanpa kompleksitas, ekspor manajerial reports-access.
 */
class ServiceListTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private ServiceCategory $mesin;

    private ServiceCategory $rem;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['services-access', 'service-categories-access', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());

        $this->mesin = ServiceCategory::create(['name' => 'Mesin', 'sort_order' => 1]);
        $this->rem = ServiceCategory::create(['name' => 'Rem', 'sort_order' => 2]);
        ServiceCategory::create(['name' => 'Kosong', 'sort_order' => 3]);

        // 12 jasa mesin aktif + 3 nonaktif, 2 jasa rem aktif: melewati
        // satu halaman per_page=10 agar ringkasan terbukti bukan halaman.
        for ($i = 1; $i <= 12; $i++) {
            $this->makeService("Servis Mesin {$i}", 'active', $this->mesin->id, 100000 + $i * 1000);
        }
        for ($i = 1; $i <= 3; $i++) {
            $this->makeService("Servis Lama {$i}", 'inactive', $this->mesin->id, 50000);
        }
        $this->makeService('Ganti Kampas Rem', 'active', $this->rem->id, 75000);
        $this->makeService('Bersihkan Kaliper', 'active', $this->rem->id, 60000);
    }

    private function makeService(string $title, string $status, int $categoryId, int $price): Service
    {
        return Service::create([
            'code' => 'SVC-'.strtoupper(substr(md5($title), 0, 8)),
            'title' => $title,
            'price' => $price,
            'est_time_minutes' => 45,
            'status' => $status,
            'service_category_id' => $categoryId,
            'incentive_mode' => 'same',
        ]);
    }

    #[Test]
    public function index_filters_sorts_and_summarizes_over_the_whole_filtered_set(): void
    {
        $this->actingAs($this->user)
            ->get(route('services.index', ['status' => 'inactive', 'per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Services/Index')
                ->where('services.total', 3)
                ->where('summary.total', 17)
                ->where('summary.active', 14)
                ->where('summary.inactive', 3)
                ->where('filters.status', 'inactive')
                ->missing('mechanics')
                ->has('services.data', 3)
                ->where('services.data.0.name', 'Servis Lama 1')
                ->missing('services.data.0.complexity_level')
                ->missing('services.data.0.vehicle_types')
                ->missing('services.data.0.price_adjustments')
            );

        // Pencarian mengenal nama kategori; ringkasan ikut menyempit.
        $this->actingAs($this->user)
            ->get(route('services.index', ['q' => 'Rem', 'sort' => 'price-high']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('services.total', 2)
                ->where('summary.total', 2)
                ->where('services.data.0.name', 'Ganti Kampas Rem')
            );

        // Filter kategori + urutan harga dari server.
        $this->actingAs($this->user)
            ->get(route('services.index', ['category_id' => $this->mesin->id, 'sort' => 'price-low', 'per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('services.total', 15)
                ->has('services.data', 10)
                ->where('services.data.0.price', 50000)
            );
    }

    #[Test]
    public function export_covers_the_whole_filtered_set_without_complexity(): void
    {
        $response = $this->actingAs($this->user)
            ->get(route('services.export', ['format' => 'csv', 'category_id' => $this->mesin->id]));

        $response->assertOk();
        $csv = $response->streamedContent();
        $this->assertStringContainsString('Nama Layanan', $csv);
        $this->assertStringNotContainsString('Kompleksitas', $csv);
        // 15 jasa mesin walau daftar berpaginasi 10/15.
        $this->assertSame(16, substr_count(trim($csv), "\n") + 1);
        $this->assertStringContainsString('Servis Lama 3', $csv);
        $this->assertStringNotContainsString('Ganti Kampas Rem', $csv);

        $xls = $this->actingAs($this->user)
            ->get(route('services.export', ['format' => 'xls', 'status' => 'inactive']))
            ->assertOk()
            ->getContent();
        $this->assertStringContainsString('Servis Lama 1', $xls);
        $this->assertStringNotContainsString('Servis Mesin 1', $xls);
    }

    #[Test]
    public function export_requires_services_access(): void
    {
        $outsider = User::factory()->create();

        // Download bukan JSON: handler UnauthorizedException mengarahkan
        // kembali ke dashboard dengan pesan error.
        $this->actingAs($outsider)
            ->get(route('services.export'))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHas('error', 'Anda tidak memiliki izin untuk mengakses halaman tersebut.');
    }

    #[Test]
    public function category_index_counts_services_and_summarizes_server_side(): void
    {
        $this->actingAs($this->user)
            ->get(route('service-categories.index', ['per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceCategories/Index')
                ->where('summary.total', 3)
                ->where('summary.with_services', 2)
                ->where('summary.empty', 1)
                ->where('categories.data.0.name', 'Mesin')
                ->where('categories.data.0.services_count', 15)
                ->where('categories.data.1.services_count', 2)
                ->where('categories.data.2.services_count', 0)
            );

        $this->actingAs($this->user)
            ->get(route('service-categories.index', ['q' => 'rem', 'sort' => 'name-desc']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('categories.total', 1)
                ->where('summary.total', 1)
                ->where('categories.data.0.name', 'Rem')
            );
    }
}
