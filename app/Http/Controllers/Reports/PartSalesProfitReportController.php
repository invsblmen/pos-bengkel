<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\PartSale;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;

/**
 * Laba sparepart hanya dari penjualan completed (barang diserahkan);
 * ready_to_notify/waiting_pickup baru siap diserahkan, jadi belum laba.
 * Modal adalah cost_price FIFO detail; detail cost_price 0/kosong
 * ditandai modal belum tercatat dan dikecualikan dari laba beserta
 * porsi pendapatannya. Diskon/voucher/pajak/pembulatan header masuk
 * lewat grand_total yang dialokasikan proporsional ke detail, sehingga
 * margin konsisten dengan pendapatan.
 */
class PartSalesProfitReportController extends Controller
{
    use FinancialReportDefinitions;

    public function index(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
        ];
        [$startDate, $endExclusive] = $this->filterPeriod($filters);

        $sales = $this->filteredSalesQuery($filters, $startDate, $endExclusive)
            ->with(['user:id,name'])
            ->orderByDesc(DB::raw($this->partSaleDeliveredAtExpression('part_sales')))
            ->orderByDesc('part_sales.id')
            ->paginate(15)
            ->withQueryString();

        $metricsBySale = $this->saleMetrics($sales->getCollection()->pluck('id')->all());

        $sales->getCollection()->transform(function ($sale) use ($metricsBySale) {
            $metric = $metricsBySale->get($sale->id);
            $grandTotal = (int) ($sale->grand_total ?: $sale->subtotal ?: 0);
            $revenue = $this->knownRevenue($metric, $grandTotal);
            $cost = (int) round((float) ($metric->cost_known ?? 0));
            $profit = $revenue - $cost;
            $unknown = (int) ($metric->unknown_details ?? 0);

            $sale->pendapatan_grand_total = $grandTotal;
            $sale->total_cost = $cost;
            $sale->total_revenue = $revenue;
            $sale->total_profit = $profit;
            $sale->profit_margin = $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0;
            $sale->modal_belum_tercatat = $unknown > 0;
            $sale->unknown_cost_detail_count = $unknown;

            return $sale;
        });

        $summaryRow = $this->summaryQuery($filters, $startDate, $endExclusive);
        $totalRevenue = (int) round((float) ($summaryRow->total_revenue ?? 0));
        $totalCost = (int) round((float) ($summaryRow->total_cost ?? 0));
        $totalProfit = $totalRevenue - $totalCost;
        $ordersCount = (int) ($summaryRow->orders_count ?? 0);

        $summary = [
            'total_cost' => $totalCost,
            'total_revenue' => $totalRevenue,
            'pendapatan' => $totalRevenue,
            'total_profit' => $totalProfit,
            'laba' => $totalProfit,
            'profit_margin' => $totalRevenue > 0 ? round(($totalProfit / $totalRevenue) * 100, 2) : 0,
            'average_profit_per_order' => $ordersCount > 0 ? (int) round($totalProfit / $ordersCount) : 0,
            'orders_count' => $ordersCount,
            'items_sold' => (int) ($summaryRow->total_quantity ?? 0),
            'modal_belum_tercatat_detail_count' => (int) ($summaryRow->unknown_details ?? 0),
            'modal_belum_tercatat_sales_count' => (int) ($summaryRow->unknown_sales ?? 0),
            'definisi' => 'Laba hanya penjualan completed (barang diserahkan), bukan siap diserahkan/batal/draft/menunggu stok. Detail modal FIFO belum tercatat dikecualikan dari laba dan porsi pendapatannya; diskon/voucher header dialokasikan proporsional dari grand_total.',
        ];

