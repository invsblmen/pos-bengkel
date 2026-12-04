<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PartSalesProfitReportController extends Controller
{
    public function index(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
        ];

        $quantityColumn = Schema::hasColumn('part_sale_details', 'quantity') ? 'quantity' : 'qty';
        $quantityExpression = "COALESCE(part_sale_details.{$quantityColumn}, 0)";
        $startDateTime = !empty($filters['start_date']) ? Carbon::parse($filters['start_date'])->startOfDay() : null;
        $endDateTime = !empty($filters['end_date']) ? Carbon::parse($filters['end_date'])->endOfDay() : null;

        // Base filtered query for part sales
        $baseQuery = PartSale::query()
            ->when($filters['invoice'] ?? null, fn ($q, $invoice) =>
                $q->where('sale_number', 'like', '%' . $invoice . '%')
            )
            ->when($startDateTime, fn ($q, $start) =>
                $q->where('created_at', '>=', $start)
            )
            ->when($endDateTime, fn ($q, $end) =>
                $q->where('created_at', '<=', $end)
            )
            ->orderByDesc('created_at');

        // Paginated sales with profit calculation
        $sales = (clone $baseQuery)
            ->with(['user:id,name'])
            ->paginate(15)
            ->withQueryString();

        $pageSaleIds = $sales->getCollection()->pluck('id');

        $baseCachePayload = [
            'start_date' => $startDateTime?->format('Y-m-d H:i:s'),
            'end_date' => $endDateTime?->format('Y-m-d H:i:s'),
            'invoice' => $filters['invoice'] ?? '',
        ];

        $pageMetricsCacheKey = 'reports:part-sales-profit:page-metrics:' . sha1(json_encode(array_merge($baseCachePayload, [
            'sale_ids' => $pageSaleIds->values()->all(),
        ])));

        // Aggregate page profit metrics in a single grouped query
        $metricsBySale = collect(Cache::remember($pageMetricsCacheKey, now()->addSeconds(45), function () use ($pageSaleIds, $quantityColumn) {
            return PartSaleDetail::query()
                ->select('part_sale_id')
                ->selectRaw("SUM(COALESCE(cost_price, 0) * COALESCE({$quantityColumn}, 0)) as total_cost", [])
                ->selectRaw("SUM(COALESCE(selling_price, 0) * COALESCE({$quantityColumn}, 0)) as total_revenue", [])
                ->whereIn('part_sale_id', $pageSaleIds)
                ->groupBy('part_sale_id')
                ->get()
                ->map(function ($row) {
                    return [
                        'part_sale_id' => (int) $row->part_sale_id,
                        'total_cost' => (float) ($row->total_cost ?? 0),
                        'total_revenue' => (float) ($row->total_revenue ?? 0),
                    ];
                })
                ->all();
        }))->keyBy('part_sale_id');

        $sales->getCollection()->transform(function ($sale) use ($metricsBySale) {
            $metric = $metricsBySale->get($sale->id);

            $totalCost = (float) ($metric->total_cost ?? 0);
            $totalRevenue = (float) ($metric->total_revenue ?? 0);
            $totalProfit = $totalRevenue - $totalCost;

            $sale->total_cost = (int) round($totalCost);
            $sale->total_revenue = (int) round($totalRevenue);
            $sale->total_profit = (int) round($totalProfit);
            $sale->profit_margin = $totalRevenue > 0 ? round(($totalProfit / $totalRevenue) * 100, 2) : 0;

            return $sale;
        });

        // Summary statistics in a single aggregate query
        $summaryCacheKey = 'reports:part-sales-profit:summary:' . sha1(json_encode($baseCachePayload));
        $summaryStats = (object) Cache::remember($summaryCacheKey, now()->addSeconds(45), function () use ($filters, $startDateTime, $endDateTime, $quantityExpression) {
            $row = PartSaleDetail::query()
                ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id', 'inner', false)
                ->when($filters['invoice'] ?? null, fn ($q, $invoice) =>
                    $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%')
                )
                ->when($startDateTime, fn ($q, $start) =>
                    $q->where('part_sales.created_at', '>=', $start)
                )
                ->when($endDateTime, fn ($q, $end) =>
                    $q->where('part_sales.created_at', '<=', $end)
                )
                ->selectRaw("SUM(COALESCE(part_sale_details.cost_price, 0) * {$quantityExpression}) as total_cost", [])
                ->selectRaw("SUM(COALESCE(part_sale_details.selling_price, 0) * {$quantityExpression}) as total_revenue", [])
                ->selectRaw("SUM({$quantityExpression}) as total_quantity", [])
                ->selectRaw('COUNT(DISTINCT part_sales.id) as orders_count', [])
                ->first();

            return [
                'total_cost' => (float) ($row->total_cost ?? 0),
                'total_revenue' => (float) ($row->total_revenue ?? 0),
                'total_quantity' => (int) ($row->total_quantity ?? 0),
                'orders_count' => (int) ($row->orders_count ?? 0),
            ];
        });

        $totalCost = (float) ($summaryStats->total_cost ?? 0);
        $totalRevenue = (float) ($summaryStats->total_revenue ?? 0);
        $totalProfit = $totalRevenue - $totalCost;
        $totalQuantity = (int) ($summaryStats->total_quantity ?? 0);
        $ordersCount = (int) ($summaryStats->orders_count ?? 0);

        $summary = [
            'total_cost' => (int) $totalCost,
            'total_revenue' => (int) $totalRevenue,
            'total_profit' => (int) $totalProfit,
            'profit_margin' => $totalRevenue > 0 ? round(($totalProfit / $totalRevenue) * 100, 2) : 0,
            'average_profit_per_order' => $ordersCount > 0 ? (int) round($totalProfit / $ordersCount) : 0,
            'orders_count' => (int) $ordersCount,
            'items_sold' => (int) $totalQuantity,
        ];

        // Top performing parts
        $topPartsCacheKey = 'reports:part-sales-profit:top-parts:' . sha1(json_encode($baseCachePayload));
        $topParts = collect(Cache::remember($topPartsCacheKey, now()->addSeconds(45), function () use ($filters, $startDateTime, $endDateTime, $quantityExpression) {
            return PartSaleDetail::selectRaw('
                    part_sale_details.part_id,
                SUM(' . $quantityExpression . ') as total_quantity,
                SUM((COALESCE(part_sale_details.selling_price, 0) - COALESCE(part_sale_details.cost_price, 0)) * ' . $quantityExpression . ') as total_profit,
                    AVG((COALESCE(selling_price, 0) - COALESCE(cost_price, 0)) / NULLIF(COALESCE(cost_price, 1), 0) * 100) as avg_margin
                ', [])
                ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id', 'inner', false)
                ->when($filters['invoice'] ?? null, fn ($q, $invoice) =>
                    $q->where('part_sales.sale_number', 'like', '%' . $invoice . '%')
                )
                ->when($startDateTime, fn ($q, $start) =>
                    $q->where('part_sales.created_at', '>=', $start)
                )
                ->when($endDateTime, fn ($q, $end) =>
                    $q->where('part_sales.created_at', '<=', $end)
                )
                ->with('part:id,name,part_number')
                ->groupBy('part_sale_details.part_id')
                ->orderByDesc('total_profit')
                ->limit(10)
                ->get()
                ->map(function ($item) {
                    return [
                        'part_name' => $item->part->name ?? 'Unknown',
                        'part_number' => $item->part->part_number ?? 'N/A',
                        'total_quantity' => (int) $item->total_quantity,
                        'total_profit' => (int) $item->total_profit,
                        'avg_margin' => round($item->avg_margin, 2),
                    ];
                })
                ->all();
        }))->values();

        $payload = [
            'sales' => $sales,
            'summary' => $summary,
            'topParts' => $topParts,
            'filters' => $filters,
        ];
        return Inertia::render('Dashboard/Reports/PartSalesProfit', $payload);
    }

    /**
     * Export detailed profit report
     */
    public function export(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
            'invoice' => $request->input('invoice'),
        ];

        $quantityColumn = Schema::hasColumn('part_sale_details', 'quantity') ? 'quantity' : 'qty';
        $startDateTime = !empty($filters['start_date']) ? Carbon::parse($filters['start_date'])->startOfDay() : null;
        $endDateTime = !empty($filters['end_date']) ? Carbon::parse($filters['end_date'])->endOfDay() : null;

        $details = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id')
            ->leftJoin('parts', 'part_sale_details.part_id', '=', 'parts.id')
            ->select([
                'part_sales.created_at',
                'part_sales.sale_number',
                'parts.name as part_name',
                'parts.part_number',
                "part_sale_details.{$quantityColumn} as quantity",
                'part_sale_details.cost_price',
                'part_sale_details.selling_price',
            ])
            ->when($filters['invoice'] ?? null, fn ($query, $invoice) =>
                $query->where('part_sales.sale_number', 'like', '%' . $invoice . '%')
            )
            ->when($startDateTime, fn ($query, $start) =>
                $query->where('part_sales.created_at', '>=', $start)
            )
            ->when($endDateTime, fn ($query, $end) =>
                $query->where('part_sales.created_at', '<=', $end)
            )
            ->orderByDesc('part_sales.created_at')
            ->orderBy('part_sale_details.id');

        $filename = 'part-sales-profit-' . now()->format('Y-m-d_His') . '.csv';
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
                'Date',
                'Invoice Number',
                'Part Name',
                'Part Number',
                'Quantity',
                'Cost Price',
                'Selling Price',
                'Total Cost',
                'Total Revenue',
                'Profit',
                'Margin %',
            ]);

            $totalCost = 0;
            $totalRevenue = 0;
            $totalProfit = 0;

            foreach ($details->cursor() as $detail) {
                $quantity = (float) ($detail->quantity ?? 0);
                $costPrice = (float) ($detail->cost_price ?? 0);
                $sellingPrice = (float) ($detail->selling_price ?? 0);
                $lineCost = $costPrice * $quantity;
                $lineRevenue = $sellingPrice * $quantity;
                $profit = ($sellingPrice - $costPrice) * $quantity;

                $totalCost += $lineCost;
                $totalRevenue += $lineRevenue;
                $totalProfit += $profit;

                fputcsv($file, [
                    Carbon::parse($detail->created_at)->format('Y-m-d H:i:s'),
                    $safeCsvText($detail->sale_number),
                    $safeCsvText($detail->part_name),
                    $safeCsvText($detail->part_number),
                    $quantity,
                    $costPrice,
                    $sellingPrice,
                    $lineCost,
                    $lineRevenue,
                    $profit,
                    $lineRevenue > 0 ? round(($profit / $lineRevenue) * 100, 2) : 0,
                ]);
            }

            fputcsv($file, [
                'Totals',
                '',
                '',
                '',
                '',
                '',
                '',
                $totalCost,
                $totalRevenue,
                $totalProfit,
                '',
            ]);

            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }

    /**
     * Get profit breakdown by supplier
     */
    public function bySupplier(Request $request)
    {
        $filters = [
            'start_date' => $request->input('start_date'),
            'end_date' => $request->input('end_date'),
        ];

        $profitBySupplier = DB::table('part_sale_details')
            ->join('part_sales', 'part_sale_details.part_sale_id', '=', 'part_sales.id', 'inner', false)
            ->join('part_purchase_details', 'part_sale_details.source_purchase_detail_id', '=', 'part_purchase_details.id', 'inner', false)
            ->join('part_purchases', 'part_purchase_details.part_purchase_id', '=', 'part_purchases.id', 'inner', false)
            ->join('suppliers', 'part_purchases.supplier_id', '=', 'suppliers.id', 'inner', false)
            ->selectRaw('
                suppliers.id as supplier_id,
                suppliers.name as supplier_name,
                SUM((COALESCE(part_sale_details.selling_price, 0) - COALESCE(part_sale_details.cost_price, 0)) * COALESCE(part_sale_details.quantity, 0)) as total_profit,
                SUM(COALESCE(part_sale_details.cost_price, 0) * COALESCE(part_sale_details.quantity, 0)) as total_cost,
                SUM(COALESCE(part_sale_details.selling_price, 0) * COALESCE(part_sale_details.quantity, 0)) as total_revenue,
                COUNT(DISTINCT part_sales.id) as sales_count,
                SUM(COALESCE(part_sale_details.quantity, 0)) as items_sold
            ')
            ->when(!empty($filters['start_date']), fn ($q) =>
                $q->where('part_sales.created_at', '>=', Carbon::parse($filters['start_date'])->startOfDay())
            )
            ->when(!empty($filters['end_date']), fn ($q) =>
                $q->where('part_sales.created_at', '<=', Carbon::parse($filters['end_date'])->endOfDay())
            )
            ->groupBy('suppliers.id', 'suppliers.name')
            ->orderByDesc('total_profit')
            ->get()
            ->map(function ($item) {
                $item->total_profit = (int) $item->total_profit;
                $item->total_cost = (int) $item->total_cost;
                $item->total_revenue = (int) $item->total_revenue;
                $item->profit_margin = $item->total_revenue > 0
                    ? round(($item->total_profit / $item->total_revenue) * 100, 2)
                    : 0;
                return $item;
            });

        $payload = [
            'supplier_performance' => $profitBySupplier,
            'filters' => $filters,
        ];
        return response()->json($payload);
    }

}
