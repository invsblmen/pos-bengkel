<?php

namespace Tests\Feature\PartSale;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartStockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Models\WhatsAppOutboundMessage;
use App\Services\WhatsAppMessageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Mockery;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Kunci terima pembelian, antrean pre-order, dan notifikasi siap.
 */
class PartSaleQueueLockTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private int $customerId;
    private Part $part;
    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'part-sales-access', 'part-sales-create', 'part-sales-edit',
            'part-purchases-update',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::pluck('name')->all());
        $this->actingAs($this->user);

        $now = '2026-12-14 08:00:00';
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '+6281234567890',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        $this->part = Part::create([
            'part_number' => 'DUMMY-QUEUE-001', 'name' => 'Kampas Antrean Dummy',
            'buy_price' => 30000, 'sell_price' => 50000, 'stock' => 0,
            'status' => 'active',
        ]);
        $this->supplier = Supplier::create(['name' => 'Supplier Dummy']);
    }

    private function makePurchase(string $status, int $quantity, string $number): PartPurchase
    {
        $purchase = PartPurchase::create([
            'purchase_number' => $number,
            'supplier_id' => $this->supplier->id,
            'purchase_date' => '2026-12-14',
            'status' => $status,
            'grand_total' => $quantity * 30000,
            'paid_amount' => 0,
            'remaining_amount' => $quantity * 30000,
            'payment_status' => 'unpaid',
        ]);
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id,
            'part_id' => $this->part->id,
            'quantity' => $quantity,
            'unit_price' => 30000,
            'subtotal' => $quantity * 30000,
            'final_amount' => $quantity * 30000,
            'selling_price' => 50000,
        ]);

        return $purchase;
    }

    private function makeWaitingSale(int $quantity, string $number, string $createdAt): PartSale
    {
        $sale = PartSale::create([
            'sale_number' => $number,
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => PartSale::STATUS_WAITING_STOCK,
            'subtotal' => $quantity * 50000,
            'grand_total' => $quantity * 50000,
            'paid_amount' => 0,
            'remaining_amount' => $quantity * 50000,
            'payment_status' => 'unpaid',
            'created_by' => $this->user->id,
        ]);
        PartSaleDetail::create([
            'part_sale_id' => $sale->id,
            'part_id' => $this->part->id,
            'quantity' => $quantity,
            'reserved_quantity' => 0,
            'unit_price' => 50000,
            'subtotal' => $quantity * 50000,
            'final_amount' => $quantity * 50000,
            'selling_price' => 50000,
        ]);
        DB::table('part_sales')->where('id', $sale->id)->update([
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);

        return $sale->fresh();
    }

    #[Test]
    public function terima_pembelian_dua_kali_tidak_dobel_stok_batch_dan_utang(): void
    {
        $purchase = $this->makePurchase('pending', 5, 'PUR-QUEUE-1');

        $this->postJson(route('part-purchases.update-status', $purchase->id), ['status' => 'received'])
            ->assertSuccessful();
        $this->postJson(route('part-purchases.update-status', $purchase->id), ['status' => 'received'])
            ->assertSuccessful();

        $this->assertSame(5, (int) $this->part->fresh()->stock);
        $this->assertSame(1, PartStockMovement::where('reference_type', PartPurchase::class)
            ->where('reference_id', $purchase->id)->where('type', 'purchase')->count());
        $this->assertSame(150000, (int) $purchase->fresh()->remaining_amount);

        $this->postJson(route('part-purchases.update-status', $purchase->id), ['status' => 'pending'])
            ->assertUnprocessable();
        $this->assertSame(5, (int) $this->part->fresh()->stock);
    }

    #[Test]
    public function barang_diterima_memenuhi_antrean_tertua_tanpa_membuka_daftar_penjualan(): void
    {
        $oldest = $this->makeWaitingSale(2, 'SAL-QUEUE-OLD', '2026-12-14 08:00:00');
        $newer = $this->makeWaitingSale(2, 'SAL-QUEUE-NEW', '2026-12-14 09:00:00');
        $purchase = $this->makePurchase('pending', 2, 'PUR-QUEUE-2');

        $this->postJson(route('part-purchases.update-status', $purchase->id), ['status' => 'received'])
            ->assertSuccessful();

        $this->assertSame(PartSale::STATUS_READY_TO_NOTIFY, $oldest->fresh()->status);
        $this->assertSame(2, (int) $oldest->details()->first()->reserved_quantity);
        $this->assertNotNull($oldest->fresh()->ready_notified_at);
        $this->assertSame(PartSale::STATUS_WAITING_STOCK, $newer->fresh()->status);
        $this->assertSame(0, (int) $newer->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $this->part->fresh()->stock);
        $this->assertSame(1, DB::table('notifications')->count());
    }

    #[Test]
    public function pemenuhan_dan_notifikasi_siap_hanya_sekali(): void
    {
        $sale = $this->makeWaitingSale(2, 'SAL-QUEUE-ONCE', '2026-12-14 08:00:00');
        $purchase = $this->makePurchase('pending', 2, 'PUR-QUEUE-3');

        $this->postJson(route('part-purchases.update-status', $purchase->id), ['status' => 'received'])
            ->assertSuccessful();
        $this->get(route('part-sales.index'))->assertSuccessful();
        $this->get(route('part-sales.index'))->assertSuccessful();

        // GET daftar tidak boleh mengubah antrean atau mengirim
        // notifikasi. Simulasi status kembali menunggu padahal reservasi
        // dan penanda notifikasi sudah ada; halaman hanya membacanya.
        DB::table('part_sales')->where('id', $sale->id)->update(['status' => 'waiting_stock']);
        $this->get(route('part-sales.index'))->assertSuccessful();

        $this->assertSame(PartSale::STATUS_WAITING_STOCK, $sale->fresh()->status);
        $this->assertSame(2, (int) $sale->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $this->part->fresh()->stock);
        $this->assertSame(1, PartStockMovement::where('reference_type', PartSale::class)
            ->where('reference_id', $sale->id)->where('type', 'out')->count());
        $this->assertSame(1, DB::table('notifications')->count());
    }

    #[Test]
    public function penjualan_langsung_tidak_menyerobot_antrean_lama_yang_bisa_dipenuhi(): void
    {
        $waiting = $this->makeWaitingSale(2, 'SAL-QUEUE-FIRST', '2026-12-14 08:00:00');
        $this->makePurchase('received', 2, 'PUR-QUEUE-4');
        $this->part->update(['stock' => 2]);

        $this->postJson(route('part-sales.store'), [
            'customer_id' => $this->customerId,
            'sale_date' => '2026-12-14',
            'status' => 'confirmed',
            'payment_method' => 'cash',
            'applied_amount' => 0,
            'items' => [[
                'part_id' => $this->part->id,
                'quantity' => 2,
                'unit_price' => 50000,
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors('items');

        $this->assertSame(PartSale::STATUS_READY_TO_NOTIFY, $waiting->fresh()->status);
        $this->assertSame(2, (int) $waiting->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $this->part->fresh()->stock);
        $this->assertSame(1, PartSale::count());
    }

    #[Test]
    public function whatsapp_manual_butuh_permission_edit_dan_status_siap(): void
    {
        $sale = $this->makeWaitingSale(1, 'SAL-QUEUE-WA', '2026-12-14 08:00:00');
        $sale->update(['status' => PartSale::STATUS_CONFIRMED]);

        $viewer = User::factory()->create();
        $viewer->givePermissionTo('part-sales-access');
        $this->actingAs($viewer);
        $this->postJson(route('part-sales.whatsapp.notify-ready', $sale->id))->assertForbidden();

        $whatsApp = Mockery::mock(WhatsAppMessageService::class);
        $whatsApp->shouldNotReceive('sendPartSaleReadyNotification');
        $this->app->instance(WhatsAppMessageService::class, $whatsApp);

        $this->actingAs($this->user);
        $this->postJson(route('part-sales.whatsapp.notify-ready', $sale->id))->assertUnprocessable();
    }

    #[Test]
    public function whatsapp_manual_status_siap_berhasil_dan_menunggu_diambil(): void
    {
        $sale = $this->makeWaitingSale(1, 'SAL-QUEUE-WA-READY', '2026-12-14 08:00:00');
        $sale->update(['status' => PartSale::STATUS_READY_TO_NOTIFY]);

        $whatsApp = Mockery::mock(WhatsAppMessageService::class);
        $whatsApp->shouldReceive('sendPartSaleReadyNotification')
            ->once()
            ->andReturn(new WhatsAppOutboundMessage());
        $this->app->instance(WhatsAppMessageService::class, $whatsApp);

        $this->postJson(route('part-sales.whatsapp.notify-ready', $sale->id))->assertSuccessful();
        $this->assertSame(PartSale::STATUS_WAITING_PICKUP, $sale->fresh()->status);
    }
}
