<?php

namespace Tests\Feature\Users;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket C review browser 2026-12-28: UserRequest/RoleRequest hilang
 * membuat buat/ubah user dan role 500; pencarian user mati karena
 * parameter q vs search; hapus diri sendiri/super-admin tanpa penjaga.
 */
class PaketCUserRoleTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['users-access', 'users-create', 'users-update', 'users-delete', 'roles-access', 'roles-create', 'roles-update', 'roles-delete'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'cashier', 'guard_name' => 'web']);
        $this->admin = User::factory()->create(['name' => 'Admin Dummy']);
        $this->admin->assignRole('super-admin');
        $this->admin->givePermissionTo(Permission::all());
    }

    #[Test]
    public function create_and_update_user_work_and_empty_is_422(): void
    {
        $this->actingAs($this->admin)
            ->postJson(route('users.store'), [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'email', 'password', 'selectedRoles']);

        $this->actingAs($this->admin)
            ->postJson(route('users.store'), [
                'name' => 'Kasir Dummy', 'email' => 'kasir@dummy.test',
                'password' => 'rahasia123', 'password_confirmation' => 'rahasia123',
                'selectedRoles' => ['cashier'],
            ])->assertStatus(201);

        $user = User::where('email', 'kasir@dummy.test')->firstOrFail();
        $this->assertTrue($user->hasRole('cashier'));

        // Ubah tanpa kata sandi: nama/email berubah, kata sandi lama tetap.
        $hash = $user->password;
        $this->actingAs($this->admin)
            ->putJson(route('users.update', $user), [
                'name' => 'Kasir Dummy Baru', 'email' => 'kasir2@dummy.test',
                'selectedRoles' => ['cashier'],
            ])->assertOk();
        $user->refresh();
        $this->assertSame('Kasir Dummy Baru', $user->name);
        $this->assertSame('kasir2@dummy.test', $user->email);
        $this->assertSame($hash, $user->password);
    }

    #[Test]
    public function create_and_update_role_work_and_empty_is_422(): void
    {
        $this->actingAs($this->admin)
            ->postJson(route('roles.store'), [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name']);

        $permission = Permission::where('name', 'users-access')->firstOrFail();
        $this->actingAs($this->admin)
            ->postJson(route('roles.store'), [
                'name' => 'grup-dummy', 'selectedPermission' => [$permission->id],
            ])->assertStatus(201);

        $role = Role::where('name', 'grup-dummy')->firstOrFail();
        $this->assertTrue($role->hasPermissionTo('users-access'));

        $this->actingAs($this->admin)
            ->putJson(route('roles.update', $role), [
                'name' => 'grup-dummy-2', 'selectedPermission' => [],
            ])->assertOk();
        $this->assertDatabaseHas('roles', ['name' => 'grup-dummy-2']);
    }

    #[Test]
    public function self_and_super_admin_delete_are_rejected(): void
    {
        $this->actingAs($this->admin)
            ->deleteJson(route('users.destroy', $this->admin->id))
            ->assertStatus(422);
        $this->assertDatabaseHas('users', ['id' => $this->admin->id]);

        $other = User::factory()->create();
        $this->actingAs($this->admin)
            ->deleteJson(route('users.destroy', $other->id.','.$this->admin->id))
            ->assertStatus(422);
        $this->assertDatabaseHas('users', ['id' => $other->id]);

        $superAdmin = Role::where('name', 'super-admin')->firstOrFail();
        $this->actingAs($this->admin)
            ->deleteJson(route('roles.destroy', $superAdmin))
            ->assertStatus(422);
        $this->assertDatabaseHas('roles', ['name' => 'super-admin']);
    }

    #[Test]
    public function user_search_filters_and_keeps_term(): void
    {
        User::factory()->create(['name' => 'Budi Dummy', 'email' => 'budi@dummy.test']);

        $this->actingAs($this->admin)
            ->get(route('users.index', ['search' => 'tidak-ada-xyz']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Users/Index')
                ->where('users.total', 0)
                ->where('filters.search', 'tidak-ada-xyz'));

        $this->actingAs($this->admin)
            ->get(route('users.index', ['search' => 'budi@dummy']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('users.total', 1));
    }
}
