<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\PartStockMovement;
use App\Models\User;
use App\Models\WhatsAppOutboundMessage;
use Database\Seeders\AddMissingPermissionsSeeder;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

// Paket 4 audit laporan: WhatsApp, SDMS, dan pembalik stok keluar dari
// reports-access; pendapatan dashboard hanya manajerial.
class Paket4IzinDipisahTest extends TestCase
{
    use RefreshDatabase;

    private array $whatsappRoutes = [
        'whatsapp.go.index',
        'whatsapp.go.docker.status',
        'whatsapp.go.local.status',
        'whatsapp.overview',
        'whatsapp.device',
        'whatsapp.logs.index',
        'whatsapp.queue-monitor.index',
        'whatsapp.health.check',
        'whatsapp.logs.retry',
        'whatsapp.messages.index',
    ];

    private array $sdmsRoutes = [
        'sdms.auth.index',
        'sdms.auth.login',
        'sdms.dashboard',
        'sdms.delivery.index',
        'sdms.spg.index',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'dashboard-access', 'reports-access', 'whatsapp-access',
            'whatsapp-settings-access', 'sdms-access', 'sdms-pkb-manage',
            'parts-stock-adjust', 'part-stock-history-access',
            'parts-access', 'parts-update', 'cash-management-access',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        config([
            'services.sdms.base_url' => 'https://sdms.example.test:22000',
            'whatsapp.go_dashboard_url' => 'https://gowa.example.test',
            'whatsapp.go_backend.use_health_check' => false,
        ]);
        Http::fake(['*' => Http::response(['access_token' => 'dummy-token'], 200)]);
        Queue::fake();
    }

