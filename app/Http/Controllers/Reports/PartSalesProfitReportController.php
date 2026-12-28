<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\PartPurchaseDetail;
use App\Support\CsvExport;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

/**
 * Laba sparepart dari semua part: penjualan langsung completed (barang
 * diserahkan, tanggal delivered_at) dan part Order Service siap
 * diambil/selesai (tanggal siap diambil), dipisah per sumber.
 * Diskon/voucher/pajak header dialokasikan proporsional dari grand_total
 * ke detail (pada order servis termasuk porsi jasa di penyebut), modal
 * adalah cost_price FIFO detail neto retur. Detail modal belum tercatat
 * (cost_price 0 atau cost_known false) dikecualikan dari laba beserta
 * porsi pendapatannya, konsisten di layar, per supplier, dan ekspor:
 * ketiganya dihitung dari baris ternormalisasi yang sama.
 *
 * Baris ternormalisasi adalah query union SQL; agregat, paginasi, dan
 * top part dihitung database, ekspor/supplier mengalir per chunk, agar
 * riwayat ratusan ribu detail tidak dimuat ke memori PHP.
 */
class PartSalesProfitReportController extends Controller
{
    use FinancialReportDefinitions;

    private const SOURCE_LABELS = [
        'part_sale' => 'Penjualan Langsung',
        'service_order' => 'Order Servis',
    ];

    public function index(Request $request)
    {
        $filters = $this->filters($request);
        [$startDate, $endExclusive] = $this->filterPeriod($filters);
        // Summary, top part, dan total transaksi masing-masing satu
        // lintasan union penuh atas periode; cache ketiganya 60 detik
        // berkunci filter (laporan hanya untuk peran manajerial),
        // pola cache agregat dashboard. Baris transaksi halaman tetap
        // live dari header terindeks, ekspor/supplier tidak di-cache.
        // Isi cache array polos, bukan Collection (regresi PR #129).
        $aggregates = Cache::remember(
            'reports:part-sales-profit:' . md5(json_encode($filters)),
            60,
            function () use ($filters, $startDate, $endExclusive) {
                [$salesHeaders, $orderHeaders] = $this->transactionHeadersQueries($filters, $startDate, $endExclusive);

                return [
                    'summary' => $this->summary($filters, $startDate, $endExclusive),
                    'topParts' => $this->topParts($this->profitLinesQuery($filters, $startDate, $endExclusive, lean: true, withPartName: true))->all(),
                    'transactions_total' => (int) (clone $salesHeaders)->count() + (int) (clone $orderHeaders)->count(),
                ];
            }
        );

        return Inertia::render('Dashboard/Reports/PartSalesProfit', [
            'transactions' => $this->transactionsPage($request, $filters, $startDate, $endExclusive, $aggregates['transactions_total']),
            'summary' => $aggregates['summary'],
            'topParts' => $aggregates['topParts'],
            'filters' => $filters,
            'period' => $this->periodLabel($filters),
        ]);
    }

