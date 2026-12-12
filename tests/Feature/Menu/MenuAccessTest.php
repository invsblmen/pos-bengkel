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

    public function test_non_privileged_user_gets_forbidden_on_stock_in_out()
    {
        $user = User::factory()->create();

        $response1 = $this->actingAs($user)->get(route('parts.stock.in.create'));
        $response2 = $this->actingAs($user)->get(route('parts.stock.out.create'));

        $this->assertFalse($response1->isOk());
        $this->assertFalse($response2->isOk());
    }
}
