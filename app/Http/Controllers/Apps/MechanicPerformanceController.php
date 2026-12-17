<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Mechanic;
use App\Models\ServiceOrder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Papan beban kerja mekanik (keputusan Dany 2026-12-17): tanpa angka
 * uang untuk siapa pun, angka uang hanya di Produktivitas/Gaji.
 * Beban aktif adalah keadaan saat ini; selesai dan batal dihitung pada
 * periode terpilih (bawaan hari ini).
 */
class MechanicPerformanceController extends Controller
{
    private const ACTIVE_STATUSES = [
        ServiceOrder::STATUS_PENDING,
        ServiceOrder::STATUS_IN_PROGRESS,
        ServiceOrder::STATUS_READY_TO_PICKUP,
    ];

    /** @return array{start_date: string, end_date: string, start: Carbon, end: Carbon} */
    private function period(Request $request): array
    {
        $validated = $request->validate([
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'end_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:start_date'],
        ], [
            'start_date.date_format' => 'Tanggal mulai harus berformat tahun-bulan-tanggal.',
            'end_date.date_format' => 'Tanggal akhir harus berformat tahun-bulan-tanggal.',
            'end_date.after_or_equal' => 'Tanggal akhir tidak boleh sebelum tanggal mulai.',
        ]);

        $start = $validated['start_date'] ?? $validated['end_date'] ?? now()->toDateString();
        $end = $validated['end_date'] ?? $start;

