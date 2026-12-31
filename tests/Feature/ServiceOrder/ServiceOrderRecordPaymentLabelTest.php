<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Label tindakan berikutnya "Catat Bayar" di daftar dan papan kanban
 * membaca remaining_amount dari props. Test ini mengunci kontrak props
 * itu: order selesai belum lunas, lunas, dan batal sama-sama membawa
 * status, payment_status, dan remaining_amount apa adanya.
 */
class ServiceOrderRecordPaymentLabelTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-update']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy',
            'phone' => '+6281234567890',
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

    private function insertOrder(string $number, string $status, int $grandTotal, int $paid, string $paymentStatus): int
    {
        return DB::table('service_orders')->insertGetId([
            'order_number' => $number,
            'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId,
            'status' => $status,
            'odometer_km' => 15000,
            'total' => $grandTotal,
            'labor_cost' => $grandTotal,
            'material_cost' => 0,
            'grand_total' => $grandTotal,
            'paid_amount' => $paid,
            'remaining_amount' => max(0, $grandTotal - $paid),
            'payment_status' => $paymentStatus,
            'actual_finish_at' => $status === 'completed' ? now('Asia/Jakarta') : null,
            'created_at' => now('Asia/Jakarta'),
            'updated_at' => now('Asia/Jakarta'),
        ]);
    }

    #[Test]
    public function index_props_carry_remaining_amount_for_completed_orders(): void
    {
        $unpaid = $this->insertOrder('SO-DUMMY-UNPAID', 'completed', 350000, 100000, 'partial');
        $paid = $this->insertOrder('SO-DUMMY-PAID', 'completed', 200000, 200000, 'paid');
        $cancelled = $this->insertOrder('SO-DUMMY-CANCELLED', 'cancelled', 150000, 0, 'unpaid');
        $ready = $this->insertOrder('SO-DUMMY-READY', 'ready_to_pickup', 275000, 0, 'unpaid');

        $this->actingAs($this->user)
            ->get(route('service-orders.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/ServiceOrders/Index')
                ->where('orders.data', function ($orders) use ($unpaid, $paid, $cancelled, $ready) {
                    $byId = collect($orders)->keyBy('id');

                    return $byId[$unpaid]['status'] === 'completed'
                        && $byId[$unpaid]['payment_status'] === 'partial'
                        && (int) $byId[$unpaid]['remaining_amount'] === 250000
                        && $byId[$paid]['payment_status'] === 'paid'
                        && (int) $byId[$paid]['remaining_amount'] === 0
                        && $byId[$cancelled]['status'] === 'cancelled'
                        && (int) $byId[$cancelled]['remaining_amount'] === 150000
                        && $byId[$ready]['status'] === 'ready_to_pickup'
                        && (int) $byId[$ready]['remaining_amount'] === 275000;
                })
            );
        $this->actingAs($this->user)
            ->get(route('service-orders.index', ['view' => 'kanban']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('orders', null)
                ->where('board.columns.completed', function ($orders) use ($unpaid, $paid) {
                    $byId = collect($orders)->keyBy('id');

                    return isset($byId[$unpaid], $byId[$paid])
                        && (int) $byId[$unpaid]['remaining_amount'] === 250000
                        && (int) $byId[$paid]['remaining_amount'] === 0;
                })
            );
    }
}
