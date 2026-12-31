<?php

namespace Tests\Feature\Permissions;

use App\Jobs\SyncServiceOrderToSdms;
use App\Models\Customer;
use App\Models\SdmsBatch;
use App\Models\SdmsOrderSync;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Paket SDMS kasir keputusan Dany 2026-12-31: kasir operator laporan
 * SDMS tahap 1 hanya permission granular batch/retry. Login SDMS,
 * wizard PKB manual, List Pemesanan/SPG, dan proxy tulis tetap
 * manajerial; pengirim SDMS mati menolak kirim tanpa antrean.
 */
class CashierSdmsBatchPermissionsTest extends TestCase
{
    use RefreshDatabase;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(RoleSeeder::class);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->cashier = User::factory()->create(['name' => 'Kasir SDMS Dummy']);
        $this->cashier->assignRole('cashier');
        config(['sdms.sync_enabled' => false]);
    }

    private function dummyOrder(): ServiceOrder
    {
        $customer = Customer::create(['name' => 'TEST DUMMY Kasir SDMS', 'phone' => '081234567890']);
        $vehicle = Vehicle::create([
            'customer_id' => $customer->id,
            'plate_number' => 'AG 4001 TEST',
            'brand' => 'Honda',
            'model' => 'Beat',
            'chassis_number' => 'MH1TESTKASIRSDMS1',
            'engine_number' => 'JTESTKASIRSDMS1',
        ]);

        return ServiceOrder::create([
            'order_number' => 'TEST-KASIR-SDMS-'.uniqid(),
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => ServiceOrder::STATUS_PENDING,
            'sdms_pkb_status' => ServiceOrder::SDMS_PKB_PENDING,
            'total' => 0,
            'grand_total' => 0,
        ]);
    }

    #[Test]
    public function seed_kasir_44_permission_termasuk_tiga_sdms_granular(): void
    {
        $role = Role::where('name', 'cashier')->firstOrFail();

        $this->assertSame(44, $role->permissions->count());
        foreach (['sdms.batch.view', 'sdms.batch.create', 'sdms.sync.retry'] as $permission) {
            $this->assertTrue($role->hasPermissionTo($permission), $permission);
            $this->assertTrue($this->cashier->fresh()->can($permission), $permission);
        }
        foreach (['sdms-access', 'sdms-pkb-manage'] as $permission) {
            $this->assertFalse($role->hasPermissionTo($permission), $permission);
            $this->assertFalse($this->cashier->fresh()->can($permission), $permission);
        }
    }

    #[Test]
    public function kasir_bisa_batch_page_preview_dan_show(): void
    {
        $batch = SdmsBatch::create([
            'batch_date' => '2026-12-31',
            'status' => 'completed',
            'created_by' => $this->cashier->id,
        ]);

        $this->actingAs($this->cashier)
            ->get(route('sdms.batch-pkb.index'))
            ->assertOk();
        $this->actingAs($this->cashier)
            ->postJson(route('sdms.batch-pkb.preview'), [])
            ->assertOk()
            ->assertJsonPath('success', true);
        $this->actingAs($this->cashier)
            ->getJson(route('sdms.batch-pkb.show', $batch->id))
            ->assertOk()
            ->assertJsonPath('data.id', $batch->id);
    }

    #[Test]
    public function kasir_ditolak_login_wizard_delivery_spg_dan_proxy_tulis(): void
    {
        foreach ([
            'sdms.auth.index',
            'sdms.dashboard',
            'sdms.pkb.index',
            'sdms.pkb.create',
            'sdms.pkb-batch',
            'sdms.delivery.index',
            'sdms.spg.index',
            'sdms.proxy-lab',
        ] as $route) {
            $this->actingAs($this->cashier)->getJson(route($route))->assertForbidden();
        }

        // Proxy wizard PKB dan proxy SPG tulis: permission manajerial.
        $this->actingAs($this->cashier)
            ->postJson('/api/docs-proxy/reception/Pkb', [])
            ->assertForbidden();
        $this->actingAs($this->cashier)
            ->putJson('/api/part/ComparePartReceive', [])
            ->assertForbidden();
        $this->actingAs($this->cashier)
            ->postJson('/api/part/ShipmentReceipt', [])
            ->assertForbidden();
        $this->actingAs($this->cashier)
            ->postJson('/api/authenticate', [])
            ->assertForbidden();
    }

    #[Test]
    public function pengirim_mati_store_batch_dan_retry_kasir_422_tanpa_antrean(): void
    {
        Queue::fake();
        $order = $this->dummyOrder();

        $this->actingAs($this->cashier)
            ->postJson(route('sdms.batch-pkb.store'), ['service_order_ids' => [$order->id]])
            ->assertStatus(422)
            ->assertJsonValidationErrors('sdms_sync');
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.sdms-sync.retry', $order->id))
            ->assertStatus(422)
            ->assertJsonValidationErrors('sdms_sync');

        $this->assertSame(0, SdmsOrderSync::count());
        $this->assertSame(0, SdmsBatch::count());
        Queue::assertNothingPushed();
        Queue::assertNotPushed(SyncServiceOrderToSdms::class);
    }

    #[Test]
    public function panel_status_detail_order_tampil_kasir_retry_nonaktif_pengirim_mati(): void
    {
        $order = $this->dummyOrder();

        $this->actingAs($this->cashier)
            ->get(route('service-orders.show', $order->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('sdms_sync.sender_enabled', false)
                ->where('sdms_sync.can_retry', false));
    }

    #[Test]
    public function menu_batch_pkb_route_baru_permission_granular(): void
    {
        $menu = file_get_contents(resource_path('js/Utils/Menu.jsx'));

        $this->assertStringContainsString('route("sdms.batch-pkb.index")', $menu);
        $this->assertStringNotContainsString('route("sdms.pkb-batch")', $menu);

        // Blok Batch PKB memakai permission granular, bukan sdms-access;
        // menu manajerial SDMS lain tetap permission lamanya.
        $batchBlock = substr($menu, strpos($menu, 'title: "Batch PKB SDMS"'), 500);
        $this->assertStringContainsString('"sdms.batch.view"', $batchBlock);
        $this->assertStringContainsString('"sdms.batch.create"', $batchBlock);
        $this->assertStringNotContainsString('"sdms-access"', $batchBlock);

        foreach ([
            'title: "Autentikasi SDMS"' => '"sdms-access"',
            'title: "List PKB"' => '"sdms-pkb-manage"',
            'title: "List Pemesanan"' => '"sdms-access"',
            'title: "API Docs"' => '"sdms-access"',
            'title: "Proxy Lab SDMS"' => '"sdms-pkb-manage"',
        ] as $title => $permission) {
            $block = substr($menu, strpos($menu, $title), 500);
            $this->assertStringContainsString($permission, $block, $title);
        }
    }
}