    public function export(Request $request)
    {
        $filters = $this->filters($request);
        [$startDate, $endExclusive] = $this->filterPeriod($filters);
        $query = $this->profitLinesQuery($filters, $startDate, $endExclusive)
            ->orderByDesc('event_at')->orderByDesc('transaction_id')->orderBy('detail_id');

        $filename = 'part-sales-profit-' . now('Asia/Jakarta')->format('Y-m-d_His') . '.csv';
        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () use ($query) {
            $file = fopen('php://output', 'w');
            CsvExport::bom($file);

            CsvExport::row($file, [
                'Date', 'Source', 'Invoice Number', 'Part Name', 'Part Number', 'Quantity',
                'Cost Price', 'Selling Price', 'Total Cost', 'Total Revenue',
                'Profit', 'Margin %', 'Modal Tercatat',
            ]);

            $totalQuantity = 0;
            $totalCost = 0;
            $totalRevenue = 0;
            $totalProfit = 0;

            foreach ($query->cursor() as $row) {
                $line = $this->lineRow($row);
                $totalQuantity += $line['quantity'];
                if ($line['cost_known']) {
                    $totalCost += $line['cost'];
                    $totalRevenue += $line['revenue'];
                    $totalProfit += $line['profit'];
                }

                CsvExport::row($file, [
                    Carbon::parse($line['event_at'])->format('Y-m-d H:i:s'),
                    self::SOURCE_LABELS[$line['source']],
                    $line['reference'],
                    $line['part_name'],
                    $line['part_number'],
                    $this->csvNumber($line['quantity']),
                    $line['cost_known'] ? $this->csvNumber($line['cost_price']) : '',
                    $this->csvNumber($line['selling_price']),
                    $line['cost_known'] ? $this->csvNumber($line['cost']) : '',
                    $line['cost_known'] ? $this->csvNumber($line['revenue']) : '',
                    $line['cost_known'] ? $this->csvNumber($line['profit']) : '',
                    $line['cost_known'] && $line['revenue'] > 0
                        ? round(($line['profit'] / $line['revenue']) * 100, 2) : '',
                    $line['cost_known'] ? 'Ya' : 'Tidak, dikecualikan dari laba',
                ]);
            }

            // Totals adalah jumlah kolom baris yang tampil; baris modal
            // belum tercatat kosong pada kolom uangnya.
            CsvExport::row($file, [
                'Totals', '', '', '', '',
                $this->csvNumber($totalQuantity), '', '',
                $this->csvNumber($totalCost),
                $this->csvNumber($totalRevenue),
                $this->csvNumber($totalProfit),
                '', '',
            ]);

            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }

    public function bySupplier(Request $request)
    {
        $filters = $this->filters($request);
        [$startDate, $endExclusive] = $this->filterPeriod($filters);

        $bySupplier = [];
        $query = DB::query()->fromSub(
            $this->profitLinesQuery($filters, $startDate, $endExclusive, lean: true), 'lines'
        )->where('cost_known', 1);

        // cursor() satu lintasan; lazy()/chunk() mengulang query union
        // penuh per 1000 baris dengan offset membesar (kuadratik pada
        // riwayat ratusan ribu detail).
        foreach ($query->cursor() as $chunkRow) {
            // Kumpulkan chunk manual agar
            // alokasi batch tetap per 1000 detail, bukan per baris.
            $buffer[] = $this->lineRow($chunkRow);
            if (count($buffer) < 1000) {
                continue;
            }
            $this->accumulateSupplier($bySupplier, collect($buffer));
            $buffer = [];
        }
        if (! empty($buffer)) {
            $this->accumulateSupplier($bySupplier, collect($buffer));
        }

        $profitBySupplier = collect($bySupplier)
            ->map(fn ($row) => (object) [
                'supplier_id' => $row['supplier_id'],
                'supplier_name' => $row['supplier_name'],
                'total_revenue' => $row['total_revenue'],
                'total_cost' => $row['total_cost'],
                'total_profit' => $row['total_revenue'] - $row['total_cost'],
                'sales_count' => count($row['transaction_keys']),
                'items_sold' => $row['items_sold'],
                'profit_margin' => $row['total_revenue'] > 0
                    ? round((($row['total_revenue'] - $row['total_cost']) / $row['total_revenue']) * 100, 2)
                    : 0,
            ])
            ->sortByDesc('total_profit')->values();

        return response()->json([
            'supplier_performance' => $profitBySupplier,
            'filters' => $filters,
            'definisi' => 'Penjualan langsung diserahkan dan part order servis siap diambil dengan modal FIFO tercatat; pendapatan dan modal detail dibagi menurut alokasi batch FIFO neto retur (pengganti garansi bukan penjualan), batch tanpa supplier tampil sebagai Tanpa supplier.',
        ]);
    }

    /** Akumulasi satu chunk baris modal tercatat ke ringkasan supplier. */
    private function accumulateSupplier(array &$bySupplier, $lines): void
    {
        $allocations = $this->batchAllocations($lines);
        $batchIds = collect($allocations)->flatten(1)->pluck('batch_id')
            ->merge($lines->pluck('source_purchase_detail_id'))
            ->filter()->unique()->all();
        $batches = PartPurchaseDetail::query()
            ->with(['partPurchase.supplier:id,name', 'supplier:id,name'])
            ->whereIn('id', $batchIds)
            ->get()->keyBy('id');

        foreach ($lines as $line) {
            $rows = $allocations[$line['key']] ?? [];
            if ($rows === []) {
                $rows = [['batch_id' => $line['source_purchase_detail_id'], 'net_qty' => $line['quantity']]];
            }
            $netQtys = array_map(fn ($row) => max(0, (int) $row['net_qty']), $rows);
            if (array_sum($netQtys) <= 0) {
                $netQtys = [$line['quantity']];
                $rows = [['batch_id' => $line['source_purchase_detail_id'], 'net_qty' => $line['quantity']]];
            }
            $batchCosts = array_map(function ($row, $netQty) use ($batches) {
                $batch = $row['batch_id'] ? $batches->get($row['batch_id']) : null;

                return $netQty * ($batch ? $batch->getUnitCostPrice() : 0);
            }, $rows, $netQtys);

            $revenues = $this->allocateInt($line['revenue'], $netQtys);
            $costs = $this->allocateInt($line['cost'], array_sum($batchCosts) > 0 ? $batchCosts : $netQtys);
            $quantities = $this->allocateInt($line['quantity'], $netQtys);

            foreach ($rows as $i => $row) {
                $batch = $row['batch_id'] ? $batches->get($row['batch_id']) : null;
                // Batch manual/opname tanpa header pembelian bisa punya
                // supplier sendiri; tanpa keduanya masuk Tanpa supplier.
                $supplier = $batch?->supplier ?? $batch?->partPurchase?->supplier;
                $key = $supplier ? (string) $supplier->id : 'tanpa-supplier';
                $bySupplier[$key] ??= [
                    'supplier_id' => $supplier ? (int) $supplier->id : null,
                    'supplier_name' => $supplier?->name ?? 'Tanpa supplier',
                    'total_revenue' => 0,
                    'total_cost' => 0,
                    'items_sold' => 0,
                    'transaction_keys' => [],
                ];
                $bySupplier[$key]['total_revenue'] += $revenues[$i];
                $bySupplier[$key]['total_cost'] += $costs[$i];
                $bySupplier[$key]['items_sold'] += $quantities[$i];
                $bySupplier[$key]['transaction_keys'][$line['source'] . '-' . $line['transaction_id']] = true;
            }
        }
    }

    private function filters(Request $request): array
    {
        // Validasi di sini agar layar, panel supplier, dan ekspor sama.
        $this->optionalReportDateRange($request->input('start_date'), $request->input('end_date'));

        // Bawaan bulan ini (keputusan Dany 2026-12-28): riwayat penuh
        // membuat periode semua waktu lambat; periode lain dipilih manual.
        $now = now('Asia/Jakarta');

        return [
            'start_date' => $request->input('start_date') ?: $now->copy()->startOfMonth()->toDateString(),
            'end_date' => $request->input('end_date') ?: $now->toDateString(),
            'invoice' => $request->input('invoice'),
        ];
    }

    /**
     * Query baris laba ternormalisasi kedua sumber (union SQL).
     * revenue = alokasi proporsional grand_total menurut gross neto
     * retur; penyebut order servis memuat detail jasa juga.
     */
    private function profitLinesQuery(array $filters, ?Carbon $startDate, ?Carbon $endExclusive, bool $lean = false, bool $withPartName = false, ?array $transactionIds = null): Builder
    {
        return $this->partSaleLinesQuery($filters, $startDate, $endExclusive, $lean, $withPartName, $transactionIds['part_sale'] ?? null)
            ->unionAll($this->serviceOrderLinesQuery($filters, $startDate, $endExclusive, $lean, $withPartName, $transactionIds['service_order'] ?? null));
    }

    private function partSaleLinesQuery(array $filters, ?Carbon $startDate, ?Carbon $endExclusive, bool $lean = false, bool $withPartName = false, ?array $transactionIds = null): Builder
    {
        $quantityColumn = Schema::hasColumn('part_sale_details', 'quantity') ? 'quantity' : 'qty';
        $deliveredAt = $this->partSaleDeliveredAtExpression('part_sales');
        $netQty = "CASE WHEN d.quantity - COALESCE(d.returned_quantity, 0) > 0 "
            . "THEN d.quantity - COALESCE(d.returned_quantity, 0) ELSE 0 END";

        $inner = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->when(! $lean || $withPartName, fn ($q) => $q->leftJoin('parts', 'part_sale_details.part_id', '=', 'parts.id'))
            ->when(! $lean, fn ($q) => $q->leftJoin('users', 'users.id', '=', 'part_sales.created_by'))
            ->where('part_sales.status', 'completed')
            ->when($transactionIds !== null, fn ($q) => $q->whereIn('part_sale_details.part_sale_id', $transactionIds))
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate || $endExclusive, fn ($q) => $this->whereEventRange($q, $this->partSaleEventColumns(), $startDate?->toDateString(), $endExclusive?->toDateString()))
            ->select([
                'part_sale_details.id as detail_id',
                'part_sale_details.part_sale_id as transaction_id',
                'part_sale_details.part_id',
                'part_sale_details.source_purchase_detail_id',
                'part_sale_details.cost_price',
                'part_sale_details.cost_known',
                'part_sale_details.selling_price',
                'part_sale_details.returned_quantity',
                "part_sale_details.{$quantityColumn} as quantity",
                'part_sales.sale_number as reference',
                DB::raw(! $lean || $withPartName ? 'parts.name as part_name' : 'NULL as part_name'),
                DB::raw(! $lean || $withPartName ? 'parts.part_number as part_number' : 'NULL as part_number'),
                DB::raw(! $lean ? 'users.name as user_name' : 'NULL as user_name'),
            ])
            ->selectRaw($deliveredAt . ' as event_at')
            ->selectRaw($this->grandTotalExpression('part_sales', 'subtotal') . ' as grand_total_amount')
            // Nilai jual neto retur; final_amount 0 lama memakai nilai asal.
            ->selectRaw(
                "(CASE WHEN COALESCE(part_sale_details.final_amount, 0) > 0 "
                . "THEN part_sale_details.final_amount "
                . "ELSE COALESCE(part_sale_details.selling_price, 0) * part_sale_details.{$quantityColumn} END) "
                . "* 1.0 * (CASE WHEN part_sale_details.{$quantityColumn} - COALESCE(part_sale_details.returned_quantity, 0) > 0 "
                . "THEN part_sale_details.{$quantityColumn} - COALESCE(part_sale_details.returned_quantity, 0) ELSE 0 END) "
                . "/ (CASE WHEN part_sale_details.{$quantityColumn} > 1 THEN part_sale_details.{$quantityColumn} ELSE 1 END) as gross"
            );

        return DB::query()->fromSub($this->withGrossAll($inner), 'd')->select([
            DB::raw("'part_sale' as source"),
            'd.transaction_id', 'd.detail_id', 'd.reference', 'd.event_at', 'd.user_name',
            'd.part_id', 'd.part_name', 'd.part_number',
            DB::raw("{$netQty} as quantity"),
            DB::raw('CAST(ROUND(COALESCE(d.cost_price, 0)) AS SIGNED) as cost_price'),
            DB::raw('CAST(ROUND(COALESCE(d.selling_price, 0)) AS SIGNED) as selling_price'),
            DB::raw($this->revenueExpression('d')),
            DB::raw("CAST(ROUND(COALESCE(d.cost_price, 0) * ({$netQty})) AS SIGNED) as cost"),
            DB::raw(
                'CASE WHEN COALESCE(d.cost_price, 0) > 0 AND COALESCE(d.cost_known, 1) <> 0 '
                . $this->unknownMovementCondition('part_sale_detail_id')
                . ' THEN 1 ELSE 0 END as cost_known'
            ),
            'd.source_purchase_detail_id',
        ]);
    }

