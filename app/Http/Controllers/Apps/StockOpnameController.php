<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\PartStockMovement;
use App\Models\StockOpnameItem;
use App\Models\StockOpnameSession;
use App\Services\AuditLogger;
use App\Services\PartStockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class StockOpnameController extends Controller
{
    public function index(Request $request)
    {
        $sessions = StockOpnameSession::query()
            ->withCount('items')
            ->with(['creator:id,name', 'approver:id,name'])
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->when($request->filled('q'), fn ($q) => $q->where(fn ($sub) => $sub
                ->where('opname_number', 'like', '%' . $request->q . '%')
                ->orWhere('rack_location', 'like', '%' . $request->q . '%')))
            ->orderByDesc('id')
            ->paginate(25)->withQueryString();
        $racks = Part::query()->whereNotNull('rack_location')->where('rack_location', '!=', '')
            ->distinct()->orderBy('rack_location')->limit(200)->pluck('rack_location');

        return Inertia::render('Dashboard/PartStockOpname/Index', [
            'sessions' => $sessions,
            'racks' => $racks,
            'filters' => $request->only(['q', 'status']),
            'summary' => [
                'counting' => StockOpnameSession::where('status', 'counting')->count(),
                'pending' => StockOpnameSession::where('status', 'pending_approval')->count(),
                'approved' => StockOpnameSession::where('status', 'approved')->count(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'rack_location' => 'required|string|max:50',
            'notes' => 'nullable|string|max:500',
        ], ['rack_location.required' => 'Pilih rak dulu. Opname dikerjakan per rak, hitung bebas tanpa rak ditutup.']);
        $session = StockOpnameSession::create([
            'opname_number' => 'OPN-' . now()->setTimezone('Asia/Jakarta')->format('YmdHis') . '-' . Str::upper(Str::random(4)),
            'rack_location' => $data['rack_location'],
            'status' => 'counting',
            'notes' => $data['notes'] ?? null,
            'created_by' => $request->user()->id,
        ]);
        // Per rak: daftar part rak itu langsung siap dihitung (terbatas).
        Part::query()->where('rack_location', $data['rack_location'])
            ->orderBy('name')->limit(500)->get(['id', 'stock', 'buy_price'])
            ->each(fn ($part) => StockOpnameItem::create([
                'stock_opname_session_id' => $session->id,
                'part_id' => $part->id,
                'system_stock' => (int) $part->stock,
                'unit_cost' => (int) ($part->buy_price ?? 0),
                'cost_known' => (int) ($part->buy_price ?? 0) > 0,
            ]));
        return redirect()->route('part-stock-opname.show', $session)->with('success', 'Sesi opname dibuat. Mulai hitung fisik per part.');
    }

    public function show(Request $request, StockOpnameSession $session)
    {
        $session->load(['creator:id,name', 'approver:id,name']);
        $items = $session->items()
            ->with('part:id,name,part_number,local_code,rack_location,stock,minimal_stock,status')
            ->orderBy('id')->paginate(50)->withQueryString();
        $totals = $session->items()
            ->selectRaw('COUNT(*) as total, SUM(CASE WHEN counted_stock IS NOT NULL THEN 1 ELSE 0 END) as counted, COALESCE(SUM(difference),0) as net_difference, COALESCE(SUM(ABS(difference)),0) as abs_difference, SUM(CASE WHEN difference IS NOT NULL AND difference <> 0 THEN 1 ELSE 0 END) as discrepant')
            ->first();

        return Inertia::render('Dashboard/PartStockOpname/Show', [
            'session' => $session,
            'items' => $items,
            'totals' => [
                'total' => (int) $totals->total,
                'counted' => (int) $totals->counted,
                'net_difference' => (int) $totals->net_difference,
                'abs_difference' => (int) $totals->abs_difference,
                'discrepant' => (int) $totals->discrepant,
            ],
            'reasons' => PartStockMovement::REASONS,
            'canApprove' => $this->managerial($request),
        ]);
    }

    /** Tambah/perbarui hitungan satu part (barcode beruntun memakai ini). */
    public function countItem(Request $request, StockOpnameSession $session)
    {
        $this->assertCounting($session);
        $data = $request->validate([
            'part_id' => 'required|integer|exists:parts,id',
            'counted_stock' => 'required|integer|min:0',
            'reason_code' => ['nullable', Rule::in(array_keys(PartStockMovement::REASONS))],
            'notes' => 'nullable|string|max:500',
        ], ['counted_stock.required' => 'Jumlah hitung fisik wajib diisi.']);
        $part = Part::findOrFail($data['part_id']);
        $item = StockOpnameItem::updateOrCreate(
            ['stock_opname_session_id' => $session->id, 'part_id' => $part->id],
            [
                'system_stock' => (int) $part->stock,
                'counted_stock' => (int) $data['counted_stock'],
                'difference' => (int) $data['counted_stock'] - (int) $part->stock,
                'unit_cost' => (int) ($part->buy_price ?? 0),
                'cost_known' => (int) ($part->buy_price ?? 0) > 0,
                'reason_code' => $data['reason_code'] ?? 'koreksi_hitung',
                'notes' => $data['notes'] ?? null,
            ]
        );
        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => 'Hitungan tersimpan.', 'data' => $item]);
        }
        return back()->with('success', 'Hitungan ' . $part->name . ' tersimpan.');
    }

    public function submit(Request $request, StockOpnameSession $session)
    {
        $this->assertCounting($session);
        if ($session->items()->whereNotNull('counted_stock')->doesntExist()) {
            throw ValidationException::withMessages(['session' => 'Belum ada part yang dihitung.']);
        }
        // Mengajukan selisih wajib beralasan; tanpa selisih tidak perlu.
        if ($session->items()->whereNotNull('difference')->where('difference', '!=', 0)->exists()) {
            AuditLogger::requireReason($request->input('audit_reason'));
        }
        $session->update(['status' => 'pending_approval']);
        return back()->with('success', 'Opname diajukan untuk persetujuan selisih.');
    }

    public function approve(Request $request, StockOpnameSession $session)
    {
        if (! $this->managerial($request)) {
            abort(403, 'Persetujuan selisih opname hanya untuk manajerial.');
        }
        AuditLogger::requireReason($request->input('audit_reason'));
        DB::transaction(function () use ($request, $session) {
            $locked = StockOpnameSession::whereKey($session->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'pending_approval') {
                throw ValidationException::withMessages(['session' => 'Sesi ini tidak sedang menunggu persetujuan.']);
            }
            $items = $locked->items()->whereNotNull('counted_stock')->orderBy('part_id')->lockForUpdate()->get();
            foreach ($items as $item) {
                $part = Part::whereKey($item->part_id)->lockForUpdate()->firstOrFail();
                // Selisih dihitung ulang dari stok sistem saat persetujuan,
                // bukan potret lama, agar transaksi di antaranya tidak tertimpa.
                $difference = (int) $item->counted_stock - (int) $part->stock;
                $item->update(['system_stock' => (int) $part->stock, 'difference' => $difference]);
                if ($difference === 0) continue;
                app(PartStockService::class)->adjustTo(
                    $part,
                    (int) $item->counted_stock,
                    (int) $part->stock,
                    'Opname ' . $locked->opname_number . ($item->notes ? ': ' . $item->notes : ''),
                    $request->user()->id,
                    (int) ($item->unit_cost ?? $part->buy_price ?? 0),
                    [
                        'source' => 'opname',
                        'batch_source' => 'opname',
                        'reason_code' => $item->reason_code ?: 'koreksi_hitung',
                        'stock_opname_session_id' => $locked->id,
                        'idempotency_key' => 'opname-' . $locked->id . '-' . $item->id,
                    ]
                );
            }
            $locked->update([
                'status' => 'approved',
                'approved_by' => $request->user()->id,
                'approved_at' => now(),
            ]);
        });
        return back()->with('success', 'Selisih opname disetujui dan dicatat sebagai mutasi penyesuaian.');
    }

    public function cancel(Request $request, StockOpnameSession $session)
    {
        if (in_array($session->status, ['approved', 'cancelled'], true)) {
            throw ValidationException::withMessages(['session' => 'Sesi final tidak bisa dibatalkan.']);
        }
        $session->update(['status' => 'cancelled']);
        return redirect()->route('part-stock-opname.index')->with('success', 'Sesi opname dibatalkan. Stok tidak berubah.');
    }

    private function assertCounting(StockOpnameSession $session): void
    {
        if ($session->status !== 'counting') {
            throw ValidationException::withMessages(['session' => 'Sesi ini tidak lagi dalam tahap hitung.']);
        }
    }

    private function managerial(Request $request): bool
    {
        return $request->user()->can('parts-stock-opname-approve') || $request->user()->isSuperAdmin();
    }
}
