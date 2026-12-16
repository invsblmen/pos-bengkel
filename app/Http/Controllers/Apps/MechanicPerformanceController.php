<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Mechanic;
use App\Models\ServiceOrder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MechanicPerformanceController extends Controller
{
    // Penghasilan dan komisi mekanik hanya manajerial (keputusan
    // Dany 2026-12-16): reports-access atau super-admin. Server
    // tidak mengirim angkanya ke non-manajerial, termasuk ekspor.
    private function canViewManagerial(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->can('reports-access') || $user->isSuperAdmin());
    }

    /**
     * Display mechanic performance dashboard
     */
    public function dashboard(Request $request)
    {
        $managerial = $this->canViewManagerial($request);
        $mechanics = Mechanic::with(['serviceOrders' => function ($query) {
            $query->withCount('details');
        }])
        ->get()
        ->map(function ($mechanic) use ($managerial) {
            $row = [
                'id' => $mechanic->id,
                'name' => $mechanic->name,
                'specialty' => $mechanic->specialty,
                'phone' => $mechanic->phone,
                'status' => $mechanic->status,
                'total_service_orders' => $mechanic->serviceOrders->count(),
                'completed_orders' => $mechanic->serviceOrders->where('status', 'completed')->count(),
                'pending_orders' => $mechanic->serviceOrders->where('status', 'pending')->count(),
                'in_progress_orders' => $mechanic->serviceOrders->where('status', 'in_progress')->count(),
                'total_earnings' => $mechanic->serviceOrders->sum('total'),
                'total_labor_cost' => $mechanic->serviceOrders->sum('labor_cost'),
                'average_order_value' => $mechanic->serviceOrders->count() > 0
                    ? round($mechanic->serviceOrders->sum('total') / $mechanic->serviceOrders->count())
                    : 0,
                'completion_rate' => $mechanic->serviceOrders->count() > 0
                    ? round(($mechanic->serviceOrders->where('status', 'completed')->count() / $mechanic->serviceOrders->count()) * 100, 2)
                    : 0,
            ];
            if (!$managerial) {
                unset($row['total_earnings'], $row['total_labor_cost'], $row['average_order_value']);
            }

            return $row;
        });

        // Calculate summary stats
        $totalMechanics = $mechanics->count();
        $totalServiceOrders = ServiceOrder::count();
        $totalEarnings = $managerial ? $mechanics->sum('total_earnings') : 0;
        $averageEarningsPerMechanic = $totalMechanics > 0 ? round($totalEarnings / $totalMechanics) : 0;

        $summary = [
            'total_mechanics' => $totalMechanics,
            'total_service_orders' => $totalServiceOrders,
        ];
        if ($managerial) {
            $summary['total_earnings'] = $totalEarnings;
            $summary['average_earnings_per_mechanic'] = $averageEarningsPerMechanic;
        }

        return inertia('Dashboard/Mechanics/Dashboard', [
            'mechanics' => $mechanics->sortByDesc($managerial ? 'total_earnings' : 'total_service_orders')->values(),
            'summary' => $summary,
            'can_view_managerial' => $managerial,
        ]);
    }

    /**
     * Display detailed performance for single mechanic
     */
    public function show(Request $request, $id)
    {
        $managerial = $this->canViewManagerial($request);
        $mechanic = Mechanic::with(['serviceOrders.customer', 'serviceOrders.vehicle', 'serviceOrders.details'])
            ->findOrFail($id);

        $serviceOrders = $mechanic->serviceOrders()->with('customer', 'vehicle', 'details')->paginate(20);

        // Calculate statistics
        $stats = [
            'total_orders' => $mechanic->serviceOrders->count(),
            'completed_orders' => $mechanic->serviceOrders->where('status', 'completed')->count(),
            'pending_orders' => $mechanic->serviceOrders->where('status', 'pending')->count(),
            'in_progress_orders' => $mechanic->serviceOrders->where('status', 'in_progress')->count(),
            'total_earnings' => $mechanic->serviceOrders->sum('total'),
            'total_labor_cost' => $mechanic->serviceOrders->sum('labor_cost'),
            'average_labor_cost' => $mechanic->serviceOrders->count() > 0
                ? round($mechanic->serviceOrders->sum('labor_cost') / $mechanic->serviceOrders->count())
                : 0,
            'average_order_value' => $mechanic->serviceOrders->count() > 0
                ? round($mechanic->serviceOrders->sum('total') / $mechanic->serviceOrders->count())
                : 0,
            'completion_rate' => $mechanic->serviceOrders->count() > 0
                ? round(($mechanic->serviceOrders->where('status', 'completed')->count() / $mechanic->serviceOrders->count()) * 100, 2)
                : 0,
        ];

        // Tren penghasilan bulanan; ekspresi bulan sadar driver agar
        // lab SQLite dan MySQL Herd sama-sama jalan.
        $monthExpression = DB::connection()->getDriverName() === 'sqlite'
            ? "strftime('%Y-%m', created_at)"
            : 'DATE_FORMAT(created_at, "%Y-%m")';
        $monthlyEarnings = $managerial ? $mechanic->serviceOrders()
            ->selectRaw("{$monthExpression} as month, SUM(total) as earnings")
            ->where('status', 'completed')
            ->groupByRaw($monthExpression)
            ->orderBy('month')
            ->limit(12)
            ->pluck('earnings', 'month')
            ->toArray() : [];

        if (!$managerial) {
            unset($stats['total_earnings'], $stats['total_labor_cost'], $stats['average_labor_cost'], $stats['average_order_value']);
            $monthlyEarnings = [];
            $serviceOrders->getCollection()->transform(function ($order) {
                $row = $order->toArray();
                unset($row['total'], $row['labor_cost'], $row['subtotal'], $row['grand_total']);

                return $row;
            });
        }

        $mechanicPayload = $mechanic->only(['id', 'name', 'phone', 'employee_number', 'source_code', 'status', 'specialty']);
        if ($managerial) {
            $mechanicPayload['hourly_rate'] = $mechanic->hourly_rate;
            $mechanicPayload['commission_percentage'] = $mechanic->commission_percentage !== null
                ? (float) $mechanic->commission_percentage : null;
        }

        return inertia('Dashboard/Mechanics/Performance', [
            'mechanic' => $mechanicPayload,
            'service_orders' => $serviceOrders,
            'stats' => $stats,
            'monthly_earnings' => $monthlyEarnings,
            'can_view_managerial' => $managerial,
        ]);
    }

    /**
     * Export mechanic performance report
     */
    public function export(Request $request)
    {
        $managerial = $this->canViewManagerial($request);
        $mechanics = Mechanic::with(['serviceOrders'])
            ->get()
            ->map(function ($mechanic) use ($managerial) {
                $row = [
                    'name' => $mechanic->name,
                    'specialty' => $mechanic->specialty,
                    'total_orders' => $mechanic->serviceOrders->count(),
                    'completed_orders' => $mechanic->serviceOrders->where('status', 'completed')->count(),
                    'completion_rate' => $mechanic->serviceOrders->count() > 0
                        ? round(($mechanic->serviceOrders->where('status', 'completed')->count() / $mechanic->serviceOrders->count()) * 100, 2)
                        : 0,
                ];
                if ($managerial) {
                    $row['total_earnings'] = $mechanic->serviceOrders->sum('total');
                }

                return $row;
            });

        // Return CSV or JSON based on request
        if ($request->get('format') === 'csv') {
            return $this->exportCSV($mechanics, $managerial);
        }

        return response()->json($mechanics);
    }

    /**
     * Export as CSV
     */
    private function exportCSV($mechanics, bool $managerial = false)
    {
        $filename = 'mechanic_performance_' . now()->format('Y-m-d_His') . '.csv';

        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=$filename",
        ];

        $callback = function () use ($mechanics, $managerial) {
            $file = fopen('php://output', 'w');
            fputcsv($file, $managerial
                ? ['Nama', 'Spesialisasi', 'Total Pesanan', 'Pesanan Selesai', 'Total Penghasilan', 'Tingkat Selesai']
                : ['Nama', 'Spesialisasi', 'Total Pesanan', 'Pesanan Selesai', 'Tingkat Selesai']);

            foreach ($mechanics as $mechanic) {
                $row = [
                    $mechanic['name'],
                    $mechanic['specialty'],
                    $mechanic['total_orders'],
                    $mechanic['completed_orders'],
                ];
                if ($managerial) {
                    $row[] = $mechanic['total_earnings'];
                }
                $row[] = $mechanic['completion_rate'] . '%';
                fputcsv($file, $row);
            }

            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }
}