    private function serviceOrderLinesQuery(array $filters, ?Carbon $startDate, ?Carbon $endExclusive, bool $lean = false, bool $withPartName = false, ?array $transactionIds = null): Builder
    {
        $revenueAt = $this->serviceRevenueAtExpression('service_orders');

        // Semua detail (jasa + part) untuk penyebut alokasi header;
        // baris laba hanya detail part.
        $inner = DB::table('service_order_details')
            ->join('service_orders', 'service_order_details.service_order_id', '=', 'service_orders.id')
            ->when(! $lean || $withPartName, fn ($q) => $q->leftJoin('parts', 'service_order_details.part_id', '=', 'parts.id'))
            ->whereNull('service_orders.deleted_at')
            ->when($transactionIds !== null, fn ($q) => $q->whereIn('service_order_details.service_order_id', $transactionIds))
            ->whereIn('service_orders.status', $this->serviceRevenueStatuses())
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('service_orders.order_number', 'like', '%' . $invoice . '%'))
            ->when($startDate || $endExclusive, fn ($q) => $this->whereEventRange($q, $this->serviceOrderEventColumns(), $startDate, $endExclusive))
            ->select([
                'service_order_details.id as detail_id',
                'service_order_details.service_order_id as transaction_id',
                'service_order_details.part_id',
                'service_order_details.source_purchase_detail_id',
                'service_order_details.cost_price',
                'service_order_details.selling_price',
                'service_order_details.price',
                'service_order_details.qty as quantity',
                'service_orders.order_number as reference',
                DB::raw(! $lean || $withPartName ? 'parts.name as part_name' : 'NULL as part_name'),
                DB::raw(! $lean || $withPartName ? 'parts.part_number as part_number' : 'NULL as part_number'),
            ])
            ->selectRaw($revenueAt . ' as event_at')
            ->selectRaw($this->grandTotalExpression('service_orders', 'total') . ' as grand_total_amount')
            ->selectRaw(
                '(CASE WHEN COALESCE(service_order_details.final_amount, 0) > 0 '
                . 'THEN service_order_details.final_amount '
                . 'WHEN COALESCE(service_order_details.amount, 0) > 0 THEN service_order_details.amount '
                . 'ELSE COALESCE(service_order_details.price, 0) * service_order_details.qty END) '
                . '* 1.0 * (CASE WHEN service_order_details.qty > 0 THEN service_order_details.qty ELSE 0 END) '
                . '/ (CASE WHEN service_order_details.qty > 1 THEN service_order_details.qty ELSE 1 END) as gross'
            );

