<?php

namespace Tests\Feature\Menu;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class MenuAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_can_access_stock_in_and_out_routes()
    {
        Permission::firstOrCreate(['name' => 'parts-stock-in', 'guard_name' => 'web']);
        Permission::firstOrCreate(['name' => 'parts-stock-out', 'guard_name' => 'web']);

        $role = Role::firstOrCreate(['name' => 'super-admin']);
        $role->givePermissionTo(Permission::all());

        $user = User::factory()->create();
        $user->assignRole('super-admin');

        $this->actingAs($user)->get(route('parts.stock.in.create'))->assertOk();
        $this->actingAs($user)->get(route('parts.stock.out.create'))->assertOk();
    }

    public function test_sidebar_links_mutasi_inventaris_tertunggak_menunjuk_rute_sebenarnya(): void
    {
        // Regresi Papan Status id 97: tiga tautan sidebar dilaporkan 404 di
        // laptop bengkel padahal rute sebenarnya ada. Menu harus memakai
        // route() bernama ke rute itu, bukan URL lama.
        $menu = file_get_contents(resource_path('js/Utils/Menu.jsx'));

        $this->assertStringContainsString('route("part-stock-history.index")', $menu);
        $this->assertStringContainsString('route("reports.parts-inventory.index")', $menu);
        $this->assertStringContainsString('route("reports.outstanding-payments.index")', $menu);
        $this->assertStringNotContainsString('stock-movements', $menu);
        $this->assertStringNotContainsString('reports/inventory', $menu);
        $this->assertStringNotContainsString('reports/overdue', $menu);

        foreach (['part-stock-history-access', 'reports-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $role = Role::firstOrCreate(['name' => 'super-admin']);
        $role->givePermissionTo(Permission::all());
        $user = User::factory()->create();
        $user->assignRole('super-admin');

        $this->actingAs($user)->get(route('part-stock-history.index'))->assertOk();
        $this->actingAs($user)->get(route('reports.parts-inventory.index'))->assertOk();
        $this->actingAs($user)->get(route('reports.outstanding-payments.index'))->assertOk();
    }

    public function test_url_lama_sidebar_diarahkan_ke_rute_sebenarnya(): void
    {
        // Bundle/menu lama di laptop masih bisa menunjuk URL lama; URL itu
        // diarahkan ke rute sebenarnya, bukan 404.
        foreach (['part-stock-history-access', 'reports-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $role = Role::firstOrCreate(['name' => 'super-admin']);
        $role->givePermissionTo(Permission::all());
        $user = User::factory()->create();
        $user->assignRole('super-admin');

        $this->actingAs($user)->get('/stock-movements')
            ->assertRedirect(route('part-stock-history.index'));
        $this->actingAs($user)->get('/dashboard/stock-movements')
            ->assertRedirect(route('part-stock-history.index'));
        $this->actingAs($user)->get('/dashboard/reports/inventory')
            ->assertRedirect(route('reports.parts-inventory.index'));
        $this->actingAs($user)->get('/dashboard/reports/overdue')
            ->assertRedirect(route('reports.outstanding-payments.index'));
    }

    public function test_non_privileged_user_gets_forbidden_on_stock_in_out()
    {
        $user = User::factory()->create();

        $response1 = $this->actingAs($user)->get(route('parts.stock.in.create'));
        $response2 = $this->actingAs($user)->get(route('parts.stock.out.create'));

        $this->assertFalse($response1->isOk());
        $this->assertFalse($response2->isOk());
    }
}
