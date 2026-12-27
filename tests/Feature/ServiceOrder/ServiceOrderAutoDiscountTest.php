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

    #[Test]
    public function category_trigger_fixed_price_and_largest_discount_only(): void
    {
        $now = '2026-12-26 08:00:00';
        $categoryId = DB::table('service_categories')->insertGetId([
            'name' => 'Servis Berkala Dummy', 'created_at' => $now, 'updated_at' => $now,
        ]);
        $servisId = DB::table('services')->insertGetId([
            'code' => 'SVC-SERVIS-DUMMY', 'title' => 'Servis Dummy', 'price' => 100000,
            'service_category_id' => $categoryId, 'created_at' => $now, 'updated_at' => $now,
        ]);
        // Kampas Rp20.000: paket kategori membuat harga akhir Rp5.000
        // (potongan Rp15.000). Aturan Ban 100% (Rp20.000) lebih besar,
        // jadi yang menang Ban saja, tidak ditumpuk.
        DB::table('service_price_adjustments')->insert([
            'service_id' => $this->kampasId,
            'trigger_service_id' => null,
            'trigger_service_category_id' => $categoryId,
            'discount_type' => 'fixed_price',
            'discount_value' => 5000,
            'created_at' => $now, 'updated_at' => $now,
        ]);

        $item = fn (int $id) => ['service_id' => $id, 'service_discount_type' => 'none', 'service_discount_value' => 0, 'parts' => []];

        // Dua pemicu sekaligus: Ban 50% (Rp10.000) vs paket harga
        // akhir Rp5.000 (Rp15.000). Terbesar saja menang, pratinjau
        // Ban 30.000 + Servis 100.000 + Kampas 5.000 = 135.000;
        // bila ditumpuk Kampas akan Rp0 dan subtotal Rp130.000.
        DB::table('service_price_adjustments')->where('service_id', $this->kampasId)
            ->where('trigger_service_id', $this->banId)->update(['discount_value' => 50]);
        $this->actingAs($this->user)->postJson(route('vouchers.preview'), [
            'customer_id' => $this->customerId,
            'items' => [
                ['type' => 'service', 'id' => $this->banId, 'base_amount' => 30000, 'discount_type' => 'none', 'discount_value' => 0],
                ['type' => 'service', 'id' => $servisId, 'base_amount' => 100000, 'discount_type' => 'none', 'discount_value' => 0],
                ['type' => 'service', 'id' => $this->kampasId, 'base_amount' => 20000, 'discount_type' => 'none', 'discount_value' => 0],
            ],
        ])->assertOk()->assertJsonPath('subtotal', 135000);

        // Hanya paket kategori: Kampas jadi Rp5.000.
        $this->actingAs($this->user)->postJson(route('service-orders.store'), [
            'submission_token' => 'token-'.uniqid(), 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'odometer_km' => 15000, 'status' => 'pending',
            'items' => [$item($servisId), $item($this->kampasId)],
        ])->assertOk();
        $kampas = ServiceOrder::firstOrFail()->details()->where('service_id', $this->kampasId)->firstOrFail();
        $this->assertSame(15000, (int) $kampas->auto_discount_amount);
        $this->assertSame(5000, (int) $kampas->final_amount);
        $this->assertStringContainsString('paket Servis Berkala Dummy', (string) $kampas->auto_discount_notes);
    }

    #[Test]
    public function cashier_override_with_reason_cancels_auto_discount_and_is_traced(): void
    {
        $items = $this->items(true);
        $items[1]['auto_discount_override_reason'] = 'Pekerjaan tambahan berat';

        $this->actingAs($this->user)->postJson(route('service-orders.store'), [
            'submission_token' => 'token-'.uniqid(), 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'odometer_km' => 15000, 'status' => 'pending',
            'items' => $items,
        ])->assertOk();

        $order = ServiceOrder::firstOrFail();
        $kampas = $order->details()->where('service_id', $this->kampasId)->firstOrFail();
        $this->assertSame(0, (int) $kampas->auto_discount_amount);
        $this->assertSame(20000, (int) $kampas->final_amount);
        $this->assertSame('Pekerjaan tambahan berat', $kampas->auto_discount_override_reason);
        $this->assertSame($this->user->id, (int) $kampas->auto_discount_override_by);
        $this->assertNotNull($kampas->auto_discount_override_at);
        $this->assertSame(50000, (int) $order->grand_total);
    }

    #[Test]
    public function edit_keeps_override_reason_and_preview_matches_save(): void
    {
        $items = $this->items(true);
        $items[1]['auto_discount_override_reason'] = 'Pekerjaan tambahan berat';

        // Pratinjau dengan override: Kampas kembali Rp20.000 penuh.
        $this->actingAs($this->user)->postJson(route('vouchers.preview'), [
            'customer_id' => $this->customerId,
            'items' => [
                ['type' => 'service', 'id' => $this->banId, 'base_amount' => 30000, 'discount_type' => 'none', 'discount_value' => 0],
                ['type' => 'service', 'id' => $this->kampasId, 'base_amount' => 20000, 'discount_type' => 'none', 'discount_value' => 0, 'auto_discount_override_reason' => 'Pekerjaan tambahan berat'],
            ],
        ])->assertOk()->assertJsonPath('subtotal', 50000);

        $this->actingAs($this->user)->postJson(route('service-orders.store'), [
            'submission_token' => 'token-'.uniqid(), 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'odometer_km' => 15000, 'status' => 'pending',
            'items' => $items,
        ])->assertOk();

        $order = ServiceOrder::firstOrFail();

        // Form edit membawa alasan lama agar tidak hilang saat disimpan ulang.
        $this->actingAs($this->user)->get(route('service-orders.edit', $order->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('order.items.1.auto_discount_override_reason', 'Pekerjaan tambahan berat'));

        // Detail menampilkan jejak siapa yang membatalkan.
        $this->actingAs($this->user)->get(route('service-orders.show', $order->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('order.details.1.auto_discount_override_reason', 'Pekerjaan tambahan berat')
                ->where('order.details.1.auto_discount_override_user.name', $this->user->name));
    }
}
