<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\PartPurchaseDetail;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Carbon;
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
        $lines = $this->profitLines($filters, $startDate, $endExclusive);

        $transactions = $this->transactionsFromLines($lines);
        $page = max(1, (int) $request->input('page', 1));
        $paginated = new LengthAwarePaginator(
            $transactions->forPage($page, 15)->values(),
            $transactions->count(),
            15,
            $page,
            ['path' => $request->url(), 'query' => $request->query()],
        );

        return Inertia::render('Dashboard/Reports/PartSalesProfit', [
            'transactions' => $paginated,
            'summary' => $this->summaryFromLines($lines, $transactions),
            'topParts' => $this->topPartsFromLines($lines),
            'filters' => $filters,
            'period' => $this->periodLabel($filters),
        ]);
    }

    public function export(Request $request)
    {
        $filters = $this->filters($request);
        [$startDate, $endExclusive] = $this->filterPeriod($filters);
        $lines = $this->profitLines($filters, $startDate, $endExclusive);

        $filename = 'part-sales-profit-' . now('Asia/Jakarta')->format('Y-m-d_His') . '.csv';
        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () use ($lines) {
            $file = fopen('php://output', 'w');
            $safeCsvText = static function (?string $value): string {
                $value = $value ?? '';

                return preg_match('/^[\t\r\n ]*[=+\-@]/', $value) === 1 ? "'" . $value : $value;
            };

            fputcsv($file, [
                'Date', 'Source', 'Invoice Number', 'Part Name', 'Part Number', 'Quantity',
                'Cost Price', 'Selling Price', 'Total Cost', 'Total Revenue',
                'Profit', 'Margin %', 'Modal Tercatat',
            ]);

            $totalQuantity = 0;
            $totalCost = 0;
            $totalRevenue = 0;
            $totalProfit = 0;

            foreach ($lines as $line) {
                $totalQuantity += $line['quantity'];
                if ($line['cost_known']) {
                    $totalCost += $line['cost'];
                    $totalRevenue += $line['revenue'];
                    $totalProfit += $line['profit'];
                }

                fputcsv($file, [
                    Carbon::parse($line['event_at'])->format('Y-m-d H:i:s'),
                    self::SOURCE_LABELS[$line['source']],
                    $safeCsvText($line['reference']),
                    $safeCsvText($line['part_name']),
                    $safeCsvText($line['part_number']),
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
            fputcsv($file, [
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
        $lines = collect($this->profitLines($filters, $startDate, $endExclusive))
            ->where('cost_known', true)->values();

        $allocations = $this->batchAllocations($lines);
        $batchIds = collect($allocations)->flatten(1)->pluck('batch_id')
            ->merge($lines->pluck('source_purchase_detail_id'))
            ->filter()->unique()->all();
        $batches = PartPurchaseDetail::query()
            ->with(['partPurchase.supplier:id,name', 'supplier:id,name'])
            ->whereIn('id', $batchIds)
            ->get()->keyBy('id');

        $bySupplier = [];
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

    private function filters(Request $request): array
    {
        return [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
        ];
    }

    /**
     * Baris laba ternormalisasi kedua sumber. shortcut: dimuat per
     * periode saringan; sesudah migrasi Access besar, pindahkan agregat
     * ringkasan ke SQL bila periode panjang mulai terasa.
     */
    private function profitLines(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): array
    {
        $lines = array_merge(
            $this->partSaleLines($filters, $startDate, $endExclusive),
            $this->serviceOrderLines($filters, $startDate, $endExclusive),
        );

        // Movement modal tidak diketahui (stok legacy tanpa batch) membuat
        // detailnya dikecualikan, sama seperti cost_known=false.
        $unknownDetailKeys = $this->unknownCostMovementKeys($lines);
        foreach ($lines as &$line) {
            if (isset($unknownDetailKeys[$line['key']])) {
                $line['cost_known'] = false;
            }
            $line['profit'] = $line['cost_known'] ? $line['revenue'] - $line['cost'] : 0;
        }
        unset($line);

        usort($lines, fn ($a, $b) => [$b['event_at'], $b['transaction_id'], $a['detail_id']]
            <=> [$a['event_at'], $a['transaction_id'], $b['detail_id']]);

        return $lines;
    }

    private function partSaleLines(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): array
    {
        $quantityColumn = Schema::hasColumn('part_sale_details', 'quantity') ? 'quantity' : 'qty';
        $deliveredAt = $this->partSaleDeliveredAtExpression('part_sales');

        $details = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->leftJoin('parts', 'part_sale_details.part_id', '=', 'parts.id')
            ->leftJoin('users', 'users.id', '=', 'part_sales.created_by')
            ->where('part_sales.status', 'completed')
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($deliveredAt . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($deliveredAt . ' < ?', [$endExclusive->toDateString()]))
            ->select([
                'part_sale_details.id as detail_id',
                'part_sale_details.part_sale_id as transaction_id',
                'part_sale_details.part_id',
                'part_sale_details.source_purchase_detail_id',
                'part_sale_details.cost_price',
                'part_sale_details.cost_known',
                'part_sale_details.selling_price',
                'part_sale_details.final_amount',
                'part_sale_details.returned_quantity',
                "part_sale_details.{$quantityColumn} as quantity",
                'part_sales.sale_number as reference',
                'parts.name as part_name',
                'parts.part_number',
                'users.name as user_name',
            ])
            ->selectRaw($deliveredAt . ' as event_at')
            ->selectRaw($this->grandTotalExpression('part_sales', 'subtotal') . ' as grand_total_amount')
            ->get();

        $grossAll = $details->groupBy('transaction_id')
            ->map(fn ($group) => $group->sum(fn ($detail) => $this->netGross(
                (float) ($detail->final_amount ?? 0),
                (float) ($detail->selling_price ?? 0) * (int) $detail->quantity,
                (int) $detail->quantity,
                (int) ($detail->returned_quantity ?? 0),
            )));

        return $details->map(function ($detail) use ($grossAll) {
            $quantity = max(0, (int) $detail->quantity - (int) ($detail->returned_quantity ?? 0));
            $gross = $this->netGross(
                (float) ($detail->final_amount ?? 0),
                (float) ($detail->selling_price ?? 0) * (int) $detail->quantity,
                (int) $detail->quantity,
                (int) ($detail->returned_quantity ?? 0),
            );
            $totalGross = (float) ($grossAll[$detail->transaction_id] ?? 0);
            $costKnown = (float) ($detail->cost_price ?? 0) > 0 && (bool) ($detail->cost_known ?? true);

            return [
                'key' => 'part_sale-' . $detail->detail_id,
                'source' => 'part_sale',
                'source_label' => self::SOURCE_LABELS['part_sale'],
                'transaction_id' => (int) $detail->transaction_id,
                'detail_id' => (int) $detail->detail_id,
                'reference' => $detail->reference,
                'event_at' => (string) $detail->event_at,
                'user_name' => $detail->user_name,
                'part_id' => $detail->part_id ? (int) $detail->part_id : null,
                'part_name' => $detail->part_name,
                'part_number' => $detail->part_number,
                'quantity' => $quantity,
                'cost_price' => (int) round((float) ($detail->cost_price ?? 0)),
                'selling_price' => (int) round((float) ($detail->selling_price ?? 0)),
                'revenue' => $totalGross > 0
                    ? (int) round($gross * (float) $detail->grand_total_amount / $totalGross) : 0,
                'cost' => (int) round((float) ($detail->cost_price ?? 0) * $quantity),
                'cost_known' => $costKnown,
                'source_purchase_detail_id' => $detail->source_purchase_detail_id
                    ? (int) $detail->source_purchase_detail_id : null,
            ];
        })->all();
    }

    private function serviceOrderLines(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): array
    {
        $revenueAt = $this->serviceRevenueAtExpression('service_orders');

        // Semua detail (jasa + part) untuk penyebut alokasi header.
        $details = DB::table('service_order_details')
            ->join('service_orders', 'service_order_details.service_order_id', '=', 'service_orders.id')
            ->leftJoin('parts', 'service_order_details.part_id', '=', 'parts.id')
            ->whereNull('service_orders.deleted_at')
            ->whereIn('service_orders.status', $this->serviceRevenueStatuses())
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('service_orders.order_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($revenueAt . ' >= ?', [$startDate]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($revenueAt . ' < ?', [$endExclusive]))
            ->select([
                'service_order_details.id as detail_id',
                'service_order_details.service_order_id as transaction_id',
                'service_order_details.part_id',
                'service_order_details.source_purchase_detail_id',
                'service_order_details.cost_price',
                'service_order_details.selling_price',
                'service_order_details.price',
                'service_order_details.amount',
                'service_order_details.final_amount',
                'service_order_details.qty as quantity',
                'service_orders.order_number as reference',
                'parts.name as part_name',
                'parts.part_number',
            ])
            ->selectRaw($revenueAt . ' as event_at')
            ->selectRaw($this->grandTotalExpression('service_orders', 'total') . ' as grand_total_amount')
            ->get();

        $grossOf = fn ($detail) => $this->netGross(
            (float) ($detail->final_amount ?? 0),
            (float) ($detail->amount ?? 0) > 0
                ? (float) $detail->amount
                : (float) ($detail->price ?? 0) * (int) $detail->quantity,
            (int) $detail->quantity,
            0,
        );
        $grossAll = $details->groupBy('transaction_id')
            ->map(fn ($group) => $group->sum($grossOf));

        return $details->filter(fn ($detail) => ! empty($detail->part_id))
            ->map(function ($detail) use ($grossAll, $grossOf) {
                $quantity = max(0, (int) $detail->quantity);
                $totalGross = (float) ($grossAll[$detail->transaction_id] ?? 0);
                $sellingPrice = (int) ($detail->selling_price ?? 0) > 0
                    ? (int) $detail->selling_price
                    : (int) ($detail->price ?? 0);

                return [
                    'key' => 'service_order-' . $detail->detail_id,
                    'source' => 'service_order',
                    'source_label' => self::SOURCE_LABELS['service_order'],
                    'transaction_id' => (int) $detail->transaction_id,
                    'detail_id' => (int) $detail->detail_id,
                    'reference' => $detail->reference,
                    'event_at' => (string) $detail->event_at,
                    'user_name' => null,
                    'part_id' => (int) $detail->part_id,
                    'part_name' => $detail->part_name,
                    'part_number' => $detail->part_number,
                    'quantity' => $quantity,
                    'cost_price' => (int) ($detail->cost_price ?? 0),
                    'selling_price' => $sellingPrice,
                    'revenue' => $totalGross > 0
                        ? (int) round($grossOf($detail) * (float) $detail->grand_total_amount / $totalGross) : 0,
                    'cost' => (int) ($detail->cost_price ?? 0) * $quantity,
                    // Detail order belum completed modalnya belum terpotong
                    // FIFO (cost_price 0): jujur belum tercatat.
                    'cost_known' => (int) ($detail->cost_price ?? 0) > 0,
                    'source_purchase_detail_id' => $detail->source_purchase_detail_id
                        ? (int) $detail->source_purchase_detail_id : null,
                ];
            })->values()->all();
    }

    /** Nilai jual neto retur; final_amount 0 lama memakai nilai asal. */
    private function netGross(float $finalAmount, float $fallbackAmount, int $quantity, int $returned): float
    {
        $gross = $finalAmount > 0 ? $finalAmount : $fallbackAmount;
        $netQuantity = max(0, $quantity - $returned);

        return $gross * $netQuantity / max(1, $quantity);
    }

    /** @return array<string, true> kunci detail dengan movement modal tak diketahui */
    private function unknownCostMovementKeys(array $lines): array
    {
        $saleDetailIds = collect($lines)->where('source', 'part_sale')->pluck('detail_id')->all();
        $orderDetailIds = collect($lines)->where('source', 'service_order')->pluck('detail_id')->all();
        if ($saleDetailIds === [] && $orderDetailIds === []) {
            return [];
        }

        $rows = DB::table('part_stock_movements')
            ->where('cost_known', false)
            ->where(fn ($q) => $q
                ->when($saleDetailIds !== [], fn ($q) => $q->orWhereIn('part_sale_detail_id', $saleDetailIds))
                ->when($orderDetailIds !== [], fn ($q) => $q->orWhereIn('service_order_detail_id', $orderDetailIds)))
            ->where(fn ($q) => $q->whereNull('source')->orWhere('source', '!=', 'warranty'))
            ->select(['part_sale_detail_id', 'service_order_detail_id'])
            ->get();

        $keys = [];
        foreach ($rows as $row) {
            if ($row->part_sale_detail_id) {
                $keys['part_sale-' . $row->part_sale_detail_id] = true;
            }
            if ($row->service_order_detail_id) {
                $keys['service_order-' . $row->service_order_detail_id] = true;
            }
        }

        return $keys;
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

    private function transactionsFromLines(array $lines)
    {
        return collect($lines)
            ->groupBy(fn ($line) => $line['source'] . '-' . $line['transaction_id'])
            ->map(function ($group) {
                $known = $group->where('cost_known', true);
                $revenue = (int) $known->sum('revenue');
                $cost = (int) $known->sum('cost');
                $first = $group->first();
                $unknown = $group->where('cost_known', false)->count();

                return [
                    'id' => $first['transaction_id'],
                    'source' => $first['source'],
                    'source_label' => $first['source_label'],
                    'reference' => $first['reference'],
                    'event_at' => $first['event_at'],
                    'user_name' => $first['user_name'],
                    'total_cost' => $cost,
                    'total_revenue' => $revenue,
                    'total_profit' => $revenue - $cost,
                    'profit_margin' => $revenue > 0 ? round((($revenue - $cost) / $revenue) * 100, 2) : 0,
                    'items_sold' => (int) $group->sum('quantity'),
                    'modal_belum_tercatat' => $unknown > 0,
                    'unknown_cost_detail_count' => $unknown,
                ];
            })
            ->sortByDesc(fn ($row) => [$row['event_at'], $row['id']])
            ->values();
    }

    private function summaryFromLines(array $lines, $transactions): array
    {
        $known = collect($lines)->where('cost_known', true);
        $totalRevenue = (int) $known->sum('revenue');
        $totalCost = (int) $known->sum('cost');
        $totalProfit = $totalRevenue - $totalCost;
        // Transaksi yang seluruh detailnya modal belum tercatat tidak
        // menjadi penyebut rata-rata laba.
        $profitOrdersCount = collect($lines)->where('cost_known', true)
            ->map(fn ($line) => $line['source'] . '-' . $line['transaction_id'])
            ->unique()->count();

        $bySource = [];
        foreach (self::SOURCE_LABELS as $source => $label) {
            $sourceKnown = $known->where('source', $source);
            $revenue = (int) $sourceKnown->sum('revenue');
            $cost = (int) $sourceKnown->sum('cost');
            $bySource[$source] = [
                'label' => $label,
                'total_revenue' => $revenue,
                'total_cost' => $cost,
                'total_profit' => $revenue - $cost,
                'items_sold' => (int) collect($lines)->where('source', $source)->sum('quantity'),
                'items_cost_known' => (int) $sourceKnown->sum('quantity'),
                'transactions_count' => $transactions->where('source', $source)->count(),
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
            'orders_count' => $transactions->count(),
            'profit_orders_count' => $profitOrdersCount,
            'items_sold' => (int) collect($lines)->sum('quantity'),
            'items_cost_known' => (int) $known->sum('quantity'),
            'modal_belum_tercatat_detail_count' => collect($lines)->where('cost_known', false)->count(),
            'modal_belum_tercatat_sales_count' => $transactions->where('modal_belum_tercatat', true)->count(),
            'by_source' => $bySource,
            'definisi' => 'Laba part penjualan langsung yang sudah diserahkan dan part order servis siap diambil/selesai, dipisah per sumber. Diskon/voucher/pajak header dialokasikan proporsional; detail modal FIFO belum tercatat dikecualikan dari laba dan porsi pendapatannya.',
        ];
    }

    private function topPartsFromLines(array $lines)
    {
        return collect($lines)->where('cost_known', true)
            ->groupBy(fn ($line) => $line['part_id'] ?? $line['part_name'])
            ->map(function ($group) {
                $revenue = (int) $group->sum('revenue');
                $profit = $revenue - (int) $group->sum('cost');
                $first = $group->first();

                return [
                    'part_name' => $first['part_name'] ?? 'Unknown',
                    'part_number' => $first['part_number'] ?? 'N/A',
                    'total_quantity' => (int) $group->sum('quantity'),
                    'quantity_by_source' => [
                        'part_sale' => (int) $group->where('source', 'part_sale')->sum('quantity'),
                        'service_order' => (int) $group->where('source', 'service_order')->sum('quantity'),
                    ],
                    'total_revenue' => $revenue,
                    'total_profit' => $profit,
                    'avg_margin' => $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0,
                ];
            })
            ->sortByDesc('total_profit')->take(10)->values();
    }

    private function periodLabel(array $filters): array
    {
        $start = ! empty($filters['start_date']) ? Carbon::parse($filters['start_date'], 'Asia/Jakarta') : null;
        $end = ! empty($filters['end_date']) ? Carbon::parse($filters['end_date'], 'Asia/Jakarta') : null;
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
        $start = ! empty($filters['start_date'])
            ? Carbon::parse($filters['start_date'], 'Asia/Jakarta')->startOfDay()
            : null;
        $endExclusive = ! empty($filters['end_date'])
            ? Carbon::parse($filters['end_date'], 'Asia/Jakarta')->startOfDay()->addDay()
            : null;

        return [$start, $endExclusive];
    }

    private function csvNumber(float|int $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.') ?: '0';
    }
}
