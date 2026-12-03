<?php

namespace Tests\Feature\SDMS;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\User;
use Spatie\Permission\Models\Permission;

class ProxyLabAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::firstOrCreate(['name' => 'sdms-pkb-manage']);
    }

    public function test_guest_is_redirected_to_login()
    {
        $this->get('/dashboard/sdms/proxy-lab')
            ->assertRedirect('/login');
    }

    public function test_user_without_pkb_permission_is_turned_away()
    {
        $this->actingAs(User::factory()->create());

        // Untuk request halaman, handler UnauthorizedException aplikasi
        // mengembalikan redirect 302 dengan pesan error; untuk request
        // JSON bentuknya 403.
        $this->get('/dashboard/sdms/proxy-lab')
            ->assertStatus(302);
        $this->getJson('/dashboard/sdms/proxy-lab')
            ->assertStatus(403);
    }

    public function test_lab_is_not_available_outside_local_environment()
    {
        // Halaman ini menampilkan respons mentah SDMS (data konsumen &
        // kendaraan), jadi controller menolak di luar environment local.
        // Environment test adalah "testing", jadi hasilnya harus 404
        // walau user punya permission.
        $user = User::factory()->create();
        $user->givePermissionTo('sdms-pkb-manage');
        $this->actingAs($user);

        $this->get('/dashboard/sdms/proxy-lab')
            ->assertStatus(404);
    }
}
