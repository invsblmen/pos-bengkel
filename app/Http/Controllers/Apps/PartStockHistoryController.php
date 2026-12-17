<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\PartStockMovement;
use App\Models\ServiceOrder;
use App\Services\PartStockService;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class PartStockHistoryController extends Controller
{
    public const SOURCES = [
        'purchase' => 'Pembelian Diterima',
        'purchase_return' => 'Retur Pembelian',
        'purchase_correction' => 'Koreksi Pembelian',
        'sale' => 'Penjualan / Reservasi',
        'sale_return' => 'Retur / Pembatalan Penjualan',
        'warranty' => 'Pengganti Garansi',
        'service_order' => 'Dipakai Order Service',
        'service_order_return' => 'Pembatalan Order Service',
        'manual_in' => 'Stok Masuk Manual',
        'manual_out' => 'Stok Keluar Manual',
        'adjustment' => 'Penyesuaian',
        'initial' => 'Stok Awal',
        'import' => 'Impor',
        'opname' => 'Opname',
        'reversal' => 'Koreksi Pembalik',
        'transaction' => 'Transaksi',
    ];

    public function index(Request $request)
    {
        $filters = $this->validateFilters($request);
        $managerial = $this->managerial($request);
        $query = $this->filteredQuery($filters);
        $summary = $this->summary(clone $query);
        $perPage = (int) ($filters['per_page'] ?? 25);
        $perPage = in_array($perPage, [10, 25, 50, 100], true) ? $perPage : 25;
        $movements = $query->paginate($perPage)->withQueryString();
        $movements->getCollection()->transform(fn ($m) => $this->present($m, $managerial, $request));

        return Inertia::render('Dashboard/PartStockHistory/Index', [
            'movements' => $movements,
            'summary' => $summary,
            'sources' => self::SOURCES,
            'reasons' => PartStockMovement::REASONS,
            'selectedPart' => ! empty($filters['part_id'])
                ? Part::query()->find($filters['part_id'], ['id', 'name', 'part_number', 'local_code', 'stock', 'rack_location'])
                : null,
            'filters' => $filters,
            'can' => [
                'stock_in' => $request->user()->can('parts-stock-in'),
                'stock_out' => $request->user()->can('parts-stock-out'),
                'opname' => $request->user()->can('parts-stock-opname'),
                'reverse' => $request->user()->can('parts-stock-adjust') || $managerial,
                'export' => true,
                'view_cost' => $managerial,
            ],
        ]);
    }

    public function export(Request $request)
    {
        $filters = $this->validateFilters($request);
        $managerial = $this->managerial($request);
        $query = $this->filteredQuery($filters);

        return response()->streamDownload(function () use ($query, $managerial) {
            $out = fopen('php://output', 'w');
            $header = ['Tanggal', 'Kode Part', 'Sparepart', 'Rak', 'Sumber', 'Arah', 'Jumlah', 'Sebelum', 'Sesudah', 'Referensi', 'Supplier', 'Pengguna', 'Alasan', 'Catatan'];
            if ($managerial) {
                $header[] = 'Modal per Satuan';
                $header[] = 'Modal Diketahui';
            }
            fputcsv($out, $header);
            foreach ($query->cursor() as $m) {
                $row = $this->present($m, $managerial, null);
                $line = [
                    $m->created_at->format('Y-m-d H:i:s'),
                    $this->csvCell($row['part']['code'] ?? ''),
                    $this->csvCell($row['part']['name'] ?? ''),
                    $this->csvCell($row['rack_location'] ?? ''),
                    $row['source_label'],
                    $row['direction'] === 'in' ? 'Masuk' : 'Keluar',
                    $row['direction'] === 'in' ? $m->qty : -$m->qty,
                    $m->before_stock,
                    $m->after_stock,
                    $this->csvCell($row['reference_label'] ?? ''),
                    $this->csvCell($row['supplier_name'] ?? ''),
                    $this->csvCell($row['user_name'] ?? ''),
                    $this->csvCell($row['reason_label'] ?? ''),
                    $this->csvCell($m->notes ?? ''),
                ];
                if ($managerial) {
                    $line[] = $row['cost_known'] ? $row['cost_price'] : '';
                    $line[] = $row['cost_known'] ? 'Ya' : 'Tidak diketahui';
                }
                fputcsv($out, $line);
            }
            fclose($out);
        }, 'mutasi-stok-' . now()->format('Y-m-d-His') . '.csv', ['Content-Type' => 'text/csv']);
    }

    public function reverse(Request $request, PartStockMovement $movement)
    {
        $data = $request->validate([
            'reason' => 'required|string|max:500',
        ], ['reason.required' => 'Alasan koreksi wajib diisi.']);
        app(PartStockService::class)->reverseMovement($movement, $data['reason'], $request->user()->id);
        return back()->with('success', 'Mutasi pembalik berhasil dicatat. Riwayat asal tetap tersimpan.');
    }

    private function validateFilters(Request $request): array
    {
        return $request->validate([
            'q' => 'nullable|string|max:100',
            'part_id' => 'nullable|integer|exists:parts,id',
            'type' => 'nullable|string|max:40',
            'source' => ['nullable', Rule::in(array_keys(self::SOURCES))],
            'direction' => 'nullable|in:in,out',
            'rack' => 'nullable|string|max:50',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
            'per_page' => 'nullable|integer|in:10,25,50,100',
        ], [
            'date_to.after_or_equal' => 'Tanggal akhir tidak boleh sebelum tanggal awal.',
            'source.in' => 'Sumber mutasi tidak dikenal.',
        ]);
    }

    /** Satu query untuk layar dan ekspor: semua sumber tampil. */
    private function filteredQuery(array $filters)
    {
        $query = PartStockMovement::query()
            ->with([
                'part:id,name,part_number,local_code,rack_location,minimal_stock,status',
                'supplier:id,name',
                'user:id,name',
                'reversal:id,reversal_of_id',
                'reference' => fn (MorphTo $morph) => $morph->morphWith([
                    PartPurchase::class => [],
                    PartSale::class => [],
                    ServiceOrder::class => [],
                ]),
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if (! empty($filters['part_id'])) $query->where('part_id', $filters['part_id']);
        if (! empty($filters['type'])) $query->where('type', $filters['type']);
        if (! empty($filters['source'])) {
            $query->where(function ($q) use ($filters) {
                $q->where('source', $filters['source']);
                // Data lama sebelum kolom source: turunkan dari referensi/tipe.
                if ($filters['source'] === 'service_order') {
                    $q->orWhere(fn ($q2) => $q2->whereNull('source')->where('reference_type', ServiceOrder::class)->where('type', 'out'));
                }
                if ($filters['source'] === 'manual_out') {
                    $q->orWhere(fn ($q2) => $q2->whereNull('source')->where('reference_type', Part::class)->whereIn('type', ['out']));
                }
                if ($filters['source'] === 'adjustment') {
                    $q->orWhere(fn ($q2) => $q2->whereNull('source')->whereIn('type', ['adjustment_in', 'adjustment_out']));
                }
                if ($filters['source'] === 'purchase') {
                    $q->orWhere(fn ($q2) => $q2->whereNull('source')->where('type', 'purchase'));
                }
            });
        }
        if (! empty($filters['direction'])) {
            $query->whereRaw('after_stock ' . ($filters['direction'] === 'in' ? '>' : '<') . ' before_stock');
        }
        if (! empty($filters['rack'])) {
            $query->where(function ($q) use ($filters) {
                $q->where('rack_location', 'like', '%' . $filters['rack'] . '%')
                    ->orWhereHas('part', fn ($p) => $p->where('rack_location', 'like', '%' . $filters['rack'] . '%'));
            });
        }
        if (! empty($filters['date_from'])) $query->whereDate('created_at', '>=', $filters['date_from']);
        if (! empty($filters['date_to'])) $query->whereDate('created_at', '<=', $filters['date_to']);
        if (! empty($filters['q'])) {
            $search = trim($filters['q']);
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $search) . '%';
            $query->where(function ($q) use ($like) {
                $q->where('notes', 'like', $like)
                    ->orWhere('rack_location', 'like', $like)
                    ->orWhereHas('part', fn ($p) => $p->where('name', 'like', $like)
                        ->orWhere('part_number', 'like', $like)
                        ->orWhere('local_code', 'like', $like)
                        ->orWhere('barcode', 'like', $like)
                        ->orWhere('rack_location', 'like', $like)
                        ->orWhereHas('aliases', fn ($a) => $a->where('alias', 'like', $like)))
                    ->orWhereHas('supplier', fn ($s) => $s->where('name', 'like', $like))
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', $like))
                    ->orWhereHasMorph('reference', [PartPurchase::class], fn ($r) => $r->where('purchase_number', 'like', $like))
                    ->orWhereHasMorph('reference', [PartSale::class], fn ($r) => $r->where('sale_number', 'like', $like))
                    ->orWhereHasMorph('reference', [ServiceOrder::class], fn ($r) => $r->where('order_number', 'like', $like));
            });
        }
        return $query;
    }

    private function summary($query): array
    {
        // MariaDB menolak agregat dengan ORDER BY tanpa GROUP BY.
        $row = $query->reorder()->selectRaw(
            "COUNT(*) as total,"
            . " COALESCE(SUM(CASE WHEN after_stock > before_stock THEN qty ELSE 0 END),0) as qty_in,"
            . " COALESCE(SUM(CASE WHEN after_stock < before_stock THEN qty ELSE 0 END),0) as qty_out"
        )->first();
        return [
            'total' => (int) ($row->total ?? 0),
            'qty_in' => (int) ($row->qty_in ?? 0),
            'qty_out' => (int) ($row->qty_out ?? 0),
            'net' => (int) ($row->qty_in ?? 0) - (int) ($row->qty_out ?? 0),
        ];
    }

    private function present(PartStockMovement $m, bool $managerial, ?Request $request): array
    {
        $source = $m->source ?: $this->deriveSource($m);
        [$refLabel, $refUrl] = $this->reference($m);
        $canReverse = $request && ($request->user()->can('parts-stock-adjust') || $managerial)
            && ! $m->reversal_of_id && ! $m->reversal
            && in_array($source, ['manual_in', 'manual_out', 'adjustment', 'opname', 'initial', 'import'], true);
        $data = [
            'id' => $m->id,
            'created_at' => $m->created_at?->toIso8601String(),
            'type' => $m->type,
            'source' => $source,
            'source_label' => self::SOURCES[$source] ?? 'Mutasi Stok',
            'direction' => $m->direction(),
            'qty' => (int) $m->qty,
            'before_stock' => $m->before_stock,
            'after_stock' => $m->after_stock,
            'notes' => $m->notes,
            'reason_code' => $m->reason_code,
            'reason_label' => PartStockMovement::REASONS[$m->reason_code] ?? null,
            'rack_location' => $m->rack_location ?: $m->part?->rack_location,
            'part' => $m->part ? [
                'id' => $m->part->id,
                'name' => $m->part->name,
                'code' => $m->part->part_number ?: $m->part->local_code,
                'rack_location' => $m->part->rack_location,
                'minimal_stock' => (int) ($m->part->minimal_stock ?? 0),
                'status' => $m->part->status,
            ] : null,
            'supplier_name' => $m->supplier?->name,
            'user_name' => $m->user?->name,
            'reference_label' => $refLabel,
            'reference_url' => $refUrl,
            'reversal_of_id' => $m->reversal_of_id,
            'reversed' => (bool) $m->reversal,
            'can_reverse' => $canReverse,
            'cost_known' => (bool) ($m->cost_known ?? true),
        ];
        if ($managerial) {
            $data['cost_price'] = $m->cost_price !== null ? (int) $m->cost_price : null;
        }
        return $data;
    }

    private function deriveSource(PartStockMovement $m): string
    {
        return match (true) {
            $m->type === 'purchase' => 'purchase',
            $m->type === 'purchase_return' => 'purchase_return',
            str_starts_with((string) $m->type, 'purchase_correction') => 'purchase_correction',
            in_array($m->type, ['adjustment_in', 'adjustment_out'], true) => 'adjustment',
            $m->reference_type === ServiceOrder::class => $m->direction() === 'in' ? 'service_order_return' : 'service_order',
            $m->reference_type === PartSale::class => $m->direction() === 'in' ? 'sale_return' : 'sale',
            $m->reference_type === PartPurchase::class => 'manual_in',
            $m->reference_type === Part::class => $m->direction() === 'in' ? 'manual_in' : 'manual_out',
            default => 'transaction',
        };
    }

    private function reference(PartStockMovement $m): array
    {
        $ref = $m->relationLoaded('reference') ? $m->reference
            : ($m->reference_type && $m->reference_id ? $m->reference_type::query()->find($m->reference_id) : null);
        if (! $ref) {
            return [$m->stock_opname_session_id ? 'Opname #' . $m->stock_opname_session_id : null, null];
        }
        return match ($m->reference_type) {
            PartPurchase::class => str_starts_with((string) $ref->purchase_number, 'STK-')
                ? ['Batch stok manual', null]
                : [$ref->purchase_number, route('part-purchases.show', $ref->id)],
            PartSale::class => [$ref->sale_number, route('part-sales.show', $ref->id)],
            ServiceOrder::class => [$ref->order_number, route('service-orders.show', $ref->id)],
            Part::class => [null, null],
            default => [$ref->order_number ?? $ref->po_number ?? $ref->so_number ?? null, null],
        };
    }

    private function managerial(Request $request): bool
    {
        return $request->user() && ($request->user()->can('reports-access') || $request->user()->isSuperAdmin());
    }

    private function csvCell(mixed $value): mixed
    {
        if (! is_string($value)) return $value;
        $trimmed = ltrim($value);
        return $trimmed !== '' && in_array($trimmed[0], ['=', '+', '-', '@'], true) ? "'" . $value : $value;
    }
}
