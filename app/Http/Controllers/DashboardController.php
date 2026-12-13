<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\CashTransaction;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $today = Carbon::today();
        $tomorrow = $today->copy()->addDay();
        $trendStart = $today->copy()->subDays(13);

        // Satu definisi tanggal selesai untuk kartu dan tren. Data lama yang
        // belum punya actual_finish_at memakai updated_at sebagai cadangan.
        $serviceFinishedAt = 'COALESCE(actual_finish_at, updated_at)';
        $serviceRevenueAmount = 'COALESCE(NULLIF(grand_total, 0), COALESCE(labor_cost, 0) + COALESCE(material_cost, 0), 0)';
        $partSaleDate = 'COALESCE(sale_date, created_at)';
        $partRevenueAmount = 'COALESCE(NULLIF(grand_total, 0), subtotal, 0)';

        $pendingOrders = ServiceOrder::where('status', 'pending')->count();
        $inProgressOrders = ServiceOrder::where('status', 'in_progress')->count();
        // Kartu Siap Diambil/Diingatkan: motor selesai menunggu diambil
        // ditambah penjualan part yang siap diberitahukan/diambil.
        $readyPickupOrders = ServiceOrder::where('status', ServiceOrder::STATUS_READY_TO_PICKUP)->count();
        $readyPickupSales = PartSale::whereIn('status', ['ready_to_notify', 'waiting_pickup'])->count();
        $readyPickupTotal = $readyPickupOrders + $readyPickupSales;
        $waitingStockSales = PartSale::where('status', 'waiting_stock')->count();

        $appointmentsTodayQuery = Appointment::query()
            ->whereIn('status', ['scheduled', 'confirmed'])
            ->whereBetween('scheduled_at', [$today, $tomorrow->copy()->subSecond()]);

        $appointmentsToday = (clone $appointmentsTodayQuery)->count();
        $todayAppointments = (clone $appointmentsTodayQuery)
            ->with([
                'customer:id,name',
                'vehicle:id,plate_number,brand,model',
                'mechanic:id,name',
            ])
            ->orderBy('scheduled_at')
            ->take(6)
            ->get()
            ->map(fn (Appointment $appointment) => [
                'id' => $appointment->id,
                'status' => $appointment->status,
                'scheduled_at' => $appointment->scheduled_at?->format('Y-m-d H:i:s'),
                'customer' => $appointment->customer?->name ?? 'Tanpa nama pelanggan',
                'vehicle' => $appointment->vehicle
                    ? trim(implode(' ', array_filter([
                        $appointment->vehicle->plate_number,
                        $appointment->vehicle->brand,
                        $appointment->vehicle->model,
                    ])))
                    : 'Kendaraan belum dicatat',
                'mechanic' => $appointment->mechanic?->name ?? 'Mekanik belum ditentukan',
            ])
            ->values();

        $completedServiceTodayQuery = ServiceOrder::query()
            ->where('status', 'completed')
            ->whereRaw("{$serviceFinishedAt} >= ?", [$today])
            ->whereRaw("{$serviceFinishedAt} < ?", [$tomorrow]);

        $completedOrdersToday = (clone $completedServiceTodayQuery)->count();
        $todayServiceRevenue = (int) (clone $completedServiceTodayQuery)
            ->sum(DB::raw($serviceRevenueAmount));

        $todayPartRevenue = (int) PartSale::query()
            ->where('status', 'completed')
            ->whereRaw("{$partSaleDate} >= ?", [$today->toDateString()])
            ->whereRaw("{$partSaleDate} < ?", [$tomorrow->toDateString()])
            ->sum(DB::raw($partRevenueAmount));

        // Mengikuti ringkasan modul kas: semua transaksi bertipe income pada
        // tanggal kejadiannya, dengan created_at sebagai cadangan data lama.
        $cashInToday = (int) CashTransaction::query()
            ->where('transaction_type', 'income')
            ->whereRaw('COALESCE(happened_at, created_at) >= ?', [$today])
            ->whereRaw('COALESCE(happened_at, created_at) < ?', [$tomorrow])
            ->sum('amount');

        // Definisi yang sama dengan laporan Pembayaran Tertunggak, ditulis
        // portabel untuk MySQL dan SQLite.
        $outstandingAmount = 'COALESCE(grand_total, total, 0) - COALESCE(paid_amount, 0)';
        $outstandingSummary = ServiceOrder::query()
            ->where('status', 'completed')
            ->whereRaw("{$outstandingAmount} > 0")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$outstandingAmount} > 0 THEN {$outstandingAmount} ELSE 0 END), 0) as total_outstanding, COUNT(*) as count_outstanding")
            ->first();

        $priorityServiceOrders = ServiceOrder::query()
            ->with(['customer:id,name', 'vehicle:id,plate_number,brand,model', 'mechanic:id,name'])
            ->whereIn('status', ['pending', 'in_progress', ServiceOrder::STATUS_READY_TO_PICKUP])
            ->orderByRaw("CASE status WHEN 'ready_to_pickup' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END")
            ->orderBy('created_at')
            ->take(6)
            ->get()
            ->map(fn (ServiceOrder $order) => [
                'key' => "service-order-{$order->id}",
                'kind' => 'service_order',
                'id' => $order->id,
                'reference' => $order->order_number,
                'status' => $order->status,
                // Urutan gabungan: part siap diberitahukan (0), motor siap
                // diambil (1), part menunggu diambil (2), order menunggu
                // (3), order dikerjakan (4).
                'priority' => match ($order->status) {
                    ServiceOrder::STATUS_READY_TO_PICKUP => 1,
                    'pending' => 3,
                    default => 4,
                },
                'action_label' => match ($order->status) {
                    ServiceOrder::STATUS_READY_TO_PICKUP => 'Siap diambil, hubungi pelanggan',
                    'pending' => 'Mulai dikerjakan',
                    default => 'Pantau pengerjaan',
                },
                'customer' => $order->customer?->name ?? 'Tanpa nama pelanggan',
                'context' => trim(implode(' · ', array_filter([
                    $order->vehicle?->plate_number,
                    $order->mechanic?->name ? 'Mekanik '.$order->mechanic->name : null,
                ]))) ?: 'Detail kendaraan dan mekanik belum lengkap',
                // Motor siap diambil dihitung menunggu sejak statusnya
                // berubah (updated_at); order lain sejak diterima.
                'since' => ($order->status === ServiceOrder::STATUS_READY_TO_PICKUP
                    ? $order->updated_at
                    : $order->created_at)?->format('Y-m-d H:i:s'),
            ]);

        $priorityPartSales = PartSale::query()
            ->with(['customer:id,name'])
            ->whereIn('status', ['ready_to_notify', 'waiting_pickup'])
            ->orderByRaw("CASE WHEN status = 'ready_to_notify' THEN 0 ELSE 1 END")
            ->orderBy('updated_at')
            ->take(6)
            ->get()
            ->map(fn (PartSale $sale) => [
                'key' => "part-sale-{$sale->id}",
                'kind' => 'part_sale',
                'id' => $sale->id,
                'reference' => $sale->sale_number,
                'status' => $sale->status,
                'priority' => $sale->status === 'ready_to_notify' ? 0 : 2,
                'action_label' => $sale->status === 'ready_to_notify' ? 'Beri tahu pelanggan' : 'Menunggu diambil',
                'customer' => $sale->customer?->name ?? 'Tanpa nama pelanggan',
                'context' => 'Penjualan sparepart siap diserahkan',
                'since' => $sale->updated_at?->format('Y-m-d H:i:s'),
            ]);

        $priorityQueue = $priorityPartSales
            ->concat($priorityServiceOrders)
            ->sortBy([
                ['priority', 'asc'],
                ['since', 'asc'],
            ])
            ->take(6)
            ->values();

        $urgentLowStockParts = Part::query()
            ->where('status', 'active')
            ->whereColumn('stock', '<=', 'reorder_level')
            ->orderByRaw('(reorder_level - stock) DESC')
            ->take(5)
            ->get(['id', 'name', 'stock', 'reorder_level'])
            ->map(fn (Part $part) => [
                'id' => $part->id,
                'name' => $part->name,
                'stock' => (int) $part->stock,
                'reorder_level' => (int) $part->reorder_level,
            ])
            ->values();

        $serviceRevenueByDate = ServiceOrder::query()
            ->where('status', 'completed')
            ->whereRaw("{$serviceFinishedAt} >= ?", [$trendStart])
            ->whereRaw("{$serviceFinishedAt} < ?", [$tomorrow])
            ->selectRaw("DATE({$serviceFinishedAt}) as date, SUM({$serviceRevenueAmount}) as total")
            ->groupBy('date')
            ->pluck('total', 'date');

        $partRevenueByDate = PartSale::query()
            ->where('status', 'completed')
            ->whereRaw("{$partSaleDate} >= ?", [$trendStart->toDateString()])
            ->whereRaw("{$partSaleDate} < ?", [$tomorrow->toDateString()])
            ->selectRaw("DATE({$partSaleDate}) as date, SUM({$partRevenueAmount}) as total")
            ->groupBy('date')
            ->pluck('total', 'date');

        $revenueTrend = collect(range(0, 13))
            ->map(function (int $offset) use ($trendStart, $serviceRevenueByDate, $partRevenueByDate) {
                $date = $trendStart->copy()->addDays($offset);
                $dateKey = $date->toDateString();
                $serviceTotal = (int) ($serviceRevenueByDate[$dateKey] ?? 0);
                $partTotal = (int) ($partRevenueByDate[$dateKey] ?? 0);

                return [
                    'date' => $dateKey,
                    'label' => $date->copy()->locale('id')->translatedFormat('d M'),
                    'service_total' => $serviceTotal,
                    'part_total' => $partTotal,
                    'total' => $serviceTotal + $partTotal,
                ];
            })
            ->values();

        return Inertia::render('Dashboard/Index', [
            'revenueTrend' => $revenueTrend,
            'workshop' => [
                'date' => $today->toDateString(),
                'pendingOrders' => $pendingOrders,
                'inProgressOrders' => $inProgressOrders,
                'readyPickupOrders' => $readyPickupOrders,
                'readyPickupSales' => $readyPickupSales,
                'readyPickupTotal' => $readyPickupTotal,
                'waitingStockSales' => $waitingStockSales,
                'appointmentsToday' => $appointmentsToday,
                'todayAppointments' => $todayAppointments,
                'completedOrdersToday' => $completedOrdersToday,
                'todayServiceRevenue' => $todayServiceRevenue,
                'todayPartRevenue' => $todayPartRevenue,
                'todayRevenue' => $todayServiceRevenue + $todayPartRevenue,
                'cashInToday' => $cashInToday,
                'outstandingAmount' => (int) ($outstandingSummary->total_outstanding ?? 0),
                'outstandingCount' => (int) ($outstandingSummary->count_outstanding ?? 0),
                'activeMechanics' => Mechanic::where('status', 'active')->count(),
                'totalMechanics' => Mechanic::count(),
                'priorityQueue' => $priorityQueue,
                'urgentLowStockParts' => $urgentLowStockParts,
            ],
        ]);
    }
}
