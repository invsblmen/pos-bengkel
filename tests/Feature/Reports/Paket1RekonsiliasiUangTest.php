<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 1 rekonsiliasi uang audit laporan 2026-12-17: grand_total 0 sah,
 * pendapatan/gaji saat siap diambil, tertunggak part tampil, laba layar =
 * supplier = ekspor termasuk part order servis, saldo buku bersaldo awal.
 */
class Paket1RekonsiliasiUangTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $customerId;

    private int $vehicleId;

    private int $mechanicId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 17, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['dashboard-access', 'reports-access', 'service-orders-update'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'service-orders-update']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG 1234 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy', 'status' => 'active', 'hourly_rate' => 50000,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    #[Test]
    public function grand_total_zero_is_valid_and_not_replaced_by_total(): void
    {
        // Diskon 100% sah: grand_total 0, total lama tetap penuh.
        $this->insertOrder('SO-GRATIS', 'ready_to_pickup', [
            'ready_to_pickup_at' => '2026-12-17 09:00:00', 'total' => 500000, 'grand_total' => 0, 'paid_amount' => 0,
        ]);
        $this->insertPartSale('PS-GRATIS', 'completed', [
            'delivered_at' => '2026-12-17 09:00:00', 'subtotal' => 300000, 'grand_total' => 0, 'paid_amount' => 0,
        ]);
        $supplier = Supplier::factory()->create();
        DB::table('part_purchases')->insert([
            'purchase_number' => 'PUR-GRATIS', 'supplier_id' => $supplier->id, 'purchase_date' => '2026-12-17',
            'status' => 'received', 'total_amount' => 400000, 'grand_total' => 0,
            'paid_amount' => 0, 'remaining_amount' => 0,
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->get(route('reports.overall.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.pendapatan', 0)
                ->where('summary.tertunggak.total', 0)
                ->where('summary.utang_supplier.total', 0));
    }

    #[Test]
    public function service_revenue_and_payroll_recognized_at_ready_to_pickup(): void
    {
        $serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-1', 'title' => 'Servis Dummy', 'est_time_minutes' => 999,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        // Siap diambil hari ini, belum diambil: pendapatan + gaji hari ini,
        // DP masuk uang muka, sisa masuk tertunggak.
        $readyId = $this->insertOrder('SO-SIAP', 'ready_to_pickup', [
            'mechanic_id' => $this->mechanicId,
            'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'total' => 200000, 'labor_cost' => 200000, 'grand_total' => 200000, 'paid_amount' => 50000,
            'standard_minutes_snapshot' => 120, 'mechanic_rate_snapshot' => 50000,
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $readyId, 'service_id' => $serviceId, 'qty' => 1,
            'price' => 200000, 'final_amount' => 200000, 'incentive_amount' => 10000,
            'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00',
        ]);
        // Data lama completed tanpa ready_to_pickup_at: cadangan actual_finish_at.
        $this->insertOrder('SO-LAMA', 'completed', [
            'actual_finish_at' => '2026-12-16 15:00:00', 'total' => 80000, 'grand_total' => 80000, 'paid_amount' => 80000,
        ]);
        // Part diserahkan hari ini walau sale_date kemarin; DP part siap diambil.
        $this->insertPartSale('PS-SERAH', 'completed', [
            'sale_date' => '2026-12-16', 'delivered_at' => '2026-12-17 09:30:00',
            'subtotal' => 150000, 'grand_total' => 150000, 'paid_amount' => 150000,
        ]);
        $this->insertPartSale('PS-SIAP', 'ready_to_notify', [
            'subtotal' => 100000, 'grand_total' => 100000, 'paid_amount' => 30000,
        ]);

        $this->actingAs($this->user)->get(route('dashboard'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workshop.todayServiceRevenue', 200000)
                ->where('workshop.todayPartRevenue', 150000)
                ->where('workshop.todayRevenue', 350000)
                ->where('revenueTrend.13.service_total', 200000)
                ->where('revenueTrend.13.part_total', 150000)
                ->where('workshop.uangMuka.total', 80000)
                ->where('workshop.tertunggak.service', 150000)
                ->where('workshop.tertunggak.part', 70000));

        $this->actingAs($this->user)
            ->get(route('reports.service-revenue.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_revenue', 200000)
                ->where('summary.total_orders', 1));

        $this->actingAs($this->user)
            ->get(route('reports.mechanic-payroll.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.0.name', 'Mekanik Dummy')
                ->where('mechanics.0.total_orders', 1)
                ->where('mechanics.0.base_salary', 100000)
                ->where('mechanics.0.take_home_pay', 110000));

        $this->actingAs($this->user)
            ->get(route('reports.mechanic-productivity.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.0.total_orders', 1)
                ->where('mechanics.0.total_revenue', 200000)
                ->where('summary.total_revenue', 200000));

        $this->actingAs($this->user)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('summary.pendapatan', 350000));
    }

    #[Test]
    public function outstanding_part_sales_are_paginated_and_counted_separately(): void
    {
        for ($i = 1; $i <= 25; $i++) {
            $this->insertPartSale('PS-UTANG-' . $i, 'waiting_pickup', [
                'subtotal' => 10000, 'grand_total' => 10000, 'paid_amount' => 0,
            ]);
        }
        $this->insertOrder('SO-UTANG', 'completed', [
            'actual_finish_at' => '2026-12-17 08:00:00', 'total' => 70000, 'grand_total' => 70000, 'paid_amount' => 0,
        ]);

        $this->actingAs($this->user)->get(route('reports.outstanding-payments.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.tertunggak.service_count', 1)
                ->where('summary.tertunggak.part_count', 25)
                ->where('summary.total_outstanding', 320000)
                ->where('partSales.total', 25)
                ->has('partSales.data', 20));

        $this->actingAs($this->user)->get(route('reports.outstanding-payments.index', ['part_page' => 2]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('partSales.data', 5));
    }

    #[Test]
    public function profit_screen_supplier_and_export_reconcile_with_returns_warranty_manual_and_unknown_cost(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Supplier A']);
        $part = Part::factory()->create(['name' => 'Part Retur', 'part_number' => 'PR-1']);
        $batchId = $this->insertBatch($part->id, 10, 60, $supplier->id);
        // Jual 10 @100 modal 60, retur 2: header dihitung ulang neto
        // 800, pendapatan 800 modal 480.
        $saleId = $this->insertPartSale('PS-RETUR', 'completed', [
            'delivered_at' => '2026-12-17 09:00:00', 'subtotal' => 800, 'grand_total' => 800, 'paid_amount' => 800,
        ]);
        $detailId = DB::table('part_sale_details')->insertGetId([
            'part_sale_id' => $saleId, 'part_id' => $part->id, 'quantity' => 10, 'returned_quantity' => 2,
            'cost_price' => 60, 'cost_known' => 1, 'selling_price' => 100, 'final_amount' => 1000,
            'source_purchase_detail_id' => $batchId,
            'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00',
        ]);
        $this->insertMovement($part->id, $batchId, $detailId, null, 'out', 10, 'sale');
        $this->insertMovement($part->id, $batchId, $detailId, null, 'in', 2, 'sale_return');
        // Pengganti garansi bukan penjualan.
        $this->insertMovement($part->id, $batchId, $detailId, null, 'out', 1, 'warranty');

        // Batch manual/opname tanpa supplier: jual 2 @100 modal 50.
        $manualPart = Part::factory()->create(['name' => 'Part Manual', 'part_number' => 'PM-1']);
        $manualBatchId = $this->insertBatch($manualPart->id, 5, 50, null, true);
        $manualSaleId = $this->insertPartSale('PS-MANUAL', 'completed', [
            'delivered_at' => '2026-12-17 09:10:00', 'subtotal' => 200, 'grand_total' => 200, 'paid_amount' => 200,
        ]);
        $manualDetailId = DB::table('part_sale_details')->insertGetId([
            'part_sale_id' => $manualSaleId, 'part_id' => $manualPart->id, 'quantity' => 2,
            'cost_price' => 50, 'cost_known' => 1, 'selling_price' => 100, 'final_amount' => 200,
            'source_purchase_detail_id' => $manualBatchId,
            'created_at' => '2026-12-17 09:10:00', 'updated_at' => '2026-12-17 09:10:00',
        ]);
        $this->insertMovement($manualPart->id, $manualBatchId, $manualDetailId, null, 'out', 2, 'sale');

        // Modal tidak diketahui: dikecualikan di semua tempat.
        $unknownPart = Part::factory()->create(['name' => 'Part Misteri', 'part_number' => 'PX-1']);
        $unknownSaleId = $this->insertPartSale('PS-MISTERI', 'completed', [
            'delivered_at' => '2026-12-17 09:20:00', 'subtotal' => 500, 'grand_total' => 500, 'paid_amount' => 500,
        ]);
        DB::table('part_sale_details')->insert([
            'part_sale_id' => $unknownSaleId, 'part_id' => $unknownPart->id, 'quantity' => 1,
            'cost_price' => 10, 'cost_known' => 0, 'selling_price' => 500, 'final_amount' => 500,
            'created_at' => '2026-12-17 09:20:00', 'updated_at' => '2026-12-17 09:20:00',
        ]);

        $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_revenue', 1000)
                ->where('summary.total_cost', 580)
                ->where('summary.total_profit', 420)
                ->where('summary.items_sold', 11)
                ->where('summary.items_cost_known', 10)
                ->where('summary.modal_belum_tercatat_detail_count', 1)
                ->where('topParts.0.total_quantity', 8));

        $supplierRows = $this->actingAs($this->user)
            ->getJson(route('reports.part-sales-profit.by-supplier', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()->json('supplier_performance');
        $this->assertSame(1000, collect($supplierRows)->sum('total_revenue'));
        $this->assertSame(580, collect($supplierRows)->sum('total_cost'));
        $this->assertSame(420, collect($supplierRows)->sum('total_profit'));
        $tanpa = collect($supplierRows)->firstWhere('supplier_name', 'Tanpa supplier');
        $this->assertNotNull($tanpa);
        $this->assertSame(200, $tanpa['total_revenue']);
        $this->assertSame(100, $tanpa['total_cost']);

        // Saringan nomor penjualan dihormati panel supplier.
        $filtered = $this->actingAs($this->user)
            ->getJson(route('reports.part-sales-profit.by-supplier', ['invoice' => 'PS-RETUR']))
            ->assertOk()->json('supplier_performance');
        $this->assertCount(1, $filtered);
        $this->assertSame(800, $filtered[0]['total_revenue']);

        $rows = $this->csvRows($this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()->streamedContent());
        $header = $rows[0];
        $totals = collect($rows)->first(fn ($row) => ($row[0] ?? '') === 'Totals');
        $dataRows = collect($rows)->slice(1)->reject(fn ($row) => ($row[0] ?? '') === 'Totals');
        $qtyIdx = array_search('Quantity', $header, true);
        $costIdx = array_search('Total Cost', $header, true);
        $revIdx = array_search('Total Revenue', $header, true);
        $profitIdx = array_search('Profit', $header, true);
        foreach ([$qtyIdx, $costIdx, $revIdx, $profitIdx] as $idx) {
            $this->assertEqualsWithDelta(
                $dataRows->sum(fn ($row) => (float) ($row[$idx] === '' ? 0 : $row[$idx])),
                (float) $totals[$idx],
                0.001,
                "Kolom {$header[$idx]} tidak sama dengan Totals"
            );
        }
        $returRow = $dataRows->first(fn ($row) => in_array('PS-RETUR', $row, true));
        $this->assertSame('8', $returRow[$qtyIdx]);
        $this->assertSame('800', $returRow[$revIdx]);
    }

    #[Test]
    public function profit_includes_service_order_parts_split_by_source_with_header_allocation(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Supplier Servis']);
        $part = Part::factory()->create(['name' => 'Part Servis', 'part_number' => 'PSV-1']);
        $batchId = $this->insertBatch($part->id, 10, 30000, $supplier->id);
        $serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-2', 'title' => 'Jasa Dummy', 'est_time_minutes' => 60,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        // Jasa 200rb + part 100rb, diskon header 20%: grand 240rb.
        // Porsi part = 80rb, modal 60rb, laba 20rb. Siap kemarin, diambil hari ini.
        $orderId = $this->insertOrder('SO-PART', 'completed', [
            'mechanic_id' => $this->mechanicId,
            'ready_to_pickup_at' => '2026-12-16 10:00:00', 'actual_finish_at' => '2026-12-17 09:00:00',
            'total' => 300000, 'labor_cost' => 200000, 'material_cost' => 100000,
            'grand_total' => 240000, 'paid_amount' => 240000,
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $orderId, 'service_id' => $serviceId, 'qty' => 1,
            'price' => 200000, 'final_amount' => 200000,
            'created_at' => '2026-12-16 09:00:00', 'updated_at' => '2026-12-16 09:00:00',
        ]);
        $detailId = DB::table('service_order_details')->insertGetId([
            'service_order_id' => $orderId, 'part_id' => $part->id, 'qty' => 2,
            'price' => 50000, 'selling_price' => 50000, 'final_amount' => 100000,
            'cost_price' => 30000, 'source_purchase_detail_id' => $batchId,
            'created_at' => '2026-12-16 09:00:00', 'updated_at' => '2026-12-16 09:00:00',
        ]);
        $this->insertMovement($part->id, $batchId, null, $detailId, 'out', 2, 'service_order');

        // Penjualan langsung hari ini untuk pembanding sumber.
        $directSaleId = $this->insertPartSale('PS-LANGSUNG', 'completed', [
            'delivered_at' => '2026-12-17 09:00:00', 'subtotal' => 50000, 'grand_total' => 50000, 'paid_amount' => 50000,
        ]);
        DB::table('part_sale_details')->insert([
            'part_sale_id' => $directSaleId, 'part_id' => $part->id, 'quantity' => 1,
            'cost_price' => 30000, 'cost_known' => 1, 'selling_price' => 50000, 'final_amount' => 50000,
            'source_purchase_detail_id' => $batchId,
            'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00',
        ]);

        // Periode kemarin hanya order servis; hari ini hanya penjualan langsung.
        $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index', ['start_date' => '2026-12-16', 'end_date' => '2026-12-16']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_revenue', 80000)
                ->where('summary.total_cost', 60000)
                ->where('summary.total_profit', 20000)
                ->where('summary.by_source.service_order.total_profit', 20000)
                ->where('summary.by_source.part_sale.total_profit', 0)
                ->where('transactions.data.0.source', 'service_order')
                ->where('transactions.data.0.reference', 'SO-PART')
                ->where('transactions.data.0.total_profit', 20000));

        $this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.index', ['start_date' => '2026-12-17', 'end_date' => '2026-12-17']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_profit', 20000)
                ->where('summary.by_source.part_sale.total_profit', 20000)
                ->where('summary.by_source.service_order.total_profit', 0));

        $rows = $this->csvRows($this->actingAs($this->user)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2026-12-16', 'end_date' => '2026-12-16']))
            ->assertOk()->streamedContent());
        $this->assertTrue(collect($rows)->contains(fn ($row) => in_array('SO-PART', $row, true)));

        $supplierRows = $this->actingAs($this->user)
            ->getJson(route('reports.part-sales-profit.by-supplier', ['invoice' => 'SO-PART']))
            ->assertOk()->json('supplier_performance');
        $this->assertSame(80000, collect($supplierRows)->sum('total_revenue'));
        $this->assertSame(20000, collect($supplierRows)->sum('total_profit'));
    }

    #[Test]
    public function overall_book_balance_has_opening_balance_and_ignores_filters(): void
    {
        $orderId = $this->insertOrder('SO-BUKU', 'completed', ['grand_total' => 100000, 'paid_amount' => 100000]);
        $saleId = $this->insertPartSale('PS-BUKU', 'completed', ['grand_total' => 50000, 'paid_amount' => 50000]);
        $supplier = Supplier::factory()->create();
        $purchaseId = DB::table('part_purchases')->insertGetId([
            'purchase_number' => 'PUR-BUKU', 'supplier_id' => $supplier->id, 'purchase_date' => '2026-12-10',
            'status' => 'received', 'total_amount' => 20000, 'grand_total' => 20000, 'paid_amount' => 20000,
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-10 08:00:00',
        ]);
        // Saldo awal sebelum periode 100rb.
        $this->insertPayment('App\\Models\\ServiceOrder', $orderId, 'in', 100000, '2026-12-01 09:00:00');
        $this->insertPayment('App\\Models\\PartSale', $saleId, 'in', 50000, '2026-12-10 09:00:00');
        $this->insertPayment('App\\Models\\PartPurchase', $purchaseId, 'out', 20000, '2026-12-11 09:00:00');

        // Filter sumber part saja: saldo baris tetap saldo buku utuh 150rb.
        $this->actingAs($this->user)
            ->get(route('reports.overall.index', [
                'start_date' => '2026-12-10', 'end_date' => '2026-12-11', 'source' => 'part_sale',
            ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.saldo_buku_awal', 100000)
                ->where('transactions.data.0.running_balance', 150000));

        $rows = $this->csvRows($this->actingAs($this->user)
            ->get(route('reports.export', [
                'type' => 'overall', 'start_date' => '2026-12-10', 'end_date' => '2026-12-11', 'source' => 'part_sale',
            ]))->assertOk()->streamedContent());
        $this->assertSame('150000', $rows[1][8]);
    }

    #[Test]
    public function payroll_snapshot_locks_at_ready_reopens_and_direct_completed(): void
    {
        $serviceId = DB::table('services')->insertGetId([
            'code' => 'SVC-3', 'title' => 'Jasa Snapshot', 'est_time_minutes' => 60,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $orderId = $this->insertOrder('SO-SNAP', 'in_progress', [
            'mechanic_id' => $this->mechanicId, 'odometer_km' => 10000, 'grand_total' => 100000,
        ]);
        DB::table('service_order_details')->insert([
            'service_order_id' => $orderId, 'service_id' => $serviceId, 'qty' => 1,
            'price' => 100000, 'final_amount' => 100000,
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ]);

        $transition = fn (string $status) => $this->actingAs($this->user)
            ->postJson(route('service-orders.update-status', $orderId), ['status' => $status])->assertOk();

        $transition('ready_to_pickup');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertSame(60, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);

        // Master berubah sesudah siap: selesai tidak mengunci ulang.
        DB::table('mechanics')->where('id', $this->mechanicId)->update(['hourly_rate' => 90000]);
        DB::table('services')->where('id', $serviceId)->update(['est_time_minutes' => 30]);
        $transition('completed');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertSame(60, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);

        // Dibuka ulang: snapshot kosong, siap lagi mengunci nilai baru.
        $transition('in_progress');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertNull($order->standard_minutes_snapshot);
        $this->assertNull($order->mechanic_rate_snapshot);
        $transition('ready_to_pickup');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertSame(30, (int) $order->standard_minutes_snapshot);
        $this->assertSame(90000, (int) $order->mechanic_rate_snapshot);

        // Siap kembali dikerjakan juga mengosongkan; langsung selesai tetap terkunci.
        $transition('in_progress');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertNull($order->standard_minutes_snapshot);
        $transition('completed');
        $order = DB::table('service_orders')->where('id', $orderId)->first();
        $this->assertSame(30, (int) $order->standard_minutes_snapshot);
        $this->assertSame(90000, (int) $order->mechanic_rate_snapshot);
    }

    private function insertOrder(string $number, string $status, array $overrides = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number, 'customer_id' => $this->customerId, 'vehicle_id' => $this->vehicleId,
            'status' => $status, 'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ], $overrides));
    }

    private function insertPartSale(string $number, string $status, array $overrides = []): int
    {
        return DB::table('part_sales')->insertGetId(array_merge([
            'sale_number' => $number, 'customer_id' => $this->customerId, 'sale_date' => '2026-12-17',
            'status' => $status, 'subtotal' => 0, 'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ], $overrides));
    }

    private function insertBatch(int $partId, int $qty, int $unitCost, ?int $supplierId, bool $manual = false): int
    {
        $purchaseId = null;
        if (! $manual) {
            $purchaseId = DB::table('part_purchases')->insertGetId([
                'purchase_number' => 'PUR-BATCH-' . uniqid(), 'supplier_id' => $supplierId,
                'purchase_date' => '2026-12-01', 'status' => 'received',
                'total_amount' => $qty * $unitCost, 'grand_total' => $qty * $unitCost, 'paid_amount' => $qty * $unitCost,
                'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
            ]);
        }

        return DB::table('part_purchase_details')->insertGetId([
            'part_purchase_id' => $purchaseId, 'part_id' => $partId, 'quantity' => $qty,
            'received_quantity' => $qty, 'unit_price' => $unitCost, 'subtotal' => $qty * $unitCost,
            'final_amount' => $qty * $unitCost, 'cost_known' => 1, 'supplier_id' => $manual ? $supplierId : null,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    private function insertMovement(int $partId, ?int $batchId, ?int $saleDetailId, ?int $orderDetailId, string $type, int $qty, string $source): void
    {
        DB::table('part_stock_movements')->insert([
            'part_id' => $partId, 'part_purchase_detail_id' => $batchId,
            'part_sale_detail_id' => $saleDetailId, 'service_order_detail_id' => $orderDetailId,
            'type' => $type, 'qty' => $qty, 'source' => $source, 'cost_known' => 1,
            'created_at' => '2026-12-17 09:00:00', 'updated_at' => '2026-12-17 09:00:00',
        ]);
    }

    private function insertPayment(string $type, int $id, string $direction, int $amount, string $paidAt): void
    {
        DB::table('payment_records')->insert([
            'payable_type' => $type, 'payable_id' => $id, 'direction' => $direction, 'method' => 'cash',
            'applied_amount' => $amount, 'cash_received' => $amount, 'change_amount' => 0,
            'non_cash_amount' => 0, 'manual_rounding_amount' => 0, 'created_by' => $this->user->id,
            'paid_at' => $paidAt, 'created_at' => $paidAt, 'updated_at' => $paidAt,
        ]);
    }

    private function csvRows(string $csv): array
    {
        return array_map('str_getcsv', array_filter(explode("\n", trim($csv))));
    }
}
