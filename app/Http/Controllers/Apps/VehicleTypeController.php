<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\VehicleType;
use Illuminate\Http\Request;
use Inertia\Inertia;

// Master tipe motor lintas merek. Nonaktif tidak menghapus tipe dan
// tidak memutus kendaraan/part/jasa yang sudah menunjuknya; tipe
// nonaktif hanya berhenti muncul di pencarian pemilih.
class VehicleTypeController extends Controller
{
    public function index(Request $request)
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
            'brand' => 'nullable|string|max:100',
            'status' => 'nullable|in:all,active,inactive',
            'per_page' => 'nullable|integer|min:5|max:50',
        ]);

        $q = trim((string) ($validated['q'] ?? ''));
        $types = VehicleType::query()
            ->withCount(['vehicles', 'parts', 'services'])
            ->when($q !== '', fn ($query) => $query->where(function ($query) use ($q) {
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
                $query->where('brand', 'like', $like)
                    ->orWhere('model', 'like', $like)
                    ->orWhere('variant', 'like', $like);
            }))
            ->when(!empty($validated['brand']), fn ($query) => $query->where('brand', $validated['brand']))
            ->when(($validated['status'] ?? 'all') === 'active', fn ($query) => $query->where('is_active', true))
            ->when(($validated['status'] ?? 'all') === 'inactive', fn ($query) => $query->where('is_active', false))
            ->orderBy('brand')->orderBy('model')->orderBy('variant')->orderBy('year_from')
            ->paginate($validated['per_page'] ?? 15)
            ->withQueryString();

        return Inertia::render('Dashboard/VehicleTypes/Index', [
            'types' => $types,
            'brands' => VehicleType::query()->distinct()->orderBy('brand')->pluck('brand'),
            'filters' => [
                'q' => $q,
                'brand' => $validated['brand'] ?? '',
                'status' => $validated['status'] ?? 'all',
            ],
        ]);
    }

    public function store(Request $request)
    {
        VehicleType::create($this->validated($request));

        return redirect()->back(fallback: route('vehicle-types.index'))
            ->with('success', 'Tipe motor berhasil ditambahkan.');
    }

    public function update(Request $request, VehicleType $vehicleType)
    {
        $vehicleType->update($this->validated($request, $vehicleType));

        return redirect()->back(fallback: route('vehicle-types.index'))
            ->with('success', 'Tipe motor berhasil diperbarui.');
    }

    public function destroy(VehicleType $vehicleType)
    {
        // Nonaktifkan, jangan hapus: relasi lama tetap utuh.
        $vehicleType->update(['is_active' => false]);

        return redirect()->back(fallback: route('vehicle-types.index'))
            ->with('success', 'Tipe motor dinonaktifkan. Data yang sudah memakainya tidak berubah.');
    }

    private function validated(Request $request, ?VehicleType $existing = null): array
    {
        $data = $request->validate([
            'brand' => 'required|string|max:100',
            'model' => 'required|string|max:100',
            'variant' => 'nullable|string|max:100',
            'year_from' => 'nullable|integer|min:1950|max:2100',
            'year_to' => 'nullable|integer|min:1950|max:2100|gte:year_from',
            'is_active' => 'nullable|boolean',
        ], [
            'brand.required' => 'Merek wajib diisi.',
            'model.required' => 'Model wajib diisi.',
            'year_to.gte' => 'Tahun akhir tidak boleh sebelum tahun awal.',
        ]);

        $data['brand'] = trim($data['brand']);
        $data['model'] = trim($data['model']);
        $data['variant'] = trim((string) ($data['variant'] ?? '')) ?: null;
        $data['is_active'] = $request->boolean('is_active', true);

        $duplicate = VehicleType::query()
            ->whereRaw('LOWER(brand) = ?', [mb_strtolower($data['brand'])])
            ->whereRaw('LOWER(model) = ?', [mb_strtolower($data['model'])])
            ->whereRaw('LOWER(COALESCE(variant, \'\')) = ?', [mb_strtolower((string) $data['variant'])])
            ->where('year_from', $data['year_from'] ?? null)
            ->where('year_to', $data['year_to'] ?? null)
            ->when($existing, fn ($query) => $query->whereKeyNot($existing->id))
            ->exists();
        if ($duplicate) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'model' => 'Tipe motor dengan merek, model, varian, dan rentang tahun yang sama sudah ada.',
            ]);
        }

        return $data;
    }
}