    private function userWith(array $permissions): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        return $user;
    }

    private function superAdmin(): User
    {
        $role = Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        $role->syncPermissions(Permission::all());
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    private function kasir(): User
    {
        // Cerminan role cashier seeder untuk area yang diuji di sini.
        return $this->userWith(['dashboard-access', 'cash-management-access']);
    }

    public function test_whatsapp_operasional_hanya_whatsapp_access(): void
    {
        foreach ($this->whatsappRoutes as $name) {
            $middleware = Route::getRoutes()->getByName($name)->gatherMiddleware();
            $this->assertContains('permission:whatsapp-access', $middleware, $name);
            $this->assertNotContains('permission:reports-access', $middleware, $name);
        }

        $outbound = WhatsAppOutboundMessage::create([
            'event_type' => 'dummy', 'phone' => '081200000000',
            'message' => 'Dummy', 'status' => 'failed',
        ]);

        foreach ([$this->userWith(['reports-access']), $this->kasir()] as $user) {
            $this->actingAs($user)->getJson(route('whatsapp.overview'))->assertForbidden();
            $this->actingAs($user)->getJson(route('whatsapp.logs.index'))->assertForbidden();
            $this->actingAs($user)->getJson(route('whatsapp.messages.index'))->assertForbidden();
            $this->actingAs($user)->getJson(route('whatsapp.device'))->assertForbidden();
            $this->actingAs($user)->getJson(route('whatsapp.queue-monitor.index'))->assertForbidden();
            $this->actingAs($user)->getJson(route('whatsapp.health.check'))->assertForbidden();
            $this->actingAs($user)->postJson(route('whatsapp.logs.retry', $outbound))->assertForbidden();
        }
        $this->assertSame('failed', $outbound->fresh()->status);

        foreach ([$this->userWith(['whatsapp-access']), $this->superAdmin()] as $user) {
            $this->actingAs($user)->get(route('whatsapp.overview'))->assertOk();
            $this->actingAs($user)->get(route('whatsapp.logs.index'))->assertOk();
            $this->actingAs($user)->get(route('whatsapp.messages.index'))->assertOk();
            $this->actingAs($user)->get(route('whatsapp.device'))->assertOk();
            $this->actingAs($user)->get(route('whatsapp.queue-monitor.index'))->assertOk();
        }

        // Retry hanya jalan bila saklar kirim WhatsApp hidup.
        config(['whatsapp.enabled' => true]);
        $this->actingAs($this->userWith(['whatsapp-access']))
            ->post(route('whatsapp.logs.retry', $outbound))->assertRedirect();
        $this->assertSame('queued', $outbound->fresh()->status);

        // Kendali berbahaya tetap whatsapp-settings-access, bukan akses baca.
        $this->actingAs($this->userWith(['whatsapp-access']))
            ->postJson(route('whatsapp.messages.broadcast'), [])->assertForbidden();
    }

    public function test_sdms_hanya_sdms_access_bukan_reports(): void
    {
        foreach ($this->sdmsRoutes as $name) {
            $middleware = Route::getRoutes()->getByName($name)->gatherMiddleware();
            $this->assertContains('permission:sdms-access', $middleware, $name);
            $this->assertNotContains('permission:reports-access', $middleware, $name);
        }

        foreach ([$this->userWith(['reports-access']), $this->kasir()] as $user) {
            $this->actingAs($user)->getJson(route('sdms.auth.index'))->assertForbidden();
            $this->actingAs($user)->getJson(route('sdms.dashboard'))->assertForbidden();
            $this->actingAs($user)->getJson(route('sdms.delivery.index'))->assertForbidden();
            $this->actingAs($user)->getJson(route('sdms.spg.index'))->assertForbidden();
            $this->actingAs($user)->postJson(route('sdms.auth.login'), [
                'idInternal' => 'C0000', 'username' => 'dummy', 'password' => 'dummy',
            ])->assertForbidden();
            $this->actingAs($user)->postJson('/api/authenticate', [])->assertForbidden();
            $this->actingAs($user)->getJson('/api/part/DeliveryOrder')->assertForbidden();
            $this->actingAs($user)->postJson('/api/part/ShipmentReceipt', [])->assertForbidden();
        }

        foreach ([$this->userWith(['sdms-access']), $this->superAdmin()] as $user) {
            $this->actingAs($user)->get(route('sdms.auth.index'))->assertOk();
            $this->actingAs($user)->get(route('sdms.dashboard'))->assertOk();
            $this->actingAs($user)->get(route('sdms.delivery.index'))->assertOk();
            $this->actingAs($user)->get(route('sdms.spg.index'))->assertOk();
            $this->actingAs($user)->getJson('/api/part/DeliveryOrder')->assertOk();
        }

        $this->actingAs($this->userWith(['sdms-access']))->post(route('sdms.auth.login'), [
            'idInternal' => 'C0000', 'username' => 'dummy', 'password' => 'dummy',
        ])->assertRedirect(route('sdms.dashboard'));
    }

    public function test_pembalik_stok_hanya_parts_stock_adjust(): void
    {
        $middleware = Route::getRoutes()->getByName('part-stock-history.reverse')->gatherMiddleware();
        $this->assertContains('permission:parts-stock-adjust', $middleware);

        $part = Part::create(['name' => 'Ban Dummy', 'stock' => 3, 'sell_price' => 1000]);
        $movement = PartStockMovement::create([
            'part_id' => $part->id, 'type' => 'adjustment_in', 'source' => 'manual_in',
            'qty' => 3, 'before_stock' => 0, 'after_stock' => 3,
        ]);

        foreach ([$this->userWith(['reports-access', 'part-stock-history-access']), $this->kasir()] as $user) {
            $this->actingAs($user)->postJson(route('part-stock-history.reverse', $movement), [
                'reason' => 'Salah jumlah',
            ])->assertForbidden();
        }
        $this->assertSame(3, $part->fresh()->stock);

        // Tombol Koreksi mengikuti permission yang sama: reports saja tidak
        // melihat can_reverse, pemegang parts-stock-adjust melihatnya.
        $props = $this->actingAs($this->userWith(['reports-access', 'part-stock-history-access']))
            ->get(route('part-stock-history.index'))->assertOk()
            ->viewData('page')['props'];
        $this->assertFalse($props['can']['reverse']);
        $this->assertFalse($props['movements']['data'][0]['can_reverse']);

        $props = $this->actingAs($this->userWith(['parts-stock-adjust', 'part-stock-history-access']))
            ->get(route('part-stock-history.index'))->assertOk()
            ->viewData('page')['props'];
        $this->assertTrue($props['can']['reverse']);
        $this->assertTrue($props['movements']['data'][0]['can_reverse']);

        $this->actingAs($this->userWith(['parts-stock-adjust']))
            ->post(route('part-stock-history.reverse', $movement), ['reason' => 'Salah jumlah'])
            ->assertRedirect();
        $this->assertSame(0, $part->fresh()->stock);
    }

    public function test_ubah_stok_lewat_edit_part_hanya_parts_stock_adjust(): void
    {
        $part = Part::create(['name' => 'Oli Dummy', 'stock' => 5, 'sell_price' => 1000]);
        $payload = [
            'name' => 'Oli Dummy', 'sell_price' => 1000, 'stock' => 9,
            'expected_stock' => 5, 'stock_adjustment_notes' => 'Koreksi hitung',
        ];

        $this->actingAs($this->userWith(['parts-update', 'reports-access']))
            ->patchJson(route('parts.update', $part), $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('stock');
        $this->assertSame(5, $part->fresh()->stock);

        $this->actingAs($this->userWith(['parts-update', 'parts-stock-adjust']))
            ->patchJson(route('parts.update', $part), $payload)
            ->assertOk();
        $this->assertSame(9, $part->fresh()->stock);
    }

    public function test_dashboard_kasir_tanpa_pendapatan_tetapi_penerimaan_dan_tertunggak(): void
    {
        $this->actingAs($this->kasir())->get(route('dashboard'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Index')
                ->missing('revenueTrend')
                ->missing('workshop.todayRevenue')
                ->missing('workshop.todayServiceRevenue')
                ->missing('workshop.todayPartRevenue')
                ->where('workshop.canViewManagerial', false)
                ->has('workshop.penerimaanTunaiHariIni')
                ->has('workshop.penerimaanNonTunaiHariIni')
                ->has('workshop.outstandingAmount')
                ->has('workshop.uangMukaAmount')
                ->has('workshop.priorityQueue'));

        foreach ([$this->userWith(['dashboard-access', 'reports-access']), $this->superAdmin()] as $user) {
            if (! $user->can('dashboard-access')) {
                $user->givePermissionTo('dashboard-access');
            }
            $this->actingAs($user)->get(route('dashboard'))->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->has('revenueTrend', 14)
                    ->has('workshop.todayRevenue')
                    ->has('workshop.todayServiceRevenue')
                    ->has('workshop.todayPartRevenue')
                    ->where('workshop.canViewManagerial', true));
        }
    }

    public function test_seeder_permission_baru_idempotent_dan_super_admin_dapat(): void
    {
        $role = Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        Permission::whereIn('name', ['whatsapp-access', 'sdms-access'])->delete();

        // Dua kali berturut-turut: tidak dobel, tidak error.
        $this->seed(PermissionSeeder::class);
        $this->seed(AddMissingPermissionsSeeder::class);
        $this->seed(PermissionSeeder::class);
        $this->seed(AddMissingPermissionsSeeder::class);

        foreach (['whatsapp-access', 'sdms-access'] as $name) {
            $this->assertSame(1, Permission::where('name', $name)->count(), $name);
            $this->assertTrue($role->fresh()->hasPermissionTo($name), $name);
        }

        // Role kasir seeder tidak ikut mendapat permission baru.
        $cashier = Role::firstOrCreate(['name' => 'cashier', 'guard_name' => 'web']);
        $this->assertFalse($cashier->hasPermissionTo('whatsapp-access'));
        $this->assertFalse($cashier->hasPermissionTo('sdms-access'));
    }
}
