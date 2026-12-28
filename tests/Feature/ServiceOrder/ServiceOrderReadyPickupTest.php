<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class ServiceOrderReadyPickupTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $mechanicId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy',
            'phone' => '+6281234567890',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy', 'status' => 'active',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId,
            'plate_number' => 'AG 1234 XX',
            'brand' => 'Honda',
            'model' => 'Beat',
            'created_at' => '2026-12-01 08:00:00',
            'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    private function insertOrder(string $number, string $status, string $createdAt, array $overrides = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number,
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $this->mechanicId,
            'status' => $status,
            'odometer_km' => 15000,
            'total' => 0,
            'labor_cost' => 0,
            'material_cost' => 0,
            'grand_total' => 0,
            'paid_amount' => 0,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ], $overrides));
    }

    #[Test]
    public function ready_to_pickup_transitions_are_validated_on_the_server(): void
    {
        $inProgress = $this->insertOrder('SO-A', 'in_progress', '2026-12-10 08:00:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $inProgress), ['status' => 'ready_to_pickup'])
            ->assertOk()
            ->assertJsonPath('data.status', 'ready_to_pickup');
        $this->assertDatabaseHas('service_order_status_histories', [
            'service_order_id' => $inProgress,
            'old_status' => 'in_progress',
            'new_status' => 'ready_to_pickup',
        ]);

        // Koreksi kembali dikerjakan, lalu siap diambil dan selesai.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $inProgress), ['status' => 'in_progress'])
            ->assertOk();
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $inProgress), ['status' => 'ready_to_pickup'])
            ->assertOk();
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $inProgress), ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed');

        // Jalur koreksi lama completed -> in_progress tetap dipertahankan.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $inProgress), ['status' => 'in_progress'])
            ->assertOk();

        $pending = $this->insertOrder('SO-B', 'pending', '2026-12-10 09:00:00');
        foreach (['ready_to_pickup', 'completed'] as $illegal) {
            $this->actingAs($this->user)
                ->postJson(route('service-orders.update-status', $pending), ['status' => $illegal])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('status');
        }
        $this->assertSame('pending', ServiceOrder::find($pending)->status);

        $cancelled = $this->insertOrder('SO-C', 'cancelled', '2026-12-10 10:00:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $cancelled), ['status' => 'in_progress'])
            ->assertUnprocessable();

        $completed = $this->insertOrder('SO-D', 'completed', '2026-12-10 11:00:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $completed), ['status' => 'cancelled', 'view' => 'kanban'])
            ->assertUnprocessable();
    }

    #[Test]
    public function work_status_transitions_record_accurate_timestamps(): void
    {
        $orderId = $this->insertOrder('SO-TIME', 'pending', '2026-12-13 08:00:00');
        $transition = fn (string $status) => $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), ['status' => $status])
            ->assertOk();

        $this->travelTo('2026-12-13 09:00:00');
        $transition('in_progress');
        $order = ServiceOrder::find($orderId);
        $this->assertSame('2026-12-13 09:00:00', $order->actual_start_at->format('Y-m-d H:i:s'));
        $this->assertNull($order->ready_to_pickup_at);
        $this->assertNull($order->actual_finish_at);

        $this->travelTo('2026-12-13 11:00:00');
        $transition('ready_to_pickup');
        $order->refresh();
        $this->assertSame('2026-12-13 11:00:00', $order->ready_to_pickup_at->format('Y-m-d H:i:s'));

        // Kembali dikerjakan: waktu siap dikosongkan, waktu mulai dipertahankan.
        $this->travelTo('2026-12-13 11:30:00');
        $transition('in_progress');
        $order->refresh();
        $this->assertNull($order->ready_to_pickup_at);
        $this->assertSame('2026-12-13 09:00:00', $order->actual_start_at->format('Y-m-d H:i:s'));

        $this->travelTo('2026-12-13 12:00:00');
        $transition('ready_to_pickup');
        $this->travelTo('2026-12-13 13:00:00');
        $transition('completed');
        $order->refresh();
        $this->assertSame('2026-12-13 12:00:00', $order->ready_to_pickup_at->format('Y-m-d H:i:s'));
        $this->assertSame('2026-12-13 13:00:00', $order->actual_finish_at->format('Y-m-d H:i:s'));

        // Koreksi selesai: waktu selesai dikosongkan, mulai dan siap utuh.
        $this->travelTo('2026-12-13 14:00:00');
        $transition('in_progress');
        $order->refresh();
        $this->assertNull($order->actual_finish_at);
        $this->assertSame('2026-12-13 09:00:00', $order->actual_start_at->format('Y-m-d H:i:s'));
        $this->assertSame('2026-12-13 12:00:00', $order->ready_to_pickup_at->format('Y-m-d H:i:s'));

        // Pembatalan tidak mengarang waktu selesai.
        $cancelId = $this->insertOrder('SO-TIME-CANCEL', 'pending', '2026-12-13 08:00:00');
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $cancelId), ['status' => 'cancelled', 'view' => 'kanban'])
            ->assertOk();
        $cancelled = ServiceOrder::find($cancelId);
        $this->assertNull($cancelled->actual_start_at);
        $this->assertNull($cancelled->ready_to_pickup_at);
        $this->assertNull($cancelled->actual_finish_at);
    }

    #[Test]
    public function pkb_status_is_recorded_manually_without_calling_sdms(): void
    {
        $orderId = $this->insertOrder('SO-PKB', 'pending', '2026-12-10 08:00:00');
        $this->assertSame('pending', ServiceOrder::find($orderId)->sdms_pkb_status);

        // Issued wajib nomor dari pengguna.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-pkb-status', $orderId), ['sdms_pkb_status' => 'issued'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('sdms_pkb_number');

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-pkb-status', $orderId), [
                'sdms_pkb_status' => 'issued',
                'sdms_pkb_number' => 'C1002-PKB-DUMMY-001',
            ])
            ->assertOk()
            ->assertJsonPath('data.sdms_pkb_status', 'issued')
            ->assertJsonPath('data.sdms_pkb_number', 'C1002-PKB-DUMMY-001');
        $this->assertNotNull(ServiceOrder::find($orderId)->sdms_pkb_synced_at);

        // Failed mengosongkan waktu sinkron, nomor dipertahankan.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-pkb-status', $orderId), ['sdms_pkb_status' => 'failed'])
            ->assertOk()
            ->assertJsonPath('data.sdms_pkb_synced_at', null)
            ->assertJsonPath('data.sdms_pkb_number', 'C1002-PKB-DUMMY-001');

        // Not needed mengosongkan nomor dan waktu sinkron.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-pkb-status', $orderId), ['sdms_pkb_status' => 'not_needed'])
            ->assertOk()
            ->assertJsonPath('data.sdms_pkb_number', null)
            ->assertJsonPath('data.sdms_pkb_synced_at', null);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-pkb-status', $orderId), ['sdms_pkb_status' => 'terbang'])
            ->assertUnprocessable();

        $outsider = User::factory()->create();
        $this->actingAs($outsider)
            ->postJson(route('service-orders.update-pkb-status', $orderId), ['sdms_pkb_status' => 'pending'])
            ->assertForbidden();
    }

    #[Test]
    public function index_defaults_to_work_queue_order_and_supports_latest_sort(): void
    {
        $this->insertOrder('SO-COMPLETED-OLD', 'completed', '2026-12-01 08:00:00');
        $this->insertOrder('SO-INPROG-OLD', 'in_progress', '2026-12-02 08:00:00');
        $this->insertOrder('SO-PENDING-OLD', 'pending', '2026-12-03 08:00:00');
        $this->insertOrder('SO-READY-OLD', 'ready_to_pickup', '2026-12-04 08:00:00');
        $this->insertOrder('SO-READY-NEW', 'ready_to_pickup', '2026-12-09 08:00:00');
        $this->insertOrder('SO-PENDING-NEW', 'pending', '2026-12-10 08:00:00');
        $this->insertOrder('SO-INPROG-NEW', 'in_progress', '2026-12-11 08:00:00');
        $this->insertOrder('SO-COMPLETED-NEW', 'completed', '2026-12-12 08:00:00');
        $this->insertOrder('SO-CANCELLED', 'cancelled', '2026-12-13 08:00:00');

        $expectedQueue = [
            'SO-READY-OLD', 'SO-READY-NEW',
            'SO-PENDING-OLD', 'SO-PENDING-NEW',
            'SO-INPROG-OLD', 'SO-INPROG-NEW',
            'SO-COMPLETED-NEW', 'SO-COMPLETED-OLD',
            'SO-CANCELLED',
        ];

        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['view' => 'kanban']))
            ->assertOk()
            ->assertInertia(function (Assert $page) use ($expectedQueue) {
                $page->component('Dashboard/ServiceOrders/Index')
                    ->where('filters.sort', 'queue')
                    ->where('stats.ready_to_pickup', 2)
                    ->where('stats.pending', 2)
                    ->where('stats.in_progress', 2)
                    ->where('stats.completed', 2)
                    ->where('stats.cancelled', 1);
                foreach ($expectedQueue as $index => $number) {
                    $page->where("orders.data.{$index}.order_number", $number);
                }
            });

        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['sort' => 'latest']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.sort', 'latest')
                ->where('orders.data.0.order_number', 'SO-CANCELLED')
                ->where('orders.data.1.order_number', 'SO-COMPLETED-NEW')
                ->where('orders.data.2.order_number', 'SO-INPROG-NEW')
            );

        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['status' => 'ready_to_pickup']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('orders.data', 2)
                ->where('orders.data.0.order_number', 'SO-READY-OLD')
                ->where('orders.data.1.order_number', 'SO-READY-NEW')
            );
    }

    #[Test]
    public function local_search_matches_plate_phone_and_name(): void
    {
        $this->insertOrder('SO-SEARCH', 'completed', '2026-12-05 08:00:00', ['odometer_km' => 21000]);
        Customer::create(['name' => 'Dummy Tanpa Kendaraan', 'phone' => '085700001111']);

        foreach (['ag1234', 'AG 1234', '081234567890', 'Pelanggan Dummy'] as $keyword) {
            $this->actingAs($this->user)
                ->getJson(route('service-orders.local-search', ['q' => $keyword]))
                ->assertOk()
                ->assertJsonPath('success', true)
                ->assertJsonPath('data.0.customer_id', $this->customerId)
                ->assertJsonPath('data.0.customer_name', 'Pelanggan Dummy')
                ->assertJsonPath('data.0.vehicle_id', $this->vehicleId)
                ->assertJsonPath('data.0.plate_number', 'AG 1234 XX')
                ->assertJsonPath('data.0.brand', 'Honda')
                ->assertJsonPath('data.0.model', 'Beat')
                ->assertJsonPath('data.0.last_odometer_km', 21000);
        }

        // Pelanggan tanpa kendaraan tetap muncul dengan field kendaraan null.
        $this->actingAs($this->user)
            ->getJson(route('service-orders.local-search', ['q' => 'Tanpa Kendaraan']))
            ->assertOk()
            ->assertJsonPath('data.0.customer_name', 'Dummy Tanpa Kendaraan')
            ->assertJsonPath('data.0.vehicle_id', null)
            ->assertJsonPath('data.0.plate_number', null);

        $this->actingAs($this->user)
            ->getJson(route('service-orders.local-search', ['q' => 'a']))
            ->assertOk()
            ->assertJsonPath('data', []);

        $outsider = User::factory()->create();
        $this->actingAs($outsider)
            ->getJson(route('service-orders.local-search', ['q' => 'ag1234']))
            ->assertForbidden();
    }

    #[Test]
    public function local_search_limits_results_to_eight(): void
    {
        for ($i = 1; $i <= 10; $i++) {
            Vehicle::create([
                'customer_id' => $this->customerId,
                'plate_number' => 'AG 77' . str_pad((string) $i, 2, '0', STR_PAD_LEFT) . ' YY',
                'brand' => 'Honda',
                'model' => 'Vario',
            ]);
        }

        $response = $this->actingAs($this->user)
            ->getJson(route('service-orders.local-search', ['q' => 'AG77']))
            ->assertOk();

        $this->assertCount(8, $response->json('data'));
    }

    #[Test]
    public function quick_intake_reuses_customer_by_normalized_phone_and_vehicle_by_plate(): void
    {
        // Plat baru, telepon sama dalam format berbeda: pelanggan lama dipakai.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), [
                'customer_name' => 'Nama Ejaan Lain',
                'customer_phone' => '0812-3456-7890',
                'plate_number' => 'AG 9999 ZZ',
                'vehicle_brand' => 'Honda',
                'vehicle_model' => 'Vario',
                'odometer_km' => 5000,
            ])
            ->assertOk();

        $this->assertSame(1, Customer::count());
        $newVehicle = Vehicle::where('plate_number', 'AG9999ZZ')->first();
        $this->assertNotNull($newVehicle);
        $this->assertSame($this->customerId, $newVehicle->customer_id);
        $this->assertSame($this->customerId, ServiceOrder::latest('id')->first()->customer_id);

        // Plat sama dalam format berbeda: kendaraan dan pelanggan lama dipakai.
        $this->actingAs($this->user)
            ->postJson(route('service-orders.quick-intake.store'), [
                'customer_name' => 'Pelanggan Dummy',
                'customer_phone' => '+6281234567890',
                'plate_number' => 'ag 1234-xx',
                'odometer_km' => 22000,
            ])
            ->assertOk();

        $this->assertSame(1, Customer::count());
        $this->assertSame(2, Vehicle::count());
        $this->assertSame($this->vehicleId, ServiceOrder::latest('id')->first()->vehicle_id);
    }

    #[Test]
    public function kanban_board_contains_active_and_completed_today_only_in_queue_order(): void
    {
        $today = now('Asia/Jakarta')->toDateString();
        $pendingOld = $this->insertOrder('SO-P1', 'pending', '2026-12-10 08:00:00');
        $pendingNew = $this->insertOrder('SO-P2', 'pending', '2026-12-11 08:00:00');
        $inProgress = $this->insertOrder('SO-I1', 'in_progress', '2026-12-10 09:00:00');
        $ready = $this->insertOrder('SO-R1', 'ready_to_pickup', '2026-12-10 10:00:00');
        $doneToday = $this->insertOrder('SO-C1', 'completed', '2026-12-10 11:00:00', [
            'actual_finish_at' => $today . ' 09:00:00',
            'updated_at' => $today . ' 09:00:00',
        ]);
        $doneOld = $this->insertOrder('SO-C2', 'completed', '2026-12-09 11:00:00', [
            'actual_finish_at' => '2026-12-09 12:00:00',
            'updated_at' => $today . ' 10:00:00',
        ]);
        $cancelled = $this->insertOrder('SO-X1', 'cancelled', '2026-12-10 12:00:00');

        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['view' => 'kanban']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/Index')
                ->where('board.columns.pending.0.id', $pendingOld)
                ->where('board.columns.pending.1.id', $pendingNew)
                ->where('board.columns.in_progress.0.id', $inProgress)
                ->where('board.columns.ready_to_pickup.0.id', $ready)
                ->where('board.columns.completed.0.id', $doneToday)
                ->where('board.counts.pending', 2)
                ->where('board.counts.completed', 1)
                ->where('board.truncated', false)
                ->missing('board.columns.cancelled')
            );

        // Filter pencarian ikut membatasi papan.
        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['search' => 'SO-P2', 'view' => 'kanban']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('board.counts.pending', 1)
                ->where('board.columns.pending.0.id', $pendingNew)
                ->where('board.counts.in_progress', 0)
            );

        // Filter batal: papan kosong, batal hanya di tabel.
        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['status' => 'cancelled', 'view' => 'kanban']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('board.counts.pending', 0)
                ->where('board.counts.completed', 0)
                ->where('orders.data.0.id', $cancelled)
            );

        $this->assertNotSame($doneOld, $doneToday);
    }
}
