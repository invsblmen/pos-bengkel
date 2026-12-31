<?php

namespace App\Http\Controllers\Apps;

use App\Events\ServiceCreated;
use App\Events\ServiceDeleted;
use App\Events\ServiceUpdated;
use App\Http\Controllers\Controller;
use App\Models\Mechanic;
use App\Models\Service;
use App\Models\ServiceCategory;
use App\Support\DispatchesBroadcastSafely;
use App\Support\CsvExport;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Illuminate\Support\Str;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class ServiceController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function index(Request $request)
    {
        $filters = $this->listFilters($request);
        $perPage = in_array((int) $request->query('per_page'), [10, 15, 25, 50], true)
            ? (int) $request->query('per_page') : 15;

        $services = $this->filteredQuery($filters, withStatus: true)
            ->with(['category:id,name', 'aliases:id,service_id,alias'])
            ->paginate($perPage)
            ->withQueryString();

        // Payload daftar ramping: hanya yang tampil di tabel/kartu.
        $services->transform(fn (Service $service) => [
            'id' => $service->id,
            'code' => $service->code,
            'name' => $service->title,
            'description' => $service->description,
            'aliases' => $service->aliases->pluck('alias')->values(),
            'price' => $service->price,
            'duration' => $service->est_time_minutes,
            'status' => $service->status,
            'is_external_work' => (bool) $service->is_external_work,
            'service_category_id' => $service->service_category_id,
            'category' => $service->category
                ? ['id' => $service->category->id, 'name' => $service->category->name]
                : null,
        ]);

        // Ringkasan atas seluruh hasil pencarian + kategori (bukan
        // halaman berjalan); status tidak ikut menyaring agar tile
        // Aktif/Nonaktif tetap berarti saat salah satunya dipilih.
        $summaryQuery = $this->filteredQuery($filters, withStatus: false);
        $summary = [
            'total' => (clone $summaryQuery)->count(),
            'active' => (clone $summaryQuery)->where('status', 'active')->count(),
            'inactive' => (clone $summaryQuery)->where('status', 'inactive')->count(),
        ];

        return Inertia::render('Dashboard/Services/Index', [
            'services' => $services,
            'categories' => ServiceCategory::orderBy('name')->get(['id', 'name']),
            'summary' => $summary,
            'filters' => $filters + ['per_page' => $perPage],
        ]);
    }

    // Ekspor seluruh hasil filter (bukan halaman berjalan), format
    // csv atau xls; permission sama dengan daftar (services-access).
    public function export(Request $request)
    {
        $format = $request->query('format') === 'xls' ? 'xls' : 'csv';
        $rows = $this->filteredQuery($this->listFilters($request), withStatus: true)
            ->with(['category:id,name', 'aliases:id,service_id,alias'])
            ->get()
            ->map(fn (Service $service, int $i) => [
                $i + 1,
                $service->code,
                $service->title,
                $service->aliases->pluck('alias')->implode(', '),
                $service->category?->name ?? '-',
                (int) $service->price,
                (int) $service->est_time_minutes,
                $service->status === 'active' ? 'Aktif' : 'Nonaktif',
                $service->description ?? '',
            ]);
        $header = ['No', 'Kode', 'Nama Layanan', 'Alias', 'Kategori', 'Harga', 'Durasi (menit)', 'Status', 'Deskripsi'];
        $filename = 'layanan-'.now()->format('Y-m-d').'.'.$format;

        if ($format === 'xls') {
            $escape = fn ($cell) => htmlspecialchars((string) CsvExport::cell($cell), ENT_QUOTES, 'UTF-8');
            $html = '<table><thead><tr>'
                .implode('', array_map(fn ($h) => '<th>'.$escape($h).'</th>', $header))
                .'</tr></thead><tbody>'
                .$rows->map(fn ($row) => '<tr>'.implode('', array_map(fn ($c) => '<td>'.$escape($c).'</td>', $row)).'</tr>')->implode('')
                .'</tbody></table>';

            return response($html, 200, [
                'Content-Type' => 'application/vnd.ms-excel;charset=utf-8',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            ]);
        }

        return response()->streamDownload(function () use ($header, $rows) {
            $out = fopen('php://output', 'w');
            CsvExport::bom($out);
            CsvExport::row($out, $header);
            foreach ($rows as $row) {
                CsvExport::row($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv;charset=utf-8']);
    }

    private function listFilters(Request $request): array
    {
        $sorts = ['latest', 'name-asc', 'name-desc', 'price-high', 'price-low', 'duration-long', 'duration-short'];

        return [
            'q' => trim((string) $request->query('q', '')),
            'status' => in_array($request->query('status'), ['active', 'inactive'], true)
                ? $request->query('status') : 'all',
            'category_id' => $request->query('category_id') ? (int) $request->query('category_id') : null,
            'sort' => in_array($request->query('sort'), $sorts, true) ? $request->query('sort') : 'name-asc',
        ];
    }

    private function filteredQuery(array $filters, bool $withStatus)
    {
        $query = Service::query();

        if ($filters['q'] !== '') {
            $q = $filters['q'];
            $query->where(function ($sub) use ($q) {
                $sub->where('code', 'like', "%{$q}%")
                    ->orWhere('title', 'like', "%{$q}%")
                    ->orWhere('description', 'like', "%{$q}%")
                    ->orWhereHas('category', fn ($cat) => $cat->where('name', 'like', "%{$q}%"))
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', "%{$q}%"));
            });
        }
        if ($filters['category_id']) {
            $query->where('service_category_id', $filters['category_id']);
        }
        if ($withStatus && $filters['status'] !== 'all') {
            $query->where('status', $filters['status']);
        }

        return match ($filters['sort']) {
            'latest' => $query->orderByDesc('updated_at')->orderByDesc('id'),
            'name-desc' => $query->orderByDesc('title'),
            'price-high' => $query->orderByDesc('price')->orderBy('title'),
            'price-low' => $query->orderBy('price')->orderBy('title'),
            'duration-long' => $query->orderByDesc('est_time_minutes')->orderBy('title'),
            'duration-short' => $query->orderBy('est_time_minutes')->orderBy('title'),
            default => $query->orderBy('title'),
        };
    }

    public function create()
    {
        return Inertia::render('Dashboard/Services/Create', [
            'categories' => ServiceCategory::orderBy('name')->get(),
            'mechanics' => Mechanic::active()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function store(Request $request)
    {
        $validated = $this->validateService($request, null);

        $hasWarranty = (bool) ($validated['has_warranty'] ?? false);
        $warrantyDurationDays = isset($validated['warranty_duration_days']) ? (int) $validated['warranty_duration_days'] : null;

        if (!$hasWarranty) {
            $warrantyDurationDays = null;
        }

        if ($hasWarranty && (($warrantyDurationDays ?? 0) <= 0)) {
            throw ValidationException::withMessages([
                'warranty_duration_days' => 'Durasi garansi wajib lebih dari 0 hari saat garansi aktif.',
            ]);
        }

        // Map form fields to database columns
        $data = [
            'service_category_id' => $validated['service_category_id'],
            'title' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'],
            'est_time_minutes' => $validated['duration'],
            'required_tools' => $validated['required_tools'] ?? null,
            'status' => $validated['status'],
            'has_warranty' => $hasWarranty,
            'warranty_duration_days' => $warrantyDurationDays,
            'warranty_terms' => $validated['warranty_terms'] ?? null,
            'incentive_mode' => $validated['incentive_mode'],
            'default_incentive_percentage' => $validated['default_incentive_percentage'] ?? 0,
            'is_external_work' => (bool) ($validated['is_external_work'] ?? false),
            'code' => $validated['code'] ?? $this->generateCode(),
        ];

        // Kompleksitas tidak lagi diisi form; kosong memakai bawaan kolom.
        if (!empty($validated['complexity_level'])) {
            $data['complexity_level'] = $this->mapComplexityLevel($validated['complexity_level']);
        }

        $service = Service::create($data);
        $this->syncPricingAndIncentives($service, $validated);
        $this->syncVehicleCatalog($service, $validated);
        $this->syncAliases($service, $validated);

        // Broadcast service created event
        $service->loadMissing('category');
        $this->dispatchBroadcastSafely(
            fn () => event(new ServiceCreated($this->toRealtimePayload($service))),
            'ServiceCreated'
        );

        return $this->jsonOrRedirect('services.index', [], 'Layanan berhasil ditambahkan', $service->toArray());
    }

    public function edit(Service $service)
    {
        // Transform field names for frontend
        $transformedService = [
            'id' => $service->id,
            'code' => $service->code,
            'name' => $service->title,
            'aliases' => $service->aliases()->orderBy('alias')->pluck('alias')->values(),
            'description' => $service->description,
            'aliases' => $service->aliases->pluck('alias')->values(),
            'price' => $service->price,
            'duration' => $service->est_time_minutes,
            'status' => $service->status,
            'service_category_id' => $service->service_category_id,
            'required_tools' => $service->required_tools,
            'has_warranty' => (bool) $service->has_warranty,
            'warranty_duration_days' => $service->warranty_duration_days,
            'warranty_terms' => $service->warranty_terms,
            'incentive_mode' => $service->incentive_mode ?? 'same',
            'is_external_work' => (bool) $service->is_external_work,
            'default_incentive_percentage' => (float) ($service->default_incentive_percentage ?? 0),
            'price_adjustments' => $service->priceAdjustments()->with(['triggerService:id,title', 'triggerCategory:id,name'])->get()->map(function ($adjustment) {
                return [
                    'id' => $adjustment->id,
                    'trigger_service_id' => $adjustment->trigger_service_id,
                    'trigger_service_name' => $adjustment->triggerService?->title,
                    'trigger_service_category_id' => $adjustment->trigger_service_category_id,
                    'trigger_category_name' => $adjustment->triggerCategory?->name,
                    'discount_type' => $adjustment->discount_type,
                    'discount_value' => (float) $adjustment->discount_value,
                ];
            })->values(),
            'mechanic_incentives' => $service->mechanicIncentives()->with('mechanic:id,name')->get()->map(function ($incentive) {
                return [
                    'mechanic_id' => $incentive->mechanic_id,
                    'mechanic_name' => $incentive->mechanic?->name,
                    'incentive_percentage' => (float) $incentive->incentive_percentage,
                ];
            })->values(),
            'vehicle_types' => $service->vehicleTypes()->get(['vehicle_types.id', 'brand', 'model', 'variant', 'year_from', 'year_to']),
            'vehicle_prices' => $service->vehiclePrices()->with('vehicleType:id,brand,model,variant,year_from,year_to')->get()->map(fn ($price) => [
                'vehicle_type_id' => $price->vehicle_type_id,
                'price' => (int) $price->price,
                'vehicle_type' => $price->vehicleType,
            ])->values(),
            'created_at' => $service->created_at,
            'updated_at' => $service->updated_at,
        ];

        return Inertia::render('Dashboard/Services/Edit', [
            'service' => $transformedService,
            'categories' => ServiceCategory::orderBy('name')->get(),
            'mechanics' => Mechanic::active()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function update(Request $request, Service $service)
    {
        $validated = $this->validateService($request, $service);

        $hasWarranty = (bool) ($validated['has_warranty'] ?? false);
        $warrantyDurationDays = isset($validated['warranty_duration_days']) ? (int) $validated['warranty_duration_days'] : null;

        if (!$hasWarranty) {
            $warrantyDurationDays = null;
        }

        if ($hasWarranty && (($warrantyDurationDays ?? 0) <= 0)) {
            throw ValidationException::withMessages([
                'warranty_duration_days' => 'Durasi garansi wajib lebih dari 0 hari saat garansi aktif.',
            ]);
        }

        // Map form fields to database columns
        $data = [
            'service_category_id' => $validated['service_category_id'],
            'title' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'],
            'est_time_minutes' => $validated['duration'],
            'required_tools' => $validated['required_tools'] ?? null,
            'status' => $validated['status'],
            'has_warranty' => $hasWarranty,
            'warranty_duration_days' => $warrantyDurationDays,
            'warranty_terms' => $validated['warranty_terms'] ?? null,
            'incentive_mode' => $validated['incentive_mode'],
            'default_incentive_percentage' => $validated['default_incentive_percentage'] ?? 0,
            'is_external_work' => (bool) ($validated['is_external_work'] ?? false),
        ];
        // Kode kosong saat edit berarti kode lama dipertahankan.
        if (!empty($validated['code'])) {
            $data['code'] = $validated['code'];
        }

        // Kompleksitas tidak lagi diisi form; nilai lama tidak ditimpa.
        if (!empty($validated['complexity_level'])) {
            $data['complexity_level'] = $this->mapComplexityLevel($validated['complexity_level']);
        }

        $service->update($data);
        $this->syncPricingAndIncentives($service, $validated);
        $this->syncVehicleCatalog($service, $validated);
        $this->syncAliases($service, $validated);

        // Refresh service to broadcast updated data with relationships
        $service->refresh();

        // Broadcast service updated event
        $service->loadMissing('category');
        $this->dispatchBroadcastSafely(
            fn () => event(new ServiceUpdated($this->toRealtimePayload($service))),
            'ServiceUpdated'
        );

        return $this->jsonOrRedirect('services.index', [], 'Layanan berhasil diperbarui', $service->toArray());
    }


    // Pencarian jasa pemicu potongan untuk form: server-side terbatas,
    // menggantikan muat seluruh jasa aktif ke halaman form.
    public function triggerSearch(Request $request)
    {
        $q = trim((string) $request->query('q', ''));
        $excludeId = $request->query('exclude_id') ? (int) $request->query('exclude_id') : null;

        $services = Service::active()
            ->when($excludeId, fn ($query) => $query->whereKeyNot($excludeId))
            ->when($q !== '', fn ($query) => $query->where(function ($sub) use ($q) {
                $sub->where('title', 'like', "%{$q}%")
                    ->orWhere('code', 'like', "%{$q}%")
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', "%{$q}%"));
            }))
            ->orderBy('title')
            ->limit(20)
            ->get(['id', 'code', 'title']);

        return response()->json(['success' => true, 'data' => $services]);
    }

    private function validateService(Request $request, ?Service $service): array
    {
        $validated = $request->validate([
            'service_category_id' => 'required|exists:service_categories,id',
            'code' => 'nullable|string|max:50',
            'name' => 'required|string|max:255',
            'aliases' => 'nullable|array',
            'aliases.*' => 'string|max:150',
            'confirm_duplicate' => 'nullable|boolean',
            'description' => 'nullable|string',
            'price' => 'required|integer|min:0',
            'duration' => 'required|integer|min:1',
            'complexity_level' => 'nullable|in:simple,medium,complex',
            'required_tools' => 'nullable|array',
            'status' => 'required|in:active,inactive',
            'has_warranty' => 'nullable|boolean',
            'warranty_duration_days' => 'nullable|integer|min:0',
            'warranty_terms' => 'nullable|string',
            'incentive_mode' => 'required|in:same,by_mechanic',
            'default_incentive_percentage' => 'nullable|numeric|min:0|max:100',
            'is_external_work' => 'nullable|boolean',
            'price_adjustments' => 'nullable|array',
            'price_adjustments.*.trigger_service_id' => 'nullable|exists:services,id',
            'price_adjustments.*.trigger_service_category_id' => 'nullable|exists:service_categories,id',
            'price_adjustments.*.discount_type' => 'required|in:percent,fixed,fixed_price',
            'price_adjustments.*.discount_value' => 'required|numeric|min:0',
            'mechanic_incentives' => 'nullable|array',
            'mechanic_incentives.*.mechanic_id' => 'required|exists:mechanics,id',
            'mechanic_incentives.*.incentive_percentage' => 'required|numeric|min:0|max:100',
            'vehicle_type_ids' => 'nullable|array',
            'vehicle_type_ids.*' => 'exists:vehicle_types,id',
            'vehicle_prices' => 'nullable|array',
            'vehicle_prices.*.vehicle_type_id' => 'required|exists:vehicle_types,id',
            'vehicle_prices.*.price' => 'required|integer|min:0',
        ], [
            'service_category_id.required' => 'Kategori layanan wajib dipilih.',
            'service_category_id.exists' => 'Kategori layanan yang dipilih tidak ditemukan.',
            'name.required' => 'Nama layanan wajib diisi.',
            'code.max' => 'Kode layanan maksimal 50 karakter.',
        ]);

        $validated['name'] = trim(preg_replace('/\s+/', ' ', $validated['name']));

        // Kode manual mengikuti SDMS: huruf besar, spasi berlebih dibuang,
        // tidak boleh sama dengan jasa lain (termasuk yang terhapus lunak,
        // karena kolomnya unik di database).
        $code = isset($validated['code']) ? strtoupper(trim(preg_replace('/\s+/', ' ', $validated['code']))) : '';
        if ($code !== '') {
            $taken = Service::withTrashed()
                ->when($service, fn ($query) => $query->whereKeyNot($service->id))
                ->whereRaw('UPPER(code) = ?', [$code])
                ->exists();
            if ($taken) {
                throw ValidationException::withMessages([
                    'code' => "Kode {$code} sudah dipakai layanan lain. Gunakan kode yang berbeda.",
                ]);
            }
            $validated['code'] = $code;
        } else {
            unset($validated['code']);
        }

        foreach (($validated['price_adjustments'] ?? []) as $i => $adjustment) {
            $hasServiceTrigger = ! empty($adjustment['trigger_service_id']);
            $hasCategoryTrigger = ! empty($adjustment['trigger_service_category_id']);
            if ($hasServiceTrigger === $hasCategoryTrigger) {
                throw ValidationException::withMessages([
                    "price_adjustments.{$i}.trigger_service_id" => 'Pilih tepat satu pemicu: jasa tertentu atau kategori/paket.',
                ]);
            }
            if (($adjustment['discount_type'] ?? '') === 'percent' && (float) $adjustment['discount_value'] > 100) {
                throw ValidationException::withMessages([
                    "price_adjustments.{$i}.discount_value" => 'Potongan persen tidak boleh lebih dari 100%.',
                ]);
            }
        }

        // Nama sama persis diperingatkan, bukan ditolak: simpan hanya
        // jalan sesudah pengguna mengonfirmasi sadar di form.
        if (empty($validated['confirm_duplicate'])) {
            $needle = mb_strtolower($validated['name']);
            $duplicate = Service::query()
                ->when($service, fn ($query) => $query->whereKeyNot($service->id))
                ->get(['id', 'code', 'title', 'status'])
                ->first(fn (Service $other) => mb_strtolower(trim(preg_replace('/\s+/', ' ', $other->title))) === $needle);
            if ($duplicate) {
                $status = $duplicate->status === 'active' ? 'aktif' : 'nonaktif';
                throw ValidationException::withMessages([
                    'duplicate_name' => "Sudah ada layanan bernama \"{$duplicate->title}\" (kode {$duplicate->code}, {$status}). Tetap simpan sebagai layanan terpisah?",
                ]);
            }
        }

        return $validated;
    }

    private function generateCode(): string
    {
        do {
            $code = 'SVC-'.strtoupper(Str::random(8));
        } while (Service::withTrashed()->where('code', $code)->exists());

        return $code;
    }

    private function syncAliases(Service $service, array $validated): void
    {
        if (!array_key_exists('aliases', $validated)) {
            return;
        }
        $clean = collect($validated['aliases'] ?? [])
            ->map(fn ($alias) => trim((string) $alias))
            ->filter()
            ->unique(fn ($alias) => mb_strtolower($alias))
            ->values();
        $service->aliases()->delete();
        $service->aliases()->createMany($clean->map(fn ($alias) => ['alias' => $alias])->all());
    }

    // Kesesuaian tipe motor dan harga khusus per tipe; kunci yang tidak
    // dikirim tidak disentuh, array kosong mengosongkan.
    private function syncVehicleCatalog(Service $service, array $validated): void
    {
        if (array_key_exists('vehicle_type_ids', $validated)) {
            $service->vehicleTypes()->sync($validated['vehicle_type_ids'] ?? []);
        }
        if (array_key_exists('vehicle_prices', $validated)) {
            $service->vehiclePrices()->delete();
            foreach (collect($validated['vehicle_prices'] ?? [])->unique('vehicle_type_id') as $row) {
                $service->vehiclePrices()->create([
                    'vehicle_type_id' => $row['vehicle_type_id'],
                    'price' => (int) $row['price'],
                ]);
            }
        }
    }

    public function destroy(Service $service)
    {
        // Cek apakah ada service order detail yang menggunakan service ini
        if ($service->serviceOrderDetails()->count() > 0) {
            throw ValidationException::withMessages(['error' => 'Cannot delete service that is used in service orders']);
        }

        $serviceId = $service->id;
        $service->delete();

        // Broadcast service deleted event
        $this->dispatchBroadcastSafely(
            fn () => event(new ServiceDeleted($serviceId)),
            'ServiceDeleted'
        );

        return $this->jsonOrRedirect(null, [], 'Layanan berhasil dihapus.');
    }

    public function bulkStatus(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|exists:services,id',
            'status' => 'required|in:active,inactive',
        ]);

        $services = Service::with('category')
            ->whereIn('id', $validated['ids'])
            ->get();

        foreach ($services as $service) {
            $service->update(['status' => $validated['status']]);
            $service->refresh();
            $service->loadMissing('category');
            $this->dispatchBroadcastSafely(
                fn () => event(new ServiceUpdated($this->toRealtimePayload($service))),
                'ServiceUpdated'
            );
        }

        $statusLabel = $validated['status'] === 'active' ? 'aktif' : 'nonaktif';

        return $this->jsonOrRedirect(null, [], "{$services->count()} layanan berhasil diubah ke status {$statusLabel}.");
    }

    public function bulkDelete(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|exists:services,id',
        ]);

        $services = Service::whereIn('id', $validated['ids'])->get();

        $blocked = $services
            ->filter(fn (Service $service) => $service->serviceOrderDetails()->exists())
            ->values();

        $deletable = $services
            ->reject(fn (Service $service) => $blocked->contains('id', $service->id))
            ->values();

        foreach ($deletable as $service) {
            $serviceId = $service->id;
            $service->delete();
            $this->dispatchBroadcastSafely(
                fn () => event(new ServiceDeleted($serviceId)),
                'ServiceDeleted'
            );
        }

        $deletedCount = $deletable->count();
        $blockedCount = $blocked->count();

        if ($deletedCount > 0 && $blockedCount === 0) {
            return $this->jsonOrRedirect(null, [], "{$deletedCount} layanan berhasil dihapus.", null);
        }

        if ($deletedCount > 0 && $blockedCount > 0) {
            return $this->jsonOrRedirect(null, [], "{$deletedCount} layanan dihapus, {$blockedCount} layanan tidak bisa dihapus karena sudah dipakai di service order.", null, 200, 'warning');
        }

        throw ValidationException::withMessages([
            'error' => 'Tidak ada layanan yang dapat dihapus karena semua sudah dipakai di service order.',
        ]);
    }

    /**
     * Map form complexity level to database values
     */
    private function mapComplexityLevel($level)
    {
        $mapping = [
            'simple' => 'easy',
            'medium' => 'medium',
            'complex' => 'hard',
        ];
        return $mapping[$level] ?? 'medium';
    }

    private function syncPricingAndIncentives(Service $service, array $validated): void
    {
        $service->priceAdjustments()->delete();
        $service->mechanicIncentives()->delete();

        foreach (($validated['price_adjustments'] ?? []) as $adjustment) {
            if (! empty($adjustment['trigger_service_id']) && (int) $adjustment['trigger_service_id'] === (int) $service->id) {
                continue;
            }

            $service->priceAdjustments()->create([
                'trigger_service_id' => $adjustment['trigger_service_id'] ?? null,
                'trigger_service_category_id' => $adjustment['trigger_service_category_id'] ?? null,
                'discount_type' => $adjustment['discount_type'],
                'discount_value' => $adjustment['discount_value'],
            ]);
        }

        if (($validated['incentive_mode'] ?? 'same') !== 'by_mechanic') {
            return;
        }

        foreach (($validated['mechanic_incentives'] ?? []) as $incentive) {
            $service->mechanicIncentives()->create([
                'mechanic_id' => $incentive['mechanic_id'],
                'incentive_percentage' => $incentive['incentive_percentage'],
            ]);
        }
    }

    private function toRealtimePayload(Service $service): array
    {
        return [
            'id' => $service->id,
            'code' => $service->code,
            'name' => $service->title,
            'description' => $service->description,
            'aliases' => $service->aliases->pluck('alias')->values(),
            'price' => $service->price,
            'duration' => $service->est_time_minutes,
            'status' => $service->status,
            'service_category_id' => $service->service_category_id,
            'category' => $service->category,
            'has_warranty' => (bool) $service->has_warranty,
            'warranty_duration_days' => $service->warranty_duration_days,
            'warranty_terms' => $service->warranty_terms,
        ];
    }
}
