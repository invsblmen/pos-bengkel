<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Part;
use App\Models\Supplier;
use App\Models\Service;
use App\Models\VehicleType;
use Illuminate\Http\Request;

// Pencarian katalog server untuk formulir Order Service. Part berjumlah
// ratusan ribu macam, jadi hasil selalu terbatas dan tidak pernah
// memuat seluruh katalog ke browser. Kesesuaian tipe motor: baris
// kesesuaian yang tercatat untuk tipe lain disembunyikan saat saringan
// aktif; tanpa baris kesesuaian berarti universal/belum tercatat dan
// tetap tampil.
class CatalogSearchController extends Controller
{
    private const MAX_LIMIT = 20;

    public function parts(Request $request)
    {
        $validated = $this->validateSearch($request);
        $q = trim((string) ($validated['q'] ?? ''));
        if ($q === '') {
            return $this->ok([]);
        }

        $vehicleTypeId = $validated['vehicle_type_id'] ?? null;
        $compatibleOnly = $this->compatibleOnly($request, $vehicleTypeId);
        $code = $this->normalizeCode($q);
        $like = '%' . $this->escapeLike($q) . '%';
        $codeLike = '%' . $this->escapeLike($code) . '%';

        $query = Part::query()
            ->when(($validated['context'] ?? null) === 'sale', fn ($q) => $q->where('status', 'active'))
            ->with(['category:id,name', 'categories:id,name', 'aliases:id,part_id,alias', 'supplier', 'suppliers'])
            ->withCount('vehicleTypes')
            ->when($vehicleTypeId, fn ($query) => $query->withCount([
                'vehicleTypes as compatible_types_count' => fn ($q2) => $q2->where('vehicle_types.id', $vehicleTypeId),
            ]))
            ->where(function ($query) use ($q, $like, $code, $codeLike) {
                $query->where('name', 'like', $like)
                    ->orWhere('barcode', 'like', $like)
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', $like));
                if ($code !== '') {
                    foreach (['part_number', 'local_code'] as $column) {
                        $query->orWhereRaw($this->normalizedColumn($column) . ' like ?', [$codeLike]);
                    }
                }
            })
            ->when($compatibleOnly, fn ($query) => $query->where(function ($query) use ($vehicleTypeId) {
                $query->whereDoesntHave('vehicleTypes')
                    ->orWhereHas('vehicleTypes', fn ($types) => $types->where('vehicle_types.id', $vehicleTypeId));
            }));

        // Urutan: kode persis, awalan kode, nama/alias, stok tersedia.
        $rank = 'CASE'
            . ' WHEN ' . $this->normalizedColumn('part_number') . ' = ? THEN 0'
            . ' WHEN ' . $this->normalizedColumn('local_code') . ' = ? THEN 0'
            . ' WHEN barcode = ? THEN 0'
            . ' WHEN ' . $this->normalizedColumn('part_number') . ' like ? THEN 1'
            . ' WHEN ' . $this->normalizedColumn('local_code') . ' like ? THEN 1'
            . ' WHEN name like ? THEN 2'
            . ' ELSE 3 END';
        $prefix = $this->escapeLike($code) . '%';

        $parts = $query
            ->orderByRaw($rank, [$code, $code, $q, $prefix, $prefix, $this->escapeLike($q) . '%'])
            ->orderByRaw('CASE WHEN stock > 0 THEN 0 ELSE 1 END')
            ->orderBy('name')
            ->limit($this->limit($request))
            ->get();

        $showBuyPrice = ($validated['context'] ?? null) === 'purchase'
            && $request->user()?->canAny(['part-purchases-create', 'part-purchases-update']);

        return $this->ok($parts->map(fn (Part $part) => array_diff_key([
            'id' => $part->id,
            'code' => $part->displayCode(),
            'part_number' => $part->part_number,
            'local_code' => $part->local_code,
            'name' => $part->name,
            'matched_alias' => $this->matchedAlias($part, $q),
            'category' => $part->category?->name ?? $part->categories->first()?->name,
            'stock' => (int) $part->stock,
            'minimal_stock' => $part->minimal_stock !== null ? (int) $part->minimal_stock : null,
            'sell_price' => (int) $part->sell_price,
            'rack_location' => $part->rack_location,
            'compatibility' => $this->compatibility($part, $vehicleTypeId),
            'barcode' => $part->barcode,
            'has_warranty' => (bool) $part->has_warranty,
            'warranty_duration_days' => $part->has_warranty ? (int) ($part->warranty_duration_days ?? 0) : 0,
            'buy_price' => $showBuyPrice ? (int) $part->buy_price : null,
            // Pembelian bisa memilih supplier utama atau alternatif
            // resmi part ini; harga beli terakhir per supplier tampil
            // apa adanya, null bila belum pernah dibeli dari sana.
            'supplier_options' => $showBuyPrice ? $part->supplierOptionsWithLastPrice() : null,
        ], $showBuyPrice ? [] : ['buy_price' => true, 'supplier_options' => true]))->all());
    }

