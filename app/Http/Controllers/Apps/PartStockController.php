<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use App\Models\Part;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartStockMovement;
use App\Models\Supplier;
use App\Services\FIFOCostingService;
use App\Services\PartStockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class PartStockController extends Controller
{
    use RespondsWithJsonOrRedirect;

    public function createIn(Request $request)
    {
        return Inertia::render('Dashboard/Parts/Stock/In', [
            'suppliers' => Supplier::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'reasons' => PartStockMovement::REASONS,
            'canHistory' => $this->canHistory($request),
        ]);
    }

    public function storeIn(Request $request)
    {
        $data = $this->validateManual($request, true);
        $part = Part::findOrFail($data['part_id']);
        if (($part->status ?? 'active') !== 'active') {
            throw ValidationException::withMessages(['part_id' => 'Sparepart nonaktif tidak bisa menerima stok masuk manual. Aktifkan dulu atau pakai opname.']);
        }
        app(PartStockService::class)->recordIn(
            $part, (int) $data['qty'], (int) round((float) $data['unit_price']),
            $data['notes'], Auth::id(), $data['supplier_id'] ?? null, 'in',
            $this->meta($data)
        );
        return $this->redirectAfter($request, 'Stok masuk berhasil dicatat sebagai batch resmi.');
    }

    public function createOut(Request $request)
    {
        return Inertia::render('Dashboard/Parts/Stock/Out', [
            'suppliers' => [],
            'reasons' => PartStockMovement::REASONS,
            'canHistory' => $this->canHistory($request),
        ]);
    }

    public function storeOut(Request $request)
    {
        $data = $this->validateManual($request, false);
        // Stok keluar/penyesuaian manual wajib beralasan tercatat.
        \App\Services\AuditLogger::requireReason($data['notes'], 'notes');
        $part = Part::findOrFail($data['part_id']);
        try {
            app(PartStockService::class)->recordOut($part, (int) $data['qty'], $data['notes'], Auth::id(), 'out', $this->meta($data));
        } catch (ValidationException $e) {
            if ($request->expectsJson()) {
                return $this->jsonOrRedirect(null, [], collect($e->errors())->flatten()->first() ?? 'Stok tidak mencukupi', null, 409, 'error');
            }
            throw $e;
        }
        return $this->redirectAfter($request, 'Stok keluar berhasil dicatat.');
    }

    /** Panel akibat form: fisik, tereservasi, antrean, batch, rak. */
    public function partInfo(Request $request)
    {
        $data = $request->validate(['part_id' => 'required|integer|exists:parts,id']);
        $part = Part::findOrFail($data['part_id']);
        $reserved = (int) PartSaleDetail::query()
            ->where('part_id', $part->id)
            ->whereHas('partSale', fn ($q) => $q->whereIn('status', [
                PartSale::STATUS_CONFIRMED, PartSale::STATUS_WAITING_STOCK,
                PartSale::STATUS_READY_TO_NOTIFY, PartSale::STATUS_WAITING_PICKUP,
            ]))
            ->sum('reserved_quantity');
        $waiting = (int) PartSaleDetail::query()
            ->where('part_id', $part->id)
            ->whereHas('partSale', fn ($q) => $q->where('status', PartSale::STATUS_WAITING_STOCK))
            ->selectRaw('COALESCE(SUM(quantity - COALESCE(reserved_quantity,0)),0) as waiting')
            ->value('waiting');
        $reconcile = FIFOCostingService::reconcilePart($part);

        return response()->json(['success' => true, 'data' => [
            'id' => $part->id,
            'stock' => (int) $part->stock,
            'reserved' => $reserved,
            'waiting' => max(0, $waiting),
            'rack_location' => $part->rack_location,
            'minimal_stock' => (int) ($part->minimal_stock ?? 0),
            'status' => $part->status,
            'batch_remaining' => $reconcile['batch_remaining'],
            'without_batch' => $reconcile['without_batch'],
        ]]);
    }

    private function validateManual(Request $request, bool $isIn): array
    {
        return $request->validate([
            'part_id' => 'required|integer|exists:parts,id',
            'qty' => 'required|integer|min:1',
            'unit_price' => $isIn ? 'required|numeric|min:0' : 'nullable|numeric|min:0',
            'supplier_id' => 'nullable|integer|exists:suppliers,id',
            'reason_code' => ['required', Rule::in(array_keys(PartStockMovement::REASONS))],
            'notes' => 'required|string|max:500',
            'expected_stock' => 'nullable|integer|min:0',
            'idempotency_key' => 'nullable|string|max:80',
        ], [
            'part_id.required' => 'Pilih sparepart dulu.',
            'qty.required' => 'Jumlah wajib diisi.',
            'qty.min' => 'Jumlah minimal 1.',
            'unit_price.required' => 'Harga masuk wajib diisi. Isi 0 bila modal tidak diketahui, nanti ditandai.',
            'reason_code.required' => 'Pilih alasan mutasi.',
            'reason_code.in' => 'Alasan mutasi tidak dikenal.',
            'notes.required' => 'Catatan wajib diisi agar riwayat bisa menjelaskan mutasi ini.',
        ]);
    }

    private function meta(array $data): array
    {
        return [
            'reason_code' => $data['reason_code'],
            'expected_stock' => $data['expected_stock'] ?? null,
            'idempotency_key' => $data['idempotency_key'] ?? null,
        ];
    }

    private function canHistory(Request $request): bool
    {
        return $request->user()->canAny(['part-stock-history-access', 'parts-stock-access']);
    }

    private function redirectAfter(Request $request, string $message)
    {
        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => $message]);
        }
        // Pengguna hanya-masuk/keluar tidak mendarat di riwayat 403.
        return $this->canHistory($request)
            ? redirect()->route('part-stock-history.index')->with('success', $message)
            : back()->with('success', $message);
    }
}
