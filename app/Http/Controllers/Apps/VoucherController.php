<?php

namespace App\Http\Controllers\Apps;

use App\Events\VoucherCreated;
use App\Events\VoucherDeleted;
use App\Events\VoucherUpdated;
use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\PartCategory;
use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\Voucher;
use App\Support\DispatchesBroadcastSafely;
use App\Support\CsvExport;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use App\Services\DiscountTaxService;
use App\Services\VoucherService;
use App\Services\WorkshopPricingService;
use Illuminate\Validation\ValidationException;

class VoucherController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function index(Request $request)
    {
        $filters = [
            'q' => trim((string) $request->query('q', '')),
            'status' => in_array($request->query('status'), ['active', 'inactive'], true)
                ? $request->query('status') : 'all',
            'scope' => in_array($request->query('scope'), ['item_part', 'item_service', 'transaction'], true)
                ? $request->query('scope') : 'all',
            'sort' => in_array($request->query('sort'), ['latest', 'code-asc', 'name-asc', 'quota-used-desc'], true)
                ? $request->query('sort') : 'latest',
        ];
        $perPage = in_array((int) $request->query('per_page'), [10, 15, 25, 50], true)
            ? (int) $request->query('per_page') : 15;

        $base = Voucher::query();
        if ($filters['q'] !== '') {
            $q = $filters['q'];
            $base->where(function ($sub) use ($q) {
                $sub->where('code', 'like', "%{$q}%")
                    ->orWhere('name', 'like', "%{$q}%")
                    ->orWhere('description', 'like', "%{$q}%");
            });
        }
        if ($filters['scope'] !== 'all') {
            $base->where('scope', $filters['scope']);
        }

        // Ringkasan atas seluruh hasil pencarian + cakupan, bukan
        // halaman berjalan; status tidak ikut menyaring.
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
        ];

        $query = clone $base;
        if ($filters['status'] !== 'all') {
            $query->where('is_active', $filters['status'] === 'active');
        }
        match ($filters['sort']) {
            'code-asc' => $query->orderBy('code'),
            'name-asc' => $query->orderBy('name'),
            'quota-used-desc' => $query->orderByDesc('quota_used')->orderByDesc('id'),
            default => $query->orderByDesc('id'),
        };

        $vouchers = $query->paginate($perPage)->withQueryString();
        $vouchers->transform(fn (Voucher $voucher) => [
            'id' => $voucher->id,
            'code' => $voucher->code,
            'name' => $voucher->name,
            'description' => $voucher->description,
            'is_active' => (bool) $voucher->is_active,
            'starts_at' => optional($voucher->starts_at)?->toIso8601String(),
            'ends_at' => optional($voucher->ends_at)?->toIso8601String(),
            'quota_total' => $voucher->quota_total,
            'quota_used' => (int) $voucher->quota_used,
            'discount_type' => $voucher->discount_type,
            'discount_value' => (float) $voucher->discount_value,
            'scope' => $voucher->scope,
        ]);

        return Inertia::render('Dashboard/Vouchers/Index', [
            'vouchers' => $vouchers,
            'summary' => $summary,
            'filters' => $filters + ['per_page' => $perPage],
        ]);
    }

    public function updateStatus(Request $request, Voucher $voucher)
    {
        $validated = $request->validate([
            'is_active' => 'required|boolean',
        ]);
        $voucher->update(['is_active' => $validated['is_active']]);

        return $this->jsonOrRedirect(null, [], $validated['is_active']
            ? 'Voucher diaktifkan kembali.'
            : 'Voucher dinonaktifkan. Riwayat pemakaian tetap utuh.');
    }

    public function create()
    {
        // Katalog kelayakan tidak dimuat seluruhnya; picker mencari
        // ke server terbatas hasil lewat eligibilitySearch.
        return Inertia::render('Dashboard/Vouchers/Create');
    }

    /**
     * Picker kelayakan voucher: pencarian server terbatas 20 hasil
     * untuk part, jasa, dan kategorinya. Data ramping id + label,
     * tanpa harga atau stok. Permission pengelola voucher yang
     * sudah ada, bukan permission katalog lain.
     */
    public function eligibilitySearch(Request $request)
    {
        $validated = $request->validate([
            'type' => 'required|in:part,service,part_category,service_category',
            'q' => 'nullable|string|max:100',
            'limit' => 'nullable|integer|min:1|max:20',
        ], [
            'type.required' => 'Jenis kelayakan voucher wajib dipilih.',
            'type.in' => 'Jenis kelayakan voucher tidak dikenal.',
        ]);
        $q = trim((string) ($validated['q'] ?? ''));
        if ($q === '') {
            return response()->json(['success' => true, 'data' => []]);
        }
        $limit = min(20, max(1, (int) ($validated['limit'] ?? 20)));
        $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';

        $data = match ($validated['type']) {
            'part' => Part::query()
                ->where(fn ($query) => $query->where('name', 'like', $like)
                    ->orWhere('part_number', 'like', $like)
                    ->orWhere('local_code', 'like', $like)
                    ->orWhere('barcode', 'like', $like))
                ->orderBy('name')->limit($limit)->get()
                ->map(fn (Part $part) => [
                    'id' => $part->id,
                    'label' => $part->name,
                    'detail' => $part->displayCode(),
                ])->all(),
            'service' => Service::query()
                ->where(fn ($query) => $query->where('title', 'like', $like)
                    ->orWhere('code', 'like', $like))
                ->orderBy('title')->limit($limit)->get(['id', 'title', 'code'])
                ->map(fn (Service $service) => [
                    'id' => $service->id,
                    'label' => $service->title,
                    'detail' => $service->code,
                ])->all(),
            'part_category' => PartCategory::query()
                ->where('name', 'like', $like)
                ->orderBy('name')->limit($limit)->get(['id', 'name'])
                ->map(fn (PartCategory $category) => [
                    'id' => $category->id, 'label' => $category->name, 'detail' => null,
                ])->all(),
            default => ServiceCategory::query()
                ->where('name', 'like', $like)
                ->orderBy('name')->limit($limit)->get(['id', 'name'])
                ->map(fn (ServiceCategory $category) => [
                    'id' => $category->id, 'label' => $category->name, 'detail' => null,
                ])->all(),
        };

        return response()->json(['success' => true, 'data' => $data]);
    }

    public function store(Request $request)
    {
        $validated = $this->validateVoucher($request);
        $createdVoucher = null;

        DB::transaction(function () use ($validated, &$createdVoucher) {
            $createdVoucher = Voucher::query()->create([
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'description' => $validated['description'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'starts_at' => $validated['starts_at'] ?? null,
                'ends_at' => $validated['ends_at'] ?? null,
                'quota_total' => $validated['quota_total'] ?? null,
                'limit_per_customer' => $validated['limit_per_customer'] ?? null,
                'discount_type' => $validated['discount_type'],
                'discount_value' => $validated['discount_value'],
                'scope' => $validated['scope'],
                'min_purchase' => $validated['min_purchase'] ?? 0,
                'max_discount' => $validated['max_discount'] ?? null,
                // Voucher boleh bertumpuk diskon manual (keputusan
                // Dany); kolom lama tidak lagi menolak apa pun.
                'can_combine_with_discount' => true,
            ]);

            $this->syncEligibility($createdVoucher, $validated);
        });

        if ($createdVoucher) {
            $this->dispatchBroadcastSafely(
                fn () => event(new VoucherCreated($this->toRealtimePayload($createdVoucher))),
                'VoucherCreated'
            );
        }

        return $this->jsonOrRedirect('vouchers.index', [], 'Voucher berhasil dibuat.', $createdVoucher?->toArray());
    }

    public function edit(Voucher $voucher)
    {
        $voucher->load('eligibilities');

        // Pilihan kelayakan lama dikirim sebagai objek berlabel agar
        // tampil utuh di picker walau di luar hasil pencarian, dan
        // simpan tanpa mengubahnya mempertahankannya.
        $ids = fn (string $type) => $voucher->eligibilities
            ->where('eligible_type', $type)->pluck('eligible_id')
            ->map(fn ($id) => (int) $id)->values();
        $parts = Part::query()->whereIn('id', $ids('part'))->get()
            ->map(fn (Part $part) => ['id' => $part->id, 'label' => $part->name, 'detail' => $part->displayCode()])->values();
        $services = Service::query()->whereIn('id', $ids('service'))->get(['id', 'title', 'code'])
            ->map(fn (Service $service) => ['id' => $service->id, 'label' => $service->title, 'detail' => $service->code])->values();
        $partCategories = PartCategory::query()->whereIn('id', $ids('part_category'))->get(['id', 'name'])
            ->map(fn (PartCategory $category) => ['id' => $category->id, 'label' => $category->name, 'detail' => null])->values();
        $serviceCategories = ServiceCategory::query()->whereIn('id', $ids('service_category'))->get(['id', 'name'])
            ->map(fn (ServiceCategory $category) => ['id' => $category->id, 'label' => $category->name, 'detail' => null])->values();

        return Inertia::render('Dashboard/Vouchers/Edit', [
            'voucher' => [
                'id' => $voucher->id,
                'code' => $voucher->code,
                'name' => $voucher->name,
                'description' => $voucher->description,
                'is_active' => (bool) $voucher->is_active,
                'starts_at' => optional($voucher->starts_at)?->format('Y-m-d\TH:i'),
                'ends_at' => optional($voucher->ends_at)?->format('Y-m-d\TH:i'),
                'quota_total' => $voucher->quota_total,
                'quota_used' => (int) $voucher->quota_used,
                'limit_per_customer' => $voucher->limit_per_customer,
                'discount_type' => $voucher->discount_type,
                'discount_value' => (float) $voucher->discount_value,
                'scope' => $voucher->scope,
                'min_purchase' => (int) $voucher->min_purchase,
                'max_discount' => $voucher->max_discount,
                'eligible_parts' => $parts,
                'eligible_part_categories' => $partCategories,
                'eligible_services' => $services,
                'eligible_service_categories' => $serviceCategories,
            ],
        ]);
    }

    public function update(Request $request, Voucher $voucher)
    {
        $validated = $this->validateVoucher($request, $voucher->id);
        $updatedVoucher = null;

        DB::transaction(function () use ($voucher, $validated, &$updatedVoucher) {
            $voucher->update([
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'description' => $validated['description'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'starts_at' => $validated['starts_at'] ?? null,
                'ends_at' => $validated['ends_at'] ?? null,
                'quota_total' => $validated['quota_total'] ?? null,
                'limit_per_customer' => $validated['limit_per_customer'] ?? null,
                'discount_type' => $validated['discount_type'],
                'discount_value' => $validated['discount_value'],
                'scope' => $validated['scope'],
                'min_purchase' => $validated['min_purchase'] ?? 0,
                'max_discount' => $validated['max_discount'] ?? null,
                // can_combine_with_discount tidak disentuh: kolom
                // lama dibiarkan, voucher tetap boleh bertumpuk.
            ]);

            $this->syncEligibility($voucher, $validated);
            $updatedVoucher = $voucher->fresh();
        });

        if ($updatedVoucher) {
            $this->dispatchBroadcastSafely(
                fn () => event(new VoucherUpdated($this->toRealtimePayload($updatedVoucher))),
                'VoucherUpdated'
            );
        }

        return $this->jsonOrRedirect('vouchers.index', [], 'Voucher berhasil diperbarui.', $updatedVoucher?->toArray());
    }

    public function destroy(Voucher $voucher)
    {
        $usageCount = $voucher->usages()->count();
        $orderCount = \Illuminate\Support\Facades\DB::table('service_orders')->where('voucher_id', $voucher->id)->count();
        $saleCount = \Illuminate\Support\Facades\DB::table('part_sales')->where('voucher_id', $voucher->id)->count();
        if ($usageCount + $orderCount + $saleCount > 0) {
            $parts = [];
            if ($usageCount > 0) $parts[] = "{$usageCount} pemakaian";
            if ($orderCount > 0) $parts[] = "{$orderCount} order service";
            if ($saleCount > 0) $parts[] = "{$saleCount} penjualan";
            throw ValidationException::withMessages([
                'voucher' => ['Voucher tidak bisa dihapus karena sudah dipakai pada ' . implode(', ', $parts) . '. Nonaktifkan voucher ini agar riwayat pemakaian tetap utuh.'],
            ]);
        }

        $voucherId = $voucher->id;
        $voucher->delete();

        $this->dispatchBroadcastSafely(
            fn () => event(new VoucherDeleted($voucherId)),
            'VoucherDeleted'
        );

        return $this->jsonOrRedirect(null, [], 'Voucher berhasil dihapus.');
    }

    /**
     * Pratinjau kasir satu jalur dengan simpan: nilai potongan, alasan
     * tidak layak, dan saran voucher dinilai server dari item yang
     * sama, termasuk potongan otomatis jasa. Item jasa membawa harga
     * dasar dan diskon itemnya; kategori dicari server, bukan klien.
     */
    public function preview(Request $request)
    {
        $payload = $request->validate([
            'code' => 'nullable|string|max:50',
            'query' => 'nullable|string|max:50',
            'subtotal' => 'nullable|numeric|min:0',
            'items' => 'nullable|array|max:200',
            'items.*.type' => 'required_with:items|in:part,service',
            'items.*.id' => 'required_with:items|integer|min:1',
            'items.*.amount' => 'nullable|numeric|min:0',
            'items.*.base_amount' => 'nullable|numeric|min:0',
            'items.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.discount_value' => 'nullable|numeric|min:0',
            'items.*.auto_discount_override_reason' => 'nullable|string|max:255',
            'part_ids' => 'nullable|array',
            'part_ids.*' => 'integer',
            'part_category_ids' => 'nullable|array',
            'part_category_ids.*' => 'integer',
            'service_ids' => 'nullable|array',
            'service_ids.*' => 'integer',
            'service_category_ids' => 'nullable|array',
            'service_category_ids.*' => 'integer',
            'customer_id' => 'nullable|integer',
            'transaction_discount_type' => 'nullable|string',
            'transaction_discount_value' => 'nullable|numeric',
            'preserve_voucher_code' => 'nullable|string|max:50',
            'preserve_discount_amount' => 'nullable|integer|min:0',
        ]);

        $context = [
            'part_ids' => $payload['part_ids'] ?? [],
            'part_category_ids' => $payload['part_category_ids'] ?? [],
            'service_ids' => $payload['service_ids'] ?? [],
            'service_category_ids' => $payload['service_category_ids'] ?? [],
            'customer_id' => $payload['customer_id'] ?? null,
            'transaction_discount_type' => $payload['transaction_discount_type'] ?? 'none',
            'transaction_discount_value' => $payload['transaction_discount_value'] ?? 0,
            'preserve_voucher_code' => $payload['preserve_voucher_code'] ?? null,
            'preserve_discount_amount' => $payload['preserve_discount_amount'] ?? null,
        ];

        if (isset($payload['items'])) {
            $context['items'] = $this->previewItems($payload['items']);
            // Subtotal basis voucher adalah jumlah nilai akhir item
            // server, bukan angka klien yang bisa basi atau salah.
            $context['subtotal'] = (int) collect($context['items'])->sum('amount');
        } else {
            $context['subtotal'] = (int) ($payload['subtotal'] ?? 0);
        }

        $service = new VoucherService();
        $suggestions = $service->suggestionsForTransaction($context, $payload['query'] ?? null);

        try {
            $result = $service->validateForTransaction($payload['code'] ?? null, $context);

            return response()->json([
                'success' => true,
                'discount_amount' => (int) ($result['discount_amount'] ?? 0),
                'eligible_subtotal' => (int) ($result['eligible_subtotal'] ?? 0),
                'subtotal' => (int) $context['subtotal'],
                'voucher' => $result['voucher'] ? [
                    'id' => $result['voucher']->id,
                    'code' => $result['voucher']->code,
                    'name' => $result['voucher']->name,
                    'discount_type' => $result['voucher']->discount_type,
                    'discount_value' => (float) $result['voucher']->discount_value,
                ] : null,
                'suggestions' => $suggestions,
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'discount_amount' => 0,
                'eligible_subtotal' => 0,
                'subtotal' => (int) $context['subtotal'],
                'errors' => $e->errors(),
                'suggestions' => $suggestions,
            ], 422);
        }
    }

    private function previewItems(array $items): array
    {
        $serviceIds = collect($items)->where('type', 'service')->pluck('id')->map(fn ($id) => (int) $id)->all();
        $services = Service::query()->with(['priceAdjustments.triggerService', 'priceAdjustments.triggerCategory'])
            ->whereIn('id', $serviceIds)->get()->keyBy('id');
        $partIds = collect($items)->where('type', 'part')->pluck('id')->map(fn ($id) => (int) $id)->all();
        $parts = Part::query()->whereIn('id', $partIds)->get(['id', 'part_category_id'])->keyBy('id');

        $selectedServiceCategoryIds = $services
            ->map(fn ($svc) => $svc->service_category_id ? (int) $svc->service_category_id : null)
            ->all();

        return collect($items)->map(function ($item) use ($services, $parts, $serviceIds, $selectedServiceCategoryIds) {
            if ($item['type'] === 'service') {
                $service = $services->get((int) $item['id']);
                $base = (int) round((float) ($item['base_amount'] ?? $item['amount'] ?? 0));
                $overrideReason = trim((string) ($item['auto_discount_override_reason'] ?? ''));
                $adjusted = $service && $overrideReason === ''
                    ? (int) WorkshopPricingService::calculateAutoDiscount($service, $base, $serviceIds, $selectedServiceCategoryIds)['adjusted_price']
                    : $base;

                return [
                    'amount' => DiscountTaxService::calculateAmountWithDiscount(
                        $adjusted,
                        $item['discount_type'] ?? 'none',
                        $item['discount_value'] ?? 0
                    ),
                    'service_id' => (int) $item['id'],
                    'service_category_id' => $service?->service_category_id ? (int) $service->service_category_id : null,
                ];
            }

            $part = $parts->get((int) $item['id']);

            return [
                'amount' => max(0, (int) round((float) ($item['amount'] ?? 0))),
                'part_id' => (int) $item['id'],
                'part_category_id' => $part?->part_category_id ? (int) $part->part_category_id : null,
            ];
        })->all();
    }

    private function toRealtimePayload(Voucher $voucher): array
    {
        return [
            'id' => $voucher->id,
            'code' => $voucher->code,
            'name' => $voucher->name,
            'scope' => $voucher->scope,
            'is_active' => (bool) $voucher->is_active,
            'discount_type' => $voucher->discount_type,
            'discount_value' => (float) $voucher->discount_value,
            'quota_total' => $voucher->quota_total,
            'quota_used' => (int) ($voucher->quota_used ?? 0),
            'starts_at' => optional($voucher->starts_at)?->toIso8601String(),
            'ends_at' => optional($voucher->ends_at)?->toIso8601String(),
            'updated_at' => optional($voucher->updated_at)?->toIso8601String(),
        ];
    }

    private function validateVoucher(Request $request, ?int $ignoreId = null): array
    {
        // Normalisasi sebelum unik: " promo " dan "PROMO" kode yang sama.
        if ($request->has('code')) {
            $request->merge(['code' => strtoupper(trim((string) $request->input('code')))]);
        }

        $codeRule = 'required|string|max:50|regex:/^[A-Z0-9][A-Z0-9\-_]*$/|unique:vouchers,code';
        if ($ignoreId) {
            $codeRule .= ',' . $ignoreId;
        }

        $validated = $request->validate([
            'code' => $codeRule,
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'nullable|boolean',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after:starts_at',
            'quota_total' => 'nullable|integer|min:1',
            'limit_per_customer' => 'nullable|integer|min:1',
            'discount_type' => 'required|in:percent,fixed',
            'discount_value' => 'required|numeric|min:0.01',
            'scope' => 'required|in:item_part,item_service,transaction',
            'min_purchase' => 'nullable|integer|min:0',
            'max_discount' => 'nullable|integer|min:1',
            'eligible_parts' => 'nullable|array',
            'eligible_parts.*' => 'integer|exists:parts,id',
            'eligible_part_categories' => 'nullable|array',
            'eligible_part_categories.*' => 'integer|exists:part_categories,id',
            'eligible_services' => 'nullable|array',
            'eligible_services.*' => 'integer|exists:services,id',
            'eligible_service_categories' => 'nullable|array',
            'eligible_service_categories.*' => 'integer|exists:service_categories,id',
        ], [
            'code.required' => 'Kode voucher wajib diisi.',
            'code.max' => 'Kode voucher maksimal 50 karakter.',
            'code.regex' => 'Kode voucher hanya boleh huruf, angka, tanda -, dan garis bawah, tanpa spasi.',
            'code.unique' => 'Kode voucher ini sudah dipakai voucher lain. Gunakan kode yang berbeda.',
            'name.required' => 'Nama voucher wajib diisi.',
            'name.max' => 'Nama voucher maksimal 255 karakter.',
            'description.max' => 'Deskripsi voucher maksimal 1000 karakter.',
            'starts_at.date' => 'Tanggal mulai berlaku voucher tidak valid.',
            'ends_at.date' => 'Tanggal berakhir voucher tidak valid.',
            'ends_at.after' => 'Tanggal berakhir voucher harus sesudah tanggal mulai berlaku.',
            'quota_total.integer' => 'Kuota voucher harus berupa angka utuh.',
            'quota_total.min' => 'Kuota voucher minimal 1. Kosongkan bila tanpa batas.',
            'limit_per_customer.integer' => 'Batas pemakaian per pelanggan harus berupa angka utuh.',
            'limit_per_customer.min' => 'Batas pemakaian per pelanggan minimal 1. Kosongkan bila tanpa batas.',
            'discount_type.required' => 'Tipe diskon voucher wajib dipilih.',
            'discount_type.in' => 'Tipe diskon voucher harus Persentase atau Tetap (Rp).',
            'discount_value.required' => 'Nilai diskon voucher wajib diisi.',
            'discount_value.numeric' => 'Nilai diskon voucher harus berupa angka.',
            'discount_value.min' => 'Nilai diskon voucher harus lebih dari 0.',
            'scope.required' => 'Cakupan voucher wajib dipilih.',
            'scope.in' => 'Cakupan voucher harus Transaksi Keseluruhan, Item Sparepart, atau Item Servis.',
            'min_purchase.integer' => 'Minimum belanja voucher harus berupa angka rupiah utuh.',
            'min_purchase.min' => 'Minimum belanja voucher tidak boleh negatif.',
            'max_discount.integer' => 'Batas maksimum potongan voucher harus berupa angka rupiah utuh.',
            'max_discount.min' => 'Batas maksimum potongan voucher minimal Rp1. Kosongkan bila tanpa batas.',
            'eligible_parts.*.exists' => 'Ada sparepart kelayakan voucher yang tidak ditemukan. Hapus pilihan itu lalu cari lagi.',
            'eligible_part_categories.*.exists' => 'Ada kategori sparepart kelayakan voucher yang tidak ditemukan. Hapus pilihan itu lalu cari lagi.',
            'eligible_services.*.exists' => 'Ada jasa kelayakan voucher yang tidak ditemukan. Hapus pilihan itu lalu cari lagi.',
            'eligible_service_categories.*.exists' => 'Ada kategori servis kelayakan voucher yang tidak ditemukan. Hapus pilihan itu lalu cari lagi.',
        ]);

        // Persen dibatasi 0-100; nominal tetap rupiah positif utuh.
        if ($validated['discount_type'] === 'percent' && (float) $validated['discount_value'] > 100) {
            throw ValidationException::withMessages([
                'discount_value' => 'Diskon persen voucher maksimal 100%.',
            ]);
        }
        if ($validated['discount_type'] === 'fixed'
            && (float) $validated['discount_value'] !== floor((float) $validated['discount_value'])) {
            throw ValidationException::withMessages([
                'discount_value' => 'Diskon tetap voucher harus berupa rupiah utuh, tanpa pecahan.',
            ]);
        }

        // Kuota tidak boleh diturunkan di bawah yang sudah terpakai.
        if ($ignoreId && isset($validated['quota_total'])) {
            $used = (int) Voucher::query()->whereKey($ignoreId)->value('quota_used');
            if ((int) $validated['quota_total'] < $used) {
                throw ValidationException::withMessages([
                    'quota_total' => "Kuota voucher sudah terpakai {$used} kali, jadi kuota total tidak boleh di bawah {$used}.",
                ]);
            }
        }

        foreach (['eligible_parts', 'eligible_part_categories', 'eligible_services', 'eligible_service_categories'] as $field) {
            $validated[$field] = array_values(array_unique(array_map('intval', $validated[$field] ?? [])));
        }

        return $validated;
    }

    private function syncEligibility(Voucher $voucher, array $validated): void
    {
        $voucher->eligibilities()->delete();

        // Ganti cakupan tidak meninggalkan kelayakan tersembunyi:
        // transaksi keseluruhan tanpa kelayakan, item hanya
        // kelayakan cakupannya sendiri.
        if (($validated['scope'] ?? 'transaction') === 'transaction') {
            return;
        }
        if ($validated['scope'] === 'item_part') {
            $validated['eligible_services'] = [];
            $validated['eligible_service_categories'] = [];
        } else {
            $validated['eligible_parts'] = [];
            $validated['eligible_part_categories'] = [];
        }

        $payload = [];
        $now = now();

        foreach (($validated['eligible_parts'] ?? []) as $id) {
            $payload[] = [
                'voucher_id' => $voucher->id,
                'eligible_type' => 'part',
                'eligible_id' => (int) $id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (($validated['eligible_part_categories'] ?? []) as $id) {
            $payload[] = [
                'voucher_id' => $voucher->id,
                'eligible_type' => 'part_category',
                'eligible_id' => (int) $id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (($validated['eligible_services'] ?? []) as $id) {
            $payload[] = [
                'voucher_id' => $voucher->id,
                'eligible_type' => 'service',
                'eligible_id' => (int) $id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (($validated['eligible_service_categories'] ?? []) as $id) {
            $payload[] = [
                'voucher_id' => $voucher->id,
                'eligible_type' => 'service_category',
                'eligible_id' => (int) $id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if (!empty($payload)) {
            $voucher->eligibilities()->insert($payload);
        }
    }

    public function usages(Request $request, Voucher $voucher)
    {
        $q = trim((string) $request->query('q', ''));
        $customerId = $request->query('customer_id');
        $sourceType = $request->query('source_type');
        $from = $request->query('from');
        $to = $request->query('to');

        $query = $voucher->usages()->with('customer')->orderByDesc('used_at');

        if ($q !== '') {
            $query->where(function ($b) use ($q) {
                $b->where('metadata', 'like', '%' . $q . '%')
                    ->orWhere('discount_amount', 'like', '%' . $q . '%');
            });
        }

        if (!is_null($customerId) && $customerId !== '') {
            $query->where('customer_id', (int) $customerId);
        }

        if (!is_null($sourceType) && $sourceType !== '') {
            $query->where('source_type', $sourceType);
        }
        if (!empty($from) && !empty($to)) {
            $query->whereBetween('used_at', [
                date('Y-m-d 00:00:00', strtotime($from)),
                date('Y-m-d 23:59:59', strtotime($to)),
            ]);
        } elseif (!empty($from)) {
            $query->where('used_at', '>=', date('Y-m-d 00:00:00', strtotime($from)));
        } elseif (!empty($to)) {
            $query->where('used_at', '<=', date('Y-m-d 23:59:59', strtotime($to)));
        }

        $usages = $query->paginate(20)->withQueryString();

        return Inertia::render('Dashboard/Vouchers/Usages', [
            'voucher' => [
                'id' => $voucher->id,
                'code' => $voucher->code,
                'name' => $voucher->name,
            ],
            'usages' => $usages,
            'filters' => [
                'q' => $q,
                'customer_id' => $customerId,
                'source_type' => $sourceType,
                'from' => $from,
                'to' => $to,
            ],
        ]);
    }

    public function usagesExport(Request $request, Voucher $voucher)
    {
        $this->authorize('viewAny', Voucher::class);

        $q = trim((string) $request->query('q', ''));
        $customerId = $request->query('customer_id');
        $sourceType = $request->query('source_type');
        $from = $request->query('from');
        $to = $request->query('to');

        $query = $voucher->usages()->with('customer')->orderByDesc('used_at');

        if ($q !== '') {
            $query->where(function ($b) use ($q) {
                $b->where('metadata', 'like', '%' . $q . '%')
                    ->orWhere('discount_amount', 'like', '%' . $q . '%');
            });
        }

        if (!is_null($customerId) && $customerId !== '') {
            $query->where('customer_id', (int) $customerId);
        }

        if (!is_null($sourceType) && $sourceType !== '') {
            $query->where('source_type', $sourceType);
        }

        if (!empty($from) && !empty($to)) {
            $query->whereBetween('used_at', [
                date('Y-m-d 00:00:00', strtotime($from)),
                date('Y-m-d 23:59:59', strtotime($to)),
            ]);
        } elseif (!empty($from)) {
            $query->where('used_at', '>=', date('Y-m-d 00:00:00', strtotime($from)));
        } elseif (!empty($to)) {
            $query->where('used_at', '<=', date('Y-m-d 23:59:59', strtotime($to)));
        }

        $filename = 'voucher_usages_' . $voucher->code . '_' . now()->format('Ymd_His') . '.csv';

        $callback = function () use ($query) {
            $handle = fopen('php://output', 'w');
            CsvExport::bom($handle);
            CsvExport::row($handle, ['used_at', 'customer_id', 'customer_name', 'source_type', 'source_id', 'discount_amount', 'metadata']);

            $query->chunk(200, function ($rows) use ($handle) {
                foreach ($rows as $row) {
                    CsvExport::row($handle, [
                        optional($row->used_at)->toDateTimeString(),
                        $row->customer_id,
                        $row->customer?->name ?? '',
                        $row->source_type,
                        $row->source_id,
                        $row->discount_amount,
                        is_array($row->metadata) ? json_encode($row->metadata, JSON_UNESCAPED_UNICODE) : ($row->metadata ?? ''),
                    ]);
                }
            });

            fclose($handle);
        };

        return response()->streamDownload($callback, $filename, [
            'Content-Type' => 'text/csv; charset=utf-8',
        ]);
    }
}
