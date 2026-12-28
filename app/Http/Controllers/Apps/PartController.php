<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\Supplier;
use App\Events\PartCreated;
use App\Events\PartUpdated;
use App\Events\PartDeleted;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use App\Services\PartStockService;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class PartController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function index(Request $request)
    {
        $q = $request->query('q', '');
        $categoryId = $request->query('category_id', '');
        $supplierId = $request->query('supplier_id', '');
        $stockStatus = $request->query('stock_status', '');
        $sortBy = $request->query('sort_by', 'name');
        $sortDirection = $request->query('sort_direction', 'asc');
        // per_page dijepit ke pilihan yang ditawarkan UI agar nilai liar
        // tidak memuat ratusan ribu baris sekaligus.
        $perPage = (int) $request->query('per_page', 10);
        $perPage = in_array($perPage, [10, 25, 50, 100], true) ? $perPage : ($perPage > 100 ? 100 : 10);

        $query = Part::with(['supplier', 'category', 'categories.parent', 'aliases', 'vehicleTypes']);

        // Satu kolom pencarian: nama resmi, alias pasaran, barcode, rak,
        // dan kode (part number/kode lokal) toleran strip, spasi, titik.
        if ($q) {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
            $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $q) ?? '');
            $query->where(function ($sub) use ($like, $code) {
                $sub->where('name', 'like', $like)
                    ->orWhere('barcode', 'like', $like)
                    ->orWhere('rack_location', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', $like));
                if ($code !== '') {
                    foreach (['part_number', 'local_code'] as $column) {
                        $sub->orWhereRaw(
                            "UPPER(REPLACE(REPLACE(REPLACE(COALESCE({$column}, ''), '-', ''), ' ', ''), '.', '')) like ?",
                            ['%' . $code . '%']
                        );
                    }
                }
            });
        }

        // Filter kategori membaca pivot dan kolom utama sekaligus agar
        // data lama yang belum tersinkron tetap ketemu.
        if ($categoryId) {
            $query->where(function ($sub) use ($categoryId) {
                $sub->where('part_category_id', $categoryId)
                    ->orWhereHas('categories', fn ($q) => $q->where('part_category_id', $categoryId));
            });
        }

        // Supplier filter
        if ($supplierId) {
            $query->where('supplier_id', $supplierId);
        }

        // Stock status filter
        if ($stockStatus === 'low') {
            // Rendah hanya stok positif di bawah minimum; stok 0 itu Habis.
            $query->where('stock', '>', 0)
                  ->whereColumn('stock', '<=', 'minimal_stock')
                  ->where('minimal_stock', '>', 0);
        } elseif ($stockStatus === 'out') {
            $query->where('stock', '<=', 0);
        } elseif ($stockStatus === 'normal') {
            $query->where(function ($sub) {
                $sub->whereColumn('stock', '>', 'minimal_stock')
                    ->orWhere('minimal_stock', 0);
            })->where('stock', '>', 0);
        }

        // Sorting
        $allowedSorts = ['name', 'part_number', 'stock', 'buy_price', 'sell_price', 'rack_location'];
        if (in_array($sortBy, $allowedSorts)) {
            $query->orderBy($sortBy, $sortDirection);
        } else {
            $query->orderBy('name', 'asc');
        }

        $parts = $query->paginate((int)$perPage)->withQueryString();

        $stats = [
            'total'         => Part::count(),
            'normal'        => Part::where('stock', '>', 0)
                                ->where(function ($q) {
                                    $q->whereColumn('stock', '>', 'minimal_stock')
                                      ->orWhere('minimal_stock', 0);
                                })->count(),
            'low_stock'     => Part::where('stock', '>', 0)
                                ->whereColumn('stock', '<=', 'minimal_stock')
                                ->where('minimal_stock', '>', 0)->count(),
            'out_of_stock'  => Part::where('stock', '<=', 0)->count(),
        ];

        return Inertia::render('Dashboard/Parts/Index', [
            'parts' => $parts,
            'stats' => $stats,
            'filters' => [
                'q' => $q,
                'category_id' => $categoryId,
                'supplier_id' => $supplierId,
                'stock_status' => $stockStatus,
                'sort_by' => $sortBy,
                'sort_direction' => $sortDirection,
                'per_page' => $perPage,
            ],
            'suppliers' => Supplier::orderBy('name')->get(),
            'categories' => \App\Models\PartCategory::orderBy('name')->get(),
            'can' => [
                'create' => $request->user()?->can('parts-create') ?? false,
                'update' => $request->user()?->can('parts-update') ?? false,
                'delete' => $request->user()?->can('parts-delete') ?? false,
                'categories' => $request->user()?->can('part-categories-access') ?? false,
            ],
        ]);
    }

    public function create()
    {
        return Inertia::render('Dashboard/Parts/Create', [
            // Supplier dipilih lewat pencarian server terbatas, bukan
            // seluruh master dimuat ke form.
            'supplier_options' => [],
            'categories' => \App\Models\PartCategory::orderBy('name')->get(),
        ]);
    }

    public function sdmsPriceCheck(Request $request)
    {
        $ids = collect($request->input('part_ids', []))
            ->map(fn ($id) => (int) $id)
            ->filter()
            ->unique()
            ->take(20)
            ->values();

        // Formulir buat/edit mengecek satu part number yang belum tentu
        // tersimpan; harga jual yang sedang diisi ikut untuk perbandingan.
        $formPartNumber = trim((string) $request->input('part_number', ''));

        if ($ids->isEmpty() && $formPartNumber === '') {
            return response()->json([
                'success' => false,
                'message' => 'Isi kode part resmi dulu untuk mengecek harga SDMS. Part generik tanpa part number tidak bisa dicek.',
                'items' => [],
                'summary' => $this->emptySdmsPriceSummary(),
            ], 422);
        }

        $headers = $this->sdmsForwardHeaders();
        if (empty($headers['Authorization'])) {
            return response()->json([
                'success' => false,
                'message' => 'Sesi SDMS belum aktif. Silakan login SDMS terlebih dahulu.',
                'login_url' => route('sdms.auth.index'),
            ], 401);
        }

        $parts = Part::query()
            ->whereIn('id', $ids)
            ->get(['id', 'name', 'part_number', 'sell_price', 'buy_price'])
            ->sortBy(fn (Part $part) => $ids->search($part->id))
            ->values();

        if ($parts->isEmpty() && $formPartNumber !== '') {
            $parts = collect([new Part([
                'name' => trim((string) $request->input('name', '')) ?: $formPartNumber,
                'part_number' => $formPartNumber,
                'sell_price' => max(0, (int) $request->input('sell_price', 0)),
                'buy_price' => max(0, (int) $request->input('buy_price', 0)),
            ])]);
        }

        $baseUrl = rtrim((string) (config('services.sdms.base_url') ?? env('SDMS_API_BASE', 'https://sdmsdealer-h23.mpm-motor.com:22000')), '/');
        $endpoint = $baseUrl . '/api/part/GoodPartDetail/cs';

        // Maksimal 20 part, diminta sejajar dengan batas total yang sama
        // seperti proxy SDMS (15 detik), bukan berurutan yang bisa
        // menggantung melewati batas PHP. SDMS lambat membalas pesan
        // terkendali per part, bukan fatal.
        $timeout = max(1, (int) config('services.sdms.timeout_seconds', 15));
        $connectTimeout = max(1, (int) config('services.sdms.connect_timeout_seconds', 3));
        $checkable = $parts->filter(fn (Part $part) => trim((string) ($part->part_number ?? '')) !== '');
        $responses = [];
        if ($checkable->isNotEmpty()) {
            $responses = Http::pool(function ($pool) use ($checkable, $endpoint, $headers, $timeout, $connectTimeout) {
                foreach ($checkable as $part) {
                    $pool->as((string) $part->id)
                        ->withHeaders($headers)
                        ->connectTimeout($connectTimeout)
                        ->timeout($timeout)
                        ->get($endpoint, [
                            'idPart' => trim((string) $part->part_number),
                            'idCustomer' => 'undefined',
                        ]);
                }
            });
        }

        $items = $parts->map(function (Part $part) use ($responses) {
            $partNumber = trim((string) ($part->part_number ?? ''));
            $localPrice = (int) ($part->sell_price ?? 0);

            if ($partNumber === '') {
                return $this->formatSdmsPriceResult($part, null, 'missing_code', 'Kode part kosong, part generik tidak dicek ke SDMS.');
            }

            $response = $responses[(string) $part->id] ?? null;
            if (!$response instanceof \Illuminate\Http\Client\Response) {
                Log::warning('SDMS part price check failed', [
                    'part_id' => $part->id,
                    'part_number' => $partNumber,
                    'error' => $response instanceof \Throwable ? $response->getMessage() : 'tanpa respons',
                ]);

                return $this->formatSdmsPriceResult($part, null, 'error', 'SDMS lambat atau tidak terjangkau, harga part ini belum bisa dicek.');
            }

            if (!$response->successful()) {
                return $this->formatSdmsPriceResult(
                    $part,
                    null,
                    'error',
                    'SDMS mengembalikan status ' . $response->status()
                );
            }

            $body = $response->json();
            $result = collect($body['Result'] ?? $body['result'] ?? [])->first();

            if (!$result) {
                return $this->formatSdmsPriceResult($part, null, 'not_found', 'Part tidak ditemukan di SDMS.');
            }

            $sdmsPrice = (int) round((float) ($result['price'] ?? $result['retailPrice'] ?? 0));
            $status = 'match';
            $message = 'Harga sudah sesuai SDMS.';

            if ($sdmsPrice <= 0) {
                $status = 'not_found';
                $message = 'Harga SDMS tidak tersedia.';
            } elseif ($localPrice < $sdmsPrice) {
                $status = 'local_lower';
                $message = 'Harga lokal lebih rendah dari SDMS.';
            } elseif ($localPrice > $sdmsPrice) {
                $status = 'local_higher';
                $message = 'Harga lokal lebih tinggi dari SDMS.';
            }

            return $this->formatSdmsPriceResult($part, [
                'part_number' => $result['idproduct'] ?? $partNumber,
                'name' => $result['name'] ?? null,
                'price' => $sdmsPrice,
            ], $status, $message);
        })->values();

        $summary = $this->emptySdmsPriceSummary();
        foreach ($items as $item) {
            $key = $item['status'] ?? 'error';
            if (array_key_exists($key, $summary)) {
                $summary[$key]++;
            }
        }
        $summary['total'] = $items->count();

        return response()->json([
            'success' => true,
            'checked_at' => now()->toISOString(),
            'items' => $items,
            'summary' => $summary,
        ]);
    }

    public function edit($id)
    {
        $part = Part::with(['categories', 'aliases', 'vehicleTypes', 'supplier', 'suppliers'])->findOrFail($id);
        return Inertia::render('Dashboard/Parts/Edit', [
            'part' => $part,
            // Pilihan lama tampil utuh termasuk yang kini nonaktif,
            // lengkap harga beli terakhir per supplier.
            'supplier_options' => $part->supplierOptionsWithLastPrice(),
            'categories' => \App\Models\PartCategory::orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'part_number' => 'nullable|string|max:100|unique:parts,part_number',
            'local_code' => 'nullable|string|max:50|unique:parts,local_code',
            'aliases' => 'nullable|array',
            'aliases.*' => 'string|max:150',
            'vehicle_type_ids' => 'nullable|array',
            'vehicle_type_ids.*' => 'exists:vehicle_types,id',
            'barcode' => 'nullable|string|max:150|unique:parts,barcode',
            'part_category_id' => 'nullable|exists:part_categories,id',
            'category_ids' => 'nullable|array',
            'category_ids.*' => 'exists:part_categories,id',
            'supplier_id' => 'nullable|exists:suppliers,id',
            'alternative_supplier_ids' => 'nullable|array|max:10',
            'alternative_supplier_ids.*' => 'integer|exists:suppliers,id',
            'buy_price' => 'nullable|numeric|min:0',
            'sell_price' => 'nullable|numeric|min:0',
            'stock' => 'nullable|integer|min:0',
            'minimal_stock' => 'nullable|integer|min:0',
            'rack_location' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'has_warranty' => 'nullable|boolean',
            'warranty_duration_days' => 'nullable|integer|min:0',
            'warranty_terms' => 'nullable|string',
        ]);

        Supplier::assertSelectable(isset($data['supplier_id']) ? (int) $data['supplier_id'] : null);
        $alternativeSupplierIds = $this->alternativeSupplierIds($data);
        foreach ($alternativeSupplierIds as $alternativeId) {
            Supplier::assertSelectable($alternativeId);
        }
        unset($data['alternative_supplier_ids']);

        $categoryIds = $data['category_ids'] ?? [];
        if (empty($categoryIds) && !empty($data['part_category_id'])) {
            $categoryIds = [$data['part_category_id']];
        }
        $aliases = $data['aliases'] ?? null;
        $vehicleTypeIds = $data['vehicle_type_ids'] ?? null;
        unset($data['category_ids'], $data['aliases'], $data['vehicle_type_ids']);

        $data['has_warranty'] = (bool) ($data['has_warranty'] ?? false);
        $data['warranty_duration_days'] = isset($data['warranty_duration_days']) ? (int) $data['warranty_duration_days'] : null;

        if (!$data['has_warranty']) {
            $data['warranty_duration_days'] = null;
        }

        if ($data['has_warranty'] && (($data['warranty_duration_days'] ?? 0) <= 0)) {
            throw ValidationException::withMessages([
                'warranty_duration_days' => 'Durasi garansi wajib lebih dari 0 hari saat garansi aktif.',
            ]);
        }

        $initialStock = (int) ($data['stock'] ?? 0);
        $data['stock'] = 0;

        $part = DB::transaction(function () use ($data, $aliases, $vehicleTypeIds, $categoryIds, $initialStock, $alternativeSupplierIds) {
            $part = Part::create($data);
            $part->syncSuppliers($part->supplier_id ? (int) $part->supplier_id : null, $alternativeSupplierIds);
            $this->syncCatalogMeta($part, $aliases, $vehicleTypeIds);
            $part->syncCategoryIds($categoryIds);
            if ($initialStock > 0) {
                app(PartStockService::class)->recordIn(
                    $part,
                    $initialStock,
                    (int) ($part->buy_price ?? 0),
                    'Stok awal sparepart baru',
                    Auth::id(),
                    $part->supplier_id,
                    'adjustment_in',
                    ['source' => 'initial', 'reason_code' => 'stok_awal']
                );
                $part->refresh();
            }
            return $part;
        });
        $part->load('supplier', 'category', 'categories');

        $this->dispatchBroadcastSafely(
            fn () => event(new PartCreated([
                'id' => $part->id,
                'name' => $part->name,
                'part_number' => $part->part_number,
                'barcode' => $part->barcode,
                'part_category_id' => $part->part_category_id,
                'supplier_id' => $part->supplier_id,
                'buy_price' => $part->buy_price,
                'sell_price' => $part->sell_price,
                'stock' => $part->stock,
                'minimal_stock' => $part->minimal_stock,
                'rack_location' => $part->rack_location,
                'has_warranty' => $part->has_warranty,
                'warranty_duration_days' => $part->warranty_duration_days,
                'warranty_terms' => $part->warranty_terms,
            ])),
            'PartCreated'
        );

        return $this->jsonOrRedirect('parts.index', [], 'Sparepart berhasil ditambahkan.', ['part' => $part], 201);
    }

    public function update(Request $request, $id)
    {
        $part = Part::findOrFail($id);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'part_number' => "nullable|string|max:100|unique:parts,part_number,{$id}",
            'local_code' => "nullable|string|max:50|unique:parts,local_code,{$id}",
            'aliases' => 'nullable|array',
            'aliases.*' => 'string|max:150',
            'vehicle_type_ids' => 'nullable|array',
            'vehicle_type_ids.*' => 'exists:vehicle_types,id',
            'barcode' => "nullable|string|max:150|unique:parts,barcode,{$id}",
            'minimal_stock' => 'nullable|integer|min:0',
            'rack_location' => 'nullable|string|max:50',
            'part_category_id' => 'nullable|exists:part_categories,id',
            'category_ids' => 'nullable|array',
            'category_ids.*' => 'exists:part_categories,id',
            'supplier_id' => 'nullable|exists:suppliers,id',
            'alternative_supplier_ids' => 'nullable|array|max:10',
            'alternative_supplier_ids.*' => 'integer|exists:suppliers,id',
            'buy_price' => 'nullable|numeric|min:0',
            'sell_price' => 'nullable|numeric|min:0',
            'stock' => 'nullable|integer|min:0',
            'expected_stock' => 'nullable|integer|min:0',
            'stock_adjustment_notes' => 'nullable|string|max:500',
            'description' => 'nullable|string',
            'has_warranty' => 'nullable|boolean',
            'warranty_duration_days' => 'nullable|integer|min:0',
            'warranty_terms' => 'nullable|string',
        ]);

        Supplier::assertSelectable(
            isset($data['supplier_id']) ? (int) $data['supplier_id'] : null,
            $part->supplier_id ? (int) $part->supplier_id : null
        );
        // Alternatif lama yang kini nonaktif tetap boleh dipertahankan;
        // alternatif baru harus aktif.
        $currentAlternativeIds = $part->alternativeSuppliers()->pluck('suppliers.id')->map(fn ($id) => (int) $id)->all();
        $alternativeSupplierIds = array_key_exists('alternative_supplier_ids', $data)
            ? $this->alternativeSupplierIds($data)
            : $currentAlternativeIds;
        foreach ($alternativeSupplierIds as $alternativeId) {
            if (!in_array($alternativeId, $currentAlternativeIds, true)) {
                Supplier::assertSelectable($alternativeId);
            }
        }
        unset($data['alternative_supplier_ids']);

        $categoryIds = array_key_exists('category_ids', $data) && $data['category_ids'] !== null
            ? $data['category_ids']
            : (!empty($data['part_category_id']) ? [$data['part_category_id']] : []);
        $aliases = $data['aliases'] ?? null;
        $vehicleTypeIds = $data['vehicle_type_ids'] ?? null;
        $requestedStock = $data['stock'] ?? null;
        $expectedStock = $data['expected_stock'] ?? null;
        $stockNotes = trim((string) ($data['stock_adjustment_notes'] ?? ''));
        unset($data['category_ids'], $data['aliases'], $data['vehicle_type_ids'], $data['stock'], $data['expected_stock'], $data['stock_adjustment_notes']);

        $data['has_warranty'] = (bool) ($data['has_warranty'] ?? false);
        $data['warranty_duration_days'] = isset($data['warranty_duration_days']) ? (int) $data['warranty_duration_days'] : null;

        if (!$data['has_warranty']) {
            $data['warranty_duration_days'] = null;
        }

        if ($data['has_warranty'] && (($data['warranty_duration_days'] ?? 0) <= 0)) {
            throw ValidationException::withMessages([
                'warranty_duration_days' => 'Durasi garansi wajib lebih dari 0 hari saat garansi aktif.',
            ]);
        }

        // Perubahan stok adalah penyesuaian resmi bermutasi, bukan timpa
        // diam-diam. Form yang tidak mengubah stok tidak menyentuh stok
        // walau stok sudah bergerak sejak form dibuka.
        $stockChanged = $requestedStock !== null
            && (int) $requestedStock !== (int) ($expectedStock ?? $part->stock);
        if ($stockChanged && ! $request->user()->can('parts-stock-adjust') && ! $request->user()->isSuperAdmin()) {
            throw ValidationException::withMessages([
                'stock' => 'Penyesuaian stok hanya untuk manajerial. Minta persetujuan atau gunakan opname.',
            ]);
        }
        if ($stockChanged && $stockNotes === '') {
            throw ValidationException::withMessages([
                'stock_adjustment_notes' => 'Keterangan wajib diisi bila stok diubah, agar riwayat mutasi bisa menjelaskan selisihnya.',
            ]);
        }

        DB::transaction(function () use ($part, $data, $aliases, $vehicleTypeIds, $categoryIds, $stockChanged, $requestedStock, $expectedStock, $stockNotes, $alternativeSupplierIds) {
            $part->update($data);
            $part->syncSuppliers($part->supplier_id ? (int) $part->supplier_id : null, $alternativeSupplierIds);
            $this->syncCatalogMeta($part, $aliases, $vehicleTypeIds);
            $part->syncCategoryIds($categoryIds);
            if ($stockChanged) {
                app(PartStockService::class)->adjustTo(
                    $part,
                    (int) $requestedStock,
                    $expectedStock !== null ? (int) $expectedStock : (int) $part->stock,
                    $stockNotes,
                    Auth::id(),
                    null,
                    ['source' => 'adjustment', 'reason_code' => 'koreksi_hitung']
                );
                $part->refresh();
            }
        });

        $this->dispatchBroadcastSafely(
            fn () => event(new PartUpdated([
                'id' => $part->id,
                'name' => $part->name,
                'part_number' => $part->part_number,
                'barcode' => $part->barcode,
                'part_category_id' => $part->part_category_id,
                'supplier_id' => $part->supplier_id,
                'buy_price' => $part->buy_price,
                'sell_price' => $part->sell_price,
                'stock' => $part->stock,
                'minimal_stock' => $part->minimal_stock,
                'rack_location' => $part->rack_location,
                'has_warranty' => $part->has_warranty,
                'warranty_duration_days' => $part->warranty_duration_days,
                'warranty_terms' => $part->warranty_terms,
            ])),
            'PartUpdated'
        );

        return $this->jsonOrRedirect('parts.index', [], 'Sparepart berhasil diperbarui.', ['part' => $part]);
    }

    private function alternativeSupplierIds(array $data): array
    {
        $primaryId = isset($data['supplier_id']) ? (int) $data['supplier_id'] : null;

        return collect($data['alternative_supplier_ids'] ?? [])
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0 && $id !== $primaryId)
            ->unique()
            ->values()
            ->all();
    }

    // Alias nama pasaran dan kesesuaian tipe motor; null berarti tidak
    // disentuh, array kosong berarti dikosongkan.
    private function syncCatalogMeta(Part $part, ?array $aliases, ?array $vehicleTypeIds): void
    {
        if ($aliases !== null) {
            $clean = collect($aliases)->map(fn ($alias) => trim((string) $alias))
                ->filter()->unique(fn ($alias) => mb_strtolower($alias))->values();
            $part->aliases()->delete();
            $part->aliases()->createMany($clean->map(fn ($alias) => ['alias' => $alias])->all());
        }
        if ($vehicleTypeIds !== null) {
            $part->vehicleTypes()->sync($vehicleTypeIds);
        }
    }

    public function show(Request $request, $id)
    {
        $part = Part::with(['supplier', 'suppliers', 'category', 'categories.parent', 'aliases', 'vehicleTypes'])->findOrFail($id);

        // Get stock movements/history for this part
        $stockHistory = \App\Models\PartStockMovement::where('part_id', $id)
            ->with(['user'])
            ->orderBy('created_at', 'desc')
            ->paginate(20);

        return Inertia::render('Dashboard/Parts/Show', [
            'part' => $part,
            'supplier_options' => $part->supplierOptionsWithLastPrice(),
            'stock_history' => $stockHistory,
            'can' => ['update' => $request->user()?->can('parts-update') ?? false],
        ]);
    }

    public function destroy(Request $request, $id)
    {
        $part = Part::findOrFail($id);
        $historyCount = DB::table('part_sale_details')->where('part_id', $part->id)->count()
            + $part->purchaseDetails()->count()
            + $part->serviceOrderDetails()->count()
            + $part->stockMovements()->count()
            + DB::table('part_sales_order_details')->where('part_id', $part->id)->count()
            + DB::table('part_purchase_order_details')->where('part_id', $part->id)->count()
            + DB::table('part_purchase_corrections')->where('part_id', $part->id)->count();
        if ($historyCount > 0) {
            throw ValidationException::withMessages([
                'error' => "Sparepart ini punya {$historyCount} riwayat transaksi atau stok dan tidak bisa dihapus. Nonaktifkan sparepart bila tidak dipakai lagi.",
            ]);
        }
        $partId = $part->id;
        // Relasi master ikut dibersihkan agar part terhapus tidak
        // menyisakan alias/pivot yang masih bisa ditemukan pencarian.
        DB::transaction(function () use ($part) {
            $part->aliases()->delete();
            $part->categories()->detach();
            $part->suppliers()->detach();
            $part->vehicleTypes()->detach();
            \App\Models\LowStockAlert::where('part_id', $part->id)->delete();
            $part->delete();
        });

        $this->dispatchBroadcastSafely(
            fn () => event(new PartDeleted($partId)),
            'PartDeleted'
        );

        return $this->jsonOrRedirect('parts.index', [], 'Sparepart berhasil dihapus.');
    }

    private function emptySdmsPriceSummary(): array
    {
        return [
            'total' => 0,
            'match' => 0,
            'local_lower' => 0,
            'local_higher' => 0,
            'not_found' => 0,
            'missing_code' => 0,
            'error' => 0,
        ];
    }

    private function formatSdmsPriceResult(Part $part, ?array $sdms, string $status, string $message): array
    {
        $localPrice = (int) ($part->sell_price ?? 0);
        $sdmsPrice = (int) ($sdms['price'] ?? 0);

        return [
            'part_id' => $part->id,
            'part_number' => $part->part_number,
            'name' => $part->name,
            'local_price' => $localPrice,
            'local_buy_price' => (int) ($part->buy_price ?? 0),
            'sdms_part_number' => $sdms['part_number'] ?? null,
            'sdms_name' => $sdms['name'] ?? null,
            'sdms_price' => $sdmsPrice,
            'difference' => $sdmsPrice > 0 ? $localPrice - $sdmsPrice : null,
            'status' => $status,
            'message' => $message,
        ];
    }

    private function sdmsForwardHeaders(): array
    {
        $sdms = session('sdms', null);
        $headers = [
            'Accept' => 'application/json',
        ];

        $sessionToken = is_array($sdms) ? ($sdms['access_token'] ?? $sdms['id_token'] ?? null) : null;
        if ($sessionToken) {
            $headers['Authorization'] = 'Bearer ' . $sessionToken;
        }

        if (is_array($sdms) && !empty($sdms['username'])) {
            $headers['username'] = (string) $sdms['username'];
        }

        if (is_array($sdms) && !empty($sdms['idInternal'])) {
            $headers['idInternal'] = (string) $sdms['idInternal'];
        }

        if (!isset($headers['idInternal']) && is_string($sessionToken) && substr_count($sessionToken, '.') >= 2) {
            try {
                $parts = explode('.', $sessionToken);
                $payload = $parts[1] ?? '';
                $payload .= str_repeat('=', (4 - strlen($payload) % 4) % 4);
                $claims = json_decode(base64_decode(strtr($payload, '-_', '+/')), true) ?: [];

                foreach (['idInternal', 'id_internal', 'internalId', 'internal_id', 'idinternal', 'id', 'sub', 'user_id', 'uid'] as $key) {
                    if (!empty($claims[$key])) {
                        $headers['idInternal'] = (string) $claims[$key];
                        break;
                    }
                }

                if (!isset($headers['username'])) {
                    foreach (['username', 'preferred_username', 'upn', 'email', 'name', 'sub'] as $key) {
                        if (!empty($claims[$key])) {
                            $headers['username'] = (string) $claims[$key];
                            break;
                        }
                    }
                }
            } catch (\Throwable $e) {
                Log::debug('SDMS part price token parse failed', ['error' => $e->getMessage()]);
            }
        }

        return $headers;
    }
}
