<?php

namespace Tests\Feature\ServiceOrder;

use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Potongan otomatis jasa: pratinjau server dan simpan memakai jalur
 * hitung yang sama. Ban Rp30.000 memicu Kampas Rp20.000 dipotong
 * 100% menjadi Rp0; tanpa Ban harga Kampas kembali normal.
 */
class ServiceOrderAutoDiscountTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $banId;

    private int $kampasId;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['service-orders-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['service-orders-access', 'service-orders-create', 'service-orders-update']);

        $now = '2026-12-26 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '+6281234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG1234XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->banId = DB::table('services')->insertGetId([
            'code' => 'SVC-BAN-DUMMY', 'title' => 'Ban Dummy', 'price' => 30000,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->kampasId = DB::table('services')->insertGetId([
            'code' => 'SVC-KAMPAS-DUMMY', 'title' => 'Kampas Dummy', 'price' => 20000,
            'created_at' => $now, 'updated_at' => $now,
        ]);
        // Harga Kampas dipotong 100% bila Ban ada di order yang sama.
        DB::table('service_price_adjustments')->insert([
            'service_id' => $this->kampasId,
            'trigger_service_id' => $this->banId,
            'discount_type' => 'percent',
            'discount_value' => 100,
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    private function items(bool $withTrigger): array
    {
        $items = [[
            'service_id' => $this->kampasId,
            'service_discount_type' => 'none',
            'service_discount_value' => 0,
            'parts' => [],
        ]];
        if ($withTrigger) {
            array_unshift($items, [
                'service_id' => $this->banId,
                'service_discount_type' => 'none',
                'service_discount_value' => 0,
                'parts' => [],
            ]);
        }

        return $items;
    }

    #[Test]
    public function preview_subtotal_is_after_auto_discount(): void
    {
        $this->actingAs($this->user)
            ->postJson(route('vouchers.preview'), [
                'customer_id' => $this->customerId,
                'items' => [
                    ['type' => 'service', 'id' => $this->banId, 'base_amount' => 30000, 'discount_type' => 'none', 'discount_value' => 0],
                    ['type' => 'service', 'id' => $this->kampasId, 'base_amount' => 20000, 'discount_type' => 'none', 'discount_value' => 0],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('subtotal', 30000);

        // Tanpa pemicu pratinjau kembali ke harga normal.
        $this->actingAs($this->user)
            ->postJson(route('vouchers.preview'), [
                'customer_id' => $this->customerId,
                'items' => [
                    ['type' => 'service', 'id' => $this->kampasId, 'base_amount' => 20000, 'discount_type' => 'none', 'discount_value' => 0],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('subtotal', 20000);
    }

    #[Test]
    public function saving_with_trigger_stores_base_auto_discount_and_zero_final(): void
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), [
                'submission_token' => 'token-'.uniqid(),
                'customer_id' => $this->customerId,
                'vehicle_id' => $this->vehicleId,
                'odometer_km' => 15000,
                'status' => 'pending',
                'items' => $this->items(true),
            ])
            ->assertOk();

        $order = ServiceOrder::firstOrFail();
        $kampas = $order->details()->where('service_id', $this->kampasId)->firstOrFail();
        $this->assertSame(20000, (int) $kampas->base_amount);
        $this->assertSame(20000, (int) $kampas->auto_discount_amount);
        $this->assertSame(0, (int) $kampas->discount_amount);
        $this->assertSame(0, (int) $kampas->final_amount);
        $this->assertStringContainsString('Ban Dummy', (string) $kampas->auto_discount_notes);
        $this->assertSame(30000, (int) $order->grand_total);
    }

    #[Test]
    public function removing_trigger_on_edit_restores_normal_price(): void
    {
        $this->actingAs($this->user)
            ->postJson(route('service-orders.store'), [
                'submission_token' => 'token-'.uniqid(),
                'customer_id' => $this->customerId,
                'vehicle_id' => $this->vehicleId,
                'odometer_km' => 15000,
                'status' => 'pending',
                'items' => $this->items(true),
            ])
            ->assertOk();
        $order = ServiceOrder::firstOrFail();

        $this->actingAs($this->user)
            ->putJson(route('service-orders.update', $order->id), [
                'customer_id' => $this->customerId,
                'vehicle_id' => $this->vehicleId,
                'odometer_km' => 15000,
                'items' => $this->items(false),
            ])
            ->assertOk();

        $kampas = $order->fresh()->details()->where('service_id', $this->kampasId)->firstOrFail();
        $this->assertSame(20000, (int) $kampas->base_amount);
        $this->assertSame(0, (int) $kampas->auto_discount_amount);
        $this->assertSame(20000, (int) $kampas->final_amount);
        $this->assertNull($kampas->auto_discount_notes);
        $this->assertSame(20000, (int) $order->fresh()->grand_total);
    }
}
