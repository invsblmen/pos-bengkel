<?php

namespace Tests\Feature\WhatsApp;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class WhatsAppControlPermissionTest extends TestCase
{
    use RefreshDatabase;

    /** Rute aksi berbahaya: kendali proses dan kirim massal. */
    private array $controlRoutes = [
        'whatsapp.go.docker.start',
        'whatsapp.go.docker.stop',
        'whatsapp.go.docker.restart',
        'whatsapp.go.local.start',
        'whatsapp.go.local.stop',
        'whatsapp.worker.run-once',
        'whatsapp.worker.restart',
        'whatsapp.messages.broadcast',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['reports-access', 'whatsapp-access', 'whatsapp-settings-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }
    }

    private function userWith(string $permission): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permission);

        return $user;
    }

    public function test_reports_access_alone_cannot_run_whatsapp_controls(): void
    {
        $this->actingAs($this->userWith('reports-access'));

        foreach ($this->controlRoutes as $name) {
            $this->postJson(route($name))->assertForbidden();
        }
    }

    public function test_control_routes_require_whatsapp_settings_permission(): void
    {
        // Gerbang dibuktikan dari middleware rute agar test tidak benar-benar
        // menyalakan Docker/binary/worker di mesin penguji.
        foreach ($this->controlRoutes as $name) {
            $this->assertContains(
                'permission:whatsapp-settings-access',
                Route::getRoutes()->getByName($name)->gatherMiddleware(),
                $name
            );
        }
    }

    public function test_settings_permission_passes_broadcast_gate(): void
    {
        // Payload kosong: lolos gerbang permission lalu gagal validasi 422,
        // membuktikan permission diterima tanpa mengirim pesan.
        $this->actingAs($this->userWith('whatsapp-settings-access'))
            ->postJson(route('whatsapp.messages.broadcast'), [])
            ->assertStatus(422);
    }

    public function test_read_routes_require_whatsapp_access_not_reports(): void
    {
        foreach ([
            'whatsapp.overview',
            'whatsapp.device',
            'whatsapp.logs.index',
            'whatsapp.queue-monitor.index',
            'whatsapp.messages.index',
            'whatsapp.go.docker.status',
            'whatsapp.go.local.status',
            'whatsapp.health.check',
            'whatsapp.logs.retry',
        ] as $name) {
            $this->assertContains(
                'permission:whatsapp-access',
                Route::getRoutes()->getByName($name)->gatherMiddleware(),
                $name
            );
        }

        // Pengingat manual booking mengikuti permission booking,
        // bukan laporan.
        $this->assertContains(
            'permission:appointments-update',
            Route::getRoutes()->getByName('whatsapp.messages.reminder')->gatherMiddleware()
        );
    }
}
