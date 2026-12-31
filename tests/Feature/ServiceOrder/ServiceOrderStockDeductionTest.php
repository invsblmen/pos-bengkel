<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\Part;
use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Keputusan Dany 2026-12-17: stok FIFO part Order Service dipotong
 * sejak part masuk order yang sedang dikerjakan, bukan saat siap
 * diambil atau motor diambil.
 */
class ServiceOrderStockDeductionTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $mechanicId;

    private int $serviceId;

    private Part $part;

    private int $batchId;

    private int $vehicleSequence = 0;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update', 'reports-access']);

        $now = '2026-12-17 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '+6281234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy', 'status' => 'active',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-STOK', 'title' => 'Servis Dummy', 'price' => 100000,
            'est_time_minutes' => 60, 'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->part = Part::factory()->create([
            'name' => 'Part Dummy', 'part_number' => 'PART-STOK-1',
            'buy_price' => 30000, 'sell_price' => 50000,
            'stock' => 10, 'minimal_stock' => 0,
        ]);
        $purchaseId = DB::table('part_purchases')->insertGetId([
            'purchase_number' => 'PUR-STOK-1', 'purchase_date' => '2026-12-01',
            'status' => 'received', 'total_amount' => 300000,
            'grand_total' => 300000, 'paid_amount' => 300000,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->batchId = DB::table('part_purchase_details')->insertGetId([
            'part_purchase_id' => $purchaseId, 'part_id' => $this->part->id,
            'quantity' => 10, 'received_quantity' => 10, 'unit_price' => 30000,
            'subtotal' => 300000, 'final_amount' => 300000, 'cost_known' => 1,
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    private function vehicleId(): int
    {
        $this->vehicleSequence++;

        return DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId,
            'plate_number' => 'AG' . (1000 + $this->vehicleSequence) . 'XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ]);
    }

    private function payload(int $vehicleId, int $partQty, array $overrides = []): array
    {
        return array_merge([
            'submission_token' => 'token-' . uniqid(),
            'customer_id' => $this->customerId,
            'vehicle_id' => $vehicleId,
            'odometer_km' => 15000,
            'items' => [[
                'service_id' => $this->serviceId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => $partQty > 0 ? [[
                    'part_id' => $this->part->id,
                    'qty' => $partQty,
                    'price' => 50000,
                    'discount_type' => 'none',
                    'discount_value' => 0,
                ]] : [],
            ]],
        ], $overrides);
    }

    private function createOrder(int $partQty, string $status = 'pending'): ServiceOrder
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload($this->vehicleId(), $partQty, [
                'status' => $status,
                'mechanic_id' => $status === 'in_progress' ? $this->mechanicId : null,
            ]))
            ->assertOk();

        return ServiceOrder::latest('id')->first();
    }

    private function transition(ServiceOrder $order, string $status): void
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $order->id), [
                'status' => $status,
                'mechanic_id' => $this->mechanicId,
                'audit_reason' => 'Batal dummy',
            ])
            ->assertOk();
        $order->refresh();
    }

    private function edit(ServiceOrder $order, int $partQty): void
    {
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $order->id), $this->payload((int) $order->vehicle_id, $partQty, [
                'mechanic_id' => $this->mechanicId,
            ]))
            ->assertOk();
        $order->refresh();
    }

    private function stock(): int
    {
        return (int) $this->part->fresh()->stock;
    }

    private function netConsumed(ServiceOrder $order): int
    {
        return (int) DB::table('part_stock_movements')
            ->where('reference_type', ServiceOrder::class)
            ->where('reference_id', $order->id)
            ->selectRaw("SUM(CASE WHEN type = 'out' THEN qty ELSE -qty END) as net")
            ->value('net');
    }

    #[Test]
    public function pending_does_not_deduct_and_starting_work_deducts_fifo_once(): void
    {
        $order = $this->createOrder(2);
        $this->assertSame(10, $this->stock());
        $this->assertSame(0, DB::table('part_stock_movements')->count());
        $detail = $order->details()->whereNotNull('part_id')->first();
        $this->assertSame(0, (int) $detail->cost_price);
        $this->assertNull($detail->source_purchase_detail_id);

        $this->travelTo('2026-12-17 09:00:00');
        $this->transition($order, 'in_progress');
        $this->assertSame(8, $this->stock());
        $this->assertSame(2, $this->netConsumed($order));
        $movement = DB::table('part_stock_movements')->first();
        $this->assertSame('out', $movement->type);
        $this->assertSame(2, (int) $movement->qty);
        $this->assertStringContainsString($order->order_number, $movement->notes);
        $this->assertSame('2026-12-17 09:00:00', $movement->created_at);
        $detail->refresh();
        $this->assertSame(30000, (int) $detail->cost_price);
        $this->assertSame($this->batchId, (int) $detail->source_purchase_detail_id);

        // Siap diambil, dibuka ulang, siap lagi, selesai, dibuka ulang:
        // stok tetap terpotong sekali, tidak dobel dan tidak dilepas.
        foreach (['ready_to_pickup', 'in_progress', 'ready_to_pickup', 'completed', 'in_progress', 'completed'] as $status) {
            $this->transition($order, $status);
            $this->assertSame(8, $this->stock(), "stok berubah pada transisi {$status}");
            $this->assertSame(2, $this->netConsumed($order));
        }
        $this->assertSame(1, DB::table('part_stock_movements')->where('type', 'out')->count());
    }

    #[Test]
    public function insufficient_stock_fails_starting_work_and_keeps_pending(): void
    {
        $order = $this->createOrder(11);

        $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $order->id), [
                'status' => 'in_progress',
                'mechanic_id' => $this->mechanicId,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        $order->refresh();
        $this->assertSame('pending', $order->status);
        $this->assertNull($order->mechanic_id);
        $this->assertSame(10, $this->stock());
        $this->assertSame(0, DB::table('part_stock_movements')->count());
    }

    #[Test]
    public function order_created_in_progress_deducts_and_insufficient_stock_creates_nothing(): void
    {
        $order = $this->createOrder(2, 'in_progress');
        $this->assertSame(8, $this->stock());
        $this->assertSame(2, $this->netConsumed($order));

        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), $this->payload($this->vehicleId(), 9, [
                'status' => 'in_progress',
                'mechanic_id' => $this->mechanicId,
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');
        $this->assertSame(1, ServiceOrder::count());
        $this->assertSame(8, $this->stock());
    }

    #[Test]
    public function editing_in_progress_order_adjusts_stock_and_failed_edit_keeps_old_data(): void
    {
        $order = $this->createOrder(2, 'in_progress');
        $this->assertSame(8, $this->stock());

        $this->edit($order, 5);
        $this->assertSame(5, $this->stock());
        $this->assertSame(5, $this->netConsumed($order));

        // Edit melebihi stok gagal seluruhnya: detail dan stok lama utuh.
        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $order->id), $this->payload((int) $order->vehicle_id, 11, [
                'mechanic_id' => $this->mechanicId,
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items');
        $this->assertSame(5, $this->stock());
        $this->assertSame(5, $this->netConsumed($order));
        $this->assertSame(5, (int) $order->details()->whereNotNull('part_id')->value('qty'));

        $this->edit($order, 1);
        $this->assertSame(9, $this->stock());
        $this->assertSame(1, $this->netConsumed($order));

        $this->edit($order, 0);
        $this->assertSame(10, $this->stock());
        $this->assertSame(0, $this->netConsumed($order));
    }

    #[Test]
    public function editing_ready_and_completed_orders_adjusts_stock_without_double_deduction(): void
    {
        $order = $this->createOrder(2, 'in_progress');
        $this->transition($order, 'ready_to_pickup');
        $this->edit($order, 3);
        $this->assertSame(7, $this->stock());
        $this->assertSame(3, $this->netConsumed($order));

        $this->transition($order, 'completed');
        $this->assertSame(7, $this->stock());

        $this->edit($order, 4);
        $this->assertSame(6, $this->stock());
        $this->assertSame(4, $this->netConsumed($order));

        $this->transition($order, 'in_progress');
        $this->assertSame(6, $this->stock());
        $this->transition($order, 'completed');
        $this->assertSame(6, $this->stock());
        $this->assertSame(4, $this->netConsumed($order));
    }

    #[Test]
    public function direct_completed_from_in_progress_deducts_once(): void
    {
        $order = $this->createOrder(2);
        $this->transition($order, 'in_progress');
        $this->transition($order, 'completed');
        $this->assertSame(8, $this->stock());
        $this->assertSame(1, DB::table('part_stock_movements')->where('type', 'out')->count());
    }

    #[Test]
    public function legacy_order_not_yet_deducted_catches_up_at_ready(): void
    {
        // Order lama dari sebelum aturan baru: sudah dikerjakan tetapi
        // stoknya belum terpotong. Transisi berikutnya memotongnya.
        $orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-LAMA', 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId(), 'mechanic_id' => $this->mechanicId,
            'status' => 'in_progress', 'odometer_km' => 15000,
            'total' => 200000, 'labor_cost' => 100000, 'material_cost' => 100000,
            'grand_total' => 200000, 'paid_amount' => 0,
            'created_at' => '2026-12-16 08:00:00', 'updated_at' => '2026-12-16 08:00:00',
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $orderId, 'part_id' => $this->part->id,
            'qty' => 2, 'price' => 50000, 'selling_price' => 50000,
            'final_amount' => 100000,
            'created_at' => '2026-12-16 08:00:00', 'updated_at' => '2026-12-16 08:00:00',
        ]);

        $order = ServiceOrder::find($orderId);
        $this->transition($order, 'ready_to_pickup');
        $this->assertSame(8, $this->stock());
        $this->assertSame(2, $this->netConsumed($order));
    }

    #[Test]
    public function cancelling_releases_stock_defensively(): void
    {
        $order = $this->createOrder(2);
        // Keadaan menyimpang: order menunggu tetapi stok sudah terpotong.
        $detail = $order->details()->whereNotNull('part_id')->first();
        $detail->update(['cost_price' => 30000, 'source_purchase_detail_id' => $this->batchId]);
        $this->part->update(['stock' => 8]);
        DB::table('part_stock_movements')->insert([
            'part_id' => $this->part->id, 'part_purchase_detail_id' => $this->batchId,
            'service_order_detail_id' => $detail->id,
            'reference_type' => ServiceOrder::class, 'reference_id' => $order->id,
            'type' => 'out', 'qty' => 2, 'before_stock' => 10, 'after_stock' => 8,
            'unit_price' => 50000, 'cost_price' => 30000, 'cost_known' => 1,
            'source' => 'service_order', 'notes' => "Service Order: {$order->order_number}",
            'created_at' => '2026-12-17 08:30:00', 'updated_at' => '2026-12-17 08:30:00',
        ]);

        $this->transition($order, 'cancelled');
        $this->assertSame(10, $this->stock());
        $this->assertSame(0, $this->netConsumed($order));
        $detail->refresh();
        $this->assertSame(0, (int) $detail->cost_price);
        $this->assertNull($detail->source_purchase_detail_id);
    }

    #[Test]
    public function ready_order_part_profit_has_known_cost_at_ready_date(): void
    {
        $this->travelTo('2026-12-17 09:00:00');
        $order = $this->createOrder(2, 'in_progress');
        $this->travelTo('2026-12-18 10:00:00');
        $this->transition($order, 'ready_to_pickup');

        // Laba diakui tanggal siap diambil dengan modal yang sudah
        // tercatat sejak dikerjakan, bukan modal belum diketahui.
        $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index', [
                'start_date' => '2026-12-18', 'end_date' => '2026-12-18',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.by_source.service_order.total_revenue', 100000)
                ->where('summary.by_source.service_order.total_cost', 60000)
                ->where('summary.by_source.service_order.total_profit', 40000)
                ->where('transactions.data.0.reference', $order->order_number));
    }
}
