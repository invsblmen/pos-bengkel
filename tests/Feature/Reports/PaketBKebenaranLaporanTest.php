<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket B review browser 2026-12-28: keadaan data impor (order historis
 * tanpa payment_records/kas, part stok 0, part tanpa biaya) tidak boleh
 * tampil sebagai angka Rp0 yang bertentangan antarhalaman.
 */
class PaketBKebenaranLaporanTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        foreach (['dashboard-access', 'reports-access', 'parts-access', 'parts-delete'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'parts-access', 'parts-delete']);
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081234567890',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG 0000 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    #[Test]
    public function overall_imported_history_is_honest_and_consistent(): void
    {
        // Order historis hasil impor: pendapatan dan paid_amount ada,
        // payment_records dan kas tidak ada.
        DB::table('service_orders')->insert([
            'order_number' => 'SO-IMPOR-1', 'customer_id' => $this->customerId,
            'vehicle_id' => $this->vehicleId, 'status' => 'completed',
            'total' => 1000000, 'labor_cost' => 1000000, 'material_cost' => 0,
            'grand_total' => 1000000, 'paid_amount' => 900000,
            'ready_to_pickup_at' => '2026-12-10 09:00:00',
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-10 09:00:00',
        ]);
        DB::table('part_sales')->insert([
            'sale_number' => 'PS-IMPOR-1', 'customer_id' => $this->customerId,
            'sale_date' => '2026-12-11', 'status' => 'completed',
            'subtotal' => 200000, 'grand_total' => 200000, 'paid_amount' => 200000,
            'delivered_at' => '2026-12-11 09:00:00',
            'created_at' => '2026-12-11 08:00:00', 'updated_at' => '2026-12-11 09:00:00',
        ]);

        $props = $this->props(route('reports.overall.index', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-28',
        ]));
        $summary = $props['summary'];

        $this->assertSame(1200000, $summary['total_revenue']);
        $this->assertSame(1, $summary['pendapatan_service_count']);
        $this->assertSame(1, $summary['pendapatan_part_count']);
        // Tidak ada payment_records/kas bertanggal: penerimaan periode 0
        // itu jujur, asal penerimaan lama tampil dengan total yang benar
        // (kunci total yang dibaca UI) dan ada penjelasan keadaan impor.
        $this->assertSame(0, $summary['penerimaan_total']);
        $this->assertSame(0, $summary['transaction_count']);
        $this->assertSame(1100000, $summary['penerimaan_lama_tak_terperinci']['total']);
        $this->assertSame(1100000, $summary['penerimaan_lama_tak_terperinci']['total_masuk']);
        $this->assertTrue($summary['data_historis_tanpa_rincian']);
        // Tertunggak sama definisi dengan halaman piutang.
        $this->assertSame(100000, $summary['tertunggak']['total']);
        $this->assertSame(1, $summary['tertunggak']['count']);

        $outstanding = $this->props(route('reports.outstanding-payments.index'));
        $this->assertSame(
            $summary['tertunggak']['total'],
            $outstanding['summary']['total_outstanding']
        );
        $this->assertSame(
            $summary['tertunggak']['count'],
            $outstanding['summary']['count_outstanding']
        );
    }

    #[Test]
    public function inventory_status_and_parts_stats_agree(): void
    {
        $this->makePart('Habis Tanpa Minimum', 0, 0, 0);
        $this->makePart('Habis Ada Minimum', 0, 5, 10000);
        $this->makePart('Rendah', 3, 5, 10000);
        $this->makePart('Normal', 10, 5, 20000);

        $props = $this->props(route('reports.parts-inventory.index'));
        $this->assertSame(4, $props['summary']['total_parts']);
        $this->assertSame(2, $props['summary']['out_of_stock_items']);
        $this->assertSame(1, $props['summary']['low_stock_items']);
        // Nilai harga jual hanya dari stok fisik berharga; part stok 0
        // dan part tanpa harga jual tidak mengarang nilai.
        $this->assertSame(3 * 10000 + 10 * 20000, $props['summary']['total_stock_value']);
        $statuses = collect($props['parts']['data'])->keyBy('name')
            ->map(fn ($row) => $row['stock_status']);
        $this->assertSame('out', $statuses['Habis Tanpa Minimum']);
        $this->assertSame('out', $statuses['Habis Ada Minimum']);
        $this->assertSame('low', $statuses['Rendah']);
        $this->assertSame('good', $statuses['Normal']);

        $outProps = $this->props(route('reports.parts-inventory.index', ['status' => 'out']));
        $this->assertSame(2, $outProps['parts']['total']);
        $lowProps = $this->props(route('reports.parts-inventory.index', ['status' => 'low']));
        $this->assertSame(1, $lowProps['parts']['total']);

        $partsProps = $this->props(route('parts.index'));
        $stats = $partsProps['stats'];
        $this->assertSame(4, $stats['total']);
        $this->assertSame(1, $stats['normal']);
        $this->assertSame(1, $stats['low_stock']);
        $this->assertSame(2, $stats['out_of_stock']);
        $this->assertSame(
            $stats['total'],
            $stats['normal'] + $stats['low_stock'] + $stats['out_of_stock']
        );

        $csv = $this->actingAs($this->user)
            ->get(route('reports.export', ['type' => 'parts_inventory']))
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('Habis', $csv);
    }

    #[Test]
    public function deleting_part_without_history_works_and_with_history_explains(): void
    {
        $part = $this->makePart('Part TEST Tanpa Riwayat', 0, 0, 0);
        DB::table('part_aliases')->insert([
            'part_id' => $part->id, 'alias' => 'alias dummy',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->delete(route('parts.destroy', $part->id))
            ->assertSessionHasNoErrors();
        $this->assertSoftDeleted('parts', ['id' => $part->id]);
        $this->assertDatabaseMissing('part_aliases', ['part_id' => $part->id]);

        $withHistory = $this->makePart('Part TEST Ada Riwayat', 0, 0, 0);
        DB::table('part_stock_movements')->insert([
            'part_id' => $withHistory->id, 'type' => 'initial', 'qty' => 0,
            'before_stock' => 0, 'after_stock' => 0,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->from(route('parts.index'))
            ->delete(route('parts.destroy', $withHistory->id))
            ->assertSessionHasErrors('error');
        $this->assertDatabaseHas('parts', ['id' => $withHistory->id]);
    }

    private function makePart(string $name, int $stock, int $minimalStock, int $sellPrice): Part
    {
        return Part::factory()->create([
            'name' => $name, 'stock' => $stock, 'minimal_stock' => $minimalStock,
            'sell_price' => $sellPrice, 'buy_price' => 0, 'status' => 'active',
        ]);
    }

    private function props(string $url): array
    {
        $response = $this->actingAs($this->user)->get($url)->assertOk();

        return $response->viewData('page')['props'];
    }
}
