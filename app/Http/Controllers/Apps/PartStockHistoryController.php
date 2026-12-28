<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\PartStockMovement;
use App\Models\ServiceOrder;
use App\Services\PartStockService;
use App\Support\CsvExport;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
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
        'access_historical' => 'Historis Access',
        'opname' => 'Opname',
        'reversal' => 'Koreksi Pembalik',
        'transaction' => 'Transaksi',
    ];

    /** Nilai source baris buku besar historis Access; alias lama tetap terbaca. */
    private const HISTORICAL_SOURCES = ['access_historical', 'historis', 'access_history'];

    public function index(Request $request)
    {
        $filters = $this->validateFilters($request);
        $managerial = $this->managerial($request);
        $query = $this->filteredQuery($filters);
        // Summary agregat memindai 454 ribu mutasi dan paginate()
        // mengulanginya sebagai COUNT; cache summary 60 detik berkunci
        // filter (tanpa per_page) + peran, total paginator diambil dari
        // summary yang sama. Baris halaman tetap live, ekspor tidak
        // di-cache. Isi cache array polos (regresi PR #129).
        $summaryFilters = array_diff_key($filters, ['per_page' => true]);
        $summary = Cache::remember(
            'part-stock-history:summary:' . ($managerial ? 'manajerial' : 'kasir')
                . ':' . md5(json_encode($summaryFilters)),
            60,
            fn () => $this->summary($this->filteredQuery($filters))
        );
        $perPage = (int) ($filters['per_page'] ?? 25);
        $perPage = in_array($perPage, [10, 25, 50, 100], true) ? $perPage : 25;
        $page = max(1, (int) $request->input('page', 1));
        $movements = new LengthAwarePaginator(
            $query->forPage($page, $perPage)->get(),
            $summary['total'],
            $perPage,
            $page,
            ['path' => $request->url(), 'query' => $request->query()]
        );
        $movements->appends($request->query());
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
                'reverse' => $request->user()->can('parts-stock-adjust'),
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
            CsvExport::bom($out);
            $header = ['Tanggal', 'Kode Part', 'Sparepart', 'Rak', 'Sumber', 'Arah', 'Jumlah', 'Sebelum', 'Sesudah', 'Referensi', 'Supplier', 'Pengguna', 'Alasan', 'Catatan'];
            if ($managerial) {
                $header[] = 'Modal per Satuan';
                $header[] = 'Modal Diketahui';
            }
            CsvExport::row($out, $header);
            foreach ($query->cursor() as $m) {
                $row = $this->present($m, $managerial, null);
                $line = [
                    $m->created_at->format('Y-m-d H:i:s'),
                    $row['part']['code'] ?? '',
                    $row['part']['name'] ?? '',
                    $row['rack_location'] ?? '',
                    $row['source_label'],
                    match ($row['direction']) { 'in' => 'Masuk', 'out' => 'Keluar', default => 'Tidak diketahui' },
                    match ($row['direction']) { 'in' => $m->qty, 'out' => -$m->qty, default => $m->qty },
                    $m->before_stock,
                    $m->after_stock,
                    $row['reference_label'] ?? '',
                    $row['supplier_name'] ?? '',
                    $row['user_name'] ?? '',
                    $row['reason_label'] ?? '',
                    $m->notes ?? '',
                ];
                if ($managerial) {
                    $line[] = $row['cost_known'] ? $row['cost_price'] : '';
                    $line[] = $row['cost_known'] ? 'Ya' : 'Tidak diketahui';
                }
                CsvExport::row($out, $line);
            }
            fclose($out);
        }, 'mutasi-stok-' . now()->format('Y-m-d-His') . '.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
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
            'date_from' => 'nullable|date_format:Y-m-d',
            'date_to' => 'nullable|date_format:Y-m-d|after_or_equal:date_from',
            'per_page' => 'nullable|integer|in:10,25,50,100',
        ], [
            'date_from.date_format' => 'Tanggal awal harus berformat tahun-bulan-tanggal.',
            'date_to.date_format' => 'Tanggal akhir harus berformat tahun-bulan-tanggal.',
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
            $this->applySourceFilter($query, $filters['source']);
        }
        if (! empty($filters['direction'])) {
            $query->whereRaw('(' . $this->directionExpression() . ') = ?', [$filters['direction']]);
        }
        if (! empty($filters['rack'])) {
            $like = $this->likePattern($filters['rack']);
            $query->where(function ($q) use ($like) {
                $q->whereRaw("rack_location LIKE ? ESCAPE '!'", [$like])
                    ->orWhereHas('part', fn ($p) => $p->whereRaw("rack_location LIKE ? ESCAPE '!'", [$like]));
            });
        }
        if (! empty($filters['date_from'])) $query->whereDate('created_at', '>=', $filters['date_from']);
        if (! empty($filters['date_to'])) $query->whereDate('created_at', '<=', $filters['date_to']);
        if (! empty($filters['q'])) {
            $like = $this->likePattern(trim($filters['q']));
            $likeWhere = fn ($query, string $column) => $query->whereRaw("{$column} LIKE ? ESCAPE '!'", [$like]);
            $query->where(function ($q) use ($like, $likeWhere) {
                $likeWhere($q, 'notes');
                $q->orWhere(fn ($sub) => $likeWhere($sub, 'rack_location'))
                    ->orWhereHas('part', function ($p) use ($like, $likeWhere) {
                        $likeWhere($p, 'name');
                        foreach (['part_number', 'local_code', 'barcode', 'rack_location'] as $column) {
                            $p->orWhere(fn ($sub) => $likeWhere($sub, $column));
                        }
                        $p->orWhereHas('aliases', fn ($a) => $a->whereRaw("alias LIKE ? ESCAPE '!'", [$like]));
                    })
                    ->orWhereHas('supplier', fn ($s) => $s->whereRaw("name LIKE ? ESCAPE '!'", [$like]))
                    ->orWhereHas('user', fn ($u) => $u->whereRaw("name LIKE ? ESCAPE '!'", [$like]))
                    ->orWhereHasMorph('reference', [PartPurchase::class], fn ($r) => $r->whereRaw("purchase_number LIKE ? ESCAPE '!'", [$like]))
                    ->orWhereHasMorph('reference', [PartSale::class], fn ($r) => $r->whereRaw("sale_number LIKE ? ESCAPE '!'", [$like]))
                    ->orWhereHasMorph('reference', [ServiceOrder::class], fn ($r) => $r->whereRaw("order_number LIKE ? ESCAPE '!'", [$like]));
            });
        }
        return $query;
    }

    private function summary($query): array
    {
        // MariaDB menolak agregat dengan ORDER BY tanpa GROUP BY.
        // Arah ringkasan memakai ekspresi yang sama dengan baris/filter.
        $direction = $this->directionExpression();
        $row = $query->withoutEagerLoads()->reorder()->selectRaw(
            "COUNT(*) as total,"
            . " COALESCE(SUM(CASE WHEN ({$direction}) = 'in' THEN qty ELSE 0 END),0) as qty_in,"
            . " COALESCE(SUM(CASE WHEN ({$direction}) = 'out' THEN qty ELSE 0 END),0) as qty_out,"
            . " COALESCE(SUM(CASE WHEN ({$direction}) IS NULL THEN qty ELSE 0 END),0) as qty_unknown"
        )->first();
        return [
            'total' => (int) ($row->total ?? 0),
            'qty_in' => (int) ($row->qty_in ?? 0),
            'qty_out' => (int) ($row->qty_out ?? 0),
            'qty_unknown' => (int) ($row->qty_unknown ?? 0),
            'net' => (int) ($row->qty_in ?? 0) - (int) ($row->qty_out ?? 0),
        ];
    }

    private function present(PartStockMovement $m, bool $managerial, ?Request $request): array
    {
        $historical = in_array($m->source, self::HISTORICAL_SOURCES, true);
        $source = $historical ? 'access_historical'
            : ($m->source && isset(self::SOURCES[$m->source]) ? $m->source
                : ($m->source ? 'transaction' : $this->deriveSource($m)));
        $origin = $historical ? $this->historicalOrigin($m) : null;
        [$refLabel, $refUrl] = $this->reference($m);
        $canReverse = $request && $request->user()->can('parts-stock-adjust')
            && ! $m->reversal_of_id && ! $m->reversal
            && in_array($source, ['manual_in', 'manual_out', 'adjustment', 'opname', 'initial', 'import'], true);
        $data = [
            'id' => $m->id,
            'created_at' => $m->created_at?->toIso8601String(),
            'type' => $m->type,
            'source' => $source,
            'source_label' => (self::SOURCES[$source] ?? 'Mutasi Stok')
                . ($origin ? ' · ' . self::SOURCES[$origin] : ''),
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

    /**
     * Asal baris historis (pembelian/penjualan/order service/dll.) dari
     * tipe, detail, atau referensinya, supaya label Historis Access tidak
     * menelan asal-usulnya. Cermin SQL-nya historicalOriginCondition().
     */
    private function historicalOrigin(PartStockMovement $m): ?string
    {
        foreach (self::legacyTypeSources() as $source => $types) {
            if ($source !== 'transaction' && in_array($m->type, $types, true)) return $source;
        }
        if (str_starts_with((string) $m->type, 'purchase_correction')) return 'purchase_correction';
        if ($m->part_purchase_detail_id) return 'purchase';
        if ($m->part_sale_detail_id) return $m->direction() === 'in' ? 'sale_return' : 'sale';
        if ($m->service_order_detail_id) return $m->direction() === 'in' ? 'service_order_return' : 'service_order';

        return match ($m->reference_type) {
            PartPurchase::class => 'purchase',
            PartSale::class => $m->direction() === 'in' ? 'sale_return' : 'sale',
            ServiceOrder::class => $m->direction() === 'in' ? 'service_order_return' : 'service_order',
            default => null,
        };
    }

    /**
     * Sumber data lama (source kosong) diturunkan dengan urutan yang sama
     * dengan filter SQL, agar label tampil selalu bisa difilter. Buku
     * besar tidak ditulis ulang dengan tebakan sumber.
     */
    private function deriveSource(PartStockMovement $m): string
    {
        if ($m->reversal_of_id) return 'reversal';
        if ($m->stock_opname_session_id) return 'opname';
        foreach (self::legacyTypeSources() as $source => $types) {
            if (in_array($m->type, $types, true)) return $source;
        }
        if (str_starts_with((string) $m->type, 'purchase_correction')) return 'purchase_correction';
        if ($m->reason_code === 'stok_awal') return 'initial';

        return match ($m->reference_type) {
            ServiceOrder::class => $m->direction() === 'in' ? 'service_order_return' : 'service_order',
            PartSale::class => $m->direction() === 'in' ? 'sale_return' : 'sale',
            PartPurchase::class => 'manual_in',
            Part::class => $m->direction() === 'in' ? 'manual_in' : 'manual_out',
            default => 'transaction',
        };
    }

    /** @return array<string, string[]> tipe warisan per sumber */
    private static function legacyTypeSources(): array
    {
        return [
            'purchase' => ['purchase', 'purchase_received', 'purchase_order_received'],
            'purchase_return' => ['purchase_return', 'purchase_reversal', 'purchase_order_reversal'],
            'sale' => ['sale', 'sales_order'],
            'sale_return' => ['sale_return', 'sales_order_reversal', 'return'],
            'warranty' => ['warranty'],
            'service_order' => ['service_order'],
            'service_order_return' => ['service_order_return', 'service_order_reversal'],
            'manual_in' => ['manual_in', 'stock_in'],
            'manual_out' => ['manual_out', 'stock_out'],
            'adjustment' => ['adjustment', 'adjustment_in', 'adjustment_out'],
            'initial' => ['initial'],
            'import' => ['import'],
            'transaction' => ['transaction'],
        ];
    }

    private function applySourceFilter($query, string $source): void
    {
        $query->where(function ($q) use ($source) {
            if ($source === 'access_historical') {
                $q->whereIn('source', self::HISTORICAL_SOURCES);
                return;
            }
            if ($source === 'transaction') {
                // Source tak dikenal tampil sebagai Transaksi, kecuali alias historis.
                $q->whereNotIn('source', array_merge(array_keys(self::SOURCES), self::HISTORICAL_SOURCES));
            } else {
                $q->where('source', $source);
                // Filter asal (Pembelian/Penjualan/Order/dll.) ikut menyertakan
                // baris historis yang asal-usulnya sama.
                $q->orWhere(fn ($historical) => $this->historicalOriginCondition($historical, $source));
            }
            $q->orWhere(fn ($legacy) => $this->legacySourceCondition($legacy, $source));
        });
    }

    /** Cermin SQL historicalOrigin() untuk baris source historis. */
    private function historicalOriginCondition($q, string $source): void
    {
        $q->whereIn('source', self::HISTORICAL_SOURCES);
        $typeSources = self::legacyTypeSources();
        if ($source === 'purchase_correction') {
            $q->whereRaw("type LIKE ? ESCAPE '!'", ['purchase!_correction%']);
            return;
        }
        if (! isset($typeSources[$source])) {
            $q->whereRaw('1 = 0');
            return;
        }
        $q->where(function ($either) use ($source, $typeSources) {
            $either->whereIn('type', $typeSources[$source])
                ->orWhere(function ($generic) use ($source) {
                    // Tipe generik (in/out): asal dari detail/referensi, dan
                    // tipe warisan lain tidak boleh ikut lewat jalur ini.
                    $generic->whereNotIn('type', $this->legacyMappedTypes())
                        ->whereRaw("type NOT LIKE ? ESCAPE '!'", ['purchase!_correction%']);
                    $direction = $this->directionExpression();
                    match ($source) {
                        'purchase' => $generic->where(fn ($r) => $r->whereNotNull('part_purchase_detail_id')
                            ->orWhere('reference_type', PartPurchase::class)),
                        'sale' => $generic->where(fn ($r) => $r->whereNotNull('part_sale_detail_id')
                            ->orWhere('reference_type', PartSale::class))
                            ->whereRaw("COALESCE(({$direction}), 'out') = 'out'"),
                        'sale_return' => $generic->where(fn ($r) => $r->whereNotNull('part_sale_detail_id')
                            ->orWhere('reference_type', PartSale::class))
                            ->whereRaw("({$direction}) = 'in'"),
                        'service_order' => $generic->where(fn ($r) => $r->whereNotNull('service_order_detail_id')
                            ->orWhere('reference_type', ServiceOrder::class))
                            ->whereRaw("COALESCE(({$direction}), 'out') = 'out'"),
                        'service_order_return' => $generic->where(fn ($r) => $r->whereNotNull('service_order_detail_id')
                            ->orWhere('reference_type', ServiceOrder::class))
                            ->whereRaw("({$direction}) = 'in'"),
                        default => $generic->whereRaw('1 = 0'),
                    };
                });
        });
    }

    /** Cermin SQL deriveSource() untuk baris source kosong. */
    private function legacySourceCondition($q, string $source): void
    {
        $q->where(fn ($base) => $base->whereNull('source')->orWhere('source', ''));
        if ($source === 'reversal') {
            $q->whereNotNull('reversal_of_id');
            return;
        }
        $q->whereNull('reversal_of_id');
        if ($source === 'opname') {
            $q->whereNotNull('stock_opname_session_id');
            return;
        }
        $q->whereNull('stock_opname_session_id');

        $typeSources = self::legacyTypeSources();
        $typed = function ($typed) use ($source, $typeSources) {
            if ($source === 'purchase_correction') {
                $typed->whereRaw("type LIKE ? ESCAPE '!'", ['purchase!_correction%']);
            } elseif ($source === 'initial') {
                $typed->where('type', 'initial')
                    ->orWhere(fn ($reason) => $reason->where('reason_code', 'stok_awal')
                        ->whereNotIn('type', $this->legacyMappedTypes())
                        ->whereRaw("type NOT LIKE ? ESCAPE '!'", ['purchase!_correction%']));
            } else {
                $typed->whereIn('type', $typeSources[$source]);
            }
        };
        $hasTyped = isset($typeSources[$source]) || $source === 'purchase_correction';
        // Sumber ini juga bisa diturunkan dari referensi bila tipenya
        // generik (in/out); kedua jalur harus masuk filter yang sama.
        $referenceSources = ['sale', 'sale_return', 'service_order', 'service_order_return', 'manual_in', 'manual_out', 'transaction'];
        if (! in_array($source, $referenceSources, true)) {
            $q->where($typed);
            return;
        }

        $reference = function ($ref) use ($source) {
            // Tipe warisan dan stok awal mengambil precedence.
            $ref->whereNotIn('type', $this->legacyMappedTypes())
                ->whereRaw("type NOT LIKE ? ESCAPE '!'", ['purchase!_correction%'])
                ->where(fn ($reason) => $reason->whereNull('reason_code')->orWhere('reason_code', '!=', 'stok_awal'));
            $direction = $this->directionExpression();
            match ($source) {
                'service_order' => $ref->where('reference_type', ServiceOrder::class)
                    ->whereRaw("COALESCE(({$direction}), 'out') = 'out'"),
                'service_order_return' => $ref->where('reference_type', ServiceOrder::class)
                    ->whereRaw("({$direction}) = 'in'"),
                'sale' => $ref->where('reference_type', PartSale::class)
                    ->whereRaw("COALESCE(({$direction}), 'out') = 'out'"),
                'sale_return' => $ref->where('reference_type', PartSale::class)
                    ->whereRaw("({$direction}) = 'in'"),
                'manual_in' => $ref->where(fn ($r) => $r->where('reference_type', PartPurchase::class)
                    ->orWhere(fn ($part) => $part->where('reference_type', Part::class)
                        ->whereRaw("({$direction}) = 'in'"))),
                'manual_out' => $ref->where('reference_type', Part::class)
                    ->whereRaw("COALESCE(({$direction}), 'out') = 'out'"),
                default => $ref->where(fn ($r) => $r->whereNull('reference_type')
                    ->orWhereNotIn('reference_type', [ServiceOrder::class, PartSale::class, PartPurchase::class, Part::class])),
            };
        };
        if ($hasTyped) {
            $q->where(fn ($either) => $either->where($typed)->orWhere($reference));
        } else {
            $q->where($reference);
        }
    }

    private function legacyMappedTypes(): array
    {
        return array_merge(...array_values(self::legacyTypeSources()));
    }

    private function directionExpression(): string
    {
        $in = "'" . implode("','", PartStockMovement::IN_TYPES) . "'";
        $out = "'" . implode("','", PartStockMovement::OUT_TYPES) . "'";

        return "CASE WHEN after_stock > before_stock THEN 'in'"
            . " WHEN after_stock < before_stock THEN 'out'"
            . " WHEN type IN ({$in}) THEN 'in'"
            . " WHEN type IN ({$out}) THEN 'out' ELSE NULL END";
    }

    private function likePattern(string $value): string
    {
        return '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value) . '%';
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

}