        return Inertia::render('Dashboard/Reports/PartSalesProfit', [
            'sales' => $sales,
            'summary' => $summary,
            'topParts' => $this->topParts($filters, $startDate, $endExclusive),
            'filters' => $filters,
            'period' => $this->periodLabel($filters),
        ]);
    }

    public function export(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
        ];
        [$startDate, $endExclusive] = $this->filterPeriod($filters);
        $quantityColumn = $this->quantityColumn();

        $details = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->leftJoin('parts', 'part_sale_details.part_id', '=', 'parts.id')
            ->leftJoinSub($this->saleMetricsQuery(), 'metrics', 'metrics.part_sale_id', '=', 'part_sales.id')
            ->where('part_sales.status', 'completed')
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' < ?', [$endExclusive->toDateString()]))
            ->select([
                'part_sales.sale_date',
                'part_sales.created_at',
                'part_sales.sale_number',
                'parts.name as part_name',
                'parts.part_number',
                "part_sale_details.{$quantityColumn} as quantity",
                'part_sale_details.cost_price',
                'part_sale_details.selling_price',
            ])
            ->selectRaw($this->detailGrossExpression() . ' as gross_amount')
            ->selectRaw($this->grandTotalExpression('part_sales', 'subtotal') . ' as grand_total_amount')
            ->selectRaw('COALESCE(metrics.gross_all, 0) as gross_all')
            ->orderByDesc(DB::raw($this->partSaleDeliveredAtExpression('part_sales')))
            ->orderByDesc('part_sales.id')
            ->orderBy('part_sale_details.id');

        $filename = 'part-sales-profit-' . now('Asia/Jakarta')->format('Y-m-d_His') . '.csv';
        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () use ($details) {
            $file = fopen('php://output', 'w');
            $safeCsvText = static function (?string $value): string {
                $value = $value ?? '';

                return preg_match('/^[\t\r\n ]*[=+\-@]/', $value) === 1 ? "'" . $value : $value;
            };

            fputcsv($file, [
                'Date', 'Invoice Number', 'Part Name', 'Part Number', 'Quantity',
                'Cost Price', 'Selling Price', 'Total Cost', 'Total Revenue',
                'Profit', 'Margin %', 'Modal Tercatat',
            ]);

            $totalCost = 0;
            $totalRevenue = 0;
            $totalProfit = 0;

            foreach ($details->cursor() as $detail) {
                $quantity = (float) ($detail->quantity ?? 0);
                $costPrice = (float) ($detail->cost_price ?? 0);
                $sellingPrice = (float) ($detail->selling_price ?? 0);
                $grossAll = (float) ($detail->gross_all ?? 0);
                $lineRevenue = $grossAll > 0
                    ? (float) $detail->gross_amount * (float) $detail->grand_total_amount / $grossAll
                    : 0;
                $modalTercatat = $costPrice > 0;
                $lineCost = $modalTercatat ? $costPrice * $quantity : 0;
                $profit = $modalTercatat ? $lineRevenue - $lineCost : null;

                if ($modalTercatat) {
                    $totalCost += $lineCost;
                    $totalRevenue += $lineRevenue;
                    $totalProfit += $profit;
                }

                fputcsv($file, [
                    Carbon::parse($detail->sale_date ?? $detail->created_at)->format('Y-m-d H:i:s'),
                    $safeCsvText($detail->sale_number),
                    $safeCsvText($detail->part_name),
                    $safeCsvText($detail->part_number),
                    $this->csvNumber($quantity),
                    $modalTercatat ? $this->csvNumber($costPrice) : '',
                    $this->csvNumber($sellingPrice),
                    $modalTercatat ? $this->csvNumber($lineCost) : '',
                    $this->csvNumber(round($lineRevenue, 2)),
                    $profit === null ? '' : $this->csvNumber(round($profit, 2)),
                    $profit !== null && $lineRevenue > 0 ? round(($profit / $lineRevenue) * 100, 2) : '',
                    $modalTercatat ? 'Ya' : 'Tidak, dikecualikan dari laba',
                ]);
            }

            fputcsv($file, [
                'Totals', '', '', '', '', '', '',
                $this->csvNumber(round($totalCost, 2)),
                $this->csvNumber(round($totalRevenue, 2)),
                $this->csvNumber(round($totalProfit, 2)),
                '', '',
            ]);

            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }

    public function bySupplier(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
        ];
        [$startDate, $endExclusive] = $this->filterPeriod($filters);
        $quantityColumn = $this->quantityColumn();
        $lineRevenue = $this->lineRevenueExpression();

        // Pendapatan dan modal dibagi menurut alokasi batch FIFO tiap
        // detail (movement keluar bersih), bukan seluruhnya ke supplier
        // batch pertama. Detail lama tanpa movement memakai batch
        // sumbernya sebagai cadangan.
        $details = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->leftJoinSub($this->saleMetricsQuery(), 'metrics', 'metrics.part_sale_id', '=', 'part_sales.id')
            ->where('part_sales.status', 'completed')
            ->where('part_sale_details.cost_price', '>', 0)->where('part_sale_details.cost_known', true)
            ->when($startDate, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' < ?', [$endExclusive->toDateString()]))
            ->select([
                'part_sale_details.id',
                'part_sale_details.part_sale_id',
                'part_sale_details.source_purchase_detail_id',
                'part_sale_details.cost_price',
                "part_sale_details.{$quantityColumn} as quantity",
            ])
            ->selectRaw("{$lineRevenue} as line_revenue")
            ->get();

        $allocations = DB::table('part_stock_movements')
            ->whereIn('part_sale_detail_id', $details->pluck('id')->all())
            ->whereNotNull('part_purchase_detail_id')
            ->whereIn('type', ['out', 'in'])
            ->selectRaw("part_sale_detail_id, part_purchase_detail_id, SUM(CASE WHEN type = 'out' THEN qty ELSE -qty END) as net_qty")
            ->groupBy('part_sale_detail_id', 'part_purchase_detail_id')
            ->get()
            ->filter(fn ($row) => (int) $row->net_qty > 0)
            ->groupBy('part_sale_detail_id');

        $batchIds = $allocations->flatten(1)->pluck('part_purchase_detail_id')
            ->merge($details->pluck('source_purchase_detail_id'))
            ->filter()->unique()->all();
        $batches = \App\Models\PartPurchaseDetail::query()
            ->with('partPurchase.supplier:id,name')
            ->whereIn('id', $batchIds)
            ->get()
            ->keyBy('id');

        $bySupplier = [];
        $add = function ($supplier, float $revenue, float $cost, int $qty, int $saleId) use (&$bySupplier) {
            if (!$supplier) {
                return;
            }
            $row = $bySupplier[$supplier->id] ?? [
                'supplier_id' => (int) $supplier->id,
                'supplier_name' => $supplier->name,
                'total_revenue' => 0.0,
                'total_cost' => 0.0,
                'items_sold' => 0,
                'sale_ids' => [],
            ];
            $row['total_revenue'] += $revenue;
            $row['total_cost'] += $cost;
            $row['items_sold'] += $qty;
            $row['sale_ids'][$saleId] = true;
            $bySupplier[$supplier->id] = $row;
        };

        foreach ($details as $detail) {
            $quantity = max(1, (int) $detail->quantity);
            $rows = $allocations->get($detail->id, collect());

            if ($rows->isEmpty()) {
                $batch = $batches->get($detail->source_purchase_detail_id);
                $add(
                    $batch?->partPurchase?->supplier,
                    (float) $detail->line_revenue,
                    (float) $detail->cost_price * $quantity,
                    $quantity,
                    (int) $detail->part_sale_id
                );
                continue;
            }

            foreach ($rows as $row) {
                $batch = $batches->get($row->part_purchase_detail_id);
                $qty = (int) $row->net_qty;
                $add(
                    $batch?->partPurchase?->supplier,
                    (float) $detail->line_revenue * $qty / $quantity,
                    $qty * ($batch ? $batch->getUnitCostPrice() : 0),
                    $qty,
                    (int) $detail->part_sale_id
                );
            }
        }

        $profitBySupplier = collect($bySupplier)
            ->map(function ($row) {
                $revenue = (int) round($row['total_revenue']);
                $cost = (int) round($row['total_cost']);

                return (object) [
                    'supplier_id' => $row['supplier_id'],
                    'supplier_name' => $row['supplier_name'],
                    'total_revenue' => $revenue,
                    'total_cost' => $cost,
                    'total_profit' => $revenue - $cost,
                    'sales_count' => count($row['sale_ids']),
                    'items_sold' => $row['items_sold'],
                    'profit_margin' => $revenue > 0
                        ? round((($revenue - $cost) / $revenue) * 100, 2)
                        : 0,
                ];
            })
            ->sortByDesc('total_profit')->values();

        return response()->json([
            'supplier_performance' => $profitBySupplier,
            'filters' => $filters,
            'definisi' => 'Hanya penjualan completed dengan modal FIFO tercatat; pendapatan proporsional grand_total dibagi menurut alokasi batch tiap supplier, modal dari batch FIFO termasuk alokasi diskon/pajak header pembelian.',
        ]);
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

    private function filteredSalesQuery(array $filters, ?Carbon $startDate, ?Carbon $endExclusive)
    {
        return PartSale::query()
            ->where('part_sales.status', 'completed')
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' < ?', [$endExclusive->toDateString()]));
    }

    private function quantityColumn(): string
    {
        return Schema::hasColumn('part_sale_details', 'quantity') ? 'quantity' : 'qty';
    }

    /** Nilai jual detail sesudah diskon item, sebelum diskon header. */
    private function detailGrossExpression(): string
    {
        $quantity = $this->quantityColumn();

        $net = "(CASE WHEN COALESCE(part_sale_details.{$quantity}, 0) > COALESCE(part_sale_details.returned_quantity, 0) THEN COALESCE(part_sale_details.{$quantity}, 0) - COALESCE(part_sale_details.returned_quantity, 0) ELSE 0 END)";
        return "(COALESCE(NULLIF(part_sale_details.final_amount, 0), "
            . "COALESCE(part_sale_details.selling_price, 0) * COALESCE(part_sale_details.{$quantity}, 0), 0)"
            . " * 1.0 * {$net} / (CASE WHEN COALESCE(part_sale_details.{$quantity}, 0) > 1 THEN COALESCE(part_sale_details.{$quantity}, 0) ELSE 1 END))";
    }

    private function saleMetricsQuery()
    {
        $quantity = $this->quantityColumn();
        $gross = $this->detailGrossExpression();
        $known = 'COALESCE(part_sale_details.cost_price, 0) > 0 AND COALESCE(part_sale_details.cost_known, 1) = 1';

        return DB::table('part_sale_details')
            ->select('part_sale_details.part_sale_id')
            ->selectRaw("SUM({$gross}) as gross_all")
            ->selectRaw("SUM(CASE WHEN {$known} THEN {$gross} ELSE 0 END) as gross_known")
            ->selectRaw("SUM(CASE WHEN {$known} THEN COALESCE(part_sale_details.cost_price, 0) * (CASE WHEN COALESCE(part_sale_details.{$quantity}, 0) > COALESCE(part_sale_details.returned_quantity, 0) THEN COALESCE(part_sale_details.{$quantity}, 0) - COALESCE(part_sale_details.returned_quantity, 0) ELSE 0 END) ELSE 0 END) as cost_known")
            ->selectRaw("SUM(CASE WHEN {$known} THEN (CASE WHEN COALESCE(part_sale_details.{$quantity}, 0) > COALESCE(part_sale_details.returned_quantity, 0) THEN COALESCE(part_sale_details.{$quantity}, 0) - COALESCE(part_sale_details.returned_quantity, 0) ELSE 0 END) ELSE 0 END) as quantity_known")
            ->selectRaw("SUM(CASE WHEN {$known} THEN 0 ELSE 1 END) as unknown_details")
            ->groupBy('part_sale_details.part_sale_id');
    }

    private function saleMetrics(array $saleIds)
    {
        if ($saleIds === []) {
            return collect();
        }

        return DB::query()->fromSub($this->saleMetricsQuery(), 'metrics')
            ->whereIn('part_sale_id', $saleIds)
            ->get()->keyBy('part_sale_id');
    }

    private function knownRevenue(?object $metric, int $grandTotal): int
    {
        $grossAll = (float) ($metric->gross_all ?? 0);
        if ($grossAll <= 0) {
            return 0;
        }

        return (int) round((float) ($metric->gross_known ?? 0) * $grandTotal / $grossAll);
    }

    /** Pendapatan detail proporsional grand_total; 1.0 menghindari bagi integer SQLite. */
    private function lineRevenueExpression(): string
    {
        return 'CASE WHEN COALESCE(metrics.gross_all, 0) > 0 THEN '
            . $this->detailGrossExpression() . ' * 1.0 * '
            . $this->grandTotalExpression('part_sales', 'subtotal')
            . ' / metrics.gross_all ELSE 0 END';
    }

    private function summaryQuery(array $filters, ?Carbon $startDate, ?Carbon $endExclusive): object
    {
        $grandTotal = $this->grandTotalExpression('part_sales', 'subtotal');

        return DB::table('part_sales')
            ->leftJoinSub($this->saleMetricsQuery(), 'metrics', 'metrics.part_sale_id', '=', 'part_sales.id')
            ->where('part_sales.status', 'completed')
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' < ?', [$endExclusive->toDateString()]))
            ->selectRaw("COALESCE(SUM(CASE WHEN COALESCE(metrics.gross_all, 0) > 0 THEN COALESCE(metrics.gross_known, 0) * 1.0 * {$grandTotal} / metrics.gross_all ELSE 0 END), 0) as total_revenue")
            ->selectRaw('COALESCE(SUM(metrics.cost_known), 0) as total_cost')
            ->selectRaw('COALESCE(SUM(metrics.quantity_known), 0) as total_quantity')
            ->selectRaw('COALESCE(SUM(metrics.unknown_details), 0) as unknown_details')
            ->selectRaw('COALESCE(SUM(CASE WHEN COALESCE(metrics.unknown_details, 0) > 0 THEN 1 ELSE 0 END), 0) as unknown_sales')
            ->selectRaw('COUNT(DISTINCT part_sales.id) as orders_count')
            ->first() ?? (object) [];
    }

    private function topParts(array $filters, ?Carbon $startDate, ?Carbon $endExclusive)
    {
        $quantity = $this->quantityColumn();
        $lineRevenue = $this->lineRevenueExpression();
        $lineCost = "COALESCE(part_sale_details.cost_price, 0) * (CASE WHEN COALESCE(part_sale_details.{$quantity}, 0) > COALESCE(part_sale_details.returned_quantity, 0) THEN COALESCE(part_sale_details.{$quantity}, 0) - COALESCE(part_sale_details.returned_quantity, 0) ELSE 0 END)";

        return DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->leftJoin('parts', 'part_sale_details.part_id', '=', 'parts.id')
            ->leftJoinSub($this->saleMetricsQuery(), 'metrics', 'metrics.part_sale_id', '=', 'part_sales.id')
            ->where('part_sales.status', 'completed')
            ->where('part_sale_details.cost_price', '>', 0)->where('part_sale_details.cost_known', true)
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) => $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%'))
            ->when($startDate, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' >= ?', [$startDate->toDateString()]))
            ->when($endExclusive, fn ($q) => $q->whereRaw($this->partSaleDeliveredAtExpression('part_sales') . ' < ?', [$endExclusive->toDateString()]))
            ->selectRaw('parts.name as part_name, parts.part_number')
            ->selectRaw("SUM(COALESCE(part_sale_details.{$quantity}, 0)) as total_quantity")
            ->selectRaw("SUM({$lineRevenue}) as total_revenue")
            ->selectRaw("SUM({$lineCost}) as total_cost")
            ->groupBy('part_sale_details.part_id', 'parts.name', 'parts.part_number')
            ->orderByDesc(DB::raw("SUM({$lineRevenue}) - SUM({$lineCost})"))
            ->limit(10)
            ->get()
            ->map(function ($item) {
                $revenue = (int) round((float) $item->total_revenue);
                $profit = $revenue - (int) round((float) $item->total_cost);

                return [
                    'part_name' => $item->part_name ?? 'Unknown',
                    'part_number' => $item->part_number ?? 'N/A',
                    'total_quantity' => (int) $item->total_quantity,
                    'total_revenue' => $revenue,
                    'total_profit' => $profit,
                    'avg_margin' => $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0,
                ];
            })->values();
    }

    private function csvNumber(float|int $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.') ?: '0';
    }
}