    public function services(Request $request)
    {
        $validated = $this->validateSearch($request);
        $q = trim((string) ($validated['q'] ?? ''));
        $vehicleTypeId = $validated['vehicle_type_id'] ?? null;
        $compatibleOnly = $this->compatibleOnly($request, $vehicleTypeId);
        $like = '%' . $this->escapeLike($q) . '%';
        $code = $this->normalizeCode($q);

        // Jasa nonaktif tidak boleh dipilih kasir.
        $services = Service::query()
            ->active()
            ->with([
                'category:id,name',
                'vehiclePrices' => fn ($prices) => $prices->when(
                    $vehicleTypeId,
                    fn ($prices) => $prices->where('vehicle_type_id', $vehicleTypeId)
                ),
            ])
            ->withCount('vehicleTypes')
            ->when($vehicleTypeId, fn ($query) => $query->withCount([
                'vehicleTypes as compatible_types_count' => fn ($q2) => $q2->where('vehicle_types.id', $vehicleTypeId),
            ]))
            ->when($q !== '', fn ($query) => $query->where(function ($query) use ($like, $code) {
                $query->where('title', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', $like));
                if ($code !== '') {
                    $query->orWhereRaw(
                        $this->normalizedColumn('code') . ' like ?',
                        ['%' . $this->escapeLike($code) . '%']
                    );
                }
            }))
            ->when($compatibleOnly, fn ($query) => $query->where(function ($query) use ($vehicleTypeId) {
                $query->whereDoesntHave('vehicleTypes')
                    ->orWhereHas('vehicleTypes', fn ($types) => $types->where('vehicle_types.id', $vehicleTypeId));
            }))
            // Tanpa kata kunci: jasa yang cocok untuk tipe ini duluan,
            // lalu universal, terbatas hasil. MySQL menolak ORDER BY 0
            // (dianggap kolom), jadi tanpa tipe tidak ada urutan khusus.
            ->when($vehicleTypeId, fn ($query) => $query->orderByRaw(
                'CASE WHEN EXISTS (SELECT 1 FROM service_vehicle_types'
                . ' WHERE service_vehicle_types.service_id = services.id'
                . ' AND service_vehicle_types.vehicle_type_id = ?) THEN 0 ELSE 1 END',
                [$vehicleTypeId]
            ))
            ->orderBy('title')
            ->limit($this->limit($request))
            ->get();

        return $this->ok($services->map(fn (Service $service) => [
            'id' => $service->id,
            'code' => $service->code,
            'title' => $service->title,
            'description' => $service->description,
            'category' => $service->category?->name,
            'est_time_minutes' => $service->est_time_minutes,
            'is_external_work' => (bool) $service->is_external_work,
            'base_price' => (int) $service->price,
            'price' => $service->priceForVehicleType($vehicleTypeId ? (int) $vehicleTypeId : null),
            'has_type_price' => $vehicleTypeId
                && $service->vehiclePrices->contains('vehicle_type_id', (int) $vehicleTypeId),
            'compatibility' => $this->compatibility($service, $vehicleTypeId),
        ])->all());
    }

    public function vehicleTypes(Request $request)
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
            'limit' => 'nullable|integer|min:1|max:20',
        ]);
        $q = trim((string) ($validated['q'] ?? ''));
        $like = '%' . $this->escapeLike($q) . '%';

        $types = VehicleType::query()
            ->where('is_active', true)
            ->when($q !== '', fn ($query) => $query->where(function ($query) use ($like) {
                $query->where('brand', 'like', $like)
                    ->orWhere('model', 'like', $like)
                    ->orWhere('variant', 'like', $like);
            }))
            ->orderBy('brand')->orderBy('model')->orderBy('variant')
            ->limit($this->limit($request))
            ->get(['id', 'brand', 'model', 'variant', 'year_from', 'year_to']);

        return $this->ok($types->map(fn (VehicleType $type) => [
            'id' => $type->id,
            'brand' => $type->brand,
            'model' => $type->model,
            'variant' => $type->variant,
            'year_from' => $type->year_from,
            'year_to' => $type->year_to,
            'label' => $type->label,
        ])->all());
    }

    public function customers(Request $request)
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
            'limit' => 'nullable|integer|min:1|max:20',
        ]);
        $q = trim((string) ($validated['q'] ?? ''));
        if ($q === '') {
            return $this->ok([]);
        }
        $like = '%' . $this->escapeLike($q) . '%';

        $customers = Customer::query()
            ->with(['vehicles:id,customer_id,plate_number,brand,model,vehicle_type_id'])
            ->where(fn ($query) => $query->where('name', 'like', $like)
                ->orWhere('phone', 'like', $like)
                ->orWhere('email', 'like', $like)
                ->orWhereHas('vehicles', fn ($vehicle) => $vehicle->where('plate_number', 'like', $like)))
            ->orderBy('name')
            ->limit($this->limit($request))
            ->get(['id', 'name', 'phone', 'email']);

        return $this->ok($customers->map(fn (Customer $customer) => [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
            'email' => $customer->email,
            'vehicles' => $customer->vehicles->map(fn ($vehicle) => [
                'id' => $vehicle->id,
                'customer_id' => $vehicle->customer_id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'vehicle_type_id' => $vehicle->vehicle_type_id,
            ])->values()->all(),
        ])->all());
    }

    public function suppliers(Request $request)
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
            'limit' => 'nullable|integer|min:1|max:20',
        ]);
        $q = trim((string) ($validated['q'] ?? ''));
        if ($q === '') {
            return $this->ok([]);
        }
        $like = '%' . $this->escapeLike($q) . '%';

        $suppliers = Supplier::query()
            ->where('is_active', true)
            ->where(fn ($query) => $query->where('name', 'like', $like)
                ->orWhere('contact_person', 'like', $like)
                ->orWhere('phone', 'like', $like)
                ->orWhere('email', 'like', $like))
            ->orderBy('name')
            ->limit($this->limit($request))
            ->get(['id', 'name', 'contact_person', 'phone', 'email']);

        return $this->ok($suppliers->map(fn (Supplier $supplier) => [
            'id' => $supplier->id,
            'name' => $supplier->name,
            'contact_person' => $supplier->contact_person,
            'phone' => $supplier->phone,
            'email' => $supplier->email,
        ])->all());
    }

    private function validateSearch(Request $request): array
    {
        return $request->validate([
            'q' => 'nullable|string|max:100',
            'vehicle_type_id' => 'nullable|integer|exists:vehicle_types,id',
            'compatible_only' => 'nullable|boolean',
            'limit' => 'nullable|integer|min:1|max:20',
            'context' => 'nullable|in:purchase,sale',
        ]);
    }

    private function compatibleOnly(Request $request, $vehicleTypeId): bool
    {
        if (!$vehicleTypeId) {
            return false;
        }

        return $request->boolean('compatible_only', true);
    }

    private function limit(Request $request): int
    {
        return min(self::MAX_LIMIT, max(1, (int) $request->input('limit', self::MAX_LIMIT)));
    }

    private function compatibility($model, $vehicleTypeId): string
    {
        if (!$vehicleTypeId) {
            return 'unknown';
        }
        if (($model->compatible_types_count ?? 0) > 0) {
            return 'compatible';
        }

        return ($model->vehicle_types_count ?? 0) > 0 ? 'incompatible' : 'universal';
    }

    private function matchedAlias(Part $part, string $q): ?string
    {
        $needle = mb_strtolower($q);
        foreach ($part->aliases as $alias) {
            if (str_contains(mb_strtolower($alias->alias), $needle)) {
                return $alias->alias;
            }
        }

        return null;
    }

    // Kode toleran strip, spasi, dan titik: 06430-KVB-T01 = 06430 KVBT01.
    private function normalizeCode(string $value): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $value) ?? '');
    }

    private function normalizedColumn(string $column): string
    {
        return "UPPER(REPLACE(REPLACE(REPLACE(COALESCE({$column}, ''), '-', ''), ' ', ''), '.', ''))";
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    private function ok(array $data)
    {
        return response()->json(['success' => true, 'data' => $data]);
    }
}