        return [
            'start_date' => $start,
            'end_date' => $end,
            'start' => Carbon::parse($start)->startOfDay(),
            'end' => Carbon::parse($end)->endOfDay(),
        ];
    }

    /**
     * Agregat beban per mekanik dalam satu query SQL. Selesai memakai
     * actual_finish_at (cadangan siap-diambil, lalu updated_at untuk
     * data lama); batal memakai updated_at karena tidak ada kolom
     * waktu batal dan status batal terminal.
     *
     * @return Collection<int|string, array<string, int>> kunci mechanic_id, '' untuk tanpa mekanik
     */
    private function workloadByMechanic(array $period): Collection
    {
        $finishedAt = 'COALESCE(actual_finish_at, ready_to_pickup_at, updated_at)';
        $start = $period['start']->toDateTimeString();
        $end = $period['end']->toDateTimeString();

        return ServiceOrder::query()
            ->selectRaw('mechanic_id')
            ->selectRaw("SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders")
            ->selectRaw("SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_orders")
            ->selectRaw("SUM(CASE WHEN status = 'ready_to_pickup' THEN 1 ELSE 0 END) as ready_orders")
            ->selectRaw("SUM(CASE WHEN status = 'completed' AND {$finishedAt} BETWEEN ? AND ? THEN 1 ELSE 0 END) as completed_orders", [$start, $end])
            ->selectRaw("SUM(CASE WHEN status = 'cancelled' AND updated_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as cancelled_orders", [$start, $end])
            ->where(function ($query) use ($finishedAt, $start, $end) {
                $query->whereIn('status', self::ACTIVE_STATUSES)
                    ->orWhere(function ($query) use ($finishedAt, $start, $end) {
                        $query->where('status', ServiceOrder::STATUS_COMPLETED)
                            ->whereRaw("{$finishedAt} BETWEEN ? AND ?", [$start, $end]);
                    })
                    ->orWhere(function ($query) use ($start, $end) {
                        $query->where('status', ServiceOrder::STATUS_CANCELLED)
                            ->whereBetween('updated_at', [$start, $end]);
                    });
            })
            ->groupBy('mechanic_id')
            ->get()
            ->mapWithKeys(fn ($row) => [
                $row->mechanic_id ?? '' => $this->counts($row),
            ]);
    }

    /** @return array<string, int> */
    private function counts(?object $row): array
    {
        $pending = (int) ($row->pending_orders ?? 0);
        $inProgress = (int) ($row->in_progress_orders ?? 0);
        $ready = (int) ($row->ready_orders ?? 0);

        return [
            'pending_orders' => $pending,
            'in_progress_orders' => $inProgress,
            'ready_orders' => $ready,
            'active_orders' => $pending + $inProgress + $ready,
            'completed_orders' => (int) ($row->completed_orders ?? 0),
            'cancelled_orders' => (int) ($row->cancelled_orders ?? 0),
        ];
    }

    /**
     * Baris papan: semua mekanik aktif (termasuk yang sepi), mekanik
     * nonaktif hanya bila punya beban/selesai/batal pada periode, dan
     * ember Tanpa Mekanik selalu tampil agar total rekonsiliasi.
     */
    private function workloadRows(array $period): array
    {
        $byMechanic = $this->workloadByMechanic($period);
        $loadedIds = $byMechanic->keys()->filter(fn ($id) => $id !== '')->all();

        $mechanics = Mechanic::query()
            ->select(['id', 'name', 'status', 'specialization'])
            ->where(function ($query) use ($loadedIds) {
                $query->where('status', 'active')->orWhereIn('id', $loadedIds);
            })
            ->get();

        $rows = $mechanics->map(fn (Mechanic $mechanic) => array_merge([
            'id' => $mechanic->id,
            'name' => $mechanic->name,
            'status' => $mechanic->status ?: 'active',
            'specialization' => array_values($mechanic->specialization ?? []),
        ], $byMechanic->get($mechanic->id, $this->counts(null))))
            ->sortBy([
                fn ($a, $b) => $b['active_orders'] <=> $a['active_orders'],
                fn ($a, $b) => $b['completed_orders'] <=> $a['completed_orders'],
                fn ($a, $b) => strcasecmp($a['name'], $b['name']),
            ])
            ->values()
            ->all();

        $rows[] = array_merge([
            'id' => null,
            'name' => 'Tanpa Mekanik',
            'status' => null,
            'specialization' => [],
        ], $byMechanic->get('', $this->counts(null)));

        return $rows;
    }

    private function summary(array $rows): array
    {
        $summary = [
            'active_mechanics' => collect($rows)->where('status', 'active')->count(),
        ];
        foreach (['pending_orders', 'in_progress_orders', 'ready_orders', 'active_orders', 'completed_orders', 'cancelled_orders'] as $key) {
            $summary[$key] = collect($rows)->sum($key);
        }

        return $summary;
    }

    public function dashboard(Request $request)
    {
        $period = $this->period($request);
        $rows = $this->workloadRows($period);

        return inertia('Dashboard/Mechanics/Dashboard', [
            'mechanics' => $rows,
            'summary' => $this->summary($rows),
            'filters' => [
                'start_date' => $period['start_date'],
                'end_date' => $period['end_date'],
            ],
        ]);
    }

    public function show(Request $request, $id)
    {
        $period = $this->period($request);
        $unassigned = $id === 'tanpa-mekanik';
        $mechanic = $unassigned ? null : Mechanic::query()
            ->select(['id', 'name', 'status', 'specialization'])
            ->findOrFail($id);

        $stats = $this->workloadByMechanic($period)
            ->get($unassigned ? '' : $mechanic->id, $this->counts(null));

        // Hanya kolom yang ditampilkan; pelanggan dan rincian order
        // tidak pernah dikirim halaman ini.
        $activeOrders = ServiceOrder::query()
            ->leftJoin('vehicles', 'vehicles.id', '=', 'service_orders.vehicle_id')
            ->leftJoin('vehicle_types', 'vehicle_types.id', '=', 'vehicles.vehicle_type_id')
            ->when($unassigned,
                fn ($query) => $query->whereNull('service_orders.mechanic_id'),
                fn ($query) => $query->where('service_orders.mechanic_id', $mechanic->id))
            ->whereIn('service_orders.status', self::ACTIVE_STATUSES)
            ->orderBy('service_orders.created_at')
            ->orderBy('service_orders.id')
            ->select([
                'service_orders.id', 'service_orders.order_number', 'service_orders.status',
                'service_orders.created_at', 'service_orders.ready_to_pickup_at',
                'vehicles.plate_number',
                'vehicles.brand as vehicle_brand', 'vehicles.model as vehicle_model',
                'vehicle_types.brand as type_brand', 'vehicle_types.model as type_model',
                'vehicle_types.variant as type_variant',
            ])
            ->paginate(20)
            ->withQueryString()
            ->through(fn ($order) => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status,
                'plate_number' => $order->plate_number,
                'vehicle_type' => trim(implode(' ', array_filter([
                    $order->type_brand ?: $order->vehicle_brand,
                    $order->type_model ?: $order->vehicle_model,
                    $order->type_variant,
                ]))) ?: null,
                'created_at' => $order->created_at?->toDateTimeString(),
                'ready_to_pickup_at' => $order->ready_to_pickup_at?->toDateTimeString(),
            ]);

        return inertia('Dashboard/Mechanics/Performance', [
            'mechanic' => [
                'id' => $mechanic?->id,
                'name' => $mechanic?->name ?? 'Tanpa Mekanik',
                'status' => $mechanic ? ($mechanic->status ?: 'active') : null,
                'specialization' => array_values($mechanic?->specialization ?? []),
            ],
            'stats' => $stats,
            'active_orders' => $activeOrders,
            'filters' => [
                'start_date' => $period['start_date'],
                'end_date' => $period['end_date'],
            ],
        ]);
    }

    public function export(Request $request)
    {
        $period = $this->period($request);
        $rows = $this->workloadRows($period);
        $summary = $this->summary($rows);
        $filename = 'beban-kerja-mekanik_'.$period['start_date'].'_'.$period['end_date'].'.csv';

        return response()->streamDownload(function () use ($rows, $summary, $period) {
            $file = fopen('php://output', 'w');
            fwrite($file, "\xEF\xBB\xBF");
            $write = function (array $cells) use ($file) {
                fputcsv($file, array_map(
                    fn ($cell) => is_string($cell) && preg_match('/^[\t\r\n ]*[=+\-@]/', $cell) === 1
                        ? "'".$cell : $cell,
                    $cells
                ));
            };

            $write(['Nama Mekanik', 'Status Mekanik', 'Spesialisasi', 'Menunggu', 'Dikerjakan',
                'Siap Diambil', 'Beban Aktif', 'Selesai pada Periode', 'Batal pada Periode',
                'Periode Mulai', 'Periode Akhir']);
            foreach ($rows as $row) {
                $write([
                    $row['name'],
                    $this->statusLabel($row['status']),
                    implode(', ', $row['specialization']),
                    $row['pending_orders'], $row['in_progress_orders'], $row['ready_orders'],
                    $row['active_orders'], $row['completed_orders'], $row['cancelled_orders'],
                    $period['start_date'], $period['end_date'],
                ]);
            }
            $write(['Total', '', '', $summary['pending_orders'], $summary['in_progress_orders'],
                $summary['ready_orders'], $summary['active_orders'], $summary['completed_orders'],
                $summary['cancelled_orders'], $period['start_date'], $period['end_date']]);
            fclose($file);
        }, $filename, ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    private function statusLabel(?string $status): string
    {
        return match ($status) {
            'active' => 'Aktif',
            'inactive' => 'Nonaktif',
            'on_leave' => 'Cuti',
            default => '-',
        };
    }
}
