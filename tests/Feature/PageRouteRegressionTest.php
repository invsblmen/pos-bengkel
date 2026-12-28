<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Voucher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

// Regresi temuan uji seluruh halaman 2026-12-28: route show tanpa method
// controller (500), ekspor CSV pemakaian voucher (500), dan SESSION_COOKIE
// kosong di .env.example yang membuat instalasi segar gagal login.
class PageRouteRegressionTest extends TestCase
{
    use RefreshDatabase;

    private function userWith(array $permissions): User
    {
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }

        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        return $user;
    }

    public function test_detail_routes_without_show_method_are_not_registered(): void
    {
        foreach (['part-categories.show', 'service-categories.show', 'services.show'] as $name) {
            $this->assertFalse(Route::has($name), "Route {$name} seharusnya tidak terdaftar");
        }

        $this->actingAs($this->userWith([
            'part-categories-access', 'service-categories-access', 'services-access',
        ]));

        foreach (['/dashboard/part-categories/1', '/dashboard/service-categories/1', '/dashboard/services/1'] as $url) {
            $this->get($url)->assertStatus(405);
        }
    }

    public function test_voucher_usages_export_returns_csv(): void
    {
        $voucher = Voucher::create([
            'code' => 'TESTDUMMY10',
            'name' => 'TEST DUMMY Voucher',
            'is_active' => true,
            'discount_type' => 'percent',
            'discount_value' => 10,
            'scope' => 'transaction',
        ]);

        $this->actingAs($this->userWith(['vouchers-access']));

        $response = $this->get(route('vouchers.usages.export', $voucher));

        $response->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('used_at', $response->streamedContent());
    }

    public function test_env_example_session_cookie_is_not_empty(): void
    {
        $envExample = file_get_contents(base_path('.env.example'));

        $this->assertMatchesRegularExpression('/^SESSION_COOKIE=\S+/m', $envExample);
    }
}