        return DB::query()->fromSub($this->withGrossAll($inner), 'd')
            ->whereNotNull('d.part_id')
            ->select([
                DB::raw("'service_order' as source"),
                'd.transaction_id', 'd.detail_id', 'd.reference', 'd.event_at',
                DB::raw('NULL as user_name'),
                'd.part_id', 'd.part_name', 'd.part_number',
                DB::raw('CASE WHEN d.quantity > 0 THEN d.quantity ELSE 0 END as quantity'),
                DB::raw('CAST(COALESCE(d.cost_price, 0) AS SIGNED) as cost_price'),
                DB::raw('CAST(CASE WHEN COALESCE(d.selling_price, 0) > 0 THEN d.selling_price ELSE COALESCE(d.price, 0) END AS SIGNED) as selling_price'),
                DB::raw($this->revenueExpression('d')),
                DB::raw('CAST(COALESCE(d.cost_price, 0) * (CASE WHEN d.quantity > 0 THEN d.quantity ELSE 0 END) AS SIGNED) as cost'),
                // Modal FIFO tercatat sejak order dikerjakan; cost_price 0
                // berarti modal memang belum tercatat (order lama atau
                // batch modal tidak diketahui).
                DB::raw(
                    'CASE WHEN COALESCE(d.cost_price, 0) > 0 '
                    . $this->unknownMovementCondition('service_order_detail_id')
                    . ' THEN 1 ELSE 0 END as cost_known'
                ),
                'd.source_purchase_detail_id',
            ]);
    }

    /** revenue alokasi header; penyebut gross seluruh detail transaksi. */
    private function revenueExpression(string $alias): string
    {
        return "CASE WHEN {$alias}.gross_all > 0 "
            . "THEN CAST(ROUND({$alias}.gross * {$alias}.grand_total_amount * 1.0 / {$alias}.gross_all) AS SIGNED) "
            . 'ELSE 0 END as revenue';
    }

    /** Tambah total gross per transaksi lewat agregat join. */
    private function withGrossAll(Builder $inner): Builder
    {
        $totals = DB::query()->fromSub(clone $inner, 'g')
            ->select('g.transaction_id')
            ->selectRaw('SUM(g.gross) as gross_all')
            ->groupBy('g.transaction_id');

        return DB::query()->fromSub($inner, 'x')
            ->joinSub($totals, 't', 't.transaction_id', '=', 'x.transaction_id')
            ->select(['x.*', 't.gross_all']);
    }

    /**
     * Movement modal tidak diketahui (stok legacy tanpa batch) membuat
     * detailnya dikecualikan, sama seperti cost_known=false. Movement
     * pengganti garansi bukan penjualan dan tidak ikut.
     */
    private function unknownMovementCondition(string $detailColumn): string
    {
        return "AND NOT EXISTS (SELECT 1 FROM part_stock_movements m "
            . "WHERE m.cost_known = 0 AND m.{$detailColumn} = d.detail_id "
            . "AND (m.source IS NULL OR m.source <> 'warranty'))";
    }

    private function lineRow(object $row): array
    {
        $costKnown = (bool) $row->cost_known;
        $revenue = (int) $row->revenue;
        $cost = (int) $row->cost;

        return [
            'key' => $row->source . '-' . $row->detail_id,
            'source' => $row->source,
            'source_label' => self::SOURCE_LABELS[$row->source],
            'transaction_id' => (int) $row->transaction_id,
            'detail_id' => (int) $row->detail_id,
            'reference' => $row->reference,
            'event_at' => (string) $row->event_at,
            'user_name' => $row->user_name,
            'part_id' => $row->part_id ? (int) $row->part_id : null,
            'part_name' => $row->part_name,
            'part_number' => $row->part_number,
            'quantity' => (int) $row->quantity,
            'cost_price' => (int) $row->cost_price,
            'selling_price' => (int) $row->selling_price,
            'revenue' => $revenue,
            'cost' => $cost,
            'cost_known' => $costKnown,
            'profit' => $costKnown ? $revenue - $cost : 0,
            'source_purchase_detail_id' => $row->source_purchase_detail_id
                ? (int) $row->source_purchase_detail_id : null,
        ];
    }

    /**
     * Alokasi batch FIFO neto retur per detail; movement pengganti
     * garansi bukan penjualan dan tidak ikut.
     *
     * @return array<string, array<int, array{batch_id:?int, net_qty:int}>>
     */
    private function batchAllocations($lines): array
    {
        $saleDetailIds = $lines->where('source', 'part_sale')->pluck('detail_id')->all();
        $orderDetailIds = $lines->where('source', 'service_order')->pluck('detail_id')->all();
        if ($saleDetailIds === [] && $orderDetailIds === []) {
            return [];
        }

        $rows = DB::table('part_stock_movements')
            ->whereIn('type', ['out', 'in'])
            ->where(fn ($q) => $q->whereNull('source')->orWhere('source', '!=', 'warranty'))
            ->where(fn ($q) => $q
                ->when($saleDetailIds !== [], fn ($q) => $q->orWhereIn('part_sale_detail_id', $saleDetailIds))
                ->when($orderDetailIds !== [], fn ($q) => $q->orWhereIn('service_order_detail_id', $orderDetailIds)))
            ->selectRaw("part_sale_detail_id, service_order_detail_id, part_purchase_detail_id, SUM(CASE WHEN type = 'out' THEN qty ELSE -qty END) as net_qty")
            ->groupBy('part_sale_detail_id', 'service_order_detail_id', 'part_purchase_detail_id')
            ->get();

        $allocations = [];
        foreach ($rows as $row) {
            if ((int) $row->net_qty <= 0) {
                continue;
            }
            $key = $row->part_sale_detail_id
                ? 'part_sale-' . $row->part_sale_detail_id
                : 'service_order-' . $row->service_order_detail_id;
            $allocations[$key][] = [
                'batch_id' => $row->part_purchase_detail_id ? (int) $row->part_purchase_detail_id : null,
                'net_qty' => (int) $row->net_qty,
            ];
        }

        return $allocations;
    }

    /** Bagi integer menurut bobot; sisa pembulatan ke bobot terbesar. */
    private function allocateInt(int $total, array $weights): array
    {
        $weightSum = array_sum($weights);
        if ($weightSum <= 0) {
            return array_fill(0, count($weights), 0);
        }

        $shares = [];
        $remainders = [];
        foreach ($weights as $i => $weight) {
            $exact = $total * $weight / $weightSum;
            $shares[$i] = (int) floor($exact);
            $remainders[$i] = $exact - $shares[$i];
        }
        $leftover = $total - array_sum($shares);
        arsort($remainders);
        foreach (array_keys($remainders) as $i) {
            if ($leftover <= 0) {
                break;
            }
            $shares[$i]++;
            $leftover--;
        }

        return $shares;
    }

    /**
     * Halaman transaksi: pilih 15 header terbaru dulu, baru hitung
     * detail transaksi terpilih saja. Menghitung agregat seluruh
     * riwayat hanya untuk menampilkan 15 baris adalah penyebab utama
     * halaman lambat pada skala impor penuh.
     */
    private function transactionsPage(Request $request, array $filters, ?Carbon $startDate, ?Carbon $endExclusive, int $total): LengthAwarePaginator
    {
        // Ambil header per sumber lalu gabung di PHP: mengurutkan
        // union seluruh header historis hanya untuk 15 baris mahal.
        // Total datang dari agregat ter-cache berkunci filter sama.
        [$salesHeaders, $orderHeaders] = $this->transactionHeadersQueries($filters, $startDate, $endExclusive);
        $page = max(1, (int) $request->input('page', 1));
        $need = $page * 15;
        $pageHeaders = (clone $salesHeaders)->orderByDesc('event_at')->orderByDesc('part_sales.id')->limit($need)->get()
            ->merge((clone $orderHeaders)->orderByDesc('event_at')->orderByDesc('service_orders.id')->limit($need)->get())
            ->sortByDesc(fn ($h) => [$h->event_at, $h->id])
            ->slice(($page - 1) * 15, 15)->values();

        $aggregates = [];
        if ($pageHeaders->isNotEmpty()) {
            $ids = ['part_sale' => [], 'service_order' => []];
            foreach ($pageHeaders as $header) {
                $ids[$header->source][] = (int) $header->id;
            }
            $lines = DB::query()->fromSub(
                $this->profitLinesQuery($filters, $startDate, $endExclusive, lean: true, transactionIds: $ids),
                'lines'
            )->get();
            foreach ($lines as $line) {
                $key = $line->source . '-' . $line->transaction_id;
                $aggregates[$key] ??= ['total_cost' => 0, 'total_revenue' => 0, 'items_sold' => 0, 'unknown' => 0];
                if ((int) $line->cost_known === 1) {
                    $aggregates[$key]['total_cost'] += (int) $line->cost;
                    $aggregates[$key]['total_revenue'] += (int) $line->revenue;
                } else {
                    $aggregates[$key]['unknown']++;
                }
                $aggregates[$key]['items_sold'] += (int) $line->quantity;
            }
        }

        $rows = $pageHeaders->map(function ($header) use ($aggregates) {
            $agg = $aggregates[$header->source . '-' . $header->id]
                ?? ['total_cost' => 0, 'total_revenue' => 0, 'items_sold' => 0, 'unknown' => 0];

            return $this->transactionRow((object) [
                'id' => $header->id,
                'source' => $header->source,
                'reference' => $header->reference,
                'event_at' => $header->event_at,
                'user_name' => $header->user_name,
                'total_cost' => $agg['total_cost'],
                'total_revenue' => $agg['total_revenue'],
                'items_sold' => $agg['items_sold'],
                'unknown_cost_detail_count' => $agg['unknown'],
            ]);
        })->values();

        return (new LengthAwarePaginator($rows, $total, 15, $page, [
            'path' => $request->url(), 'query' => $request->query(),
        ]))->appends($request->query());
    }

    /** Header transaksi yang punya baris laba, kedua sumber. */
    private function transactionHeadersQueries(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): array
    {
        $deliveredAt = $this->partSaleDeliveredAtExpression('part_sales');
        $revenueAt = $this->serviceRevenueAtExpression('service_orders');

        $sales = DB::table('part_sales')
            ->leftJoin('users', 'users.id', '=', 'part_sales.created_by')
            ->where('part_sales.status', 'completed')
            ->whereExists(fn ($q) => $q->select(DB::raw(1))->from('part_sale_details')
                ->whereColumn('part_sale_details.part_sale_id', 'part_sales.id'))
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate || $endExclusive, fn ($q) => $this->whereEventRange($q, $this->partSaleEventColumns(), $startDate?->toDateString(), $endExclusive?->toDateString()))
            ->select([
                'part_sales.id',
                DB::raw("'part_sale' as source"),
                'part_sales.sale_number as reference',
                'users.name as user_name',
            ])
            ->selectRaw($deliveredAt . ' as event_at');

        $orders = DB::table('service_orders')
            ->whereNull('service_orders.deleted_at')
            ->whereIn('service_orders.status', $this->serviceRevenueStatuses())
            ->whereExists(fn ($q) => $q->select(DB::raw(1))->from('service_order_details')
                ->whereColumn('service_order_details.service_order_id', 'service_orders.id')
                ->whereNotNull('service_order_details.part_id'))
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('service_orders.order_number', 'like', '%' . $invoice . '%'))
            ->when($startDate || $endExclusive, fn ($q) => $this->whereEventRange($q, $this->serviceOrderEventColumns(), $startDate, $endExclusive))
            ->select([
                'service_orders.id',
                DB::raw("'service_order' as source"),
                'service_orders.order_number as reference',
                DB::raw('NULL as user_name'),
            ])
            ->selectRaw($revenueAt . ' as event_at');

        return [$sales, $orders];
    }

    private function transactionRow(object $row): array
    {
        $revenue = (int) $row->total_revenue;
        $cost = (int) $row->total_cost;
        $unknown = (int) $row->unknown_cost_detail_count;

        return [
            'id' => (int) $row->id,
            'source' => $row->source,
            'source_label' => self::SOURCE_LABELS[$row->source],
            'reference' => $row->reference,
            'event_at' => (string) $row->event_at,
            'user_name' => $row->user_name,
            'total_cost' => $cost,
            'total_revenue' => $revenue,
            'total_profit' => $revenue - $cost,
            'profit_margin' => $revenue > 0 ? round((($revenue - $cost) / $revenue) * 100, 2) : 0,
            'items_sold' => (int) $row->items_sold,
            'modal_belum_tercatat' => $unknown > 0,
            'unknown_cost_detail_count' => $unknown,
        ];
    }

    private function summary(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): array
    {
        // Satu lintasan: hitungan transaksi distinct per sumber ikut
        // agregat yang sama, bukan query agregat-per-transaksi kedua.
        $row = DB::query()->fromSub($this->profitLinesQuery($filters, $startDate, $endExclusive, lean: true), 'lines')->selectRaw(
            'COALESCE(SUM(CASE WHEN cost_known = 1 THEN revenue ELSE 0 END), 0) as total_revenue, '
            . 'COALESCE(SUM(CASE WHEN cost_known = 1 THEN cost ELSE 0 END), 0) as total_cost, '
            . 'COALESCE(SUM(quantity), 0) as items_sold, '
            . 'COALESCE(SUM(CASE WHEN cost_known = 1 THEN quantity ELSE 0 END), 0) as items_cost_known, '
            . 'COALESCE(SUM(CASE WHEN cost_known = 1 THEN 0 ELSE 1 END), 0) as unknown_detail_count, '
            . "COALESCE(SUM(CASE WHEN source = 'part_sale' AND cost_known = 1 THEN revenue ELSE 0 END), 0) as part_revenue, "
            . "COALESCE(SUM(CASE WHEN source = 'part_sale' AND cost_known = 1 THEN cost ELSE 0 END), 0) as part_cost, "
            . "COALESCE(SUM(CASE WHEN source = 'part_sale' THEN quantity ELSE 0 END), 0) as part_items, "
            . "COALESCE(SUM(CASE WHEN source = 'part_sale' AND cost_known = 1 THEN quantity ELSE 0 END), 0) as part_items_known, "
            . "COALESCE(SUM(CASE WHEN source = 'service_order' AND cost_known = 1 THEN revenue ELSE 0 END), 0) as service_revenue, "
            . "COALESCE(SUM(CASE WHEN source = 'service_order' AND cost_known = 1 THEN cost ELSE 0 END), 0) as service_cost, "
            . "COALESCE(SUM(CASE WHEN source = 'service_order' THEN quantity ELSE 0 END), 0) as service_items, "
            . "COALESCE(SUM(CASE WHEN source = 'service_order' AND cost_known = 1 THEN quantity ELSE 0 END), 0) as service_items_known, "
            . "COUNT(DISTINCT CASE WHEN source = 'part_sale' THEN transaction_id END) as part_transactions, "
            . "COUNT(DISTINCT CASE WHEN source = 'service_order' THEN transaction_id END) as service_transactions, "
            . "COUNT(DISTINCT CASE WHEN source = 'part_sale' AND cost_known = 1 THEN transaction_id END) "
            . "+ COUNT(DISTINCT CASE WHEN source = 'service_order' AND cost_known = 1 THEN transaction_id END) as profit_orders_count, "
            . "COUNT(DISTINCT CASE WHEN source = 'part_sale' AND cost_known = 0 THEN transaction_id END) "
            . "+ COUNT(DISTINCT CASE WHEN source = 'service_order' AND cost_known = 0 THEN transaction_id END) as unknown_sales_count"
        )->first();

        $counts = (object) [
            'orders_count' => (int) $row->part_transactions + (int) $row->service_transactions,
            'profit_orders_count' => (int) $row->profit_orders_count,
            'unknown_sales_count' => (int) $row->unknown_sales_count,
            'part_transactions' => (int) $row->part_transactions,
            'service_transactions' => (int) $row->service_transactions,
        ];

        $totalRevenue = (int) $row->total_revenue;
        $totalCost = (int) $row->total_cost;
        $totalProfit = $totalRevenue - $totalCost;
        // Transaksi yang seluruh detailnya modal belum tercatat tidak
        // menjadi penyebut rata-rata laba.
        $profitOrdersCount = (int) $counts->profit_orders_count;

        $bySource = [];
        foreach (self::SOURCE_LABELS as $source => $label) {
            $prefix = $source === 'part_sale' ? 'part' : 'service';
            $revenue = (int) $row->{$prefix . '_revenue'};
            $cost = (int) $row->{$prefix . '_cost'};
            $bySource[$source] = [
                'label' => $label,
                'total_revenue' => $revenue,
                'total_cost' => $cost,
                'total_profit' => $revenue - $cost,
                'items_sold' => (int) $row->{$prefix . '_items'},
                'items_cost_known' => (int) $row->{$prefix . '_items_known'},
                'transactions_count' => (int) $counts->{$prefix . '_transactions'},
            ];
        }

        return [
            'total_cost' => $totalCost,
            'total_revenue' => $totalRevenue,
            'pendapatan' => $totalRevenue,
            'total_profit' => $totalProfit,
            'laba' => $totalProfit,
            'profit_margin' => $totalRevenue > 0 ? round(($totalProfit / $totalRevenue) * 100, 2) : 0,
            'average_profit_per_order' => $profitOrdersCount > 0
                ? (int) round($totalProfit / $profitOrdersCount) : 0,
            'orders_count' => (int) $counts->orders_count,
            'profit_orders_count' => $profitOrdersCount,
            'items_sold' => (int) $row->items_sold,
            'items_cost_known' => (int) $row->items_cost_known,
            'modal_belum_tercatat_detail_count' => (int) $row->unknown_detail_count,
            'modal_belum_tercatat_sales_count' => (int) $counts->unknown_sales_count,
            'by_source' => $bySource,
            'definisi' => 'Laba part penjualan langsung yang sudah diserahkan dan part order servis siap diambil/selesai, dipisah per sumber. Diskon/voucher/pajak header dialokasikan proporsional; detail modal FIFO belum tercatat dikecualikan dari laba dan porsi pendapatannya.',
        ];
    }

    private function topParts(Builder $lines)
    {
        return DB::query()->fromSub($lines, 'lines')
            ->where('cost_known', 1)
            ->groupByRaw('CASE WHEN part_id IS NOT NULL THEN part_id ELSE -1 END, '
                . 'CASE WHEN part_id IS NULL THEN part_name ELSE \'\' END, part_name, part_number')
            ->select([
                DB::raw("COALESCE(MAX(part_name), 'Unknown') as part_name"),
                DB::raw("COALESCE(MAX(part_number), 'N/A') as part_number"),
                DB::raw('COALESCE(SUM(quantity), 0) as total_quantity'),
                DB::raw("COALESCE(SUM(CASE WHEN source = 'part_sale' THEN quantity ELSE 0 END), 0) as qty_part_sale"),
                DB::raw("COALESCE(SUM(CASE WHEN source = 'service_order' THEN quantity ELSE 0 END), 0) as qty_service_order"),
                DB::raw('COALESCE(SUM(revenue), 0) as total_revenue'),
                DB::raw('COALESCE(SUM(revenue) - SUM(cost), 0) as total_profit'),
            ])
            ->orderByDesc('total_profit')
            ->limit(10)
            ->get()
            ->map(function ($row) {
                $revenue = (int) $row->total_revenue;
                $profit = (int) $row->total_profit;

                return [
                    'part_name' => $row->part_name,
                    'part_number' => $row->part_number,
                    'total_quantity' => (int) $row->total_quantity,
                    'quantity_by_source' => [
                        'part_sale' => (int) $row->qty_part_sale,
                        'service_order' => (int) $row->qty_service_order,
                    ],
                    'total_revenue' => $revenue,
                    'total_profit' => $profit,
                    'avg_margin' => $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0,
                ];
            })->values();
    }

    private function periodLabel(array $filters): array
    {
        [$start, $endExclusive] = $this->optionalReportDateRange($filters['start_date'] ?? null, $filters['end_date'] ?? null);
        $end = $endExclusive?->copy()->subDay();
        $months = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        $format = fn (?Carbon $date) => $date ? $date->day . ' ' . $months[$date->month] . ' ' . $date->year : null;

        return [
            'start_date' => $start?->toDateString(),
            'end_date' => $end?->toDateString(),
            'label' => match (true) {
                $start && $end => $format($start) . ' sampai ' . $format($end),
                (bool) $start => 'Sejak ' . $format($start),
                (bool) $end => 'Sampai ' . $format($end),
                default => 'Semua tanggal',
            },
        ];
    }

    private function filterPeriod(array $filters): array
    {
        return $this->optionalReportDateRange($filters['start_date'] ?? null, $filters['end_date'] ?? null);
    }

    /** Kolom tanggal pengakuan penjualan, urutan sama dengan COALESCE event_at. */
    private function partSaleEventColumns(): array
    {
        return Schema::hasColumn('part_sales', 'delivered_at')
            ? ['part_sales.delivered_at', 'part_sales.sale_date', 'part_sales.created_at']
            : ['part_sales.sale_date', 'part_sales.created_at'];
    }

    /** Kolom tanggal pengakuan order servis, urutan sama dengan COALESCE event_at. */
    private function serviceOrderEventColumns(): array
    {
        return ['service_orders.ready_to_pickup_at', 'service_orders.actual_finish_at', 'service_orders.created_at'];
    }

    /**
     * Rentang COALESCE(kolom...) dalam bentuk bercabang yang ekuivalen
     * persis, agar indeks (status, kolom) terpakai; COALESCE di WHERE
     * memaksa pindai seluruh riwayat berstatus sama.
     */
    private function whereEventRange(Builder $query, array $columns, mixed $start, mixed $endExclusive): void
    {
        $query->where(function ($q) use ($columns, $start, $endExclusive) {
            foreach ($columns as $i => $column) {
                $branch = function ($b) use ($columns, $i, $column, $start, $endExclusive) {
                    for ($j = 0; $j < $i; $j++) {
                        $b->whereNull($columns[$j]);
                    }
                    if ($start !== null) {
                        $b->where($column, '>=', $start);
                    }
                    if ($endExclusive !== null) {
                        $b->where($column, '<', $endExclusive);
                    }
                };
                $i === 0 ? $q->where($branch) : $q->orWhere($branch);
            }
        });
    }

    private function csvNumber(float|int $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.') ?: '0';
    }
}
