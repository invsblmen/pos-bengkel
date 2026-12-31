<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Reports\FinancialReportDefinitions;
use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\CashTransactionItem;
use App\Models\ServiceOrderDetail;
use App\Services\CashChangeSuggestionService;
use App\Support\JakartaTime;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class CashManagementController extends Controller
{
    public const MAX_CASH_AMOUNT = 1000000000;
    public const MAX_DENOMINATION_QUANTITY = 100000;

    use FinancialReportDefinitions;
    use RespondsWithJsonOrRedirect;

    /**
     * Manajerial kas adalah pemegang izin menyetujui koreksi, lepas
     * dari reports-access: laporan tidak otomatis memberi koreksi kas,
     * dan koreksi kas tidak membuka laporan. Kasir hanya mencatat
     * kas operasional dan meminta koreksi.
     */
    private function isManagerial($user): bool
    {
        return $user && ($user->can('cash-management-correction-approve') || $user->isSuperAdmin());
    }

    private function ensureManagerial(Request $request): void
    {
        abort_unless(
            $this->isManagerial($request->user()),
            403,
            'Aliran pemilik, koreksi kas, dan Cocokkan Laci hanya untuk manajerial.'
        );
    }

    private function jsonNumberExpression(string $prefix, string $key): string
    {
        return "CAST(json_extract({$prefix}meta, '$.{$key}') AS SIGNED)";
    }

    private function jsonStringExpression(string $prefix, string $key): string
    {
        $extract = "json_extract({$prefix}meta, '$.{$key}')";

        return DB::connection()->getDriverName() === 'sqlite'
            ? $extract
            : "JSON_UNQUOTE({$extract})";
    }

    /** Nominal bertanda satu transaksi kas, portabel MySQL/SQLite. */
    private function signedAmountExpression(string $prefix = ''): string
    {
        $netAdjustment = $this->jsonNumberExpression($prefix, 'net_adjustment');
        $direction = $this->jsonStringExpression($prefix, 'direction');

        return "(CASE WHEN {$prefix}transaction_type = 'income' THEN {$prefix}amount "
            . "WHEN {$prefix}transaction_type IN ('expense', 'change_given') THEN -{$prefix}amount "
            . "WHEN {$prefix}transaction_type = 'adjustment' THEN COALESCE({$netAdjustment}, "
            . "CASE WHEN {$direction} = 'out' THEN -{$prefix}amount ELSE {$prefix}amount END) "
            . "ELSE {$prefix}amount END)";
    }

    /** Kunci baris laci untuk pecahan terlibat, urut id agar konsisten. */
    private function lockDrawerRows(array $denominationIds): array
    {
        foreach (array_unique($denominationIds) as $denominationId) {
            CashDrawerDenomination::firstOrCreate(
                ['denomination_id' => $denominationId],
                ['quantity' => 0]
            );
        }

        return CashDrawerDenomination::query()
            ->orderBy('denomination_id')
            ->lockForUpdate()
            ->get()
            ->keyBy('denomination_id')
            ->all();
    }

    /** Gabung baris pecahan duplikat menjadi [denomination_id => quantity]. */
    private function mergeDenominationRows(array $rows): array
    {
        $merged = [];
        foreach ($rows as $row) {
            $denominationId = (int) $row['denomination_id'];
            $quantity = (int) $row['quantity'];
            if ($quantity > 0) {
                $merged[$denominationId] = ($merged[$denominationId] ?? 0) + $quantity;
            }
        }

        return $merged;
    }

    private function denominationValues(array $denominationIds): array
    {
        return CashDenomination::query()
            ->whereIn('id', $denominationIds)
            ->pluck('value', 'id')
            ->map(fn ($value) => (int) $value)
            ->all();
    }

    private function rowsTotal(array $rows, array $values): int
    {
        $total = 0;
        foreach ($rows as $denominationId => $quantity) {
            $total += (int) ($values[$denominationId] ?? 0) * (int) $quantity;
        }

        return $total;
    }

    private function signedAmount(CashTransaction $transaction): int
    {
        $meta = is_array($transaction->meta) ? $transaction->meta : [];

        return match ($transaction->transaction_type) {
            'income' => (int) $transaction->amount,
            'expense', 'change_given' => -(int) $transaction->amount,
            'adjustment' => isset($meta['net_adjustment'])
                ? (int) $meta['net_adjustment']
                : (($meta['direction'] ?? null) === 'out' ? -(int) $transaction->amount : (int) $transaction->amount),
            default => (int) $transaction->amount,
        };
    }

    private function transactionCategory(CashTransaction $transaction): string
    {
        $meta = is_array($transaction->meta) ? $transaction->meta : [];
        if (!empty($meta['category'])) {
            return (string) $meta['category'];
        }

        return match ($transaction->source) {
            'owner-deposit' => 'owner_deposit',
            'owner-withdrawal' => 'owner_withdrawal',
            'cash-correction' => 'correction',
            default => 'operational',
        };
    }

    public function index(Request $request)
    {
        $denominations = CashDenomination::query()
            ->with('drawerStock')
            ->where('is_active', true)
            ->orderBy('value')
            ->get()
            ->map(function ($denomination) {
                $quantity = (int) ($denomination->drawerStock->quantity ?? 0);
                $value = (int) $denomination->value;

                return [
                    'id' => $denomination->id,
                    'value' => $value,
                    'quantity' => $quantity,
                    'subtotal' => $value * $quantity,
                ];
            })
            ->values();

        $totalCash = (int) $denominations->sum('subtotal');
        $drawerReady = $denominations->isNotEmpty();
        $managerial = $this->isManagerial($request->user());
        $search = trim((string) $request->query('search', ''));
        $search = mb_substr($search, 0, 100);
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(10, (int) $request->query('per_page', 25)));

        $dateFrom = $request->query('date_from') ?: $request->query('start_date');
        $dateTo = $request->query('date_to') ?: $request->query('end_date');
        $type = $request->query('transaction_type') ?: $request->query('type');
        $type = in_array($type, ['income', 'expense', 'change_given', 'adjustment', 'owner_deposit', 'owner_withdrawal', 'correction', 'exchange', 'adjustment'], true) ? $type : null;

        $periodStart = Carbon::now('Asia/Jakarta')->startOfMonth();
        $periodEndExclusive = $periodStart->copy()->addMonth();
        $periodLabel = Carbon::now('Asia/Jakarta')->locale('id')->isoFormat('MMMM YYYY');
        try {
            if ($dateFrom && $dateTo) {
                $periodStart = Carbon::parse($dateFrom, 'Asia/Jakarta')->startOfDay();
                $periodEndExclusive = Carbon::parse($dateTo, 'Asia/Jakarta')->startOfDay()->addDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMM YYYY')
                    . ' – ' . $periodEndExclusive->copy()->subDay()->locale('id')->isoFormat('D MMM YYYY');
            } elseif ($dateFrom) {
                $periodStart = Carbon::parse($dateFrom, 'Asia/Jakarta')->startOfDay();
                $periodEndExclusive = $periodStart->copy()->addDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMMM YYYY');
            } elseif ($dateTo) {
                $periodStart = Carbon::parse($dateTo, 'Asia/Jakarta')->startOfDay();
                $periodEndExclusive = $periodStart->copy()->addDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMMM YYYY');
            }
            if ($periodEndExclusive->lte($periodStart)) {
                throw new \InvalidArgumentException('Periode kas tidak valid.');
            }
        } catch (\Throwable $e) {
            $dateFrom = $dateTo = null;
            $periodStart = Carbon::now('Asia/Jakarta')->startOfMonth();
            $periodEndExclusive = $periodStart->copy()->addMonth();
            $periodLabel = Carbon::now('Asia/Jakarta')->locale('id')->isoFormat('MMMM YYYY');
        }
        $filtered = $dateFrom || $dateTo || $type || $search !== '';

        $eventAt = JakartaTime::cashEventAtExpression('cash_transactions.');
        $newerEventAt = JakartaTime::cashEventAtExpression('newer.');
        $newerSigned = $this->signedAmountExpression('newer.');

        // Saldo sesudah baris dihitung agregat SQL dari seluruh mutasi
        // yang lebih baru, bukan hanya baris yang lolos saringan.
        $recentTransactions = CashTransaction::query()
            ->with(['items.denomination:id,value', 'user:id,name'])
            ->select('cash_transactions.*')
            ->selectRaw(
                "? - COALESCE((SELECT SUM({$newerSigned}) FROM cash_transactions AS newer "
                . "WHERE {$newerEventAt} > {$eventAt} "
                . "OR ({$newerEventAt} = {$eventAt} AND newer.id > cash_transactions.id)), 0) AS balance_after",
                [$totalCash]
            )
            ->when($dateFrom || $dateTo, fn ($query) => $query
                ->whereRaw("{$eventAt} >= ?", [$periodStart])
                ->whereRaw("{$eventAt} < ?", [$periodEndExclusive]))
            ->when($type, function ($query) use ($type) {
                if (in_array($type, ['owner_deposit', 'owner_withdrawal', 'correction', 'exchange', 'adjustment'], true)) {
                    $source = ['owner_deposit' => 'owner-deposit', 'owner_withdrawal' => 'owner-withdrawal', 'correction' => 'cash-correction', 'exchange' => 'cash-denomination-exchange', 'adjustment' => 'manual-stock-adjustment'][$type];
                    $query->where('cash_transactions.source', $source);
                } else {
                    $query->where('cash_transactions.transaction_type', $type);
                }
            })
            ->when($search !== '', function ($query) use ($search) {
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search) . '%';
                $query->where(function ($inner) use ($like, $search) {
                    $inner->where('cash_transactions.description', 'like', $like)
                        ->orWhere('cash_transactions.source', 'like', $like)
                        ->orWhereHas('user', fn ($user) => $user->where('name', 'like', $like));
                    if (ctype_digit(str_replace(['.', ' '], '', $search))) {
                        $inner->orWhere('cash_transactions.id', (int) str_replace(['.', ' '], '', $search))
                            ->orWhere('cash_transactions.amount', (int) str_replace(['.', ' '], '', $search));
                    }
                });
            })
            ->orderByRaw("{$eventAt} DESC")
            ->orderByDesc('cash_transactions.id');
        $historyTotal = (clone $recentTransactions)->count();
        $historyLastPage = max(1, (int) ceil($historyTotal / $perPage));
        $page = min($page, $historyLastPage);
        $recentTransactions = $recentTransactions
            ->forPage($page, $perPage)
            ->get()
            ->map(function ($transaction) use ($managerial) {
                $meta = is_array($transaction->meta) ? $transaction->meta : [];
                $amountSigned = $this->signedAmount($transaction);

                return [
                    'id' => $transaction->id,
                    'transaction_type' => $transaction->transaction_type,
                    'amount' => (int) $transaction->amount,
                    'amount_signed' => $amountSigned,
                    'balance_after' => (int) $transaction->balance_after,
                    'direction' => $meta['direction'] ?? ($amountSigned < 0 ? 'out' : 'in'),
                    'source' => $transaction->source,
                    'description' => $transaction->description,
                    'meta' => $meta,
                    'happened_at' => optional($transaction->happened_at)->format('Y-m-d H:i:s'),
                    'created_by' => $transaction->user?->name,
                    'category' => $this->transactionCategory($transaction),
                    'correction_request' => $meta['correction_request'] ?? null,
                    'correction_request_history' => $meta['correction_request_history'] ?? [],
                    'can_close_correction_request' => $managerial
                        && (($meta['correction_request']['status'] ?? null) === 'pending'),
                    'can_request_correction' => !$managerial
                        && in_array($transaction->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
                        && in_array($transaction->transaction_type, ['income', 'expense'], true)
                        && empty($meta['reversed_by_transaction_id'])
                        && (($meta['correction_request']['status'] ?? null) !== 'pending'),
                    'can_reverse' => $managerial
                        && in_array($transaction->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
                        && in_array($transaction->transaction_type, ['income', 'expense'], true)
                        && empty($meta['reversed_by_transaction_id']),
                    'items' => $transaction->items->map(function ($item) {
                        return [
                            'direction' => $item->direction,
                            'denomination_value' => (int) ($item->denomination?->value ?? 0),
                            'quantity' => (int) $item->quantity,
                            'line_total' => (int) $item->line_total,
                        ];
                    })->values(),
                ];
            })
            ->values();

        // Satu bahasa rekonsiliasi periode. Koreksi mengikuti kategori
        // transaksi asalnya, jadi aliran pemilik tampil neto koreksi dan
        // operasional benar-benar di luar pemilik. Selisih Cocokkan
        // Laci berdiri sendiri; tukar pecahan neto nol tetap operasional.
        $signed = $this->signedAmountExpression('ct.');
        $source = "COALESCE(ct.source, '')";
        $originalSource = "COALESCE(original.source, '')";
        $ownerDeposit = "({$source} = 'owner-deposit' OR ({$source} = 'cash-correction' AND {$originalSource} = 'owner-deposit'))";
        $ownerWithdrawal = "({$source} = 'owner-withdrawal' OR ({$source} = 'cash-correction' AND {$originalSource} = 'owner-withdrawal'))";
        $reconcile = "({$source} = 'manual-stock-adjustment')";
        $operational = "(NOT {$ownerDeposit} AND NOT {$ownerWithdrawal} AND NOT {$reconcile})";
        $periodEventAt = JakartaTime::cashEventAtExpression('ct.');

        $periodRow = DB::table('cash_transactions as ct')
            ->leftJoin('cash_transactions as original', function ($join) {
                $join->whereRaw("COALESCE(ct.source, '') = 'cash-correction'")
                    ->whereRaw('original.id = ' . $this->jsonNumberExpression('ct.', 'reversal_of_transaction_id'));
            })
            ->whereRaw("{$periodEventAt} >= ?", [$periodStart])
            ->whereRaw("{$periodEventAt} < ?", [$periodEndExclusive])
            ->selectRaw("COALESCE(SUM(CASE WHEN {$operational} AND {$signed} > 0 THEN {$signed} ELSE 0 END), 0) AS operational_income")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$operational} AND {$signed} < 0 THEN -({$signed}) ELSE 0 END), 0) AS operational_expense")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$operational} THEN {$signed} ELSE 0 END), 0) AS operational_net")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$ownerDeposit} THEN {$signed} ELSE 0 END), 0) AS owner_deposit_net")
            ->selectRaw("COALESCE(-SUM(CASE WHEN {$ownerWithdrawal} THEN {$signed} ELSE 0 END), 0) AS owner_withdrawal_net")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$ownerDeposit} OR {$ownerWithdrawal} THEN {$signed} ELSE 0 END), 0) AS owner_net")
            ->selectRaw("COALESCE(SUM(CASE WHEN {$reconcile} THEN {$signed} ELSE 0 END), 0) AS reconcile_difference")
            ->first();

        $operationalIncome = (int) ($periodRow->operational_income ?? 0);
        $operationalExpense = (int) ($periodRow->operational_expense ?? 0);
        $operationalNet = (int) ($periodRow->operational_net ?? 0);
        $ownerDepositNet = (int) ($periodRow->owner_deposit_net ?? 0);
        $ownerWithdrawalNet = (int) ($periodRow->owner_withdrawal_net ?? 0);
        $ownerNet = (int) ($periodRow->owner_net ?? 0);
        $reconcileDifference = (int) ($periodRow->reconcile_difference ?? 0);
        $periodNet = $operationalNet + $ownerNet;

        // Saldo akhir periode diturunkan dari laci fisik kini dikurangi
        // mutasi sesudah periode; saldo awal adalah sisanya, sehingga
        // saldo awal + neto + selisih selalu sama dengan saldo akhir.
        $afterPeriod = (int) DB::table('cash_transactions')
            ->whereRaw(JakartaTime::cashEventAtExpression() . ' >= ?', [$periodEndExclusive])
            ->sum(DB::raw($this->signedAmountExpression()));
        $periodClosingBalance = $totalCash - $afterPeriod;
        $periodOpeningBalance = $periodClosingBalance - $periodNet - $reconcileDifference;

        $lastTransactionAt = DB::table('cash_transactions')
            ->selectRaw('MAX(' . JakartaTime::cashEventAtExpression() . ') AS last_at')
            ->value('last_at');

        // Non-tunai memakai definisi laporan penerimaan yang sama,
        // termasuk porsi metode campuran dan reversal bertanda negatif.
        $penerimaan = $this->penerimaanSummary($periodStart, $periodEndExclusive);
        $nonCashIn = (int) ($penerimaan['non_tunai'] ?? 0);
        $nonCashOut = (int) ($penerimaan['non_tunai_keluar'] ?? 0);


        // Antrean pending harus terlihat manajerial tanpa bergantung
        // saringan/pagination riwayat yang sedang dibuka.
        $pendingCorrectionRequests = $managerial
            ? CashTransaction::query()
                ->with('user:id,name')
                ->whereRaw($this->jsonStringExpression('', 'correction_request.status') . " = 'pending'")
                ->orderBy('id')
                ->get()
                ->map(function ($transaction) {
                    $meta = is_array($transaction->meta) ? $transaction->meta : [];
                    return [
                        'id' => $transaction->id,
                        'transaction_type' => $transaction->transaction_type,
                        'amount' => (int) $transaction->amount,
                        'amount_signed' => $this->signedAmount($transaction),
                        'source' => $transaction->source,
                        'description' => $transaction->description,
                        'meta' => $meta,
                        'happened_at' => optional($transaction->happened_at)->format('Y-m-d H:i:s'),
                        'created_by' => $transaction->user?->name,
                        'category' => $this->transactionCategory($transaction),
                        'correction_request' => $meta['correction_request'] ?? null,
                        'can_close_correction_request' => true,
                        'can_reverse' => in_array($transaction->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
                            && in_array($transaction->transaction_type, ['income', 'expense'], true)
                            && empty($meta['reversed_by_transaction_id']),
                        'items' => [],
                    ];
                })->values()
            : collect();

        return Inertia::render('Dashboard/Accounting/CashDrawer', [
            'denominations' => $denominations,
            'abilities' => [
                'can_manage' => $request->user() && ($request->user()->can('cash-management-record') || $request->user()->isSuperAdmin()),
                'can_managerial' => $managerial,
            ],
            'summary' => [
                'drawer_ready' => $drawerReady,
                'drawer_issue' => $drawerReady ? null : 'Pecahan laci belum diatur. Minta manajerial memeriksa master pecahan kas sebelum mencatat uang.',
                'total_cash' => $drawerReady ? $totalCash : null,
                // Kunci month_*/period_income dipertahankan, tetapi kini
                // berarti operasional tunai di luar aliran pemilik.
                'month_income' => $operationalIncome,
                'month_expense' => $operationalExpense,
                'month_net' => $periodNet,
                'period_income' => $operationalIncome,
                'period_expense' => $operationalExpense,
                'period_operational_income' => $operationalIncome,
                'period_operational_expense' => $operationalExpense,
                'period_operational_net' => $operationalNet,
                'period_net' => $periodNet,
                'period_opening_balance' => $periodOpeningBalance,
                'period_closing_balance' => $periodClosingBalance,
                'period_reconcile_difference' => $reconcileDifference,
                'period_label' => $periodLabel,
                'last_transaction_at' => $lastTransactionAt,
                'period_non_cash_in' => $nonCashIn,
                'period_non_cash_out' => $nonCashOut,
                'period_non_cash_net' => $nonCashIn - $nonCashOut,
                'period_owner_deposit' => $ownerDepositNet,
                'period_owner_withdrawal' => $ownerWithdrawalNet,
                'period_owner_net' => $ownerNet,
            ],
            'filters' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'start_date' => $dateFrom,
                'end_date' => $dateTo,
                'transaction_type' => $type ?: 'all',
                'type' => $type ?: 'all',
                'search' => $search,
                'page' => $page,
                'per_page' => $perPage,
            ],
            'historyMeta' => [
                'total' => $historyTotal,
                'per_page' => $perPage,
                'current_page' => $page,
                'last_page' => $historyLastPage,
                'from' => $historyTotal === 0 ? 0 : (($page - 1) * $perPage) + 1,
                'to' => min($historyTotal, $page * $perPage),
                'search' => $search,
            ],
            'limits' => [
                'max_amount' => self::MAX_CASH_AMOUNT,
                'max_quantity' => self::MAX_DENOMINATION_QUANTITY,
            ],
            'recentTransactions' => $recentTransactions,
            'externalWorkUnpaid' => $this->externalWorkUnpaidDetails(),
            'pendingCorrectionRequests' => $pendingCorrectionRequests,
        ]);
    }

    /**
     * Pekerjaan jasa luar berbiaya tercatat yang belum punya expense
     * kas terhubung, untuk pilihan kasir saat mencatat pembayaran
     * tukang. Terbatas hasil terbaru agar halaman kas tetap ringan.
     */
    private function externalWorkUnpaidDetails()
    {
        if (! \Illuminate\Support\Facades\Schema::hasColumn('service_order_details', 'external_cost')) {
            return collect();
        }

        $paidDetailIds = CashTransaction::query()
            ->where('transaction_type', 'expense')
            ->whereRaw($this->jsonStringExpression('', 'category') . " = 'jasa_luar'")
            ->get(['meta'])
            ->map(fn ($transaction) => (int) (($transaction->meta ?? [])['service_order_detail_id'] ?? 0))
            ->filter()
            ->all();

        return ServiceOrderDetail::query()
            ->with(['service:id,title,code,is_external_work', 'serviceOrder:id,order_number,mechanic_id', 'serviceOrder.mechanic:id,name'])
            ->whereNotNull('external_cost')
            ->whereHas('service', fn ($query) => $query->where('is_external_work', true))
            ->when($paidDetailIds, fn ($query) => $query->whereNotIn('id', $paidDetailIds))
            ->latest('id')
            ->limit(50)
            ->get()
            ->map(fn (ServiceOrderDetail $detail) => [
                'id' => $detail->id,
                'order_number' => $detail->serviceOrder?->order_number,
                'service_title' => $detail->service?->title,
                'external_cost' => (int) $detail->external_cost,
                'external_worker_name' => $detail->external_worker_name,
                'mechanic_id' => $detail->serviceOrder?->mechanic_id,
                'mechanic_name' => $detail->serviceOrder?->mechanic?->name,
            ])
            ->values();
    }

    public function updateStock(Request $request)
    {
        $this->ensureManagerial($request);

        $validated = $request->validate([
            'denominations' => 'required|array|min:1',
            'denominations.*.denomination_id' => 'required|exists:cash_denominations,id',
            'denominations.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
            'denominations.*.expected_quantity' => 'nullable|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
            'expected_quantities' => 'nullable|array',
            'expected_quantities.*' => 'integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
            'description' => 'nullable|string|max:500',
        ]);

        DB::transaction(function () use ($validated, $request) {
            $ids = array_map(fn ($row) => (int) $row['denomination_id'], $validated['denominations']);
            if (count($ids) !== count(array_unique($ids))) {
                throw ValidationException::withMessages([
                    'denominations' => ['Pecahan yang sama tidak boleh diisi dua kali pada Cocokkan Laci.'],
                ]);
            }
            $drawer = $this->lockDrawerRows($ids);
            $values = $this->denominationValues($ids);

            // Opname wajib menyebut stok yang terakhir dilihat; bila
            // laci berubah sejak halaman dimuat, hitungan basi ditolak
            // agar tidak menimpa mutasi kasir lain.
            foreach ($validated['denominations'] as $row) {
                $denominationId = (int) $row['denomination_id'];
                $expected = $row['expected_quantity']
                    ?? ($validated['expected_quantities'][$denominationId] ?? null);
                if ($expected === null) {
                    throw ValidationException::withMessages([
                        'denominations' => ['Stok terakhir (expected_quantity) wajib dikirim untuk Cocokkan Laci. Muat ulang halaman kas lalu coba lagi.'],
                    ]);
                }
                $current = (int) ($drawer[$denominationId]->quantity ?? 0);
                if ((int) $expected !== $current) {
                    throw ValidationException::withMessages([
                        'denominations' => ['Stok pecahan Rp ' . number_format($values[$denominationId] ?? 0, 0, ',', '.') . ' sudah berubah sejak halaman dimuat (sekarang ' . $current . '). Hitungan basi ditolak; muat ulang halaman kas.'],
                    ]);
                }
            }

            $plannedNet = 0;
            foreach ($validated['denominations'] as $row) {
                $denominationId = (int) $row['denomination_id'];
                $plannedNet += ((int) $row['quantity'] - (int) ($drawer[$denominationId]->quantity ?? 0))
                    * (int) ($values[$denominationId] ?? 0);
            }
            if ($plannedNet !== 0 && trim((string) ($validated['description'] ?? '')) === '') {
                throw ValidationException::withMessages([
                    'description' => ['Alasan selisih wajib diisi bila hasil Cocokkan Laci berbeda dari catatan.'],
                ]);
            }

            $transaction = CashTransaction::create([
                'transaction_type' => 'adjustment',
                'amount' => 0,
                'source' => 'manual-stock-adjustment',
                'description' => trim((string) ($validated['description'] ?? '')) ?: 'Cocokkan Laci tanpa selisih',
                'happened_at' => Carbon::now('Asia/Jakarta'),
                'created_by' => $request->user()->id,
            ]);

            $totalIn = 0;
            $totalOut = 0;

            foreach ($validated['denominations'] as $row) {
                $denominationId = (int) $row['denomination_id'];
                $newQuantity = (int) $row['quantity'];
                $oldQuantity = (int) ($drawer[$denominationId]->quantity ?? 0);
                if ($oldQuantity === $newQuantity) {
                    continue;
                }

                $delta = $newQuantity - $oldQuantity;
                $direction = $delta > 0 ? 'in' : 'out';
                $quantity = abs($delta);
                $value = (int) ($values[$denominationId] ?? 0);

                CashTransactionItem::create([
                    'cash_transaction_id' => $transaction->id,
                    'denomination_id' => $denominationId,
                    'direction' => $direction,
                    'quantity' => $quantity,
                    'line_total' => $value * $quantity,
                ]);

                if ($direction === 'in') {
                    $totalIn += $value * $quantity;
                } else {
                    $totalOut += $value * $quantity;
                }

                $drawer[$denominationId]->update(['quantity' => $newQuantity]);
            }

            $net = $totalIn - $totalOut;
            // amount tetap absolut seperti data lama (kolom unsigned);
            // arah koreksi disimpan di meta.direction dan
            // meta.net_adjustment bertanda agar terbaca tanpa mengubah
            // makna amount lama.
            $transaction->update([
                'amount' => abs($net),
                'meta' => [
                    'total_in' => $totalIn,
                    'total_out' => $totalOut,
                    'net_adjustment' => $net,
                    'direction' => $net > 0 ? 'in' : ($net < 0 ? 'out' : 'none'),
                ],
            ]);
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function storeTransaction(Request $request)
    {
        if (in_array($request->input('category'), ['owner_deposit', 'owner_withdrawal'], true)) {
            $this->ensureManagerial($request);
        }

        $validated = $request->validate([
            'transaction_type' => 'required|in:income,expense',
            'category' => 'nullable|in:operational,owner_deposit,owner_withdrawal,jasa_luar',
            'service_order_detail_id' => 'nullable|integer|exists:service_order_details,id',
            'external_worker_name' => 'nullable|string|max:100',
            'reimbursement_mechanic_id' => 'nullable|integer|exists:mechanics,id',
            'description' => 'nullable|string|max:500',
            'amount' => 'nullable|integer|min:0|max:' . self::MAX_CASH_AMOUNT,
            'target_amount' => 'nullable|integer|min:0|max:' . self::MAX_CASH_AMOUNT,
            'happened_at' => 'nullable|date',
            'denominations' => 'required|array|min:1',
            'denominations.*.denomination_id' => 'required|exists:cash_denominations,id',
            'denominations.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
        ]);

        $category = $validated['category'] ?? 'operational';
        $externalDetail = null;
        if ($category === 'jasa_luar') {
            // Pembayaran tukang luar selalu terhubung satu detail jasa
            // luar, dan satu pekerjaan hanya satu expense terhubung
            // agar biaya detail dan kas keluar bisa dicocokkan.
            if ($validated['transaction_type'] !== 'expense' || empty($validated['service_order_detail_id'])) {
                throw ValidationException::withMessages([
                    'service_order_detail_id' => ['Pilih pekerjaan jasa luar yang dibayar tukangnya.'],
                ]);
            }
            $externalDetail = ServiceOrderDetail::with('service')->findOrFail($validated['service_order_detail_id']);
            if (! $externalDetail->service?->is_external_work) {
                throw ValidationException::withMessages([
                    'service_order_detail_id' => ['Detail yang dipilih bukan jasa luar (OPL).'],
                ]);
            }
            $alreadyPaid = CashTransaction::query()
                ->where('transaction_type', 'expense')
                ->whereRaw($this->jsonStringExpression('', 'category') . " = 'jasa_luar'")
                ->whereRaw($this->jsonNumberExpression('', 'service_order_detail_id') . ' = ?', [$externalDetail->id])
                ->exists();
            if ($alreadyPaid) {
                throw ValidationException::withMessages([
                    'service_order_detail_id' => ['Biaya tukang pekerjaan ini sudah tercatat di kas. Gunakan Minta koreksi bila nominalnya salah.'],
                ]);
            }
        }
        if ($category === 'owner_deposit' && $validated['transaction_type'] !== 'income') {
            throw ValidationException::withMessages(['category' => ['Setoran pemilik harus dicatat sebagai uang masuk.']]);
        }
        if ($category === 'owner_withdrawal' && $validated['transaction_type'] !== 'expense') {
            throw ValidationException::withMessages(['category' => ['Pengambilan pemilik harus dicatat sebagai uang keluar.']]);
        }
        if (($validated['transaction_type'] === 'expense' || $category !== 'operational')
            && trim((string) ($validated['description'] ?? '')) === '') {
            throw ValidationException::withMessages([
                'description' => [$category === 'owner_deposit'
                    ? 'Keterangan setoran pemilik wajib diisi.'
                    : 'Keterangan pengeluaran kas wajib diisi.'],
            ]);
        }

        DB::transaction(function () use ($validated, $request, $category) {
            $rows = $this->mergeDenominationRows($validated['denominations']);
            $values = $this->denominationValues(array_keys($rows));
            $total = $this->rowsTotal($rows, $values);

            if ($total <= 0) {
                throw ValidationException::withMessages([
                    'denominations' => ['Transaksi kas Rp 0 tidak dicatat. Isi minimal satu pecahan.'],
                ]);
            }
            if ($total > self::MAX_CASH_AMOUNT) {
                throw ValidationException::withMessages([
                    'amount' => ['Nominal kas melebihi batas Rp ' . number_format(self::MAX_CASH_AMOUNT, 0, ',', '.') . '. Periksa lagi nominal dan pecahannya.'],
                ]);
            }
            $target = $validated['target_amount'] ?? $validated['amount'] ?? null;
            if ($target !== null && (int) $target !== $total) {
                throw ValidationException::withMessages([
                    'amount' => ['Hasil pecahan Rp ' . number_format($total, 0, ',', '.') . ' belum sama dengan nominal target Rp ' . number_format((int) $target, 0, ',', '.') . '.'],
                ]);
            }

            $direction = $validated['transaction_type'] === 'income' ? 'in' : 'out';
            $drawer = $this->lockDrawerRows(array_keys($rows));
            if ($direction === 'out') {
                foreach ($rows as $denominationId => $quantity) {
                    if ($quantity > (int) ($drawer[$denominationId]->quantity ?? 0)) {
                        throw ValidationException::withMessages([
                            'denominations' => ['Stok pecahan Rp ' . number_format($values[$denominationId] ?? 0, 0, ',', '.') . ' tidak mencukupi.'],
                        ]);
                    }
                }
            }

            $transaction = CashTransaction::create([
                'transaction_type' => $validated['transaction_type'],
                'amount' => $total,
                'source' => match ($category) {
                    'owner_deposit' => 'owner-deposit',
                    'owner_withdrawal' => 'owner-withdrawal',
                    default => 'manual-entry',
                },
                'description' => $validated['description'] ?? null,
                'meta' => array_filter([
                    'category' => $category,
                    'service_order_detail_id' => $category === 'jasa_luar'
                        ? (int) $validated['service_order_detail_id'] : null,
                    'external_worker_name' => $category === 'jasa_luar'
                        ? (trim((string) ($validated['external_worker_name'] ?? '')) ?: null) : null,
                    // Mekanik membayar tukang dulu, kas mengganti ke
                    // mekanik; tanpa ini berarti dibayar dari laci.
                    'reimbursement_mechanic_id' => $category === 'jasa_luar'
                        ? ($validated['reimbursement_mechanic_id'] ?? null) : null,
                ], fn ($value) => $value !== null),
                'happened_at' => isset($validated['happened_at']) ? Carbon::parse($validated['happened_at'], 'Asia/Jakarta') : Carbon::now('Asia/Jakarta'),
                'created_by' => $request->user()->id,
            ]);

            foreach ($rows as $denominationId => $quantity) {
                CashTransactionItem::create([
                    'cash_transaction_id' => $transaction->id,
                    'denomination_id' => $denominationId,
                    'direction' => $direction,
                    'quantity' => $quantity,
                    'line_total' => $values[$denominationId] * $quantity,
                ]);

                $newQty = (int) $drawer[$denominationId]->quantity
                    + ($direction === 'in' ? $quantity : -$quantity);
                if ($newQty < 0) {
                    throw ValidationException::withMessages([
                        'denominations' => ['Stok kas tidak mencukupi untuk transaksi ini.'],
                    ]);
                }
                $drawer[$denominationId]->update(['quantity' => $newQty]);
            }
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function requestCorrection(Request $request, CashTransaction $transaction)
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ]);

        DB::transaction(function () use ($validated, $request, $transaction) {
            $original = CashTransaction::query()->lockForUpdate()->findOrFail($transaction->id);
            $meta = is_array($original->meta) ? $original->meta : [];
            if (!in_array($original->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
                || !in_array($original->transaction_type, ['income', 'expense'], true)
                || !empty($meta['reversed_by_transaction_id'])) {
                throw ValidationException::withMessages([
                    'reason' => ['Transaksi ini tidak bisa dimintakan koreksi dari Akuntansi Kas.'],
                ]);
            }
            if (($meta['correction_request']['status'] ?? null) === 'pending') {
                return;
            }
            if (!empty($meta['correction_request']['status'])) {
                $history = is_array($meta['correction_request_history'] ?? null)
                    ? $meta['correction_request_history'] : [];
                $history[] = $meta['correction_request'];
                $meta['correction_request_history'] = $history;
            }
            $meta['correction_request'] = [
                'status' => 'pending',
                'reason' => trim($validated['reason']),
                'requested_by_user_id' => $request->user()->id,
                'requested_by_name' => $request->user()->name,
                'requested_at' => Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s'),
            ];
            $original->update(['meta' => $meta]);
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function rejectCorrectionRequest(Request $request, CashTransaction $transaction)
    {
        $this->ensureManagerial($request);

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ], [
            'reason.required' => 'Alasan penolakan permintaan koreksi wajib diisi.',
            'reason.min' => 'Alasan penolakan permintaan koreksi minimal 3 karakter.',
            'reason.max' => 'Alasan penolakan permintaan koreksi maksimal 500 karakter.',
        ]);

        DB::transaction(function () use ($validated, $request, $transaction) {
            $original = CashTransaction::query()->lockForUpdate()->findOrFail($transaction->id);
            $meta = is_array($original->meta) ? $original->meta : [];
            if (($meta['correction_request']['status'] ?? null) !== 'pending') {
                throw ValidationException::withMessages([
                    'reason' => ['Permintaan koreksi ini sudah ditutup dan tidak bisa ditolak lagi.'],
                ]);
            }

            $meta['correction_request']['status'] = 'rejected';
            $meta['correction_request']['closed_at'] = Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s');
            $meta['correction_request']['closed_by_user_id'] = $request->user()->id;
            $meta['correction_request']['closed_by_name'] = $request->user()->name;
            $meta['correction_request']['closure_reason'] = trim($validated['reason']);
            $original->update(['meta' => $meta]);
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function reverseTransaction(Request $request, CashTransaction $transaction)
    {
        $this->ensureManagerial($request);

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ]);

        DB::transaction(function () use ($validated, $request, $transaction) {
            $original = CashTransaction::query()->lockForUpdate()->findOrFail($transaction->id);
            $meta = is_array($original->meta) ? $original->meta : [];
            if (!in_array($original->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
                || !in_array($original->transaction_type, ['income', 'expense'], true)) {
                throw ValidationException::withMessages([
                    'reason' => ['Transaksi ini tidak bisa dikoreksi dari Akuntansi Kas karena terikat pembayaran atau penyesuaian lain.'],
                ]);
            }
            if (!empty($meta['reversed_by_transaction_id'])) {
                throw ValidationException::withMessages([
                    'reason' => ['Transaksi ini sudah pernah dikoreksi dan tidak bisa dikoreksi dua kali.'],
                ]);
            }

            $items = $original->items()->get();
            if ($items->isEmpty()) {
                throw ValidationException::withMessages([
                    'reason' => ['Rincian pecahan transaksi asal tidak ditemukan, koreksi tidak bisa dibuat aman.'],
                ]);
            }
            // Rincian pembalik harus persis mencerminkan transaksi
            // asal: arah sama, total pecahan sama dengan nominal.
            // Data rusak ditolak, bukan ditebak menjadi koreksi baru.
            $expectedDirection = $original->transaction_type === 'income' ? 'in' : 'out';
            $values = $this->denominationValues($items->pluck('denomination_id')->unique()->all());
            $itemsTotal = 0;
            foreach ($items as $item) {
                $value = (int) ($values[$item->denomination_id] ?? 0);
                if ($item->direction !== $expectedDirection
                    || (int) $item->quantity <= 0
                    || $value <= 0
                    || (int) $item->line_total !== $value * (int) $item->quantity) {
                    throw ValidationException::withMessages([
                        'reason' => ['Rincian pecahan transaksi asal tidak konsisten dengan arah atau nominalnya, koreksi tidak bisa dibuat aman.'],
                    ]);
                }
                $itemsTotal += (int) $item->line_total;
            }
            if ((int) $original->amount <= 0 || $itemsTotal !== (int) $original->amount) {
                throw ValidationException::withMessages([
                    'reason' => ['Total rincian pecahan transaksi asal tidak sama dengan nominalnya, koreksi tidak bisa dibuat aman.'],
                ]);
            }

            $rows = $this->mergeDenominationRows($items->map(fn ($item) => [
                'denomination_id' => $item->denomination_id,
                'quantity' => $item->quantity,
            ])->all());
            if ($this->rowsTotal($rows, $values) !== (int) $original->amount) {
                throw ValidationException::withMessages([
                    'reason' => ['Total rincian pecahan transaksi asal tidak sama dengan nominalnya, koreksi tidak bisa dibuat aman.'],
                ]);
            }
            $drawer = $this->lockDrawerRows(array_keys($rows));
            $reverseDirection = $original->transaction_type === 'income' ? 'out' : 'in';
            if ($reverseDirection === 'out') {
                foreach ($rows as $denominationId => $quantity) {
                    if ($quantity > (int) ($drawer[$denominationId]->quantity ?? 0)) {
                        throw ValidationException::withMessages([
                            'reason' => ['Pecahan asal sudah tidak cukup di laci untuk membatalkan transaksi ini. Cocokkan Laci dulu.'],
                        ]);
                    }
                }
            }

            $correction = CashTransaction::create([
                'transaction_type' => $original->transaction_type === 'income' ? 'expense' : 'income',
                'amount' => (int) $original->amount,
                'source' => 'cash-correction',
                'description' => 'Koreksi transaksi #' . $original->id . ': ' . trim($validated['reason']),
                'meta' => [
                    'category' => 'correction',
                    'reversal_of_transaction_id' => $original->id,
                    'reversal_reason' => trim($validated['reason']),
                    'original_category' => $this->transactionCategory($original),
                    'original_created_by' => $original->created_by,
                ],
                'happened_at' => Carbon::now('Asia/Jakarta'),
                'created_by' => $request->user()->id,
            ]);

            foreach ($rows as $denominationId => $quantity) {
                CashTransactionItem::create([
                    'cash_transaction_id' => $correction->id,
                    'denomination_id' => $denominationId,
                    'direction' => $reverseDirection,
                    'quantity' => $quantity,
                    'line_total' => $values[$denominationId] * $quantity,
                ]);
                $drawer[$denominationId]->update([
                    'quantity' => (int) $drawer[$denominationId]->quantity
                        + ($reverseDirection === 'in' ? $quantity : -$quantity),
                ]);
            }

            if (($meta['correction_request']['status'] ?? null) === 'pending') {
                $meta['correction_request']['status'] = 'fulfilled';
                $meta['correction_request']['fulfilled_at'] = Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s');
                $meta['correction_request']['fulfilled_by_user_id'] = $request->user()->id;
                $meta['correction_request']['fulfilled_by_name'] = $request->user()->name;
            }
            $meta['reversed_by_transaction_id'] = $correction->id;
            $meta['reversed_at'] = Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s');
            $meta['reversed_by_user_id'] = $request->user()->id;
            $meta['reversed_by_name'] = $request->user()->name;
            $meta['reversal_reason'] = trim($validated['reason']);
            $original->update(['meta' => $meta]);
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function exchangeDenominations(Request $request)
    {
        $validated = $request->validate([
            'description' => 'nullable|string|max:500',
            'cash_out' => 'required|array|min:1',
            'cash_out.*.denomination_id' => 'required|exists:cash_denominations,id',
            'cash_out.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
            'cash_in' => 'required|array|min:1',
            'cash_in.*.denomination_id' => 'required|exists:cash_denominations,id',
            'cash_in.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
        ]);

        DB::transaction(function () use ($validated, $request) {
            // Baris duplikat digabung dulu agar cek stok dan mutasi
            // memakai jumlah sebenarnya, bukan per baris.
            $cashOutRows = $this->mergeDenominationRows($validated['cash_out']);
            $cashInRows = $this->mergeDenominationRows($validated['cash_in']);
            $values = $this->denominationValues(array_merge(array_keys($cashOutRows), array_keys($cashInRows)));
            $totalOut = $this->rowsTotal($cashOutRows, $values);
            $totalIn = $this->rowsTotal($cashInRows, $values);

            if ($totalOut <= 0 || $totalIn <= 0) {
                throw ValidationException::withMessages([
                    'cash_out' => ['Isi minimal satu pecahan keluar dan satu pecahan masuk.'],
                ]);
            }
            if ($totalOut > self::MAX_CASH_AMOUNT || $totalIn > self::MAX_CASH_AMOUNT) {
                throw ValidationException::withMessages([
                    'cash_out' => ['Nominal tukar pecahan melebihi batas Rp ' . number_format(self::MAX_CASH_AMOUNT, 0, ',', '.') . '.'],
                ]);
            }
            if ($totalOut !== $totalIn) {
                throw ValidationException::withMessages([
                    'cash_in' => ['Total pecahan keluar dan masuk harus sama agar saldo kas tetap seimbang.'],
                ]);
            }

            $drawer = $this->lockDrawerRows(array_merge(array_keys($cashOutRows), array_keys($cashInRows)));
            foreach ($cashOutRows as $denominationId => $quantity) {
                if ((int) ($drawer[$denominationId]->quantity ?? 0) < $quantity) {
                    throw ValidationException::withMessages([
                        'cash_out' => ['Stok pecahan Rp ' . number_format($values[$denominationId] ?? 0, 0, ',', '.') . ' tidak mencukupi untuk ditukar.'],
                    ]);
                }
            }

            $transaction = CashTransaction::create([
                'transaction_type' => 'adjustment',
                'amount' => 0,
                'source' => 'cash-denomination-exchange',
                'description' => $validated['description'] ?? 'Tukar pecahan kas',
                'meta' => [
                    'total_in' => $totalIn,
                    'total_out' => $totalOut,
                    'net_adjustment' => 0,
                    'direction' => 'none',
                    'exchange' => true,
                ],
                'happened_at' => Carbon::now('Asia/Jakarta'),
                'created_by' => $request->user()->id,
            ]);

            foreach ($cashOutRows as $denominationId => $quantity) {
                CashTransactionItem::create([
                    'cash_transaction_id' => $transaction->id,
                    'denomination_id' => $denominationId,
                    'direction' => 'out',
                    'quantity' => $quantity,
                    'line_total' => $values[$denominationId] * $quantity,
                ]);
                $drawer[$denominationId]->update([
                    'quantity' => (int) $drawer[$denominationId]->quantity - $quantity,
                ]);
            }

            foreach ($cashInRows as $denominationId => $quantity) {
                CashTransactionItem::create([
                    'cash_transaction_id' => $transaction->id,
                    'denomination_id' => $denominationId,
                    'direction' => 'in',
                    'quantity' => $quantity,
                    'line_total' => $values[$denominationId] * $quantity,
                ]);
                $drawer[$denominationId]->refresh();
                $drawer[$denominationId]->update([
                    'quantity' => (int) $drawer[$denominationId]->quantity + $quantity,
                ]);
            }
        });

        return $this->jsonOrRedirect(null, [], null); // Toast tunggal dari halaman kas.
    }

    public function suggestChange(Request $request, CashChangeSuggestionService $service)
    {
        $validated = $request->validate([
            'total_due' => 'required|integer|min:0|max:' . self::MAX_CASH_AMOUNT,
            'received' => 'required|array|min:1',
            'received.*.denomination_id' => 'required|exists:cash_denominations,id',
            'received.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
        ]);

        $receivedBreakdown = collect($validated['received'])
            ->map(function ($row) {
                $value = (int) CashDenomination::whereKey((int) $row['denomination_id'])->value('value');
                $quantity = (int) $row['quantity'];

                return [
                    'denomination_id' => (int) $row['denomination_id'],
                    'value' => $value,
                    'quantity' => $quantity,
                    'line_total' => $value * $quantity,
                ];
            })
            ->filter(fn ($row) => $row['quantity'] > 0)
            ->values();

        $receivedTotal = (int) $receivedBreakdown->sum('line_total');
        $totalDue = (int) $validated['total_due'];

        if ($receivedTotal < $totalDue) {
            return response()->json([
                'success' => false,
                'message' => 'Nominal uang diterima lebih kecil dari total tagihan.',
                'total_due' => $totalDue,
                'received_total' => $receivedTotal,
            ], 422);
        }

        $changeAmount = $receivedTotal - $totalDue;

        $availableByValue = CashDrawerDenomination::query()
            ->join('cash_denominations', 'cash_drawer_denominations.denomination_id', '=', 'cash_denominations.id')
            ->selectRaw('cash_denominations.value as value, cash_drawer_denominations.quantity as quantity')
            ->get()
            ->mapWithKeys(function ($row) {
                return [(int) $row->value => (int) $row->quantity];
            })
            ->toArray();

        // Customer cash is added first, then change can be taken from updated drawer.
        foreach ($receivedBreakdown as $item) {
            $availableByValue[$item['value']] = (int) ($availableByValue[$item['value']] ?? 0) + (int) $item['quantity'];
        }

        $suggestion = $service->suggest($changeAmount, $availableByValue);

        $valueToId = CashDenomination::query()
            ->pluck('id', 'value')
            ->map(fn ($id) => (int) $id)
            ->toArray();

        $suggestionItems = collect($suggestion['items'])
            ->map(function ($item) use ($valueToId) {
                return [
                    'denomination_id' => (int) ($valueToId[(int) $item['value']] ?? 0),
                    'value' => (int) $item['value'],
                    'quantity' => (int) $item['quantity'],
                    'line_total' => (int) $item['line_total'],
                ];
            })
            ->filter(fn ($item) => $item['denomination_id'] > 0)
            ->values();

        return response()->json([
            'success' => true,
            'total_due' => $totalDue,
            'received_total' => $receivedTotal,
            'change_amount' => (int) $suggestion['change_amount'],
            'suggestion' => [
                'exact' => (bool) $suggestion['exact'],
                'allocated_amount' => (int) $suggestion['allocated_amount'],
                'remaining' => (int) $suggestion['remaining'],
                'pieces' => (int) $suggestion['pieces'],
                'items' => $suggestionItems,
            ],
            'received_breakdown' => $receivedBreakdown,
        ]);
    }

    public function settleSaleCash(Request $request, CashChangeSuggestionService $service)
    {
        $validated = $request->validate([
            'total_due' => 'required|integer|min:0|max:' . self::MAX_CASH_AMOUNT,
            'description' => 'nullable|string|max:500',
            'received' => 'required|array|min:1',
            'received.*.denomination_id' => 'required|exists:cash_denominations,id',
            'received.*.quantity' => 'required|integer|min:0|max:' . self::MAX_DENOMINATION_QUANTITY,
            'payable_type' => 'nullable|string|max:50',
            'payable_id' => 'nullable|integer|min:1',
            'service_order_id' => 'nullable|integer|min:1',
            'part_sale_id' => 'nullable|integer|min:1',
            'part_purchase_id' => 'nullable|integer|min:1',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        // Settle tanpa transaksi terikat adalah uang yatim: masuk laci
        // tanpa tagihan yang berkurang. Endpoint dipertahankan, tetapi
        // hanya untuk pembayaran yang terikat order/penjualan/pembelian.
        $payable = null;
        $direction = 'in';
        $typeMap = [
            'service_order' => [\App\Models\ServiceOrder::class, 'in'],
            'service-orders' => [\App\Models\ServiceOrder::class, 'in'],
            'part_sale' => [\App\Models\PartSale::class, 'in'],
            'part-sales' => [\App\Models\PartSale::class, 'in'],
            'part_purchase' => [\App\Models\PartPurchase::class, 'out'],
            'part-purchases' => [\App\Models\PartPurchase::class, 'out'],
        ];
        if (!empty($validated['payable_type']) && !empty($validated['payable_id'])) {
            $mapped = $typeMap[strtolower($validated['payable_type'])] ?? null;
            if ($mapped !== null) {
                [$class, $direction] = $mapped;
                $payable = $class::find($validated['payable_id']);
            }
        } elseif (!empty($validated['service_order_id'])) {
            $payable = \App\Models\ServiceOrder::find($validated['service_order_id']);
        } elseif (!empty($validated['part_sale_id'])) {
            $payable = \App\Models\PartSale::find($validated['part_sale_id']);
        } elseif (!empty($validated['part_purchase_id'])) {
            $payable = \App\Models\PartPurchase::find($validated['part_purchase_id']);
            $direction = 'out';
        }

        if ($payable === null) {
            return response()->json([
                'success' => false,
                'message' => 'Pencatatan cash tanpa transaksi terikat tidak diterima lagi karena uang masuk laci tanpa mengurangi tagihan. Catat pembayaran dari halaman order service, penjualan, atau pembelian terkait.',
            ], 422);
        }

        try {
            $record = app(\App\Services\PaymentRecordingService::class)->record($payable, [
                'payment_method' => 'cash',
                'applied_amount' => (int) $validated['total_due'],
                'received_denominations' => $validated['received'],
                'given_denominations' => $validated['received'],
                'payment_meta' => ['description' => $validated['description'] ?? null],
            ], $direction, (int) $request->user()->id, $validated['idempotency_key'] ?? null);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => collect($e->errors())->flatten()->first() ?: 'Pembayaran cash gagal dicatat.',
                'errors' => $e->errors(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran cash dan kembalian berhasil dicatat.',
            'net_cash_in' => $direction === 'in' ? (int) $record->applied_amount : -(int) $record->applied_amount,
            'received_total' => (int) $record->cash_received,
            'change_amount' => (int) $record->change_amount,
            'payment_record_id' => $record->id,
        ]);
    }
}
