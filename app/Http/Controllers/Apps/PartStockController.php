<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\Supplier;
use App\Models\PartStockMovement;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use App\Services\PartStockService;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class PartStockController extends Controller
{
    use RespondsWithJsonOrRedirect;
    public function index(Request $request)
    {
        $query = PartStockMovement::with(['part', 'supplier', 'user'])->orderByDesc('created_at');

        if ($request->filled('q')) {
            $q = $request->input('q');
            $query->whereHas('part', function ($q2) use ($q) {
                $q2->where('name', 'like', "%{$q}%")->orWhere('part_number', 'like', "%{$q}%");
            });
        }

        $movements = $query->paginate(15)->withQueryString();

        return Inertia::render('Dashboard/Parts/Stock/Index', [
            'movements' => $movements,
            'suppliers' => Supplier::orderBy('name')->get(),
        ]);
    }

    public function createIn()
    {
        return Inertia::render('Dashboard/Parts/Stock/In', [
            'suppliers' => Supplier::orderBy('name')->get(),
        ]);
    }

    public function storeIn(Request $request)
    {
        $data = $request->validate([
            'part_id' => 'required|exists:parts,id',
            'qty' => 'required|integer|min:1',
            'unit_price' => 'required|numeric|min:0',
            'supplier_id' => 'nullable|exists:suppliers,id',
            'notes' => 'required|string|max:500',
        ], [
            'unit_price.required' => 'Harga masuk wajib diisi agar modal FIFO jujur.',
            'notes.required' => 'Keterangan wajib diisi agar riwayat mutasi bisa menjelaskan stok masuk ini.',
        ]);

        $part = Part::findOrFail($data['part_id']);
        app(PartStockService::class)->recordIn(
            $part,
            (int) $data['qty'],
            (int) round((float) $data['unit_price']),
            $data['notes'],
            Auth::id(),
            $data['supplier_id'] ?? null,
            'in'
        );

        return $this->jsonOrRedirect('parts.stock.index', [], 'Stok berhasil ditambah');
    }

    public function createOut()
    {
        return Inertia::render('Dashboard/Parts/Stock/Out', [
            'suppliers' => Supplier::orderBy('name')->get(),
        ]);
    }

    public function storeOut(Request $request)
    {
        $data = $request->validate([
            'part_id' => 'required|exists:parts,id',
            'qty' => 'required|integer|min:1',
            'notes' => 'required|string|max:500',
        ], [
            'notes.required' => 'Keterangan wajib diisi agar riwayat mutasi bisa menjelaskan stok keluar ini.',
        ]);

        $part = Part::findOrFail($data['part_id']);
        try {
            app(PartStockService::class)->recordOut($part, (int) $data['qty'], $data['notes'], Auth::id(), 'out');
        } catch (ValidationException $e) {
            return $this->jsonOrRedirect(null, [], collect($e->errors())->flatten()->first() ?? 'Stok tidak mencukupi', null, 409, 'error');
        }

        return $this->jsonOrRedirect('parts.stock.index', [], 'Stok berhasil dikurangi');
    }
}
