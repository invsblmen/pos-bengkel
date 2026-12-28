<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\CashTransaction;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use App\Http\Controllers\Reports\FinancialReportDefinitions;
use App\Support\JakartaTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    use FinancialReportDefinitions;

    public function index(\Illuminate\Http\Request $request)
    {
        $managerial = $request->user() && ($request->user()->can('reports-access') || $request->user()->isSuperAdmin());
        $today = $this->jakartaToday();
        $tomorrow = $today->copy()->addDay();
        $pendingOrders = ServiceOrder::where('status', 'pending')->count();
        $inProgressOrders = ServiceOrder::where('status', 'in_progress')->count();
        // Kartu Siap Diambil/Diingatkan: motor selesai menunggu diambil
        // ditambah penjualan part yang siap diberitahukan/diambil.
        $readyPickupOrders = ServiceOrder::where('status', ServiceOrder::STATUS_READY_TO_PICKUP)->count();
        $readyPickupSales = PartSale::whereIn('status', ['ready_to_notify', 'waiting_pickup'])->count();
        $readyPickupTotal = $readyPickupOrders + $readyPickupSales;
        $waitingStockSales = PartSale::where('status', 'waiting_stock')->count();

        $appointmentsTodayQuery = Appointment::query()
            ->whereIn('status', Appointment::CAPACITY_STATUSES)
            ->whereDate('scheduled_at', $today->toDateString());

        $appointmentsToday = (clone $appointmentsTodayQuery)->count();
        $todayAppointments = (clone $appointmentsTodayQuery)
            ->with([
                'customer:id,name',
                'vehicle:id,plate_number,brand,model',
            ])
            ->orderBy('scheduled_at')
            ->take(6)
            ->get()
            ->map(fn (Appointment $appointment) => [
                'id' => $appointment->id,
                'status' => $appointment->status,
                'scheduled_at' => $appointment->scheduled_at?->format('Y-m-d H:i:s'),
                'customer' => $appointment->customer?->name
                    ?? $appointment->guest_name
                    ?? $appointment->deliverer_name
                    ?? 'Tanpa nama pelanggan',
                'vehicle' => $appointment->vehicle
                    ? trim(implode(' ', array_filter([
                        $appointment->vehicle->plate_number,
                        $appointment->vehicle->brand,
                        $appointment->vehicle->model,
                    ])))
                    : ($appointment->plate_number ?: 'Kendaraan belum dicatat'),
            ])
            ->values();

        // Bentuk rentang agar indeks (status, actual_finish_at) dan
        // (status, updated_at) terpakai, bukan COALESCE di WHERE.
        $completedOrdersToday = ServiceOrder::query()
            ->where('status', 'completed')
            ->where(fn ($q) => $q
                ->where(fn ($w) => $w->where('actual_finish_at', '>=', $today)->where('actual_finish_at', '<', $tomorrow))
                ->orWhere(fn ($w) => $w->whereNull('actual_finish_at')
                    ->where('updated_at', '>=', $today)->where('updated_at', '<', $tomorrow)))
            ->count();
        // Agregat keuangan memindai riwayat penuh (169 ribu order) dan
        // hasilnya kecil; cache 60 detik per tanggal Jakarta + peran,
        // pola sama seperti stats list order servis. Hitungan
        // operasional di atas/bawah tetap live. Definisi tidak berubah.
        $financial = Cache::remember(
            'dashboard:financial:' . $today->toDateString() . ':' . ($managerial ? 'manajerial' : 'kasir'),
            60,
            fn () => $this->dashboardFinancial($managerial, $today)
        );
        $todayServiceRevenue = $financial['todayServiceRevenue'];
        $todayPartRevenue = $financial['todayPartRevenue'];
        $cashInToday = $financial['cashInToday'];
        $penerimaanHariIni = $financial['penerimaanHariIni'];
        $tertunggak = $financial['tertunggak'];
        $uangMuka = $financial['uangMuka'];
        $utangSupplier = $financial['utangSupplier'];
        $penerimaanLama = $financial['penerimaanLama'];
        $periods = $financial['periods'];
        $revenueTrend = $financial['revenueTrend'];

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

        return Inertia::render('Dashboard/Index', [
            ...($managerial ? ['revenueTrend' => $revenueTrend] : []),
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
                ...($managerial ? [
                    'todayServiceRevenue' => $todayServiceRevenue,
                    'todayPartRevenue' => $todayPartRevenue,
                    'todayRevenue' => $todayServiceRevenue + $todayPartRevenue,
                ] : []),
                'cashInToday' => $cashInToday,
                'manualCashInToday' => $cashInToday,
                'paymentRecordsAvailable' => $penerimaanHariIni !== null,
                'penerimaanTunaiHariIni' => $penerimaanHariIni['tunai'] ?? null,
                'penerimaanNonTunaiHariIni' => $penerimaanHariIni['non_tunai'] ?? null,
                'penerimaanHariIni' => $penerimaanHariIni['total'] ?? null,
                'kembalianHariIni' => $penerimaanHariIni['kembalian'] ?? null,
                'tunaiDiterimaHariIni' => $penerimaanHariIni['cash_received'] ?? null,
                'pembayaranSupplierHariIni' => $penerimaanHariIni['pembayaran_supplier'] ?? null,
                'penerimaanLamaTakTerperinci' => $penerimaanLama['total_masuk'],
                'saldoLaciFisik' => $managerial ? $financial['saldoLaciFisik'] : null,
                'canViewManagerial' => $managerial,
                'outstandingAmount' => $tertunggak['total'],
                'outstandingCount' => $tertunggak['count'],
                'tertunggak' => $tertunggak,
                'uangMuka' => $uangMuka,
                'uangMukaAmount' => $uangMuka['total'],
                'utangSupplier' => $managerial ? $utangSupplier : null,
                'utangSupplierAmount' => $managerial ? $utangSupplier['total'] : null,
                'definisiKeuangan' => $this->definisiKeuangan(),
                'activeMechanics' => Mechanic::where('status', 'active')->count(),
                'totalMechanics' => Mechanic::count(),
                'priorityQueue' => $priorityQueue,
                'urgentLowStockParts' => $urgentLowStockParts,
                'periods' => $periods,
            ],
        ]);
    }

    // Seluruh agregat keuangan dashboard dalam satu hasil cache.
    private function dashboardFinancial(bool $managerial, Carbon $today): array
    {
        $tomorrow = $today->copy()->addDay();
        $trendStart = $today->copy()->subDays(13);
        $serviceRevenueAt = $this->serviceRevenueAtExpression('service_orders');
        $serviceRevenueAmount = $this->grandTotalExpression('service_orders', 'total');
        $partSaleDate = $this->partSaleDeliveredAtExpression('part_sales');
        $partRevenueAmount = $this->grandTotalExpression('part_sales', 'subtotal');

        // Pendapatan hanya manajerial (keputusan Dany 2026-12-17): untuk
        // kasir angkanya tidak dihitung dan tidak dikirim ke browser.
        $todayServiceRevenue = $managerial ? (int) ServiceOrder::query()
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$serviceRevenueAt} >= ?", [$today])
            ->whereRaw("{$serviceRevenueAt} < ?", [$tomorrow])
            ->sum(DB::raw($serviceRevenueAmount)) : 0;

        $todayPartRevenue = $managerial ? (int) PartSale::query()
            ->where('status', 'completed')
            ->whereRaw("{$partSaleDate} >= ?", [$today->toDateString()])
            ->whereRaw("{$partSaleDate} < ?", [$tomorrow->toDateString()])
            ->sum(DB::raw($partRevenueAmount)) : 0;

        // Mengikuti ringkasan modul kas: semua transaksi bertipe income pada
        // tanggal kejadiannya, dengan created_at sebagai cadangan data lama.
        $cashInToday = (int) CashTransaction::query()
            ->where('transaction_type', 'income')
            ->whereRaw(JakartaTime::cashEventAtExpression() . ' >= ?', [$today])
            ->whereRaw(JakartaTime::cashEventAtExpression() . ' < ?', [$tomorrow])
            ->sum('amount');

        // Definisi keuangan bersama laporan: penerimaan hari ini dari
        // payment_records (null jujur bila tabel belum ada), tertunggak
        // siap diambil/diserahkan, uang muka, dan utang supplier terpisah.
        $penerimaanHariIni = $this->penerimaanSummary($today, $tomorrow);
        $tertunggak = $this->tertunggakSummary();
        $uangMuka = $this->uangMukaSummary();
        $utangSupplier = $this->utangSupplierSummary();
        $penerimaanLama = $this->penerimaanLamaTakTerperinci();

        $serviceRevenueByDate = $managerial ? ServiceOrder::query()
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$serviceRevenueAt} >= ?", [$trendStart])
            ->whereRaw("{$serviceRevenueAt} < ?", [$tomorrow])
            ->selectRaw("DATE({$serviceRevenueAt}) as date, SUM({$serviceRevenueAmount}) as total")
            ->groupBy('date')
            ->pluck('total', 'date') : collect();

        $partRevenueByDate = $managerial ? PartSale::query()
            ->where('status', 'completed')
            ->whereRaw("{$partSaleDate} >= ?", [$trendStart->toDateString()])
            ->whereRaw("{$partSaleDate} < ?", [$tomorrow->toDateString()])
            ->selectRaw("DATE({$partSaleDate}) as date, SUM({$partRevenueAmount}) as total")
            ->groupBy('date')
            ->pluck('total', 'date') : collect();

        // Pemilih periode dashboard: rentang kalender Asia/Jakarta yang
        // selalu berakhir besok (hari ini ikut terhitung sebagian).
        // Definisi angkanya sama persis dengan angka hari ini di atas;
        // pendapatan tetap hanya dihitung untuk manajerial.
        $periodStarts = [
            'hari-ini' => ['Hari Ini', $today],
            'bulan-ini' => ['Bulan Ini', $today->copy()->startOfMonth()],
            'kuartal-ini' => ['Kuartal Ini', $today->copy()->startOfQuarter()],
            'tahun-berjalan' => ['Tahun Berjalan', $today->copy()->startOfYear()],
        ];
        // Empat periode bersarang dihitung satu lintasan per metrik
        // (SUM/COUNT bersyarat), bukan empat query per metrik; rentang
        // terpanjang tahun berjalan, semua berakhir besok.
        $yearStart = $periodStarts['tahun-berjalan'][1];
        $conditional = function (string $dateExpression, bool $dateOnly = false) use ($periodStarts) {
            $bindings = [];
            $selects = [];
            foreach ($periodStarts as $key => [, $start]) {
                $alias = str_replace('-', '_', $key);
                $selects[] = "COALESCE(SUM(CASE WHEN {$dateExpression} >= ? THEN %s ELSE 0 END), 0) as {$alias}";
                $bindings[] = $dateOnly ? $start->toDateString() : $start;
            }

            return [$selects, $bindings];
        };
        $periodMetric = function ($query, string $dateExpression, string $valueExpression, bool $dateOnly = false) use ($conditional, $tomorrow) {
            [$selects, $bindings] = $conditional($dateExpression, $dateOnly);
            $selects = array_map(fn ($select) => sprintf($select, $valueExpression), $selects);
            $row = $query->whereRaw("{$dateExpression} < ?", [$dateOnly ? $tomorrow->toDateString() : $tomorrow])
                ->selectRaw(implode(', ', $selects), $bindings)->first();

            return [
                'hari-ini' => (int) ($row->hari_ini ?? 0),
                'bulan-ini' => (int) ($row->bulan_ini ?? 0),
                'kuartal-ini' => (int) ($row->kuartal_ini ?? 0),
                'tahun-berjalan' => (int) ($row->tahun_berjalan ?? 0),
            ];
        };
        $completedByPeriod = $periodMetric(
            ServiceOrder::query()->where('status', 'completed')
                ->whereRaw('COALESCE(actual_finish_at, updated_at) >= ?', [$yearStart]),
            'COALESCE(actual_finish_at, updated_at)', '1'
        );
        $appointmentsByPeriod = $periodMetric(
            Appointment::query()->whereIn('status', Appointment::CAPACITY_STATUSES)
                ->where('scheduled_at', '>=', $yearStart),
            'scheduled_at', '1'
        );
        $cashByPeriod = $periodMetric(
            CashTransaction::query()->where('transaction_type', 'income')
                ->whereRaw(JakartaTime::cashEventAtExpression() . ' >= ?', [$yearStart]),
            JakartaTime::cashEventAtExpression(), 'amount'
        );
        $serviceRevenueByPeriod = $managerial ? $periodMetric(
            ServiceOrder::query()->whereIn('status', $this->serviceRevenueStatuses())
                ->whereRaw("{$serviceRevenueAt} >= ?", [$yearStart]),
            $serviceRevenueAt, $serviceRevenueAmount
        ) : null;
        $partRevenueByPeriod = $managerial ? $periodMetric(
            PartSale::query()->where('status', 'completed')
                ->whereRaw("{$partSaleDate} >= ?", [$yearStart->toDateString()]),
            $partSaleDate, $partRevenueAmount, true
        ) : null;

        $periods = [];
        foreach ($periodStarts as $key => [$label, $start]) {
            $penerimaan = $key === 'hari-ini'
                ? $penerimaanHariIni
                : $this->penerimaanSummary($start, $tomorrow);
            $periods[$key] = [
                'key' => $key,
                'label' => $label,
                'start' => $start->toDateString(),
                'end' => $today->toDateString(),
                'completedOrders' => $completedByPeriod[$key],
                'appointments' => $appointmentsByPeriod[$key],
                'cashIn' => $cashByPeriod[$key],
                'penerimaanTunai' => $penerimaan['tunai'] ?? null,
                'penerimaanNonTunai' => $penerimaan['non_tunai'] ?? null,
                'penerimaan' => $penerimaan['total'] ?? null,
                'kembalian' => $penerimaan['kembalian'] ?? null,
                ...($managerial ? [
                    'serviceRevenue' => $serviceRevenueByPeriod[$key],
                    'partRevenue' => $partRevenueByPeriod[$key],
                    'revenue' => $serviceRevenueByPeriod[$key] + $partRevenueByPeriod[$key],
                ] : []),
            ];
        }

        $revenueTrend = $managerial ? collect(range(0, 13))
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
            ->values() : null;

        return [
            'todayServiceRevenue' => $todayServiceRevenue,
            'todayPartRevenue' => $todayPartRevenue,
            'cashInToday' => $cashInToday,
            'penerimaanHariIni' => $penerimaanHariIni,
            'tertunggak' => $tertunggak,
            'uangMuka' => $uangMuka,
            'utangSupplier' => $utangSupplier,
            'penerimaanLama' => $penerimaanLama,
            'periods' => $periods,
            'revenueTrend' => $revenueTrend,
            'saldoLaciFisik' => $managerial ? $this->saldoLaciFisik() : null,
        ];
    }
}
