<?php

namespace Tests\Feature\Reports;

use App\Events\PartSaleCreated;
use App\Events\ServiceOrderCreated;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 5 audit laporan 2026-12-17: data lama mutasi, validasi tanggal,
 * ekspor sama layar, cache/realtime dicabut, menu dan label konsisten,
 * inventaris FIFO, dan tertunggak untuk menagih.
 */
class Paket5DataLamaKonsistensiTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 17, 10, 0, 0, 'Asia/Jakarta'));
        foreach (['dashboard-access', 'reports-access', 'part-stock-history-access', 'part-stock-history-export', 'parts-stock-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'part-stock-history-access', 'part-stock-history-export', 'parts-stock-access']);
        $this->customerId = DB::table('customers')->insertGetId([
            'name' => '=Pelanggan Formula', 'phone' => '081234567890',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG 1234 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    #[Test]
    public function legacy_stock_movements_appear_in_their_source_filter_and_export(): void
    {
        $part = Part::factory()->create(['name' => 'Part Lama', 'stock' => 50]);
        $orderId = $this->insertOrder('SO-LAMA-MUTASI', 'completed', ['grand_total' => 100000, 'paid_amount' => 100000]);
        $saleId = $this->insertPartSale('PS-LAMA-MUTASI', 'completed', ['grand_total' => 100000, 'paid_amount' => 100000]);
        $purchaseId = DB::table('part_purchases')->insertGetId([
            'purchase_number' => 'PUR-LAMA-MUTASI', 'purchase_date' => '2026-12-01', 'status' => 'received',
            'total_amount' => 100000, 'grand_total' => 100000, 'paid_amount' => 100000,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $sessionId = DB::table('stock_opname_sessions')->insertGetId([
            'opname_number' => 'OPN-LAMA', 'status' => 'approved', 'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        // Semua source kosong: sumber hanya bisa diturunkan dari tipe,
        // referensi, sesi opname, atau tautan pembalik seperti data lama.
        $cases = [
            'purchase' => ['type' => 'purchase', 'before_stock' => 0, 'after_stock' => 2],
            'purchase_return' => ['type' => 'purchase_return', 'before_stock' => 2, 'after_stock' => 1],
            'purchase_correction' => ['type' => 'purchase_correction_in', 'before_stock' => 1, 'after_stock' => 2],
            'sale' => ['type' => 'out', 'reference_type' => PartSale::class, 'reference_id' => $saleId, 'before_stock' => 5, 'after_stock' => 4],
            'sale_return' => ['type' => 'in', 'reference_type' => PartSale::class, 'reference_id' => $saleId, 'before_stock' => 4, 'after_stock' => 5],
            'warranty' => ['type' => 'warranty', 'before_stock' => 5, 'after_stock' => 4],
            'service_order' => ['type' => 'out', 'reference_type' => ServiceOrder::class, 'reference_id' => $orderId, 'before_stock' => 5, 'after_stock' => 4],
            'service_order_return' => ['type' => 'in', 'reference_type' => ServiceOrder::class, 'reference_id' => $orderId, 'before_stock' => 4, 'after_stock' => 5],
            'manual_in' => ['type' => 'in', 'reference_type' => PartPurchase::class, 'reference_id' => $purchaseId, 'before_stock' => 5, 'after_stock' => 6],
            'manual_out' => ['type' => 'out', 'reference_type' => Part::class, 'reference_id' => $part->id, 'before_stock' => 6, 'after_stock' => 5],
            'adjustment' => ['type' => 'adjustment_out', 'before_stock' => 5, 'after_stock' => 4],
            'initial' => ['type' => 'initial', 'before_stock' => 0, 'after_stock' => 3],
            'import' => ['type' => 'import', 'before_stock' => 3, 'after_stock' => 8],
            'opname' => ['type' => 'adjustment_in', 'stock_opname_session_id' => $sessionId, 'before_stock' => 8, 'after_stock' => 9],
            'transaction' => ['type' => 'legacy_unknown', 'before_stock' => 9, 'after_stock' => 9],
        ];
        $ids = [];
        foreach ($cases as $source => $movement) {
            $ids[$source] = $this->insertMovement($part->id, $movement + ['notes' => 'legacy-' . $source]);
        }
        $ids['reversal'] = $this->insertMovement($part->id, [
            'type' => 'in', 'reversal_of_id' => $ids['manual_out'],
            'before_stock' => 5, 'after_stock' => 6, 'notes' => 'legacy-reversal',
        ]);
        // Source tak dikenal tidak hilang: tampil sebagai Transaksi.
        $unknownId = $this->insertMovement($part->id, [
            'type' => 'legacy_unknown', 'source' => 'sumber_aneh',
            'before_stock' => 9, 'after_stock' => 9, 'notes' => 'legacy-unknown-source',
        ]);

        $all = $this->props(route('part-stock-history.index', ['per_page' => 100]));
        $shownSources = collect($all['movements']['data'])->keyBy('id')->map(fn ($row) => $row['source']);
        foreach ($ids as $source => $id) {
            $this->assertSame($source, $shownSources[$id] ?? null, "Sumber tampil {$source}");
        }
        $this->assertSame('transaction', $shownSources[$unknownId] ?? null);

        foreach (array_keys($ids + ['transaction' => $unknownId]) as $source) {
            $props = $this->props(route('part-stock-history.index', ['source' => $source, 'per_page' => 100]));
            $found = collect($props['movements']['data'])->pluck('id')->all();
            $this->assertContains($ids[$source], $found, "Filter sumber {$source}");
            if ($source === 'transaction') {
                $this->assertContains($unknownId, $found);
            }

            $csv = $this->csvContent(route('part-stock-history.export', ['source' => $source]));
            $this->assertStringStartsWith("\xEF\xBB\xBF", $csv, "BOM ekspor mutasi {$source}");
            $this->assertStringContainsString('legacy-' . $source, $csv, "Ekspor sumber {$source}");
        }
    }

    #[Test]
    public function legacy_movement_direction_summary_rows_and_export_agree(): void
    {
        $part = Part::factory()->create(['name' => '=Part Formula', 'stock' => 10]);
        $this->insertMovement($part->id, ['type' => 'sale', 'qty' => 2, 'before_stock' => null, 'after_stock' => null, 'notes' => 'arah-keluar']);
        $this->insertMovement($part->id, ['type' => 'return', 'qty' => 3, 'before_stock' => 10, 'after_stock' => 10, 'notes' => 'arah-masuk']);
        $this->insertMovement($part->id, ['type' => 'legacy_unknown', 'qty' => 4, 'before_stock' => 10, 'after_stock' => 10, 'notes' => 'arah-unknown']);
        $this->insertMovement($part->id, ['type' => 'adjustment', 'qty' => 5, 'before_stock' => null, 'after_stock' => null, 'notes' => 'arah-adjustment-unknown']);

        $props = $this->props(route('part-stock-history.index'));
        $byNote = collect($props['movements']['data'])->keyBy('notes');
        $this->assertSame('out', $byNote['arah-keluar']['direction']);
        $this->assertSame('in', $byNote['arah-masuk']['direction']);
        $this->assertNull($byNote['arah-unknown']['direction']);
        $this->assertNull($byNote['arah-adjustment-unknown']['direction']);
        $this->assertSame(3, $props['summary']['qty_in']);
        $this->assertSame(2, $props['summary']['qty_out']);
        $this->assertSame(9, $props['summary']['qty_unknown']);
        $this->assertSame(1, $props['summary']['net']);

        $in = $this->props(route('part-stock-history.index', ['direction' => 'in']));
        $this->assertSame(['arah-masuk'], collect($in['movements']['data'])->pluck('notes')->all());
        $out = $this->props(route('part-stock-history.index', ['direction' => 'out']));
        $this->assertSame(['arah-keluar'], collect($out['movements']['data'])->pluck('notes')->all());

        $rows = $this->csvRows(route('part-stock-history.export'));
        $csvByNote = collect($rows)->keyBy(fn ($row) => $row[13] ?? '');
        $this->assertSame('Keluar', $csvByNote['arah-keluar'][5]);
        $this->assertSame('-2', $csvByNote['arah-keluar'][6]);
        $this->assertSame('Masuk', $csvByNote['arah-masuk'][5]);
        $this->assertSame('3', $csvByNote['arah-masuk'][6]);
        $this->assertSame('Tidak diketahui', $csvByNote['arah-unknown'][5]);
        $this->assertSame('4', $csvByNote['arah-unknown'][6]);
        $this->assertSame("'=Part Formula", $csvByNote['arah-keluar'][2]);
    }

    #[Test]
    public function stock_history_search_escapes_like_wildcards_and_validates_dates(): void
    {
        $part = Part::factory()->create(['name' => 'Part 100%_Asli', 'stock' => 10]);
        $other = Part::factory()->create(['name' => 'Part 100X Asli', 'stock' => 10]);
        $this->insertMovement($part->id, ['type' => 'in', 'notes' => 'target']);
        $this->insertMovement($other->id, ['type' => 'in', 'notes' => 'bukan-target']);

        $props = $this->props(route('part-stock-history.index', ['q' => '100%_']));
        $this->assertSame(['target'], collect($props['movements']['data'])->pluck('notes')->all());

        $this->actingAs($this->user)
            ->get(route('part-stock-history.index', ['date_from' => 'tomorrow']))
            ->assertSessionHasErrors(['date_from' => 'Tanggal awal harus berformat tahun-bulan-tanggal.']);
        $this->actingAs($this->user)
            ->get(route('part-stock-history.index', ['date_from' => '2026-12-17', 'date_to' => '2026-12-16']))
            ->assertSessionHasErrors(['date_to' => 'Tanggal akhir tidak boleh sebelum tanggal awal.']);
    }

    #[Test]
    public function all_report_dates_are_strict_indonesian_and_never_500(): void
    {
        $rangeRoutes = [
            'reports.overall.index', 'reports.service-revenue.index',
            'reports.mechanic-productivity.index', 'reports.mechanic-payroll.index',
            'reports.part-sales-profit.index',
        ];
        foreach ($rangeRoutes as $routeName) {
            $this->actingAs($this->user)->get(route($routeName, ['start_date' => 'tomorrow', 'end_date' => '2026-12-17']))
                ->assertSessionHasErrors(['start_date' => 'Tanggal mulai harus berformat tahun-bulan-tanggal.']);
            $this->actingAs($this->user)->get(route($routeName, ['start_date' => '2026-02-30', 'end_date' => '2026-12-17']))
                ->assertSessionHasErrors('start_date');
            $this->actingAs($this->user)->get(route($routeName, ['start_date' => '2026-12-17', 'end_date' => '2026-12-16']))
                ->assertSessionHasErrors(['end_date' => 'Tanggal akhir tidak boleh sebelum tanggal mulai.']);
        }

        $this->actingAs($this->user)->get(route('reports.daily-finance.index', ['date' => 'besok']))
            ->assertSessionHasErrors(['date' => 'Tanggal harus berformat tahun-bulan-tanggal.']);
        $this->actingAs($this->user)->get(route('reports.export', ['type' => 'overall', 'start_date' => '2026-13-01']))
            ->assertSessionHasErrors('start_date');
        $this->actingAs($this->user)->get(route('reports.part-sales-profit.export', ['end_date' => 'tomorrow']))
            ->assertSessionHasErrors('end_date');
        $this->actingAs($this->user)->get(route('reports.part-sales-profit.by-supplier', ['start_date' => '2026-12-17', 'end_date' => '2026-12-16']))
            ->assertSessionHasErrors('end_date');
    }

    #[Test]
    public function service_revenue_weekly_grouping_is_iso_and_export_matches_screen(): void
    {
        // 2025-12-29 (Senin) dan 2026-01-01 satu minggu ISO 2026-W01.
        $this->insertOrder('SO-AKHIR-TAHUN', 'completed', [
            'ready_to_pickup_at' => '2025-12-29 09:00:00', 'actual_finish_at' => '2025-12-29 10:00:00',
            'total' => 100000, 'labor_cost' => 70000, 'material_cost' => 30000, 'grand_total' => 100000, 'paid_amount' => 100000,
        ]);
        $this->insertOrder('SO-AWAL-TAHUN', 'completed', [
            'ready_to_pickup_at' => '2026-01-01 09:00:00', 'actual_finish_at' => '2026-01-01 10:00:00',
            'total' => 200000, 'labor_cost' => 120000, 'material_cost' => 80000, 'grand_total' => 200000, 'paid_amount' => 200000,
        ]);

        $params = ['start_date' => '2025-12-29', 'end_date' => '2026-01-04', 'period' => 'weekly'];
        $props = $this->props(route('reports.service-revenue.index', $params));
        $this->assertCount(1, $props['report_data']);
        $this->assertSame(2026, (int) $props['report_data'][0]['year']);
        $this->assertSame(1, (int) $props['report_data'][0]['week']);
        $this->assertSame('2025-12-29', $props['report_data'][0]['week_start']);
        $this->assertSame(300000, (int) $props['report_data'][0]['revenue']);

        $rows = $this->csvRows(route('reports.export', ['type' => 'revenue'] + $params));
        $this->assertCount(2, $rows);
        $this->assertStringContainsString('Minggu', $rows[0][0]);
        $this->assertSame('2025-12-29', $rows[1][0]);
        $this->assertSame('2026-01-04', $rows[1][1]);
        $this->assertSame('300000', $rows[1][3]);

        $monthly = $this->csvRows(route('reports.export', [
            'type' => 'revenue', 'start_date' => '2025-12-01', 'end_date' => '2026-01-31', 'period' => 'monthly',
        ]));
        $this->assertCount(3, $monthly);
        $this->assertSame('2025-12', $monthly[1][0]);
        $this->assertSame('2026-01', $monthly[2][0]);
    }

    #[Test]
    public function report_exports_reject_unknown_type_and_neutralize_formula_with_bom(): void
    {
        $this->actingAs($this->user)->get(route('reports.export', ['type' => 'tidak-ada']))
            ->assertSessionHasErrors(['type' => 'Jenis ekspor laporan tidak dikenal.']);

        DB::table('cash_transactions')->insert([
            'transaction_type' => 'income', 'amount' => 50000, 'description' => '=2+5',
            'source' => 'manual-entry', 'happened_at' => '2026-12-17 09:00:00',
            'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00',
        ]);
        $overall = $this->csvContent(route('reports.export', [
            'type' => 'overall', 'start_date' => '2026-12-17', 'end_date' => '2026-12-17',
        ]));
        $this->assertStringStartsWith("\xEF\xBB\xBF", $overall);
        $this->assertStringContainsString("'=2+5", $overall);

        $daily = $this->csvContent(route('reports.export', ['type' => 'daily_finance', 'date' => '2026-12-17']));
        $this->assertStringStartsWith("\xEF\xBB\xBF", $daily);
        $this->assertStringContainsString("'=2+5", $daily);

        $profit = $this->csvContent(route('reports.part-sales-profit.export'));
        $this->assertStringStartsWith("\xEF\xBB\xBF", $profit);
    }

    #[Test]
    public function report_cache_listener_is_gone_and_events_do_not_flush_cache(): void
    {
        Cache::put('paket5-penanda', 'tetap', 60);
        ServiceOrderCreated::dispatch(['id' => 999]);
        PartSaleCreated::dispatch(['id' => 999]);
        $this->assertSame('tetap', Cache::get('paket5-penanda'));
        $this->assertFileDoesNotExist(app_path('Listeners/FlushReportCaches.php'));
        $this->assertFileDoesNotExist(resource_path('js/Hooks/useRealtimeReportHistoryReload.js'));
        $this->assertFileDoesNotExist(resource_path('js/Hooks/useReportRealtimeEvents.js'));
        $this->assertFileDoesNotExist(resource_path('js/Hooks/useRealtimeEvents.js'));
    }

    #[Test]
    public function inventory_shows_fifo_cost_unknown_cost_inactive_and_export_matches_filter(): void
    {
        $supplierId = DB::table('suppliers')->insertGetId([
            'name' => '=Supplier Formula', 'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $part = Part::factory()->create([
            'name' => 'Kampas Inventaris', 'part_number' => 'INV-001', 'local_code' => 'LOK-1',
            'rack_location' => 'A1', 'supplier_id' => $supplierId, 'status' => 'active',
            'stock' => 10, 'minimal_stock' => 12, 'sell_price' => 50000,
        ]);
        $inactive = Part::factory()->create([
            'name' => 'Part Nonaktif', 'part_number' => 'INV-002', 'rack_location' => 'A2',
            'status' => 'inactive', 'stock' => 1, 'minimal_stock' => 5, 'sell_price' => 100000,
        ]);
        // Batch FIFO tercatat 6 unit @20rb, batch modal tak diketahui 2,
        // sisa fisik 2 tanpa batch: modal FIFO 120rb, tak diketahui 4.
        $this->insertBatch($part->id, 6, 20000, true, $supplierId);
        $this->insertBatch($part->id, 2, 0, false, $supplierId);
        $this->insertBatch($inactive->id, 1, 70000, true, $supplierId);

        $props = $this->props(route('reports.parts-inventory.index'));
        $this->assertSame(1, $props['summary']['total_parts']);
        $this->assertSame(500000, $props['summary']['total_stock_value']);
        $this->assertSame(120000, $props['summary']['total_fifo_cost_value']);
        $this->assertSame(4, $props['summary']['unknown_cost_qty']);
        $this->assertSame(200000, $props['summary']['unknown_cost_sell_value']);
        $this->assertSame(1, $props['summary']['unknown_cost_parts']);
        $this->assertSame(1, $props['summary']['low_stock_items']);
        $row = $props['parts']['data'][0];
        $this->assertSame('INV-001', $row['code']);
        $this->assertSame('A1', $row['rack_location']);
        $this->assertSame('=Supplier Formula', $row['supplier_name']);
        $this->assertSame('active', $row['part_status']);
        $this->assertSame(120000, $row['fifo_cost_value']);
        $this->assertSame(4, $row['unknown_cost_qty']);

        $inactiveProps = $this->props(route('reports.parts-inventory.index', ['part_status' => 'inactive']));
        $this->assertSame(1, $inactiveProps['summary']['total_parts']);
        $this->assertSame(1, $inactiveProps['summary']['low_stock_items']);
        $this->assertSame('inactive', $inactiveProps['parts']['data'][0]['part_status']);

        $allProps = $this->props(route('reports.parts-inventory.index', ['part_status' => 'all', 'status' => 'low']));
        $this->assertSame(2, $allProps['summary']['total_parts']);
        $this->assertSame(2, $allProps['summary']['low_stock_items']);

        $csv = $this->csvContent(route('reports.export', ['type' => 'parts_inventory']));
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('INV-001', $csv);
        $this->assertStringContainsString("'=Supplier Formula", $csv);
        $this->assertStringNotContainsString('INV-002', $csv);
        $inactiveCsv = $this->csvContent(route('reports.export', [
            'type' => 'parts_inventory', 'part_status' => 'inactive',
        ]));
        $this->assertStringContainsString('INV-002', $inactiveCsv);
        $this->assertStringNotContainsString('INV-001', $inactiveCsv);
    }

    #[Test]
    public function outstanding_is_oldest_first_with_age_buckets_contact_search_and_export(): void
    {
        // Umur dari siap diambil, bukan created_at: order dibuat lama
        // tetapi baru siap kemarin harus lebih muda dari yang siap 40 hari.
        $oldReady = $this->insertOrder('SO-TUA', 'ready_to_pickup', [
            'ready_to_pickup_at' => '2026-11-07 09:00:00', 'total' => 300000,
            'grand_total' => 300000, 'paid_amount' => 50000,
            'created_at' => '2026-12-16 08:00:00', 'updated_at' => '2026-12-16 08:00:00',
        ]);
        DB::table('appointments')->insert([
            'service_order_id' => $oldReady, 'customer_id' => $this->customerId,
            'deliverer_name' => 'Pengantar Dummy', 'deliverer_phone' => '089999999999',
            'scheduled_at' => '2026-11-07 08:00:00', 'status' => 'checked_in',
            'created_at' => '2026-11-07 08:00:00', 'updated_at' => '2026-11-07 08:00:00',
        ]);
        $this->insertOrder('SO-BARU-SIAP', 'ready_to_pickup', [
            'ready_to_pickup_at' => '2026-12-16 09:00:00', 'total' => 100000,
            'grand_total' => 100000, 'paid_amount' => 0,
            'created_at' => '2026-10-01 08:00:00', 'updated_at' => '2026-10-01 08:00:00',
        ]);
        $this->insertPartSale('PS-TENGAH', 'waiting_pickup', [
            'ready_notified_at' => '2026-11-27 09:00:00', 'subtotal' => 200000,
            'grand_total' => 200000, 'paid_amount' => 20000,
            'created_at' => '2026-12-16 08:00:00', 'updated_at' => '2026-12-16 08:00:00',
        ]);
        // Uang muka dan utang supplier untuk kartu jumlah transaksi.
        $this->insertOrder('SO-DP', 'pending', ['total' => 100000, 'grand_total' => 100000, 'paid_amount' => 40000]);
        $supplierId = DB::table('suppliers')->insertGetId([
            'name' => 'Supplier Utang', 'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        DB::table('part_purchases')->insert([
            'purchase_number' => 'PUR-UTANG', 'supplier_id' => $supplierId, 'purchase_date' => '2026-12-01',
            'status' => 'received', 'total_amount' => 90000, 'grand_total' => 90000,
            'paid_amount' => 10000, 'remaining_amount' => 80000,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        $props = $this->props(route('reports.outstanding-payments.index'));
        $this->assertSame(['SO-TUA', 'SO-BARU-SIAP'], collect($props['orders']['data'])->pluck('order_number')->all());
        $old = $props['orders']['data'][0];
        $this->assertSame(40, $old['days_outstanding']);
        $this->assertSame('over_30', $old['age_group']);
        $this->assertSame('Pengantar Dummy', $old['contact_name']);
        $this->assertSame('089999999999', $old['contact_phone']);
        $this->assertSame('081234567890', $old['customer_phone']);
        $this->assertSame(300000, $old['grand_total']);
        $this->assertSame(50000, $old['paid_amount']);
        $this->assertSame(250000, $old['remaining_amount']);
        $this->assertSame(20, $props['partSales']['data'][0]['days_outstanding']);
        $this->assertSame('8_30', $props['partSales']['data'][0]['age_group']);
        $buckets = collect($props['summary']['age_groups'])->keyBy('value');
        $this->assertSame(1, $buckets['0_7']['count']);
        $this->assertSame(100000, $buckets['0_7']['total']);
        $this->assertSame(1, $buckets['8_30']['count']);
        $this->assertSame(180000, $buckets['8_30']['total']);
        $this->assertSame(1, $buckets['over_30']['count']);
        $this->assertSame(250000, $buckets['over_30']['total']);
        // Uang muka: DP order menunggu + DP siap diambil + DP penjualan menunggu diambil.
        $this->assertSame(3, $props['summary']['uang_muka']['count']);
        $this->assertSame(110000, $props['summary']['uang_muka']['total']);
        $this->assertSame(1, $props['summary']['utang_supplier']['count']);

        $search = $this->props(route('reports.outstanding-payments.index', ['q' => 'AG1234']));
        $this->assertCount(2, $search['orders']['data']);
        $search = $this->props(route('reports.outstanding-payments.index', ['q' => 'PS-TENGAH']));
        $this->assertCount(0, $search['orders']['data']);
        $this->assertCount(1, $search['partSales']['data']);
        $this->assertSame(180000, $search['summary']['total_outstanding']);

        $aged = $this->props(route('reports.outstanding-payments.index', ['age_group' => 'over_30']));
        $this->assertSame(['SO-TUA'], collect($aged['orders']['data'])->pluck('order_number')->all());
        $this->assertCount(0, $aged['partSales']['data']);

        $csv = $this->csvContent(route('reports.export', ['type' => 'outstanding_payments', 'age_group' => 'over_30']));
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('SO-TUA', $csv);
        $this->assertStringContainsString('089999999999', $csv);
        $this->assertStringContainsString("'=Pelanggan Formula", $csv);
        $this->assertStringNotContainsString('PS-TENGAH', $csv);

        $outsider = User::factory()->create();
        $this->actingAs($outsider)->getJson(route('reports.export', ['type' => 'outstanding_payments']))
            ->assertForbidden();
        $this->actingAs($outsider)->getJson(route('reports.export', ['type' => 'parts_inventory']))
            ->assertForbidden();
    }

    #[Test]
    public function daily_summary_reconciles_and_menu_labels_are_consistent(): void
    {
        DB::table('cash_transactions')->insert([
            ['transaction_type' => 'income', 'amount' => 50000, 'description' => 'Kas masuk dummy',
                'source' => 'manual-entry', 'happened_at' => '2026-12-17 09:00:00',
                'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00'],
            ['transaction_type' => 'expense', 'amount' => 20000, 'description' => 'Kas keluar dummy',
                'source' => 'manual-entry', 'happened_at' => '2026-12-17 10:00:00',
                'created_at' => '2026-12-17 10:00:00', 'updated_at' => '2026-12-17 10:00:00'],
        ]);
        foreach (['reports.overall.index', 'reports.daily-finance.index'] as $route) {
            $props = $this->props(route($route, $route === 'reports.daily-finance.index'
                ? ['date' => '2026-12-17']
                : ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']));
            $summary = $props['summary'];
            foreach (['penerimaan_total', 'pembayaran_supplier', 'pembayaran_lain',
                'kas_manual_masuk', 'kas_manual_keluar', 'pembulatan_manual',
                'tertunggak', 'uang_muka', 'utang_supplier', 'saldo_laci_fisik'] as $key) {
                $this->assertArrayHasKey($key, $summary, "{$route} {$key}");
            }
            $net = $summary['penerimaan_total'] - $summary['pembayaran_supplier']
                - $summary['pembayaran_lain'] + $summary['kas_manual_masuk']
                - $summary['kas_manual_keluar'];
            $this->assertSame($summary['money_in'] - $summary['money_out'], $net, $route);
            $this->assertSame(30000, $net, $route);
        }

        $menu = file_get_contents(resource_path('js/Utils/Menu.jsx'));
        $this->assertStringNotContainsString('Laporan Lanjutan', $menu);
        foreach (['Laporan Keseluruhan', 'Monitoring Keuangan Harian', 'Laporan Pendapatan Servis',
            'Laporan Produktivitas Mekanik', 'Laporan Gaji Mekanik', 'Laba Sparepart',
            'Laporan Inventaris Sparepart', 'Laporan Tertunggak'] as $title) {
            $this->assertStringContainsString('title: "' . $title . '"', $menu);
        }
        $overall = file_get_contents(resource_path('js/Pages/Dashboard/Reports/Overall.jsx'));
        $this->assertStringNotContainsString('localStorage', $overall);
        $this->assertStringNotContainsString('summary.laba', $overall);
        foreach (glob(resource_path('js/Pages/Dashboard/Reports/*.jsx')) as $file) {
            $this->assertStringNotContainsString('Rp{" "}', file_get_contents($file), basename($file));
        }
    }

    private function insertBatch(int $partId, int $qty, int $unitPrice, bool $costKnown, ?int $supplierId = null): int
    {
        return DB::table('part_purchase_details')->insertGetId([
            'part_purchase_id' => null, 'part_id' => $partId, 'quantity' => $qty,
            'received_quantity' => $qty, 'unit_price' => $unitPrice,
            'subtotal' => $qty * $unitPrice, 'final_amount' => $qty * $unitPrice,
            'selling_price' => 50000, 'batch_source' => 'manual', 'cost_known' => $costKnown,
            'supplier_id' => $supplierId, 'received_at' => '2026-12-01 08:00:00',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    private function insertOrder(string $number, string $status, array $overrides = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number, 'customer_id' => $this->customerId, 'vehicle_id' => $this->vehicleId,
            'status' => $status, 'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ], $overrides));
    }

    private function insertPartSale(string $number, string $status, array $overrides = []): int
    {
        return DB::table('part_sales')->insertGetId(array_merge([
            'sale_number' => $number, 'customer_id' => $this->customerId, 'sale_date' => '2026-12-01',
            'status' => $status, 'subtotal' => 0, 'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ], $overrides));
    }

    private function insertMovement(int $partId, array $overrides = []): int
    {
        return DB::table('part_stock_movements')->insertGetId(array_merge([
            'part_id' => $partId, 'type' => 'in', 'qty' => 1,
            'before_stock' => 0, 'after_stock' => 1, 'source' => null,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ], $overrides));
    }

    private function props(string $url): array
    {
        $response = $this->actingAs($this->user)->get($url)->assertOk();

        return $response->viewData('page')['props'];
    }

    private function csvContent(string $url): string
    {
        $response = $this->actingAs($this->user)->get($url)->assertOk();

        return $response->streamedContent();
    }

    private function csvRows(string $url): array
    {
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $this->csvContent($url));
        $lines = array_values(array_filter(explode("\n", trim($content))));

        return array_map(fn ($line) => str_getcsv($line), $lines);
    }
}
