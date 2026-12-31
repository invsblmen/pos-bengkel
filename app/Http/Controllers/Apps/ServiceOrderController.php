<?php

namespace App\Http\Controllers\Apps;

use App\Events\AppointmentUpdated;
use App\Events\ServiceOrderCreated;
use App\Events\ServiceOrderUpdated;
use App\Events\ServiceOrderDeleted;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\BusinessProfile;
use App\Models\CashDenomination;
use App\Models\Mechanic;
use App\Models\PartStockMovement;
use App\Models\WarrantyRegistration;
use App\Models\ServiceOrder;
use App\Models\ServiceOrderDetail;
use App\Models\ServiceOrderStatusHistory;
use App\Models\Voucher;
use App\Services\AuditLogger;
use App\Services\CashChangeSuggestionService;
use App\Services\PaymentRecordingService;
use App\Services\DiscountTaxService;
use App\Services\FIFOCostingService;
use App\Services\VoucherService;
use App\Services\WarrantyRegistrationService;
use App\Services\WorkshopPricingService;
use App\Support\DispatchesBroadcastSafely;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use App\Services\WhatsAppMessageService;

class ServiceOrderController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    private function payments(): PaymentRecordingService
    {
        return app(PaymentRecordingService::class);
    }

    public function __construct(
        private WarrantyRegistrationService $warrantyRegistrationService,
        private VoucherService $voucherService,
        private CashChangeSuggestionService $cashChangeSuggestionService
    ) {
    }

    public function index(Request $request)
    {
        $sort = $request->input('sort') === 'latest' ? 'latest' : 'queue';

        // Partial reload papan kanban saja: jangan bayar query daftar.
        $partial = array_filter(explode(',', (string) $request->header('X-Inertia-Partial-Data', '')));
        if ($partial === ['board']) {
            return inertia('Dashboard/ServiceOrders/Index', [
                'board' => $this->kanbanBoard($request),
            ]);
        }

        // Mode kanban tidak membayar query tabel; papan saja yang tampil.
        $kanban = $request->input('view') === 'kanban';
        $orders = $kanban ? null : ($sort === 'latest'
            ? $this->applyIndexFilters($this->withDetailsSubtotal(ServiceOrder::with($this->indexRelations())), $request)
                ->orderByDesc('created_at')->orderByDesc('id')
                ->paginate(15)->withQueryString()
            : $this->queueOrders($request));

        $payload = [
            'orders' => $orders,
            // Papan hanya dihitung saat mode kanban diminta; mode tabel
            // bawaan tidak membayar 4 kolom x count+relasi.
            'board' => $kanban ? $this->kanbanBoard($request) : null,
            'stats' => $this->indexStats(),
            'mechanics' => Cache::remember(
                'service-orders:mechanics',
                60,
                // Array polos: Collection dari cache database kembali
                // sebagai kelas tak lengkap dan JSON-nya jadi objek,
                // bukan array, sehingga mechanics.map di frontend gagal.
                fn () => \App\Models\Mechanic::all(['id', 'name'])
                    ->map(fn ($m) => ['id' => $m->id, 'name' => $m->name])
                    ->all()
            ),
            'filters' => array_merge(
                $request->only(['search', 'status', 'date_from', 'date_to', 'mechanic_id', 'payment_status']),
                ['sort' => $sort]
            ),
        ];

        return inertia('Dashboard/ServiceOrders/Index', $payload);
    }

    // Urutan antrean tanpa filesort riwayat penuh: tiap kelompok status
    // diambil lewat indeks (status, created_at) hanya sebanyak yang
    // dibutuhkan halaman ini, lalu digabung sesuai prioritas antrean.
    // Urutan terlihat sama persis: siap diambil tertua, menunggu
    // tertua, dikerjakan tertua, selesai terbaru, batal terbaru.
    private function queueOrders(Request $request): \Illuminate\Pagination\LengthAwarePaginator
    {
        $perPage = 15;
        $page = max(1, (int) $request->input('page', 1));
        $offset = ($page - 1) * $perPage;
        $need = $offset + $perPage;

        $groups = [
            [ServiceOrder::STATUS_READY_TO_PICKUP, 'asc'],
            [ServiceOrder::STATUS_PENDING, 'asc'],
            [ServiceOrder::STATUS_IN_PROGRESS, 'asc'],
            [ServiceOrder::STATUS_COMPLETED, 'desc'],
            [ServiceOrder::STATUS_CANCELLED, 'desc'],
        ];

        $statusFilter = $request->input('status');
        // Satu agregat untuk total per kelompok, bukan count per status.
        // Di-cache 15 detik per filter (array polos): agregatnya
        // memindai riwayat penuh tiap muat daftar, baris ordernya
        // sendiri tetap live.
        $counts = collect(Cache::remember(
            'service-orders:queue-counts:' . md5(json_encode($request->only([
                'search', 'date_from', 'date_to', 'mechanic_id', 'payment_status',
            ]))),
            15,
            fn () => $this->applyIndexFilters(ServiceOrder::query(), $request, includeStatus: false)
                ->selectRaw('status, COUNT(*) as aggregate')
                ->groupBy('status')
                ->pluck('aggregate', 'status')
                ->map(fn ($count) => (int) $count)
                ->all()
        ));
        $total = 0;
        $ids = [];
        $skip = $offset;

        foreach ($groups as [$status, $direction]) {
            if ($statusFilter && $statusFilter !== 'all' && $statusFilter !== $status) {
                continue;
            }
            $base = $this->applyIndexFilters(
                ServiceOrder::query()->where('status', $status),
                $request,
                includeStatus: false
            );
            $count = (int) ($counts[$status] ?? 0);
            $total += $count;
            if (count($ids) >= $perPage || $skip >= $count) {
                $skip = max(0, $skip - $count);
                continue;
            }
            $take = min($perPage - count($ids), $count - $skip);
            if ($direction === 'desc' && $skip + $take < $count) {
                // created_at DESC + id ASC tidak bisa memakai indeks
                // mundur (filesort riwayat). Ambil batas tanggal lewat
                // indeks mundur, lalu urutkan persis hanya baris
                // sesudah batas itu.
                $boundary = (clone $base)
                    ->orderByDesc('created_at')->orderByDesc('id')
                    ->offset($skip + $take - 1)->limit(1)
                    ->value('created_at');
                $base->where('created_at', '>=', $boundary);
            }
            $ids = array_merge($ids, $base
                ->orderBy('created_at', $direction)
                ->orderBy('id')
                ->offset($skip)
                ->limit($take)
                ->pluck('id')
                ->all());
            $skip = 0;
        }

        // Status di luar daftar dikenal tetap tampil paling akhir.
        if (! $statusFilter || $statusFilter === 'all') {
            $base = $this->applyIndexFilters(
                ServiceOrder::query()->whereNotIn('status', array_column($groups, 0)),
                $request,
                includeStatus: false
            );
            $count = (int) $counts->except(array_column($groups, 0))->sum();
            $total += $count;
            if (count($ids) < $perPage && $skip < $count) {
                $ids = array_merge($ids, $base
                    ->orderBy('created_at')->orderBy('id')
                    ->offset($skip)
                    ->limit($perPage - count($ids))
                    ->pluck('id')
                    ->all());
            }
        }

        $orders = $this->withDetailsSubtotal(ServiceOrder::with($this->indexRelations()))
            ->whereIn('id', $ids)
            ->get()
            ->sortBy(fn ($order) => array_search($order->id, $ids))
            ->values();

        return new \Illuminate\Pagination\LengthAwarePaginator(
            $orders,
            $total,
            $perPage,
            $page,
            ['path' => $request->url(), 'query' => $request->query()]
        );
    }

    // Filter daftar bersama tabel dan papan kanban. Filter status bisa
    // dilewati papan karena kolomnya sendiri yang memisahkan status.
    /** @var array<string, array<int, int>> */
    private array $searchCandidateIds = [];

    private function applyIndexFilters($query, Request $request, bool $includeStatus = true)
    {
        if ($request->search) {
            // UNION cabang terindeks sebagai himpunan id, bukan OR
            // lintas kolom yang memindai 169 ribu order tiap filter.
            $like = '%' . $request->search . '%';
            $code = self::normalizePlate($request->search);
            // Tanpa saringan deleted_at di cabang: query luar sudah
            // menyaring soft delete, dan deleted_at membuat MariaDB
            // memilih indeks penutup yang memindai separuh tabel.
            $branch = fn () => \Illuminate\Support\Facades\DB::table('service_orders')
                ->select('id');
            $candidates = $branch()->where('order_number', 'like', $like);
            if ($code !== '') {
                $candidates->unionAll($branch()
                    ->where('order_number_normalized', 'like', '%' . $code . '%'));
            }
            $candidates
                ->unionAll($branch()->whereIn('customer_id',
                    \App\Models\Customer::query()->where('name', 'like', $like)->select('id')))
                ->unionAll($branch()->whereIn('vehicle_id',
                    \App\Models\Vehicle::query()
                        ->where(function ($vehicle) use ($like, $code) {
                            $vehicle->where('plate_number', 'like', $like)
                                ->orWhere('brand', 'like', $like)
                                ->orWhere('model', 'like', $like);
                            if ($code !== '') {
                                $vehicle->orWhere('plate_normalized', 'like', '%' . $code . '%');
                            }
                        })->select('id')));
            // Id diselesaikan sekali per request: subquery UNION di
            // dalam tiap query list/count/stats membuat MariaDB
            // mematerialisasi ulang dan memilih rencana pindai penuh.
            $ids = $this->searchCandidateIds[$request->search]
                ??= $candidates->pluck('id')->unique()->all();
            $query->whereIn('id', $ids ?: [0]);
        }

        if ($includeStatus && $request->status && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Rentang tanggal (bukan whereDate) agar indeks created_at terpakai.
        if ($request->date_from) {
            $query->where('created_at', '>=', Carbon::parse($request->date_from)->toDateString());
        }
        if ($request->date_to) {
            $query->where('created_at', '<', Carbon::parse($request->date_to)->addDay()->toDateString());
        }

        if ($request->mechanic_id && $request->mechanic_id !== 'all') {
            $query->where('mechanic_id', $request->mechanic_id);
        }

        if ($request->payment_status && $request->payment_status !== 'all') {
            $query->where('payment_status', $request->payment_status);
        }

        return $query;
    }

    // Data papan kanban: seluruh order aktif dan selesai hari ini yang
    // cocok dengan pencarian/filter, bukan hanya halaman pertama tabel.
    // Batal tidak masuk papan. Tiap kolom dibatasi dan batasnya
    // dinyatakan ke UI lewat counts dan truncated.
    private function kanbanBoard(Request $request): array
    {
        $limit = 100;
        // Kolom Selesai mengikuti pilihan tampilan pengguna (bawaan 10);
        // total kolom tetap dihitung atas seluruh yang cocok di bawah.
        $completedLimit = match ((string) $request->input('completed_limit', '10')) {
            '5' => 5,
            '20' => 20,
            'all' => $limit,
            default => 10,
        };
        $statusFilter = $request->input('status');
        $columns = [];
        $counts = [];
        $totals = [];
        $truncated = false;

        $definitions = [
            ServiceOrder::STATUS_PENDING => fn ($q) => $q->orderBy('created_at')->orderBy('id'),
            ServiceOrder::STATUS_IN_PROGRESS => fn ($q) => $q
                ->orderByRaw('COALESCE(actual_start_at, created_at) ASC')->orderBy('id'),
            ServiceOrder::STATUS_READY_TO_PICKUP => fn ($q) => $q
                ->orderByRaw('COALESCE(ready_to_pickup_at, updated_at) ASC')->orderBy('id'),
            ServiceOrder::STATUS_COMPLETED => fn ($q) => $this->whereCompletedToday($q)
                ->orderByRaw('COALESCE(actual_finish_at, updated_at) DESC')->orderByDesc('id'),
        ];

        foreach ($definitions as $status => $order) {
            if ($statusFilter && $statusFilter !== 'all' && $statusFilter !== $status) {
                $columns[$status] = [];
                $counts[$status] = 0;
                $totals[$status] = 0;
                continue;
            }

            $base = $this->applyIndexFilters(
                $this->withDetailsSubtotal(ServiceOrder::with($this->indexRelations()))
                    ->where('status', $status),
                $request,
                includeStatus: false
            );
            if ($status === ServiceOrder::STATUS_COMPLETED) {
                $this->whereCompletedToday($base);
            }

            $counts[$status] = (clone $base)->count();
            $columnLimit = $status === ServiceOrder::STATUS_COMPLETED ? $completedLimit : $limit;
            $truncated = $truncated || $counts[$status] > $limit;
            // Total kolom atas seluruh order cocok, bukan hanya kartu
            // terkirim: grand_total bila ada, selain itu subtotal detail,
            // definisi sama dengan orderTotal di frontend.
            $totalsQuery = (clone $base)->setEagerLoads([]);
            $totalsQuery->getQuery()->columns = null;
            $totals[$status] = (int) $totalsQuery
                ->selectRaw('COALESCE(SUM(CASE WHEN service_orders.grand_total > 0 THEN service_orders.grand_total ELSE COALESCE((SELECT SUM(COALESCE(final_amount, amount)) FROM service_order_details WHERE service_order_details.service_order_id = service_orders.id), 0) END), 0) as aggregate')
                ->value('aggregate');
            $columns[$status] = $order($base)->limit($columnLimit)->get();
        }

        return [
            'columns' => $columns,
            'counts' => $counts,
            'totals' => $totals,
            'limit' => $limit,
            'truncated' => $truncated,
        ];
    }

    // Relasi daftar/kanban hanya kolom yang dipakai UI Index.jsx;
    // details.service/part tidak ditampilkan di daftar.
    private function indexRelations(): array
    {
        return [
            'customer:id,name,phone',
            'vehicle:id,brand,model,plate_number',
            'mechanic:id,name',
        ];
    }

    // Subtotal detail sebagai agregat SQL, bukan seluruh baris detail
    // per kartu/baris tabel; definisi sama dengan orderTotal frontend.
    private function withDetailsSubtotal($query)
    {
        return $query->addSelect(['service_orders.*'])->addSelect([
            'details_subtotal' => \Illuminate\Support\Facades\DB::table('service_order_details')
                ->selectRaw('COALESCE(SUM(COALESCE(final_amount, amount)), 0)')
                ->whereColumn('service_order_details.service_order_id', 'service_orders.id'),
        ]);
    }

    // Datetime tersimpan waktu dinding Asia/Jakarta (APP_TIMEZONE UTC),
    // jadi "hari ini" dihitung eksplisit di zona itu.
    private function todayRange(): array
    {
        $today = now('Asia/Jakarta')->startOfDay();

        return [$today->toDateString(), $today->copy()->addDay()->toDateString()];
    }

    // Selesai hari ini: actual_finish_at, fallback updated_at bila kosong.
    // Bentuk rentang agar indeks (status, actual_finish_at) dan
    // (status, updated_at) terpakai, bukan whereDate(COALESCE(...)).
    private function whereCompletedToday($query)
    {
        [$start, $end] = $this->todayRange();

        return $query->where(function ($q) use ($start, $end) {
            $q->where(fn ($w) => $w->where('actual_finish_at', '>=', $start)->where('actual_finish_at', '<', $end))
                ->orWhere(fn ($w) => $w->whereNull('actual_finish_at')
                    ->where('updated_at', '>=', $start)->where('updated_at', '<', $end));
        });
    }

    // Stats kartu dashboard: satu lintasan agregat, bukan delapan query.
    private function indexStats(): array
    {
        // Cache 60 detik (keputusan Dany 2026-12-28): agregat memindai
        // seluruh riwayat; angka kartu boleh telat semenit.
        return Cache::remember(
            'service-orders:index-stats:' . now('Asia/Jakarta')->toDateString(),
            60,
            fn () => $this->computeIndexStats()
        );
    }

    private function computeIndexStats(): array
    {
        [$start, $end] = $this->todayRange();
        $counts = ServiceOrder::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        return [
            'pending' => (int) ($counts['pending'] ?? 0),
            'in_progress' => (int) ($counts['in_progress'] ?? 0),
            'ready_to_pickup' => (int) ($counts[ServiceOrder::STATUS_READY_TO_PICKUP] ?? 0),
            'completed' => (int) ($counts['completed'] ?? 0),
            // finish_at = COALESCE(actual_finish_at, updated_at),
            // definisi selesai hari ini yang sama, lewat indeks.
            'completed_today' => ServiceOrder::query()
                ->where('status', 'completed')
                ->where('finish_at', '>=', $start)
                ->where('finish_at', '<', $end)
                ->count(),
            'cancelled' => (int) ($counts['cancelled'] ?? 0),
            'paid' => ServiceOrder::query()->where('payment_status', 'paid')->count(),
            'total_revenue' => ServiceOrder::query()
                ->where('status', 'completed')->sum('total'),
        ];
    }

    public function create()
    {
        // Get active service orders (pending and in_progress) to prevent double booking
        $activeServiceOrders = ServiceOrder::whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
            ->get(['id', 'vehicle_id', 'status', 'order_number']);

        return inertia('Dashboard/ServiceOrders/Create', [
            // Pelanggan/kendaraan dicari ke server berbatas; memuat
            // semuanya sebagai props meledak di data hasil impor.
            'customers' => [],
            'vehicles' => [],
            'mechanics' => $this->mechanicOptions(),
            'tags' => \App\Models\Tag::all(),
            'partCategories' => \App\Models\PartCategory::query()->orderBy('name')->get(['id', 'name']),
            'activeServiceOrders' => $activeServiceOrders,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function createQuick(Request $request)
    {
        $appointmentPayload = null;
        $activeOrder = null;
        $registeredOwner = null;

        if ($request->filled('appointment_id')) {
            $validated = $request->validate([
                'appointment_id' => 'required|integer|exists:appointments,id',
            ], [
                'appointment_id.exists' => 'Booking yang dipilih tidak ditemukan.',
            ]);
            $appointment = Appointment::with(['customer', 'vehicle', 'service', 'serviceOrder'])
                ->findOrFail($validated['appointment_id']);

            // Prefill hanya untuk booking hari ini yang masih aktif,
            // atau booking yang sudah terhubung ke order (idempoten).
            if (! $appointment->service_order_id
                && (! $appointment->isEditable() || ! $appointment->isScheduledToday())) {
                return redirect()->route('appointments.calendar')
                    ->with('error', 'Booking hanya bisa diterima pada hari kedatangannya dan sebelum status final.');
            }

            $appointmentPayload = $appointment->payload();
            $activeOrder = $this->activeOrderForAppointment($appointment);
            // Pemilik tercatat plat booking, agar kasir langsung sadar
            // bila nama/telepon tamu berbeda sebelum order menempel ke
            // pemilik lama (dedup memang mempertahankan pemilik plat).
            $registeredOwner = $this->registeredOwnerForPlate(
                $appointment->vehicle?->plate_number ?: $appointment->plate_number
            );
        }

        return inertia('Dashboard/ServiceOrders/QuickIntake', [
            'mechanics' => $this->mechanicOptions(null, true),
            'appointment' => $appointmentPayload,
            'active_order' => $activeOrder,
            'registered_owner' => $registeredOwner,
        ]);
    }

    // Order aktif kendaraan/plat booking, untuk peringatan order ganda
    // sebelum kasir menyimpan Penerimaan Cepat.
    private function activeOrderForAppointment(Appointment $appointment): ?array
    {
        $vehicleId = $appointment->vehicle_id;
        if (! $vehicleId && $appointment->plate_number) {
            $vehicleId = \App\Models\Vehicle::query()
                ->where('plate_normalized', Appointment::normalizePlate($appointment->plate_number))
                ->value('id');
        }
        if (! $vehicleId) {
            return null;
        }

        $order = ServiceOrder::query()
            ->where('vehicle_id', $vehicleId)
            ->whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
            ->oldest()
            ->first(['id', 'order_number', 'status']);

        return $order ? [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'status' => $order->status,
        ] : null;
    }

    /**
     * Pemilik tercatat untuk plat persis (ternormalisasi), untuk
     * peringatan Penerimaan Cepat bila nama/telepon yang diisi berbeda.
     * Hanya nama dan telepon pemilik, sama seperti yang sudah tampil
     * di pencarian lokal penerimaan.
     */
    private function registeredOwnerForPlate(?string $plate): ?array
    {
        $normalized = self::normalizePlate($plate);
        if ($normalized === '') {
            return null;
        }

        $vehicle = \App\Models\Vehicle::query()
            ->with('customer:id,name,phone')
            ->where('plate_normalized', $normalized)
            ->first(['id', 'customer_id', 'plate_number']);

        if (! $vehicle || ! $vehicle->customer) {
            return null;
        }

        return [
            'vehicle_id' => $vehicle->id,
            'plate_number' => $vehicle->plate_number,
            'owner_name' => $vehicle->customer->name,
            'owner_phone' => $vehicle->customer->phone,
        ];
    }

    public function plateOwner(Request $request)
    {
        $validated = $request->validate([
            'plate' => 'required|string|max:20',
        ], [
            'plate.required' => 'Nomor polisi wajib diisi.',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Pemilik tercatat nomor polisi.',
            'data' => $this->registeredOwnerForPlate($validated['plate']),
        ]);
    }

    public function edit($id)
    {
        $order = ServiceOrder::with('customer', 'vehicle', 'mechanic', 'details.service', 'details.part', 'tags')
            ->findOrFail($id);

        // Transform details to items format expected by Edit component
        // Group details: each service creates an item, and subsequent parts are added to that item
        $items = [];
        $currentItem = null;

        foreach ($order->details as $detail) {
            if ($detail->service_id) {
                // Start a new item if we encounter a service
                if ($currentItem) {
                    $items[] = $currentItem;
                }
                $currentItem = [
                    'service_id' => $detail->service_id,
                    'service_title' => $detail->service?->title,
                    'service_price' => (int) $detail->price,
                    'service_discount_type' => $detail->discount_type,
                    'service_discount_value' => $detail->discount_value,
                    'auto_discount_override_reason' => $detail->auto_discount_override_reason,
                    'is_external_work' => (bool) ($detail->service?->is_external_work ?? false),
                    'external_cost' => $detail->external_cost,
                    'external_worker_name' => $detail->external_worker_name,
                    'parts' => [],
                ];
            }

            // Add part if this detail has one
            if ($detail->part_id && $currentItem) {
                $currentItem['parts'][] = [
                    'part_id' => $detail->part_id,
                    'qty' => $detail->qty,
                    'price' => $detail->price,
                    'discount_type' => $detail->discount_type,
                    'discount_value' => $detail->discount_value,
                    'discount_amount' => $detail->discount_amount,
                    'final_amount' => $detail->final_amount,
                    'part_number' => $detail->part?->displayCode(),
                    'part_name' => $detail->part?->name,
                    'part_stock' => $detail->part ? (int) $detail->part->stock : null,
                ];
            }
        }

        // Don't forget the last item
        if ($currentItem) {
            $items[] = $currentItem;
        }

        $order->items = $items;

        // Get active service orders for vehicle-in-service check
        $activeServiceOrders = ServiceOrder::query()
            ->where('id', '!=', $id)
            ->whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
            ->select('id', 'vehicle_id', 'order_number', 'status')
            ->get();

        return inertia('Dashboard/ServiceOrders/Edit', [
            'order' => $order,
            // Hanya yang terpilih yang dikirim; pilihan lain lewat
            // pencarian server berbatas.
            'customers' => $order->customer
                ? [\App\Models\Customer::with('vehicles.vehicleType:id,brand,model,variant')->find($order->customer_id)]
                : [],
            'vehicles' => $order->vehicle
                ? [\App\Models\Vehicle::with(['customer:id,name,phone', 'vehicleType:id,brand,model,variant'])->find($order->vehicle_id)]
                : [],
            'mechanics' => $this->mechanicOptions($order->mechanic_id ? (int) $order->mechanic_id : null),
            'tags' => \App\Models\Tag::all(),
            'partCategories' => \App\Models\PartCategory::query()->orderBy('name')->get(['id', 'name']),
            'activeServiceOrders' => $activeServiceOrders,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function show($id)
    {
        $order = ServiceOrder::with('customer', 'vehicle', 'mechanic', 'details.service', 'details.part', 'details.autoDiscountOverrideUser:id,name')
            ->findOrFail($id);

        $warrantyRegistrations = WarrantyRegistration::query()
            ->where('source_type', ServiceOrder::class)
            ->where('source_id', $order->id)
            ->get()
            ->keyBy('source_detail_id');

        $warrantyMap = $warrantyRegistrations->map(function (WarrantyRegistration $registration) {
            return [
                'id' => $registration->id,
                'status' => $registration->status,
                'warranty_period_days' => $registration->warranty_period_days,
                'warranty_start_date' => optional($registration->warranty_start_date)?->toDateString(),
                'warranty_end_date' => optional($registration->warranty_end_date)?->toDateString(),
                'claimed_at' => optional($registration->claimed_at)?->toISOString(),
                'claim_notes' => $registration->claim_notes,
            ];
        });

        // Gather permission context for SO-REF links (customer, vehicle, mechanic detail access)
        $user = Auth::user();
        $permissions = [
            'can_view_customers' => $user->can('customers-access'),
            'can_view_vehicles' => $user->can('vehicles-access'),
            'can_view_mechanics' => $user->can('mechanics-access'),
        ];

        return inertia('Dashboard/ServiceOrders/Show', [
            'order' => $order,
            'sdms_sync' => app(\App\Services\SdmsSyncService::class)->propFor($order, $user),
            'warrantyRegistrations' => $warrantyMap,
            'permissions' => $permissions,
            'mechanics' => $this->mechanicOptions($order->mechanic_id ? (int) $order->mechanic_id : null, true),
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function sendWhatsAppSummary($id, WhatsAppMessageService $whatsAppMessageService)
    {
        // Ringkasan WA menyebut nama jasa/part: relasi penuh, bukan ramping list.
        $order = ServiceOrder::with('customer', 'vehicle', 'mechanic', 'details.service', 'details.part')
            ->findOrFail($id);

        $outbound = $whatsAppMessageService->sendServiceOrderSummary($order);

        if (!$outbound) {
            return $this->errorResponse('Pelanggan belum memiliki nomor WhatsApp yang valid.', ['phone' => ['Nomor pelanggan kosong.']], 422);
        }

        return $this->jsonOrRedirect('service-orders.show', [$order->id], 'Rincian service order berhasil di-queue ke WhatsApp pelanggan.');
    }

    public function print(Request $request, $id)
    {
        // Cetakan menyebut nama dan kode jasa/part: relasi penuh, bukan ramping list.
        $order = ServiceOrder::with('customer', 'vehicle', 'mechanic', 'details.service', 'details.part')
            ->findOrFail($id);
        $businessProfile = BusinessProfile::first();
        $printMode = in_array($request->query('mode'), ['invoice', 'work_order', 'thermal80', 'thermal58'], true)
            ? $request->query('mode')
            : 'invoice';

        return inertia('Dashboard/ServiceOrders/Print', [
            'order' => $order,
            'businessProfile' => $businessProfile,
            'printMode' => $printMode,
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'submission_token' => 'required|string|max:100',
            'customer_id' => 'nullable|exists:customers,id',
            'vehicle_id' => 'nullable|exists:vehicles,id',
            // Mekanik boleh kosong saat penerimaan; wajib bila order
            // langsung dikerjakan. Status awal hanya Menunggu atau
            // Dikerjakan, status lain dicapai lewat transisi.
            'mechanic_id' => 'required_if:status,in_progress|nullable|exists:mechanics,id',
            'status' => 'nullable|in:pending,in_progress',
            'odometer_km' => 'required|integer|min:0|max:1000000',
            'estimated_start_at' => 'nullable|date',
            'estimated_finish_at' => 'nullable|date',
            'labor_cost' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
            'maintenance_type' => 'nullable|string',
            'next_service_km' => 'nullable|integer|min:0',
            'next_service_date' => 'nullable|date',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'idempotency_key' => 'nullable|string|max:100',
            'tags' => 'nullable|array',
            'tags.*' => 'integer|exists:tags,id',
            'items' => 'required|array|min:1',
            'items.*.service_id' => 'nullable|exists:services,id',
            'items.*.service_qty' => 'nullable|integer|in:1',
            'items.*.qty' => 'nullable|integer|in:1',
            'items.*.service_discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.service_discount_value' => 'nullable|numeric|min:0',
            'items.*.auto_discount_override_reason' => 'nullable|string|max:255',
            'items.*.external_cost' => 'nullable|integer|min:0',
            'items.*.external_worker_name' => 'nullable|string|max:100',
            'items.*.parts' => 'nullable|array',
            'items.*.parts.*.part_id' => 'nullable|exists:parts,id',
            'items.*.parts.*.qty' => 'required|integer|min:1',
            'items.*.parts.*.price' => 'required|integer|min:0',
            'items.*.parts.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.parts.*.discount_value' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'voucher_code' => 'nullable|string|max:50',
            'audit_reason' => 'nullable|string|max:500',
        ]);

        Log::debug('Service Order Store - Request items', ['items' => $request->items]);

        $this->validateDiscountBounds($request);
        // Diskon manual wajib beralasan; override potongan otomatis
        // sudah beralasan per jasa (auto_discount_override_reason).
        if (DiscountTaxService::hasManualDiscount($request->all())) {
            AuditLogger::requireReason($request->input('audit_reason'));
        }
        $this->assertMechanicSelectable($request->mechanic_id ? (int) $request->mechanic_id : null);
        $this->validateUniqueServices($request->items);
        $this->validateActiveServices($request->items);
        $this->validateVehicleHasNoActiveOrder($request->vehicle_id);
        $this->validateOdometerNotBelowPrevious($request->vehicle_id, $request->odometer_km);

        $submissionToken = (string) $request->input('submission_token');
        $userId = Auth::id() ?? 0;
        $processingKey = "service_order:store:processing:{$userId}:{$submissionToken}";
        $resultKey = "service_order:store:result:{$userId}:{$submissionToken}";

        $existingOrderId = Cache::get($resultKey);
        if ($existingOrderId) {
            return $this->jsonOrRedirect('service-orders.show', [$existingOrderId], 'Permintaan sudah diproses sebelumnya.', null, 200, 'info');
        }

        if (!Cache::add($processingKey, 1, now()->addSeconds(30))) {
            return $this->jsonOrRedirect(null, [], 'Permintaan sedang diproses. Mohon tunggu beberapa detik.', null, 429, 'warning');
        }

        try {
            return DB::transaction(function () use ($request, $resultKey) {
            $orderNumber = 'SO-' . strtoupper(Str::random(8));
            $appliedAmount = (int) ($request->input('applied_amount') ?? $request->paid_amount ?? 0);
            $paymentMeta = is_array($request->payment_meta) ? $request->payment_meta : [];

            $order = ServiceOrder::create([
                'order_number' => $orderNumber,
                'customer_id' => $request->customer_id,
                'vehicle_id' => $request->vehicle_id,
                'mechanic_id' => $request->mechanic_id,
                'status' => $request->status ?? 'pending',
                'odometer_km' => $request->odometer_km,
                'estimated_start_at' => $request->estimated_start_at,
                'estimated_finish_at' => $request->estimated_finish_at,
                'labor_cost' => $request->labor_cost ?? 0,
                'notes' => $request->notes,
                'maintenance_type' => $request->maintenance_type,
                'next_service_km' => $request->next_service_km,
                'next_service_date' => $request->next_service_date,
                'payment_method' => $request->payment_method ?? 'cash',
                // Dibayar dicatat PaymentRecordingService sesudah total
                // final diketahui, agar DP masuk buku dan laci.
                'paid_amount' => 0,
                'transfer_destination' => $request->transfer_destination ?? null,
                // Meta pembayaran diterapkan service sesudah total
                // final agar pembulatan manual tercatat di buku.
                'payment_meta' => null,
                'total' => 0,
                'discount_type' => $request->discount_type ?? 'none',
                'discount_value' => $request->discount_value ?? 0,
                'voucher_id' => null,
                'voucher_code' => null,
                'voucher_discount_amount' => 0,
                'tax_type' => $request->tax_type ?? 'none',
                'tax_value' => $request->tax_value ?? 0,
            ]);

            // Order yang langsung dibuat di status lanjut tetap tercatat
            // waktu mulai/siap/selesainya sejak awal.
            $order->applyWorkStatusTimestamps(null, $order->status);
            $order->save();

            // Attach tags
            if ($request->tags) {
                $order->tags()->sync($request->tags);
            }

            $this->calculateServiceOrderCosts($order, $request->items);
            $this->applyVoucherToServiceOrder($order, $request->voucher_code);

            // Keputusan Dany 2026-12-17: stok part dipotong sejak part
            // masuk order yang sedang dikerjakan. Order menunggu belum
            // memotong; status awal selain menunggu langsung memotong.
            if ($order->status !== 'pending') {
                $this->deductPartsFromInventory($order);
            }
            if ($order->status === 'completed') {
                $this->syncWarrantyRegistrationsForFinalizedOrder($order);
            }

            $this->payments()->syncCumulative($order, $appliedAmount, [
                'payment_method' => $request->payment_method ?? 'cash',
                'transfer_destination' => $request->transfer_destination,
                'payment_meta' => $paymentMeta,
                'previous_payment_meta' => [],
            ], 'in', Auth::id());

            $this->dispatchBroadcastSafely(
                fn () => ServiceOrderCreated::dispatch($order->load(['customer', 'vehicle', 'mechanic', 'details.service', 'details.part'])->toArray()),
                'ServiceOrderCreated'
            );

            Cache::put($resultKey, $order->id, now()->addMinutes(10));

            return $this->jsonOrRedirect('service-orders.index', [], 'Service order created.', $order->load(['customer', 'vehicle', 'mechanic', 'details.service', 'details.part'])->toArray());
            });
        } finally {
            Cache::forget($processingKey);
        }
    }

    public function storeQuick(Request $request)
    {
        $validated = $request->validate([
            'customer_name' => 'required|string|max:255',
            'customer_phone' => 'required|string|max:30',
            'plate_number' => 'required|string|max:20',
            'vehicle_brand' => 'nullable|string|max:100',
            'vehicle_model' => 'nullable|string|max:100',
            'odometer_km' => 'required|integer|min:0|max:1000000',
            'complaint' => 'nullable|string|max:2000',
            'mechanic_id' => 'nullable|exists:mechanics,id',
            'appointment_id' => 'nullable|integer|exists:appointments,id',
            'deliverer_name' => 'nullable|string|max:255',
            'deliverer_phone' => 'nullable|string|max:30',
            'submit_mode' => 'nullable|in:view_detail,create_again',
            // Data pelengkap dari SDMS (alamat, email, rangka, mesin,
            // tahun, warna) ikut disimpan lokal; field kosong saja
            // yang dilengkapi, data lokal terisi tidak ditimpa.
            'identity' => 'nullable|array',
            'identity.customer' => 'nullable|array',
            'identity.customer.email' => 'nullable|string|max:255',
            'identity.customer.address' => 'nullable|string|max:1000',
            'identity.customer.city' => 'nullable|string|max:100',
            'identity.customer.birth_date' => 'nullable|string|max:30',
            'identity.customer.identity_number' => 'nullable|string|max:30',
            'identity.vehicle' => 'nullable|array',
            'identity.vehicle.year' => 'nullable|integer|min:1900|max:'.(date('Y') + 1),
            'identity.vehicle.color' => 'nullable|string|max:50',
            'identity.vehicle.chassis_number' => 'nullable|string|max:100',
            'identity.vehicle.engine_number' => 'nullable|string|max:100',
            'identity.vehicle.type_label' => 'nullable|string|max:255',
            'edited_fields' => 'nullable|array',
            'edited_fields.*' => 'string|max:50',
        ]);

        if (! empty($validated['appointment_id'])) {
            return $this->storeQuickFromAppointment($validated);
        }

        $this->assertMechanicSelectable(isset($validated['mechanic_id']) ? (int) $validated['mechanic_id'] : null);

        $normalizedPlate = self::normalizePlate($validated['plate_number']);
        $existingVehicle = \App\Models\Vehicle::query()
            ->where('plate_normalized', $normalizedPlate)
            ->first();
        if ($existingVehicle) {
            $this->validateVehicleHasNoActiveOrder($existingVehicle->id);
            $this->validateOdometerNotBelowPrevious($existingVehicle->id, $validated['odometer_km']);
        }

        // Isi manual murni adalah koreksi pengguna; bila data awal dari
        // SDMS, hanya field inti yang diubah pengguna yang menimpa.
        $editedFields = $validated['edited_fields']
            ?? ['name', 'phone', 'brand', 'model'];
        [$customer, $vehicle] = DB::transaction(fn () => $this->resolveIdentity(
            [
                'name' => $validated['customer_name'],
                'phone' => $validated['customer_phone'],
                ...($validated['identity']['customer'] ?? []),
            ],
            [
                'plate_number' => $normalizedPlate,
                'brand' => $validated['vehicle_brand'] ?? null,
                'model' => $validated['vehicle_model'] ?? null,
                ...($validated['identity']['vehicle'] ?? []),
            ],
            $editedFields,
        ));

        $order = ServiceOrder::create([
            'order_number' => 'SO-'.strtoupper(Str::random(8)),
            'customer_id' => $vehicle->customer_id,
            'vehicle_id' => $vehicle->id,
            'vehicle_type_id' => $vehicle->vehicle_type_id,
            'mechanic_id' => $validated['mechanic_id'] ?? null,
            'status' => 'pending',
            'odometer_km' => $validated['odometer_km'],
            'estimated_start_at' => now('Asia/Jakarta'),
            'estimated_finish_at' => now('Asia/Jakarta'),
            'notes' => $this->quickIntakeNotes(
                $validated['complaint'] ?? null,
                null,
                $validated['deliverer_name'] ?? null,
                $validated['deliverer_phone'] ?? null
            ),
            'total' => 0,
            'discount_type' => 'none',
            'discount_value' => 0,
            'tax_type' => 'none',
            'tax_value' => 0,
            'voucher_id' => null,
            'voucher_code' => null,
            'voucher_discount_amount' => 0,
            'labor_cost' => 0,
            'material_cost' => 0,
            'grand_total' => 0,
        ]);

        $this->dispatchBroadcastSafely(
            fn () => ServiceOrderCreated::dispatch($order->load(['customer', 'vehicle', 'mechanic'])->toArray()),
            'ServiceOrderCreated'
        );

        $submitMode = $validated['submit_mode'] ?? 'view_detail';

        if ($submitMode === 'create_again') {
            return $this->jsonOrRedirect('service-orders.quick-intake.create', [], 'Penerimaan konsumen berhasil dibuat.');
        }

        return $this->jsonOrRedirect('service-orders.show', [$order->id], 'Penerimaan konsumen berhasil dibuat.', $order->toArray());
    }

    /**
     * Check-in booking menjadi Order Service. Transaksi mengunci baris
     * booking: klik/simpan ganda mengembalikan order yang sama
     * (idempoten), order aktif kendaraan dicegah, identitas pemilik
     * dari booking tidak ditimpa data pengantar, jasa awal booking
     * menjadi detail pertama bila masih aktif.
     */
    private function storeQuickFromAppointment(array $validated)
    {
        $this->assertMechanicSelectable(isset($validated['mechanic_id']) ? (int) $validated['mechanic_id'] : null);

        [$order, $appointment, $alreadyLinked] = DB::transaction(function () use ($validated) {
            $appointment = Appointment::query()
                ->with(['customer', 'vehicle', 'service'])
                ->whereKey($validated['appointment_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($appointment->service_order_id) {
                return [ServiceOrder::findOrFail($appointment->service_order_id), $appointment, true];
            }
            if (! $appointment->isEditable() || ! $appointment->isScheduledToday()) {
                throw ValidationException::withMessages([
                    'appointment_id' => 'Booking hanya bisa diterima pada hari kedatangannya dan sebelum status final.',
                ]);
            }

            // Pemilik dari booking; nama/telepon yang dikirim form
            // (prefill) tidak menimpa data pemilik tercatat.
            if ($appointment->customer_id) {
                $customerData = [
                    'name' => $appointment->customer?->name,
                    'phone' => $appointment->customer?->phone,
                ];
                $plate = $appointment->vehicle?->plate_number
                    ?: ($appointment->plate_number ?: $validated['plate_number']);
            } else {
                $customerData = [
                    'name' => $appointment->guest_name,
                    'phone' => $appointment->guest_phone,
                ];
                $plate = $validated['plate_number'];
            }

            [$customer, $vehicle] = $this->resolveIdentity(
                $customerData,
                [
                    'plate_number' => self::normalizePlate($plate),
                    'brand' => $appointment->vehicle?->brand ?? ($validated['vehicle_brand'] ?? null),
                    'model' => $appointment->vehicle?->model ?? ($validated['vehicle_model'] ?? null),
                ],
                []
            );

            $this->validateVehicleHasNoActiveOrder($vehicle->id);
            $this->validateOdometerNotBelowPrevious($vehicle->id, $validated['odometer_km']);

            $delivererName = trim((string) ($validated['deliverer_name'] ?? '')) ?: $appointment->deliverer_name;
            $delivererPhone = trim((string) ($validated['deliverer_phone'] ?? '')) ?: $appointment->deliverer_phone;
            $service = $appointment->service && $appointment->service->status === 'active'
                ? $appointment->service
                : null;

            $order = ServiceOrder::create([
                'order_number' => 'SO-'.strtoupper(Str::random(8)),
                'customer_id' => $vehicle->customer_id,
                'vehicle_id' => $vehicle->id,
                'mechanic_id' => $validated['mechanic_id'] ?? null,
                'status' => 'pending',
                'odometer_km' => $validated['odometer_km'],
                'estimated_start_at' => now('Asia/Jakarta'),
                'estimated_finish_at' => now('Asia/Jakarta'),
                'notes' => $this->quickIntakeNotes(
                    ($validated['complaint'] ?? null) ?: $appointment->complaint,
                    $service?->title,
                    $delivererName,
                    $delivererPhone
                ),
                'total' => 0,
                'discount_type' => 'none',
                'discount_value' => 0,
                'tax_type' => 'none',
                'tax_value' => 0,
                'voucher_id' => null,
                'voucher_code' => null,
                'voucher_discount_amount' => 0,
                'labor_cost' => 0,
                'material_cost' => 0,
                'grand_total' => 0,
            ]);

            if ($service) {
                $price = $service->priceForVehicleType(
                    $vehicle->vehicle_type_id ? (int) $vehicle->vehicle_type_id : null
                );
                ServiceOrderDetail::create([
                    'service_order_id' => $order->id,
                    'service_id' => $service->id,
                    'part_id' => null,
                    'qty' => 1,
                    'price' => $price,
                    'amount' => $price,
                    'base_amount' => $price,
                    'auto_discount_amount' => 0,
                    'discount_type' => 'none',
                    'discount_value' => 0,
                    'discount_amount' => 0,
                    'final_amount' => $price,
                    'incentive_percentage' => 0,
                    'incentive_amount' => 0,
                ]);
                $order->labor_cost = $price;
                $order->recalculateTotals()->save();
            }

            $appointment->update([
                'service_order_id' => $order->id,
                'status' => Appointment::STATUS_CHECKED_IN,
                'checked_in_at' => Appointment::nowLocal(),
                'status_changed_at' => Appointment::nowLocal(),
                'status_changed_by' => Auth::id(),
                'deliverer_name' => $delivererName,
                'deliverer_phone' => $delivererPhone,
            ]);

            return [$order->fresh(), $appointment->fresh(), false];
        });

        if (! $alreadyLinked) {
            $this->dispatchBroadcastSafely(
                fn () => ServiceOrderCreated::dispatch($order->load(['customer', 'vehicle', 'mechanic'])->toArray()),
                'ServiceOrderCreated'
            );
            $this->dispatchBroadcastSafely(
                fn () => broadcast(new AppointmentUpdated([
                    'id' => $appointment->id,
                    'status' => $appointment->status,
                    'scheduled_at' => $appointment->scheduled_at?->format('Y-m-d H:i:s'),
                ])),
                AppointmentUpdated::class
            );
        }

        $data = [...$order->toArray(), 'appointment' => $appointment->payload()];

        if (($validated['submit_mode'] ?? 'view_detail') === 'create_again') {
            return $this->jsonOrRedirect('service-orders.quick-intake.create', [], 'Booking berhasil diterima menjadi order service.', $data);
        }

        return $this->jsonOrRedirect('service-orders.show', [$order->id], 'Booking berhasil diterima menjadi order service.', $data);
    }

    // Catatan order dari keluhan, jasa awal, dan pengantar yang dikabari.
    private function quickIntakeNotes(?string $complaint, ?string $serviceTitle, ?string $delivererName, ?string $delivererPhone): ?string
    {
        $lines = array_filter([
            $complaint ? trim($complaint) : null,
            $serviceTitle ? 'Jasa awal: '.$serviceTitle : null,
            $delivererName
                ? 'Pengantar: '.$delivererName.($delivererPhone ? ' ('.$delivererPhone.')' : '')
                : null,
        ]);

        return $lines === [] ? null : implode("\n", $lines);
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'customer_id' => 'nullable|exists:customers,id',
            'vehicle_id' => 'nullable|exists:vehicles,id',
            'mechanic_id' => 'nullable|exists:mechanics,id',
            'odometer_km' => 'required_if:status,completed|nullable|integer|min:0|max:1000000',
            'estimated_start_at' => 'nullable|date',
            'estimated_finish_at' => 'nullable|date',
            'labor_cost' => 'nullable|integer|min:0',
            'notes' => 'nullable|string',
            'maintenance_type' => 'nullable|string',
            'next_service_km' => 'nullable|integer|min:0',
            'next_service_date' => 'nullable|date',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'idempotency_key' => 'nullable|string|max:100',
            'tags' => 'nullable|array',
            'tags.*' => 'integer|exists:tags,id',
            'items' => 'required|array|min:1',
            'items.*.service_id' => 'nullable|exists:services,id',
            'items.*.service_qty' => 'nullable|integer|in:1',
            'items.*.qty' => 'nullable|integer|in:1',
            'items.*.service_discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.service_discount_value' => 'nullable|numeric|min:0',
            'items.*.auto_discount_override_reason' => 'nullable|string|max:255',
            'items.*.external_cost' => 'nullable|integer|min:0',
            'items.*.external_worker_name' => 'nullable|string|max:100',
            'items.*.parts' => 'nullable|array',
            'items.*.parts.*.part_id' => 'nullable|exists:parts,id',
            'items.*.parts.*.qty' => 'required|integer|min:1',
            'items.*.parts.*.price' => 'required|integer|min:0',
            'items.*.parts.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.parts.*.discount_value' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'voucher_code' => 'nullable|string|max:50',
            'audit_reason' => 'nullable|string|max:500',
        ]);

        $this->validateDiscountBounds($request);
        // Diskon manual wajib beralasan; override potongan otomatis
        // sudah beralasan per jasa (auto_discount_override_reason).
        if (DiscountTaxService::hasManualDiscount($request->all())) {
            AuditLogger::requireReason($request->input('audit_reason'));
        }

        $order = ServiceOrder::findOrFail($id);
        // Field mekanik yang tidak dikirim mempertahankan mekanik lama;
        // mengirim kosong secara eksplisit tetap ditolak di bawah.
        $newMechanicId = $request->has('mechanic_id')
            ? ($request->mechanic_id ? (int) $request->mechanic_id : null)
            : ($order->mechanic_id ? (int) $order->mechanic_id : null);
        if (in_array($order->status, ['in_progress', 'ready_to_pickup', 'completed'], true) && !$newMechanicId) {
            throw ValidationException::withMessages([
                'mechanic_id' => 'Mekanik wajib dipilih untuk order yang sudah dikerjakan.',
            ]);
        }
        if (in_array($order->status, ['ready_to_pickup', 'completed'], true)
            && $newMechanicId !== ($order->mechanic_id ? (int) $order->mechanic_id : null)) {
            throw ValidationException::withMessages([
                'mechanic_id' => 'Mekanik order yang sudah siap diambil tidak bisa diganti karena komisi dan gaji sudah dikunci. Buka ulang order menjadi Dikerjakan dulu bila memang perlu koreksi.',
            ]);
        }
        $this->assertMechanicSelectable($newMechanicId, $order->mechanic_id ? (int) $order->mechanic_id : null);
        $this->validateUniqueServices($request->items, $order);
        $this->validateActiveServices($request->items, $order);
        if ((int) $request->vehicle_id !== (int) $order->vehicle_id) {
            $this->validateVehicleHasNoActiveOrder($request->vehicle_id, (int) $order->id);
        }
        if ($request->odometer_km !== null) {
            $this->validateOdometerNotBelowPrevious($request->vehicle_id, $request->odometer_km, (int) $order->id);
        }
        // Biaya tukang jasa luar yang berubah sesudah order siap
        // diambil/selesai wajib beralasan dan tercatat audit. Mengisi
        // sebelum status itu bebas alasan agar kasir tidak lambat.
        if (in_array($order->status, ['ready_to_pickup', 'completed'], true)) {
            $oldExternalCosts = $order->details()->whereNotNull('service_id')
                ->pluck('external_cost', 'service_id')
                ->map(fn ($cost) => $cost === null ? null : (int) $cost)->all();
            foreach ((array) $request->items as $item) {
                if (empty($item['service_id'])) {
                    continue;
                }
                $newCost = isset($item['external_cost']) && $item['external_cost'] !== ''
                    ? (int) $item['external_cost'] : null;
                if (array_key_exists((int) $item['service_id'], $oldExternalCosts)
                    && $oldExternalCosts[(int) $item['service_id']] !== $newCost) {
                    AuditLogger::requireReason($request->input('audit_reason'));
                    break;
                }
            }
        }
        return DB::transaction(function () use ($request, $order, $newMechanicId) {
        $previousPaymentMeta = is_array($order->payment_meta) ? $order->payment_meta : [];
        $oldMechanicId = $order->mechanic_id ? (int) $order->mechanic_id : null;
        $oldVoucher = [
            'voucher_id' => $order->voucher_id,
            'voucher_code' => $order->voucher_code,
            'voucher_discount_amount' => (int) $order->voucher_discount_amount,
        ];
        // Komisi order siap diambil/selesai terkunci sejak siap diambil:
        // simpan persen dan basis per jasa untuk dipulihkan sesudah
        // detail dibuat ulang oleh edit. Nominal dihitung ulang dari
        // persen terkunci x nilai akhir baru, jadi satu basis yang
        // jelas; jasa yang baru ditambah sesudah kunci memakai persen
        // master saat edit dan basisnya tercatat apa adanya.
        $payrollLocked = in_array($order->status, ['ready_to_pickup', 'completed'], true);
        $lockedIncentives = $payrollLocked
            ? $order->details()->whereNotNull('service_id')->get()
                ->mapWithKeys(fn ($detail) => [(int) $detail->service_id => [
                    'incentive_percentage' => $detail->incentive_percentage,
                    'incentive_basis' => $detail->incentive_basis,
                    'standard_minutes_snapshot' => $detail->standard_minutes_snapshot,
                ]])->all()
            : [];
        $this->voucherService->clearUsageBySource(ServiceOrder::class, (int) $order->id);
        $appliedAmount = (int) ($request->input('applied_amount') ?? $request->paid_amount ?? $order->paid_amount ?? 0);
        $paymentMeta = is_array($request->payment_meta) ? $request->payment_meta : $previousPaymentMeta;

        $order->update([
            'customer_id' => $request->customer_id,
            'vehicle_id' => $request->vehicle_id,
            'mechanic_id' => $newMechanicId,
            'odometer_km' => $request->odometer_km,
            'estimated_start_at' => $request->estimated_start_at,
            'estimated_finish_at' => $request->estimated_finish_at,
            'labor_cost' => $request->labor_cost ?? $order->labor_cost,
            'notes' => $request->notes,
            'maintenance_type' => $request->maintenance_type,
            'next_service_km' => $request->next_service_km,
            'next_service_date' => $request->next_service_date,
            'payment_method' => $request->payment_method ?? $order->payment_method ?? 'cash',
            // Target kumulatif diterapkan PaymentRecordingService
            // sesudah total final; header sementara mempertahankan
            // dibayar lama agar selisihnya terbaca.
            'paid_amount' => (int) $order->paid_amount,
            'transfer_destination' => $request->transfer_destination ?? $order->transfer_destination ?? null,
            'payment_meta' => $paymentMeta,
            'discount_type' => $request->discount_type ?? 'none',
            'discount_value' => $request->discount_value ?? 0,
            'voucher_id' => null,
            'voucher_code' => null,
            'voucher_discount_amount' => 0,
            'tax_type' => $request->tax_type ?? 'none',
            'tax_value' => $request->tax_value ?? 0,
        ]);

        // Sync tags
        if ($request->tags) {
            $order->tags()->sync($request->tags);
        } else {
            $order->tags()->detach();
        }

        // Detail dibuat ulang dari nol, jadi stok lama dilepas dulu dan
        // dipotong ulang dari detail baru di bawah untuk order yang
        // sedang dikerjakan/siap diambil/selesai. Order menunggu tidak
        // memotong stok; pelepasan di sana hanya defensif. Semua dalam
        // satu transaksi: stok kurang membatalkan edit seluruhnya.
        FIFOCostingService::releaseStockForReference(
            ServiceOrder::class,
            (int) $order->id,
            "Revisi Service Order: {$order->order_number}",
            Auth::id()
        );
        if ($order->status === 'completed') {
            $this->warrantyRegistrationService->removeByServiceOrder($order->id);
        }

        // Hapus per model agar audit log mencatat detail lama.
        $order->details->each->delete();

        $this->calculateServiceOrderCosts($order, $request->items);
        if ($payrollLocked) {
            // Jasa lama memulihkan persen, basis, dan menit terkunci;
            // jasa baru memakai persen dan menit standar master saat
            // edit, tercatat apa adanya pada detailnya.
            $estMinutes = \App\Models\Service::whereIn('id', $order->details()
                ->whereNotNull('service_id')->pluck('service_id'))
                ->pluck('est_time_minutes', 'id');
            $addedMinutes = 0;
            $newServiceIds = [];
            foreach ($order->details()->whereNotNull('service_id')->with('service')->get() as $detail) {
                $newServiceIds[] = (int) $detail->service_id;
                $locked = $lockedIncentives[(int) $detail->service_id] ?? null;
                if ($locked) {
                    $detail->update([
                        'incentive_percentage' => $locked['incentive_percentage'],
                        'incentive_basis' => $locked['incentive_basis'],
                        'incentive_amount' => WorkshopPricingService::calculateDetailIncentiveAmount(
                            (int) $detail->final_amount,
                            (float) $locked['incentive_percentage'],
                            (bool) ($detail->service?->is_external_work ?? false),
                            $detail->external_cost === null ? null : (int) $detail->external_cost,
                        ),
                        'standard_minutes_snapshot' => $locked['standard_minutes_snapshot'],
                    ]);
                } else {
                    $addedMinutes += (int) ($estMinutes[$detail->service_id] ?? 0);
                    $detail->update([
                        'standard_minutes_snapshot' => (int) ($estMinutes[$detail->service_id] ?? 0),
                    ]);
                }
            }
            $order->refreshPayrollSnapshotMinutes(
                $addedMinutes,
                collect(array_keys($lockedIncentives))->diff($newServiceIds)->isNotEmpty(),
            );
        }
        if ($order->status === 'cancelled') {
            // Order batal tidak memotong kuota lagi; snapshot voucher lama
            // dipertahankan sebagai riwayat.
            $order->update($oldVoucher);
            $order->recalculateTotals()->save();
        } else {
            $this->applyVoucherToServiceOrder($order, $request->voucher_code, $oldVoucher['voucher_code'], $oldVoucher['voucher_discount_amount']);
        }
        $this->recordMechanicChange($order, $oldMechanicId, $order->mechanic_id ? (int) $order->mechanic_id : null, $order->status);

        if (in_array($order->status, ['in_progress', 'ready_to_pickup', 'completed'], true)) {
            $this->deductPartsFromInventory($order);
        }
        if ($order->status === 'completed') {
            $this->syncWarrantyRegistrationsForFinalizedOrder($order);
        }

        $this->payments()->syncCumulative($order, $appliedAmount, [
            'payment_method' => $request->payment_method ?? $order->payment_method ?? 'cash',
            'transfer_destination' => $request->transfer_destination ?? $order->transfer_destination,
            'payment_meta' => $paymentMeta,
            'previous_payment_meta' => $previousPaymentMeta,
        ], 'in', Auth::id());

        $this->dispatchBroadcastSafely(
            fn () => ServiceOrderUpdated::dispatch($order->load(['customer', 'vehicle', 'mechanic', 'details.service', 'details.part'])->toArray()),
            'ServiceOrderUpdated'
        );

        return $this->jsonOrRedirect('service-orders.show', [$order->id], 'Service order updated.', $order->load(['customer', 'vehicle', 'mechanic', 'details.service', 'details.part'])->toArray());
        });
    }


    public function updateStatus(Request $request, $id)
    {
        $request->validate([
            'status' => 'required|in:' . implode(',', ServiceOrder::STATUSES),
            'odometer_km' => 'nullable|integer|min:0|max:1000000',
            // Mekanik ditentukan saat mulai dikerjakan; boleh dikirim
            // bersama transisi dan disimpan dalam permintaan yang sama.
            'mechanic_id' => 'nullable|exists:mechanics,id',
            'audit_reason' => 'nullable|string|max:500',
            'cancellation_reason' => 'nullable|string|max:500',
        ], [
            'mechanic_id.exists' => 'Mekanik yang dipilih tidak ditemukan.',
        ]);

        $order = ServiceOrder::findOrFail($id);
        $oldStatus = $order->status;

        if ($request->status === 'cancelled' && $oldStatus !== 'cancelled') {
            AuditLogger::requireReason($request->input('audit_reason') ?: $request->input('cancellation_reason'));
            // Batal yang sudah ada pembayaran mengembalikan uang:
            // hanya manajerial pemegang izin khusus.
            if ((int) $order->paid_amount > 0
                && ! $request->user()->can('service-orders-cancel-paid')
                && ! $request->user()->isSuperAdmin()) {
                abort(403, 'Membatalkan order yang sudah ada pembayaran hanya untuk manajerial.');
            }
        }

        return DB::transaction(function () use ($request, $order, $oldStatus) {
        if (! $order->canTransitionTo($request->status)) {
            throw ValidationException::withMessages([
                'status' => "Status tidak bisa diubah dari {$oldStatus} ke {$request->status}.",
            ]);
        }

        $oldMechanicId = $order->mechanic_id ? (int) $order->mechanic_id : null;
        $effectiveMechanicId = $request->filled('mechanic_id')
            ? (int) $request->mechanic_id
            : $oldMechanicId;
        if (in_array($request->status, ['in_progress', 'ready_to_pickup', 'completed'], true) && !$effectiveMechanicId) {
            throw ValidationException::withMessages([
                'mechanic_id' => 'Mekanik wajib dipilih sebelum order mulai dikerjakan.',
            ]);
        }
        if (in_array($oldStatus, ['ready_to_pickup', 'completed'], true)
            && in_array($request->status, ['ready_to_pickup', 'completed'], true)
            && $effectiveMechanicId !== $oldMechanicId) {
            throw ValidationException::withMessages([
                'mechanic_id' => 'Mekanik order yang sudah siap diambil tidak bisa diganti karena komisi dan gaji sudah dikunci. Buka ulang order menjadi Dikerjakan dulu bila memang perlu koreksi.',
            ]);
        }
        $this->assertMechanicSelectable($effectiveMechanicId, $oldMechanicId);

        // If moving to completed, require odometer (either existing or provided now)
        if ($request->status === 'completed') {
            if (is_null($order->odometer_km) && is_null($request->odometer_km)) {
                throw ValidationException::withMessages(['odometer_km' => 'Odometer (km) wajib diisi saat menyelesaikan order.']);
            }
            $finalOdometerKm = $request->odometer_km ?? $order->odometer_km;
            $this->validateOdometerNotBelowPrevious(
                $order->vehicle_id,
                $finalOdometerKm,
                (int) $order->id,
                $order->odometer_km !== null ? (int) $order->odometer_km : null,
            );
            if (!is_null($request->odometer_km)) {
                $order->odometer_km = $request->odometer_km;
            }
        }

        if ($request->filled('mechanic_id')) {
            $order->mechanic_id = (int) $request->mechanic_id;
        }
        $mechanicChanged = $effectiveMechanicId !== $oldMechanicId;
        if ($mechanicChanged) {
            // Komisi mengikuti mekanik terakhir; harga jasa ke konsumen
            // tidak berubah karena hanya insentif detail yang dihitung ulang.
            $this->recalculateIncentives($order);
        }

        $order->status = $request->status;
        $order->applyWorkStatusTimestamps($oldStatus, $request->status);
        // Gaji diakui dan dikunci saat siap diambil; order yang langsung
        // selesai tanpa siap diambil tetap terkunci di momen selesai.
        if (in_array($request->status, ['ready_to_pickup', 'completed'], true)
            && ! in_array($oldStatus, ['ready_to_pickup', 'completed'], true)) {
            $order->applyPayrollSnapshot();
        }
        if ($request->status === 'in_progress'
            && in_array($oldStatus, ['ready_to_pickup', 'completed'], true)) {
            $order->clearPayrollSnapshot();
        }

        // Stok part dipotong sejak order dikerjakan (keputusan Dany
        // 2026-12-17). Pemotongan dijaga per detail agar siap diambil,
        // selesai, dan buka ulang tidak memotong dobel; order lama yang
        // belum terpotong ikut terpotong pada transisi berikutnya.
        // Stok kurang menggagalkan transisi seluruhnya.
        if (in_array($request->status, ['in_progress', 'ready_to_pickup', 'completed'], true)) {
            $this->deductPartsFromInventory($order);
        }

        $order->save();

        // Record status history
        $historyNotes = $request->notes ?? null;
        if ($mechanicChanged) {
            $changeNote = $this->mechanicChangeNote($oldMechanicId, $effectiveMechanicId);
            $historyNotes = $historyNotes ? $historyNotes . ' ' . $changeNote : $changeNote;
        }
        ServiceOrderStatusHistory::create([
            'service_order_id' => $order->id,
            'old_status' => $oldStatus,
            'new_status' => $request->status,
            'user_id' => Auth::id(),
            'notes' => $historyNotes,
        ]);

        if ($oldStatus !== 'completed' && $request->status === 'completed') {
            $this->syncWarrantyRegistrationsForFinalizedOrder($order);
        }

        if ($oldStatus === 'completed' && $request->status !== 'completed') {
            // Buka ulang tidak melepas stok: part masih terpasang atau
            // terpesan untuk order ini. Garansi saja yang dicabut sampai
            // order selesai lagi.
            $this->warrantyRegistrationService->removeByServiceOrder($order->id);
        }

        if ($request->status === 'cancelled') {
            // Pembatalan hanya dari menunggu yang belum memotong stok;
            // pelepasan ini defensif untuk keadaan menyimpang.
            FIFOCostingService::releaseStockForReference(
                ServiceOrder::class,
                (int) $order->id,
                "Pembatalan Service Order: {$order->order_number}",
                Auth::id()
            );
            // Update per model agar pelepasan modal tercatat audit.
            $order->details()->whereNotNull('part_id')->get()
                ->each->update(['source_purchase_detail_id' => null, 'cost_price' => 0]);
            // Kuota voucher kembali; aman dipanggil ulang saat batal dua kali.
            $this->voucherService->clearUsageBySource(ServiceOrder::class, (int) $order->id);
        }
        if ($oldStatus !== 'cancelled' && $request->status === 'cancelled') {
            $this->payments()->reverseAll($order, Auth::id(), 'Order service dibatalkan');
        }

        return $this->jsonOrRedirect(null, [], 'Status updated.', $order->toArray());
        });
    }

    /**
     * Catat status PKB SDMS secara manual. Endpoint ini tidak memanggil
     * SDMS; nomor PKB wajib berasal dari pengguna saat status issued.
     */
    public function updatePkbStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'sdms_pkb_status' => 'required|in:' . implode(',', ServiceOrder::SDMS_PKB_STATUSES),
            'sdms_pkb_number' => 'required_if:sdms_pkb_status,issued|nullable|string|max:100',
        ], [
            'sdms_pkb_number.required_if' => 'Nomor PKB wajib diisi saat PKB sudah terbit.',
        ]);

        $order = ServiceOrder::findOrFail($id);
        $status = $validated['sdms_pkb_status'];
        $number = isset($validated['sdms_pkb_number']) ? trim($validated['sdms_pkb_number']) : null;

        $order->sdms_pkb_status = $status;
        if ($status === ServiceOrder::SDMS_PKB_ISSUED) {
            $order->sdms_pkb_number = $number;
            $order->sdms_pkb_synced_at = now();
        } elseif ($status === ServiceOrder::SDMS_PKB_NOT_NEEDED) {
            $order->sdms_pkb_number = null;
            $order->sdms_pkb_synced_at = null;
        } else {
            // pending/failed: belum terbit, jadi belum ada waktu sinkron.
            // Nomor lama dipertahankan kecuali pengguna mengirim nomor baru.
            if ($number !== null && $number !== '') {
                $order->sdms_pkb_number = $number;
            }
            $order->sdms_pkb_synced_at = null;
        }
        $order->save();

        return $this->jsonOrRedirect(null, [], 'Status PKB berhasil diperbarui.', [
            'id' => $order->id,
            'sdms_pkb_status' => $order->sdms_pkb_status,
            'sdms_pkb_number' => $order->sdms_pkb_number,
            'sdms_pkb_synced_at' => $order->sdms_pkb_synced_at?->toISOString(),
        ]);
    }

    /**
     * Simpan draf identitas hasil pencarian (SDMS/lokal) sebagai data
     * lokal: pelanggan dan kendaraan dibuat bila belum ada, field yang
     * masih kosong dilengkapi dari data SDMS, dan data lokal yang sudah
     * terisi tidak ditimpa kecuali field inti yang memang dikoreksi
     * pengguna di draf (edited_fields). Tidak ada penulisan ke SDMS.
     */
    public function saveIdentity(Request $request)
    {
        $validated = $request->validate([
            'customer' => 'required|array',
            'customer.name' => 'required|string|max:255',
            'customer.phone' => 'required|string|max:30',
            'customer.email' => 'nullable|string|max:255',
            'customer.address' => 'nullable|string|max:1000',
            'customer.city' => 'nullable|string|max:100',
            'customer.birth_date' => 'nullable|string|max:30',
            'customer.identity_number' => 'nullable|string|max:30',
            'vehicle' => 'required|array',
            'vehicle.plate_number' => 'required|string|max:20',
            'vehicle.brand' => 'required|string|max:100',
            'vehicle.model' => 'required|string|max:100',
            'vehicle.year' => 'nullable|integer|min:1900|max:'.(date('Y') + 1),
            'vehicle.color' => 'nullable|string|max:50',
            'vehicle.chassis_number' => 'nullable|string|max:100',
            'vehicle.engine_number' => 'nullable|string|max:100',
            'vehicle.type_label' => 'nullable|string|max:255',
            'edited_fields' => 'nullable|array',
            'edited_fields.*' => 'string|max:50',
        ]);

        [$customer, $vehicle] = DB::transaction(fn () => $this->resolveIdentity(
            $validated['customer'],
            $validated['vehicle'],
            $validated['edited_fields'] ?? [],
        ));

        $vehicle->load(['customer:id,name,phone', 'vehicleType:id,brand,model,variant']);
        $customer->load(['vehicles.vehicleType:id,brand,model,variant']);

        return response()->json([
            'success' => true,
            'message' => 'Data pelanggan dan kendaraan tersimpan lokal.',
            'data' => [
                'customer' => $customer,
                'vehicle' => $vehicle,
            ],
        ]);
    }

    /**
     * Satu jenis jasa hanya boleh muncul sekali dalam satu order;
     * qty jasa selalu 1. Order lama yang terlanjur punya jasa dobel
     * tetap bisa diedit selama jumlah dobelnya tidak bertambah, agar
     * totalnya tidak berubah diam-diam; dobel baru ditolak.
     */
    private function validateUniqueServices($items, ?ServiceOrder $existingOrder = null): void
    {
        $counts = collect($items ?? [])
            ->pluck('service_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->countBy();

        $existingCounts = $existingOrder
            ? $existingOrder->details()->whereNotNull('service_id')->pluck('service_id')
                ->map(fn ($id) => (int) $id)->countBy()
            : collect();

        foreach ($counts as $serviceId => $count) {
            if ($count > 1 && $count > (int) ($existingCounts[$serviceId] ?? 0)) {
                $title = \App\Models\Service::whereKey($serviceId)->value('title');
                throw ValidationException::withMessages([
                    'items' => 'Jasa '.($title ? "\"{$title}\" " : '')
                        .'sudah ada di pesanan. Satu jenis jasa hanya bisa ditambahkan satu kali.',
                ]);
            }
        }
    }

    /**
     * Jasa nonaktif tidak boleh dipilih kasir. Pengecualian hanya jasa
     * yang sudah ada di order ini, agar order lama tetap bisa diedit
     * tanpa mengganti jasanya; jasa nonaktif baru ditolak.
     */
    private function validateActiveServices($items, ?ServiceOrder $existingOrder = null): void
    {
        $existingIds = $existingOrder
            ? $existingOrder->details()->whereNotNull('service_id')->pluck('service_id')
                ->map(fn ($id) => (int) $id)->all()
            : [];

        $newIds = collect($items ?? [])
            ->pluck('service_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->diff($existingIds);

        if ($newIds->isEmpty()) {
            return;
        }

        $inactive = \App\Models\Service::whereIn('id', $newIds)
            ->where('status', '!=', 'active')
            ->first();

        if ($inactive) {
            throw ValidationException::withMessages([
                'items' => "Jasa \"{$inactive->title}\" sudah nonaktif dan tidak bisa dipilih. Pilih jasa aktif lain.",
            ]);
        }
    }

    /**
     * Temukan atau buat pelanggan + kendaraan dari data identitas.
     * Kendaraan dicocokkan dari nomor polisi ternormalisasi, pelanggan
     * dari telepon ternormalisasi atau NIK. Pemilik tercatat kendaraan
     * tidak dipindahkan diam-diam bila berbeda dari hasil cocok telepon.
     *
     * @return array{0: \App\Models\Customer, 1: \App\Models\Vehicle}
     */
    private function resolveIdentity(array $customerData, array $vehicleData, array $editedFields = []): array
    {
        $plate = self::normalizePlate($vehicleData['plate_number'] ?? '');
        $vehicle = \App\Models\Vehicle::query()
            ->where('plate_normalized', $plate)
            ->first();

        $customer = $vehicle?->customer
            ?? self::findCustomerByNormalizedPhone((string) ($customerData['phone'] ?? ''))
            ?? (!empty($customerData['identity_number'])
                ? \App\Models\Customer::where('identity_number', $customerData['identity_number'])->first()
                : null);

        $customerValues = $this->sanitizeCustomerIdentity($customerData);
        if (!$customer) {
            $customer = \App\Models\Customer::create($customerValues);
        } else {
            $this->fillEmptyFields($customer, $customerValues, $editedFields, ['name', 'phone']);
        }

        $vehicleValues = $this->sanitizeVehicleIdentity($vehicleData);
        if (!$vehicle) {
            $vehicle = \App\Models\Vehicle::create([
                'customer_id' => $customer->id,
                'plate_number' => $plate,
                ...$vehicleValues,
            ]);
        } else {
            $this->fillEmptyFields($vehicle, $vehicleValues, $editedFields, ['brand', 'model']);
            // Pelanggan hasil cocok telepon/NIK bisa berbeda dari pemilik
            // tercatat; yang dipakai adalah pemilik kendaraan.
            $customer = $vehicle->customer ?? $customer;
        }

        return [$customer->fresh(), $vehicle->fresh()];
    }

    /** Field pelanggan lokal yang bisa dilengkapi dari SDMS. */
    private function sanitizeCustomerIdentity(array $data): array
    {
        $email = trim((string) ($data['email'] ?? ''));
        $birthDate = trim((string) ($data['birth_date'] ?? ''));
        $identityNumber = preg_replace('/\D/', '', (string) ($data['identity_number'] ?? ''));

        return array_filter([
            'name' => trim((string) ($data['name'] ?? '')) ?: null,
            'phone' => trim((string) ($data['phone'] ?? '')) ?: null,
            // Email placeholder SDMS yang tidak valid dibuang, bukan
            // menggagalkan simpan data lokal.
            'email' => filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null,
            'address' => trim((string) ($data['address'] ?? '')) ?: null,
            'city' => trim((string) ($data['city'] ?? '')) ?: null,
            'birth_date' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $birthDate) && $birthDate > '1900-01-01'
                ? $birthDate : null,
            'identity_type' => $identityNumber !== '' ? 'KTP' : null,
            'identity_number' => $identityNumber !== '' ? $identityNumber : null,
        ], fn ($value) => $value !== null && $value !== '');
    }

    /** Field kendaraan lokal yang bisa dilengkapi dari SDMS. */
    private function sanitizeVehicleIdentity(array $data): array
    {
        $year = isset($data['year']) && is_numeric($data['year']) ? (int) $data['year'] : null;
        if ($year !== null && ($year < 1900 || $year > (int) date('Y') + 1)) {
            $year = null;
        }

        return array_filter([
            'vehicle_type_id' => $this->matchVehicleTypeId($data),
            'brand' => trim((string) ($data['brand'] ?? '')) ?: null,
            'model' => trim((string) ($data['model'] ?? '')) ?: null,
            'year' => $year,
            'manufacture_year' => $year,
            'color' => trim((string) ($data['color'] ?? '')) ?: null,
            'chassis_number' => trim((string) ($data['chassis_number'] ?? '')) ?: null,
            'engine_number' => trim((string) ($data['engine_number'] ?? '')) ?: null,
        ], fn ($value) => $value !== null && $value !== '');
    }

    /**
     * Cocokkan tipe motor master dari label SDMS (marketName /
     * nameVehicleType / description). Hanya kecocokan persis sesudah
     * normalisasi dan hanya bila hasilnya tunggal, agar harga jasa
     * per tipe tidak salah sasaran.
     */
    private function matchVehicleTypeId(array $vehicleData): ?int
    {
        $normalize = fn ($value) => preg_replace('/[^a-z0-9]/', '', strtolower((string) $value));
        $labels = array_filter(array_map($normalize, [
            $vehicleData['type_label'] ?? '',
            $vehicleData['model'] ?? '',
            trim(($vehicleData['brand'] ?? '').' '.($vehicleData['model'] ?? '')),
        ]));
        if ($labels === []) {
            return null;
        }

        $matches = \App\Models\VehicleType::query()
            ->where('is_active', true)
            ->get()
            ->filter(function ($type) use ($normalize, $labels) {
                $candidates = array_filter(array_map($normalize, [
                    trim("{$type->brand} {$type->model} {$type->variant}"),
                    trim("{$type->model} {$type->variant}"),
                    $type->variant ? null : $type->model,
                ]));

                return array_intersect($candidates, $labels) !== [];
            });

        return $matches->count() === 1 ? (int) $matches->first()->id : null;
    }

    /**
     * Lengkapi field kosong dari data SDMS tanpa menimpa data lokal
     * yang sudah terisi. Field inti yang dikoreksi pengguna di draf
     * (editedFields) adalah pengecualian yang disengaja.
     */
    private function fillEmptyFields($model, array $values, array $editedFields, array $coreFields): void
    {
        $changes = [];
        foreach ($values as $field => $value) {
            $current = $model->{$field};
            $isEmpty = $current === null || (is_string($current) && trim($current) === '');
            $userCorrected = in_array($field, $coreFields, true)
                && in_array($field, $editedFields, true)
                && (string) $current !== (string) $value;
            if (!$isEmpty && !$userCorrected) {
                continue;
            }
            if ($field === 'identity_number'
                && \App\Models\Customer::where('identity_number', $value)
                    ->whereKeyNot($model->id)->exists()) {
                continue;
            }
            if ($field === 'phone'
                && \App\Models\Customer::where('phone', $value)
                    ->whereKeyNot($model->id)->exists()) {
                continue;
            }
            $changes[$field] = $value;
        }
        if ($changes !== []) {
            $model->update($changes);
        }
    }

    /**
     * Pencarian pelanggan/kendaraan lokal untuk penerimaan hibrida:
     * satu kata kunci dicocokkan ke nomor polisi, telepon, dan nama.
     */
    public function localSearch(Request $request)
    {
        $keyword = trim((string) $request->input('q', ''));
        if (mb_strlen($keyword) < 2) {
            return response()->json([
                'success' => true,
                'message' => 'Kata kunci minimal 2 karakter.',
                'data' => [],
            ]);
        }

        $plateKeyword = self::normalizePlate($keyword);
        // Fragmen tanpa awalan 0/62 agar cocok dengan format tersimpan
        // 08..., +628..., maupun 628....
        $phoneKeyword = substr(ltrim(self::normalizePhone($keyword), '0'), -9);
        $like = '%' . $keyword . '%';

        $vehicles = \App\Models\Vehicle::query()
            ->with([
                'customer:id,name,phone',
                'serviceOrders' => fn ($query) => $query
                    ->whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
                    ->oldest()
                    ->select('id', 'vehicle_id', 'order_number', 'status'),
            ])
            ->withMax('serviceOrders', 'odometer_km')
            ->where(function ($query) use ($like, $plateKeyword, $phoneKeyword) {
                $query->where('plate_number', 'like', $like)
                    ->orWhereHas('customer', function ($customerQuery) use ($like, $phoneKeyword) {
                        $customerQuery->where('name', 'like', $like);
                        if ($phoneKeyword !== '') {
                            $customerQuery->orWhere('phone', 'like', '%' . $phoneKeyword . '%');
                        }
                    });
                if ($plateKeyword !== '') {
                    $query->orWhere('plate_normalized', 'like', '%' . $plateKeyword . '%');
                }
            })
            ->orderBy('plate_number')
            ->limit(8)
            ->get();

        $data = $vehicles->map(fn ($vehicle) => [
            'customer_id' => $vehicle->customer_id,
            'customer_name' => $vehicle->customer?->name,
            'customer_phone' => $vehicle->customer?->phone,
            'vehicle_id' => $vehicle->id,
            'vehicle_type_id' => $vehicle->vehicle_type_id,
            'plate_number' => $vehicle->plate_number,
            'brand' => $vehicle->brand,
            'model' => $vehicle->model,
            'last_odometer_km' => $vehicle->service_orders_max_odometer_km !== null
                ? (int) $vehicle->service_orders_max_odometer_km
                : null,
            'active_order_id' => $vehicle->serviceOrders->first()?->id,
            'active_order_number' => $vehicle->serviceOrders->first()?->order_number,
            'active_order_status' => $vehicle->serviceOrders->first()?->status,
        ])->values();

        // Pelanggan yang cocok tetapi kendaraannya belum tercatat tetap
        // ditawarkan, selama kuota hasil belum penuh.
        if ($data->count() < 8) {
            $knownCustomerIds = $data->pluck('customer_id')->filter()->all();
            $customers = \App\Models\Customer::query()
                ->where(function ($query) use ($like, $phoneKeyword) {
                    $query->where('name', 'like', $like);
                    if ($phoneKeyword !== '') {
                        $query->orWhere('phone', 'like', '%' . $phoneKeyword . '%');
                    }
                })
                ->when($knownCustomerIds !== [], fn ($query) => $query->whereNotIn('id', $knownCustomerIds))
                ->orderBy('name')
                ->limit(8 - $data->count())
                ->get(['id', 'name', 'phone']);

            foreach ($customers as $customer) {
                $data->push([
                    'customer_id' => $customer->id,
                    'customer_name' => $customer->name,
                    'customer_phone' => $customer->phone,
                    'vehicle_id' => null,
                    'plate_number' => null,
                    'brand' => null,
                    'model' => null,
                    'last_odometer_km' => null,
                ]);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Hasil pencarian pelanggan lokal.',
            'data' => $data->values(),
        ]);
    }

    private static function normalizePlate(?string $plate): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $plate));
    }


    /** Samakan format telepon Indonesia: +62/62/8... menjadi 08... */
    private static function normalizePhone(?string $phone): string
    {
        $digits = preg_replace('/\D/', '', (string) $phone);
        if (str_starts_with($digits, '62')) {
            $digits = '0' . substr($digits, 2);
        } elseif (str_starts_with($digits, '8')) {
            $digits = '0' . $digits;
        }

        return $digits;
    }

    private static function findCustomerByNormalizedPhone(string $phone): ?\App\Models\Customer
    {
        $normalized = self::normalizePhone($phone);
        if (strlen($normalized) < 9) {
            return null;
        }

        // Saring kasar memakai 9 digit terakhir, lalu cocokkan persis
        // sesudah normalisasi di PHP (format tersimpan bisa beragam).
        return \App\Models\Customer::query()
            ->where('phone', 'like', '%' . substr($normalized, -9) . '%')
            ->get()
            ->first(fn ($customer) => self::normalizePhone($customer->phone) === $normalized);
    }

    public function updatePayment(Request $request, $id)
    {
        $validated = $request->validate([
            'payment_amount' => 'nullable|integer|min:0',
            'applied_amount' => 'nullable|integer|min:0',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'payment_meta' => 'nullable|array',
            'received_denominations' => 'nullable|array',
            'received_denominations.*.denomination_id' => 'required_with:received_denominations|exists:cash_denominations,id',
            'received_denominations.*.quantity' => 'required_with:received_denominations|integer|min:0',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        $order = ServiceOrder::findOrFail($id);
        $this->payments()->record($order, $validated, 'in', (int) $request->user()->id, $validated['idempotency_key'] ?? null);

        return $this->jsonOrRedirect(null, [], 'Pembayaran berhasil dicatat');
    }

    public function claimWarranty(Request $request, $id, $detailId)
    {
        $order = ServiceOrder::findOrFail($id);
        $detail = ServiceOrderDetail::with(['service', 'part'])->findOrFail($detailId);

        if ((int) $detail->service_order_id !== (int) $order->id) {
            throw ValidationException::withMessages([
                'error' => ['Detail garansi tidak valid untuk service order ini.'],
            ]);
        }

        $validated = $request->validate([
            'claim_notes' => 'nullable|string|max:1000',
        ]);

        $registration = WarrantyRegistration::query()
            ->where('source_type', ServiceOrder::class)
            ->where('source_id', $order->id)
            ->where('source_detail_id', $detail->id)
            ->first();

        if (!$registration) {
            throw ValidationException::withMessages([
                'error' => ['Item ini tidak memiliki registri garansi.'],
            ]);
        }

        if (!empty($registration->claimed_at) || $registration->status === 'claimed') {
            throw ValidationException::withMessages([
                'error' => ['Garansi item ini sudah pernah diklaim.'],
            ]);
        }

        $endDate = Carbon::parse($registration->warranty_end_date)->startOfDay();
        if (now()->startOfDay()->gt($endDate)) {
            throw ValidationException::withMessages([
                'error' => ['Masa garansi item ini sudah berakhir.'],
            ]);
        }

        $registration->update([
            'status' => 'claimed',
            'claimed_at' => now(),
            'claimed_by' => Auth::id(),
            'claim_notes' => $validated['claim_notes'] ?? null,
        ]);
        return $this->jsonOrRedirect(null, [], 'Klaim garansi berhasil dicatat', $registration->toArray());
    }

    public function destroy($id)
    {
        $order = ServiceOrder::findOrFail($id);
        // Order selesai atau yang sudah menyentuh uang/stok adalah
        // riwayat bengkel; menghapusnya membocorkan stok dan garansi.
        $hasMoneyOrStockHistory = (int) $order->paid_amount > 0
            || $order->paymentRecords()->exists()
            || \App\Models\PartStockMovement::where('reference_type', ServiceOrder::class)
                ->where('reference_id', $order->id)->exists()
            || WarrantyRegistration::where('source_type', ServiceOrder::class)
                ->where('source_id', $order->id)->exists();
        if ($order->status === 'completed' || $hasMoneyOrStockHistory) {
            throw ValidationException::withMessages([
                'error' => 'Order service yang sudah selesai atau punya riwayat pembayaran dan stok tidak bisa dihapus. Batalkan order aktif bila memang tidak jadi dikerjakan.',
            ]);
        }
        $orderId = $order->id;
        DB::transaction(function () use ($order) {
            $this->payments()->reverseAll($order, Auth::id(), 'Order service dihapus');
            $this->voucherService->clearUsageBySource(ServiceOrder::class, (int) $order->id);
            $order->delete();
        });

        $this->dispatchBroadcastSafely(
            fn () => ServiceOrderDeleted::dispatch($orderId),
            'ServiceOrderDeleted'
        );

        return $this->jsonOrRedirect('service-orders.index', [], 'Service order deleted.');
    }

    /**
     * Calculate and update service order costs
     */
    private function calculateServiceOrderCosts($order, $items)
    {
        $laborCost = 0;
        $materialCost = 0;

        $selectedServiceIds = collect($items)
            ->pluck('service_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $vehicleTypeId = $order->vehicle_id
            ? \App\Models\Vehicle::whereKey($order->vehicle_id)->value('vehicle_type_id')
            : null;

        $servicesById = \App\Models\Service::with([
                'priceAdjustments.triggerService',
                'priceAdjustments.triggerCategory',
                'mechanicIncentives',
                'vehiclePrices' => fn ($prices) => $prices->when(
                    $vehicleTypeId,
                    fn ($prices) => $prices->where('vehicle_type_id', $vehicleTypeId)
                ),
            ])
            ->whereIn('id', $selectedServiceIds)
            ->get()
            ->keyBy('id');

        $mechanic = $order->mechanic_id ? Mechanic::find($order->mechanic_id) : null;
        $selectedServiceCategoryIds = $servicesById
            ->map(fn ($svc) => $svc->service_category_id ? (int) $svc->service_category_id : null)
            ->all();

        foreach ($items as $item) {
            // Add service if exists
            if (!empty($item['service_id'])) {
                $service = $servicesById->get((int) $item['service_id']);
                $servicePrice = $service ? $service->priceForVehicleType($vehicleTypeId ? (int) $vehicleTypeId : null) : 0;

                $overrideReason = trim((string) ($item['auto_discount_override_reason'] ?? ''));
                $autoDiscount = $service && $overrideReason === ''
                    ? WorkshopPricingService::calculateAutoDiscount($service, $servicePrice, $selectedServiceIds, $selectedServiceCategoryIds)
                    : [
                        'discount_amount' => 0,
                        'adjusted_price' => $servicePrice,
                        'notes' => $overrideReason !== '' ? 'Potongan otomatis dibatalkan kasir: '.$overrideReason : null,
                    ];

                $serviceAmount = (int) ($autoDiscount['adjusted_price'] ?? $servicePrice);
                $serviceDiscountType = $item['service_discount_type'] ?? 'none';
                $serviceDiscountValue = $item['service_discount_value'] ?? 0;
                $serviceFinal = DiscountTaxService::calculateAmountWithDiscount(
                    $serviceAmount,
                    $serviceDiscountType,
                    $serviceDiscountValue
                );
                $serviceDiscountAmount = max(0, $serviceAmount - $serviceFinal);

                $incentive = $service
                    ? WorkshopPricingService::resolveIncentivePercentageWithBasis($service, $mechanic)
                    : ['percentage' => 0, 'basis' => null];
                $incentivePercentage = $incentive['percentage'];
                // Biaya tukang hanya untuk jasa luar; jasa biasa yang
                // dikirimi biaya tetap tersimpan kosong agar laporan
                // OPL dan margin tidak tercemar.
                $isExternalWork = (bool) ($service?->is_external_work ?? false);
                $externalCost = $isExternalWork
                    && isset($item['external_cost']) && $item['external_cost'] !== ''
                    ? (int) $item['external_cost'] : null;
                $externalWorkerName = $isExternalWork
                    ? (trim((string) ($item['external_worker_name'] ?? '')) ?: null) : null;
                $incentiveAmount = WorkshopPricingService::calculateDetailIncentiveAmount(
                    $serviceFinal, $incentivePercentage, $isExternalWork, $externalCost
                );

                $detail = ServiceOrderDetail::create([
                    'service_order_id' => $order->id,
                    'service_id' => $item['service_id'],
                    'part_id' => null,
                    'qty' => 1,
                    'price' => $servicePrice,
                    'amount' => $serviceAmount,
                    'base_amount' => $servicePrice,
                    'auto_discount_amount' => (int) ($autoDiscount['discount_amount'] ?? 0),
                    'auto_discount_notes' => $autoDiscount['notes'] ?? null,
                    'auto_discount_override_reason' => $overrideReason !== '' ? $overrideReason : null,
                    'auto_discount_override_by' => $overrideReason !== '' ? Auth::id() : null,
                    'auto_discount_override_at' => $overrideReason !== '' ? now() : null,
                    'discount_type' => $serviceDiscountType,
                    'discount_value' => $serviceDiscountValue,
                    'discount_amount' => $serviceDiscountAmount,
                    'final_amount' => $serviceFinal,
                    'external_cost' => $externalCost,
                    'external_worker_name' => $externalWorkerName,
                    'incentive_percentage' => $incentivePercentage,
                    'incentive_amount' => $incentiveAmount,
                    'incentive_basis' => $incentive['basis'],
                ]);

                $detail->calculateFinalAmount()->save();

                $laborCost += $serviceFinal;
            }

            // Add parts if exists
            if (!empty($item['parts']) && is_array($item['parts'])) {
                foreach ($item['parts'] as $part) {
                    $partPrice = (int)($part['price'] ?? 0);
                    $partQty = (int)($part['qty'] ?? 1);
                    $partAmount = $partPrice * $partQty;
                    $partDiscountType = $part['discount_type'] ?? 'none';
                    $partDiscountValue = $part['discount_value'] ?? 0;
                    $partFinal = DiscountTaxService::calculateAmountWithDiscount(
                        $partAmount,
                        $partDiscountType,
                        $partDiscountValue
                    );
                    $partDiscountAmount = max(0, $partAmount - $partFinal);

                    $detail = ServiceOrderDetail::create([
                        'service_order_id' => $order->id,
                        'service_id' => null,
                        'part_id' => $part['part_id'] ?? null,
                        'source_purchase_detail_id' => null,
                        'cost_price' => 0,
                        'selling_price' => $partQty > 0 ? (int) round($partFinal / $partQty) : $partPrice,
                        'qty' => $partQty,
                        'price' => $partPrice,
                        'amount' => $partAmount,
                        'base_amount' => $partAmount,
                        'auto_discount_amount' => 0,
                        'auto_discount_notes' => null,
                        'discount_type' => $partDiscountType,
                        'discount_value' => $partDiscountValue,
                        'discount_amount' => $partDiscountAmount,
                        'final_amount' => $partFinal,
                        'incentive_percentage' => 0,
                        'incentive_amount' => 0,
                    ]);

                    $detail->calculateFinalAmount()->save();

                    $materialCost += $partFinal;
                }
            }
        }

        $order->labor_cost = $laborCost;
        $order->material_cost = $materialCost;
        $order->recalculateTotals()->save();
    }

    /**
     * Kilometer tercatat tidak boleh mundur. Batas bawahnya adalah
     * odometer terbesar kendaraan ini dari order lain, sama dengan
     * previous_odometer_km yang ditampilkan formulir.
     */
    /**
     * Satu kendaraan hanya boleh punya satu order aktif. Appointment
     * yang belum menjadi order tidak menghalangi.
     */
    private function validateVehicleHasNoActiveOrder($vehicleId, ?int $excludeOrderId = null): void
    {
        if (!$vehicleId) {
            return;
        }

        $activeOrder = ServiceOrder::where('vehicle_id', $vehicleId)
            ->whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
            ->when($excludeOrderId, fn ($query) => $query->where('id', '!=', $excludeOrderId))
            ->oldest()
            ->first(['id', 'order_number', 'status']);

        if ($activeOrder) {
            $statusLabel = [
                'pending' => 'Menunggu',
                'in_progress' => 'Dikerjakan',
                'ready_to_pickup' => 'Siap Diambil',
            ][$activeOrder->status] ?? $activeOrder->status;

            throw ValidationException::withMessages([
                'vehicle_id' => "Motor ini masih punya order aktif {$activeOrder->order_number} ({$statusLabel}). Selesaikan atau batalkan order itu dulu sebelum membuat order baru.",
            ]);
        }
    }

    private function validateOdometerNotBelowPrevious($vehicleId, $odometerKm, ?int $excludeOrderId = null, ?int $minimumKm = null): void
    {
        if (!$vehicleId || $odometerKm === null || $odometerKm === '') {
            return;
        }

        $previousKm = ServiceOrder::where('vehicle_id', $vehicleId)
            ->whereNotNull('odometer_km')
            ->when($excludeOrderId, fn ($query) => $query->where('id', '!=', $excludeOrderId))
            ->max('odometer_km');
        $minimumKm = max((int) ($previousKm ?? 0), (int) ($minimumKm ?? 0));

        if ((int) $odometerKm < $minimumKm) {
            throw ValidationException::withMessages([
                'odometer_km' => 'Odometer tidak boleh lebih kecil dari kilometer sebelumnya ('
                    . number_format($minimumKm, 0, ',', '.') . ' km).',
            ]);
        }
    }

    private function validateDiscountBounds(Request $request): void
    {
        $errors = [];

        $topLevelDiscountType = $request->input('discount_type', 'none');
        $topLevelDiscountValue = (float) $request->input('discount_value', 0);
        if ($topLevelDiscountType === 'percent' && $topLevelDiscountValue > 100) {
            $errors['discount_value'] = 'The discount percentage must not be greater than 100.';
        }

        $topLevelTaxType = $request->input('tax_type', 'none');
        $topLevelTaxValue = (float) $request->input('tax_value', 0);
        if ($topLevelTaxType === 'percent' && $topLevelTaxValue > 100) {
            $errors['tax_value'] = 'The tax percentage must not be greater than 100.';
        }

        foreach ((array) $request->input('items', []) as $itemIndex => $item) {
            $serviceDiscountType = $item['service_discount_type'] ?? 'none';
            $serviceDiscountValue = (float) ($item['service_discount_value'] ?? 0);
            if ($serviceDiscountType === 'percent' && $serviceDiscountValue > 100) {
                $errors["items.$itemIndex.service_discount_value"] = 'The service discount percentage must not be greater than 100.';
            }

            foreach ((array) ($item['parts'] ?? []) as $partIndex => $part) {
                $partDiscountType = $part['discount_type'] ?? 'none';
                $partDiscountValue = (float) ($part['discount_value'] ?? 0);
                if ($partDiscountType === 'percent' && $partDiscountValue > 100) {
                    $errors["items.$itemIndex.parts.$partIndex.discount_value"] = 'The items.' . $itemIndex . '.parts.' . $partIndex . '.discount_value field must not be greater than 100.';
                }
            }
        }

        if (!empty($errors)) {
            throw ValidationException::withMessages($errors);
        }
    }

    /**
     * Potong stok FIFO part order yang sedang dikerjakan. Detail yang
     * sudah terpotong dilewati: batch sumber terisi, atau movement
     * keluarnya sudah ada untuk stok legacy tanpa batch.
     */
    private function deductPartsFromInventory($order)
    {
        $order->unsetRelation('details');
        $order->loadMissing('details.part');

        foreach ($order->details as $detail) {
            if ($detail->part_id) {
                if ((int) ($detail->source_purchase_detail_id ?? 0) > 0) {
                    continue;
                }
                $alreadyDeducted = PartStockMovement::query()
                    ->where('service_order_detail_id', $detail->id)
                    ->where('type', 'out')
                    ->exists();
                if ($alreadyDeducted) {
                    continue;
                }

                $part = $detail->part ?: \App\Models\Part::find($detail->part_id);
                if ($part) {
                    $pricing = FIFOCostingService::consumeStock(
                        $part,
                        (int) $detail->qty,
                        ServiceOrder::class,
                        (int) $order->id,
                        "Service Order: {$order->order_number}",
                        Auth::id(),
                        null,
                        $detail,
                        (int) $detail->price
                    );

                    $detail->update([
                        'source_purchase_detail_id' => $pricing['source_purchase_detail_id'],
                        'cost_price' => $pricing['cost_price'],
                        'selling_price' => $detail->qty > 0 ? (int) round($detail->final_amount / $detail->qty) : (int) $detail->price,
                    ]);
                }
            }
        }
    }

    private function syncWarrantyRegistrationsForFinalizedOrder(ServiceOrder $order): void
    {
        $order->loadMissing('details.service', 'details.part');

        foreach ($order->details as $detail) {
            $this->warrantyRegistrationService->registerFromServiceOrderDetail($order, $detail);
        }
    }

    private function applyVoucherToServiceOrder(ServiceOrder $order, ?string $voucherCode, ?string $preserveVoucherCode = null, ?int $preserveDiscountAmount = null): void
    {
        // Satu transaksi agar kunci baris voucher bertahan dari
        // validasi sampai pemakaian tercatat.
        \Illuminate\Support\Facades\DB::transaction(
            fn () => $this->applyVoucherToServiceOrderLocked($order, $voucherCode, $preserveVoucherCode, $preserveDiscountAmount)
        );
    }

    private function applyVoucherToServiceOrderLocked(ServiceOrder $order, ?string $voucherCode, ?string $preserveVoucherCode = null, ?int $preserveDiscountAmount = null): void
    {
        $context = $this->collectServiceOrderVoucherContext($order);

        $voucherResult = $this->voucherService->validateForTransaction($voucherCode, [
            'customer_id' => (int) ($order->customer_id ?? 0),
            'subtotal' => (int) ($order->total ?? 0),
            'part_ids' => $context['part_ids'],
            'part_category_ids' => $context['part_category_ids'],
            'service_ids' => $context['service_ids'],
            'service_category_ids' => $context['service_category_ids'],
            'transaction_discount_type' => $order->discount_type ?? 'none',
            'transaction_discount_value' => $order->discount_value ?? 0,
            'preserve_voucher_code' => $preserveVoucherCode,
            'preserve_discount_amount' => $preserveDiscountAmount,
            'items' => $context['items'],
            'lock' => true,
            'exclude_source_type' => ServiceOrder::class,
            'exclude_source_id' => (int) $order->id,
        ]);

        $voucher = $voucherResult['voucher'];
        $voucherDiscountAmount = (int) ($voucherResult['discount_amount'] ?? 0);
        $keptCode = $voucher?->code ?? ($voucherResult['preserved_code'] ?? null);

        if (!$keptCode) {
            $this->voucherService->clearUsageBySource(ServiceOrder::class, (int) $order->id);
        }

        $order->update([
            'voucher_id' => $voucher?->id,
            'voucher_code' => $keptCode,
            'voucher_discount_amount' => $keptCode ? $voucherDiscountAmount : 0,
        ]);

        $order->recalculateTotals()->save();

        if ($voucher) {
            $this->voucherService->markUsed(
                $voucher,
                ServiceOrder::class,
                (int) $order->id,
                $order->customer_id ? (int) $order->customer_id : null,
                $voucherDiscountAmount,
                [
                    'order_number' => $order->order_number,
                ]
            );
        }
    }

    private function collectServiceOrderVoucherContext(ServiceOrder $order): array
    {
        $order->loadMissing('details.service.category', 'details.part.category');

        $serviceIds = [];
        $serviceCategoryIds = [];
        $partIds = [];
        $partCategoryIds = [];
        $items = [];

        foreach ($order->details as $detail) {
            if ($detail->service_id) {
                $serviceIds[] = (int) $detail->service_id;
                if ($detail->service && $detail->service->service_category_id) {
                    $serviceCategoryIds[] = (int) $detail->service->service_category_id;
                }
            }

            if ($detail->part_id) {
                $partIds[] = (int) $detail->part_id;
                if ($detail->part && $detail->part->part_category_id) {
                    $partCategoryIds[] = (int) $detail->part->part_category_id;
                }
            }

            // Nilai akhir baris sudah sesudah diskon item dan
            // potongan otomatis jasa, basis potongan voucher.
            $items[] = [
                'amount' => max(0, (int) ($detail->final_amount ?? 0)),
                'part_id' => $detail->part_id ? (int) $detail->part_id : null,
                'part_category_id' => $detail->part?->part_category_id ? (int) $detail->part->part_category_id : null,
                'service_id' => $detail->service_id ? (int) $detail->service_id : null,
                'service_category_id' => $detail->service?->service_category_id ? (int) $detail->service->service_category_id : null,
            ];
        }

        return [
            'service_ids' => array_values(array_unique($serviceIds)),
            'service_category_ids' => array_values(array_unique($serviceCategoryIds)),
            'part_ids' => array_values(array_unique($partIds)),
            'part_category_ids' => array_values(array_unique($partCategoryIds)),
            'items' => $items,
        ];
    }

    // Pilihan mekanik transaksi baru hanya yang aktif; mekanik lama order
    // ini tetap tampil agar order lama bisa diedit tanpa mengganti.
    private function mechanicOptions(?int $currentMechanicId = null, bool $idNameOnly = false)
    {
        $query = Mechanic::query()
            ->where(fn ($q) => $q->where('status', 'active')
                ->when($currentMechanicId, fn ($sub) => $sub->orWhere('id', $currentMechanicId)))
            ->orderBy('name');

        return $idNameOnly ? $query->get(['id', 'name']) : $query->get();
    }

    private function assertMechanicSelectable(?int $mechanicId, ?int $currentMechanicId = null): void
    {
        if (!$mechanicId || $mechanicId === $currentMechanicId) {
            return;
        }
        $mechanic = Mechanic::find($mechanicId);
        if ($mechanic && $mechanic->status !== 'active') {
            throw ValidationException::withMessages([
                'mechanic_id' => "Mekanik {$mechanic->name} sedang tidak aktif dan tidak bisa dipilih untuk order baru.",
            ]);
        }
    }

    private function recalculateIncentives(ServiceOrder $order): void
    {
        $mechanic = $order->mechanic_id ? Mechanic::find($order->mechanic_id) : null;
        $details = $order->details()->whereNotNull('service_id')
            ->with('service.mechanicIncentives')->get();
        foreach ($details as $detail) {
            if (!$detail->service) {
                continue;
            }
            $incentive = WorkshopPricingService::resolveIncentivePercentageWithBasis($detail->service, $mechanic);
            $detail->update([
                'incentive_percentage' => $incentive['percentage'],
                'incentive_amount' => WorkshopPricingService::calculateDetailIncentiveAmount(
                    (int) $detail->final_amount,
                    $incentive['percentage'],
                    (bool) $detail->service->is_external_work,
                    $detail->external_cost === null ? null : (int) $detail->external_cost,
                ),
                'incentive_basis' => $incentive['basis'],
            ]);
        }
    }

    private function mechanicChangeNote(?int $oldMechanicId, ?int $newMechanicId): string
    {
        $name = fn (?int $id) => $id ? (Mechanic::whereKey($id)->value('name') ?? "#{$id}") : 'belum ada mekanik';

        return $oldMechanicId
            ? 'Mekanik diganti dari ' . $name($oldMechanicId) . ' ke ' . $name($newMechanicId) . '.'
            : 'Mekanik ditetapkan: ' . $name($newMechanicId) . '.';
    }

    private function recordMechanicChange(ServiceOrder $order, ?int $oldMechanicId, ?int $newMechanicId, string $status): void
    {
        if ($oldMechanicId === $newMechanicId) {
            return;
        }
        ServiceOrderStatusHistory::create([
            'service_order_id' => $order->id,
            'old_status' => $status,
            'new_status' => $status,
            'user_id' => Auth::id(),
            'notes' => $this->mechanicChangeNote($oldMechanicId, $newMechanicId),
        ]);
    }

    private function getCashDenominations()
    {
        return CashDenomination::query()
            ->with('drawerStock')
            ->where('is_active', true)
            ->orderBy('value')
            ->get(['id', 'value'])
            ->map(function ($denomination) {
                return [
                    'id' => $denomination->id,
                    'value' => (int) $denomination->value,
                    'quantity' => (int) ($denomination->drawerStock->quantity ?? 0),
                ];
            })
            ->values();
    }

}
