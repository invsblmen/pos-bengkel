<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\CashTransactionItem;
use App\Models\PaymentRecord;
use App\Services\CashChangeSuggestionService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class CashManagementController extends Controller
{
    use RespondsWithJsonOrRedirect;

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

        $dateFrom = $request->query('date_from') ?: $request->query('start_date');
        $dateTo = $request->query('date_to') ?: $request->query('end_date');
        $type = $request->query('transaction_type') ?: $request->query('type');
        $type = in_array($type, ['income', 'expense', 'change_given', 'adjustment', 'owner_deposit', 'owner_withdrawal', 'correction'], true) ? $type : null;

        $periodStart = Carbon::now('Asia/Jakarta')->startOfMonth();
        $periodEnd = Carbon::now('Asia/Jakarta')->endOfMonth();
        $periodLabel = Carbon::now('Asia/Jakarta')->locale('id')->isoFormat('MMMM YYYY');
        try {
            if ($dateFrom && $dateTo) {
                $periodStart = Carbon::parse($dateFrom, 'Asia/Jakarta')->startOfDay();
                $periodEnd = Carbon::parse($dateTo, 'Asia/Jakarta')->endOfDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMM YYYY')
                    . ' – ' . $periodEnd->locale('id')->isoFormat('D MMM YYYY');
            } elseif ($dateFrom) {
                $periodStart = Carbon::parse($dateFrom, 'Asia/Jakarta')->startOfDay();
                $periodEnd = Carbon::parse($dateFrom, 'Asia/Jakarta')->endOfDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMMM YYYY');
            } elseif ($dateTo) {
                $periodStart = Carbon::parse($dateTo, 'Asia/Jakarta')->startOfDay();
                $periodEnd = Carbon::parse($dateTo, 'Asia/Jakarta')->endOfDay();
                $periodLabel = $periodStart->locale('id')->isoFormat('D MMMM YYYY');
            }
        } catch (\Throwable $e) {
            $dateFrom = $dateTo = null;
            $periodStart = Carbon::now('Asia/Jakarta')->startOfMonth();
            $periodEnd = Carbon::now('Asia/Jakarta')->endOfMonth();
            $periodLabel = Carbon::now('Asia/Jakarta')->locale('id')->isoFormat('MMMM YYYY');
        }
        $filtered = $dateFrom || $dateTo || $type;

        $recentTransactions = CashTransaction::query()
            ->with(['items.denomination:id,value', 'user:id,name'])
            ->when($dateFrom || $dateTo, fn ($query) => $query->whereBetween('happened_at', [$periodStart, $periodEnd]))
            ->when($type, function ($query) use ($type) {
                if (in_array($type, ['owner_deposit', 'owner_withdrawal', 'correction'], true)) {
                    $source = ['owner_deposit' => 'owner-deposit', 'owner_withdrawal' => 'owner-withdrawal', 'correction' => 'cash-correction'][$type];
                    $query->where('source', $source);
                } else {
                    $query->where('transaction_type', $type);
                }
            })
            ->orderByDesc('happened_at')
            ->orderByDesc('id')
            ->take($filtered ? 100 : 25)
            ->get()
            ->map(function ($transaction) {
                $meta = is_array($transaction->meta) ? $transaction->meta : [];
                $amountSigned = $this->signedAmount($transaction);

                return [
                    'id' => $transaction->id,
                    'transaction_type' => $transaction->transaction_type,
                    'amount' => (int) $transaction->amount,
                    'amount_signed' => $amountSigned,
                    'direction' => $meta['direction'] ?? ($amountSigned < 0 ? 'out' : 'in'),
                    'source' => $transaction->source,
                    'description' => $transaction->description,
                    'meta' => $meta,
                    'happened_at' => optional($transaction->happened_at)->format('Y-m-d H:i:s'),
                    'created_by' => $transaction->user?->name,
                    'category' => $this->transactionCategory($transaction),
                    'can_reverse' => in_array($transaction->source, ['manual-entry', 'owner-deposit', 'owner-withdrawal'], true)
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

        // Saldo sesudah tiap baris diturunkan mundur dari total laci
        // fisik kini, dikurangi semua mutasi yang lebih baru dari baris
        // itu (termasuk yang tidak tampil karena saringan).
        if ($recentTransactions->isNotEmpty()) {
            $oldest = $recentTransactions->last();
            $newer = CashTransaction::query()
                ->where(function ($query) use ($oldest) {
                    $query->where('happened_at', '>', $oldest['happened_at'])
                        ->orWhere(fn ($q) => $q->where('happened_at', $oldest['happened_at'])->where('id', '>', $oldest['id']));
                })
                ->orderByDesc('happened_at')->orderByDesc('id')
                ->get(['id', 'transaction_type', 'amount', 'meta', 'happened_at']);
            $running = $totalCash;
            $newerIndex = 0;
            $displayedIds = $recentTransactions->pluck('id')->flip();
            $recentTransactions = $recentTransactions->map(function ($transaction) use (&$running, &$newerIndex, $newer, $displayedIds) {
                while ($newerIndex < $newer->count()) {
                    $candidate = $newer[$newerIndex];
                    $candidateAt = optional($candidate->happened_at)->format('Y-m-d H:i:s');
                    $isNewer = $candidateAt > $transaction['happened_at']
                        || ($candidateAt === $transaction['happened_at'] && $candidate->id > $transaction['id']);
                    if (!$isNewer) {
                        break;
                    }
                    if (!$displayedIds->has($candidate->id)) {
                        $running -= $this->signedAmount($candidate);
                    }
                    $newerIndex++;
                }
                $transaction['balance_after'] = $running;
                $running -= $transaction['amount_signed'];

                return $transaction;
            })->values();
        }

        $lastTransactionAt = CashTransaction::query()->max('happened_at');
        $nonCashIn = (int) PaymentRecord::query()
            ->where('direction', PaymentRecord::DIRECTION_IN)
            ->whereBetween('paid_at', [$periodStart, $periodEnd])
            ->sum('non_cash_amount');
        $nonCashOut = (int) PaymentRecord::query()
            ->where('direction', PaymentRecord::DIRECTION_OUT)
            ->whereBetween('paid_at', [$periodStart, $periodEnd])
            ->sum('non_cash_amount');
        $ownerDeposit = (int) CashTransaction::query()
            ->where('source', 'owner-deposit')
            ->whereBetween('happened_at', [$periodStart, $periodEnd])
            ->sum('amount');
        $ownerWithdrawal = (int) CashTransaction::query()
            ->where('source', 'owner-withdrawal')
            ->whereBetween('happened_at', [$periodStart, $periodEnd])
            ->sum('amount');

        $periodIncome = (int) CashTransaction::query()
            ->whereIn('transaction_type', ['income'])
            ->whereBetween('happened_at', [$periodStart, $periodEnd])
            ->sum('amount');

        $periodExpense = (int) CashTransaction::query()
            ->whereIn('transaction_type', ['expense', 'change_given'])
            ->whereBetween('happened_at', [$periodStart, $periodEnd])
            ->sum('amount');

        return Inertia::render('Dashboard/Accounting/CashDrawer', [
            'denominations' => $denominations,
            'summary' => [
                'total_cash' => $totalCash,
                // Kunci month_* dipertahankan untuk UI lama; nilainya
                // mengikuti periode terfilter dan diberi label period_label.
                'month_income' => $periodIncome,
                'month_expense' => $periodExpense,
                'month_net' => $periodIncome - $periodExpense,
                'period_income' => $periodIncome,
                'period_expense' => $periodExpense,
                'period_net' => $periodIncome - $periodExpense,
                'period_label' => $periodLabel,
                'last_transaction_at' => $lastTransactionAt,
                'period_non_cash_in' => $nonCashIn,
                'period_non_cash_out' => $nonCashOut,
                'period_non_cash_net' => $nonCashIn - $nonCashOut,
                'period_owner_deposit' => $ownerDeposit,
                'period_owner_withdrawal' => $ownerWithdrawal,
            ],
            'filters' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'start_date' => $dateFrom,
                'end_date' => $dateTo,
                'transaction_type' => $type ?: 'all',
                'type' => $type ?: 'all',
            ],
            'recentTransactions' => $recentTransactions,
        ]);
    }

    public function updateStock(Request $request)
    {
        $validated = $request->validate([
            'denominations' => 'required|array|min:1',
            'denominations.*.denomination_id' => 'required|exists:cash_denominations,id',
            'denominations.*.quantity' => 'required|integer|min:0',
            'denominations.*.expected_quantity' => 'nullable|integer|min:0',
            'expected_quantities' => 'nullable|array',
            'expected_quantities.*' => 'integer|min:0',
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

        return $this->jsonOrRedirect(null, [], 'Stok pecahan kas berhasil diperbarui.');
    }

    public function storeTransaction(Request $request)
    {
        $validated = $request->validate([
            'transaction_type' => 'required|in:income,expense',
            'category' => 'nullable|in:operational,owner_deposit,owner_withdrawal',
            'description' => 'nullable|string|max:500',
            'amount' => 'nullable|integer|min:0',
            'target_amount' => 'nullable|integer|min:0',
            'happened_at' => 'nullable|date',
            'denominations' => 'required|array|min:1',
            'denominations.*.denomination_id' => 'required|exists:cash_denominations,id',
            'denominations.*.quantity' => 'required|integer|min:0',
        ]);

        $category = $validated['category'] ?? 'operational';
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
                'meta' => ['category' => $category],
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

        return $this->jsonOrRedirect(null, [], 'Transaksi kas berhasil dicatat.');
    }

    public function reverseTransaction(Request $request, CashTransaction $transaction)
    {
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
            $rows = $this->mergeDenominationRows($items->map(fn ($item) => [
                'denomination_id' => $item->denomination_id,
                'quantity' => $item->quantity,
            ])->all());
            $values = $this->denominationValues(array_keys($rows));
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

            $meta['reversed_by_transaction_id'] = $correction->id;
            $meta['reversed_at'] = Carbon::now('Asia/Jakarta')->format('Y-m-d H:i:s');
            $meta['reversed_by_user_id'] = $request->user()->id;
            $meta['reversed_by_name'] = $request->user()->name;
            $meta['reversal_reason'] = trim($validated['reason']);
            $original->update(['meta' => $meta]);
        });

        return $this->jsonOrRedirect(null, [], 'Koreksi kas tercatat dan transaksi asal tetap tersimpan sebagai jejak.');
    }

    public function exchangeDenominations(Request $request)
    {
        $validated = $request->validate([
            'description' => 'nullable|string|max:500',
            'cash_out' => 'required|array|min:1',
            'cash_out.*.denomination_id' => 'required|exists:cash_denominations,id',
            'cash_out.*.quantity' => 'required|integer|min:0',
            'cash_in' => 'required|array|min:1',
            'cash_in.*.denomination_id' => 'required|exists:cash_denominations,id',
            'cash_in.*.quantity' => 'required|integer|min:0',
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

        return $this->jsonOrRedirect(null, [], 'Tukar pecahan kas berhasil dicatat.');
    }

    public function suggestChange(Request $request, CashChangeSuggestionService $service)
    {
        $validated = $request->validate([
            'total_due' => 'required|integer|min:0',
            'received' => 'required|array|min:1',
            'received.*.denomination_id' => 'required|exists:cash_denominations,id',
            'received.*.quantity' => 'required|integer|min:0',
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
            'total_due' => 'required|integer|min:0',
            'description' => 'nullable|string|max:500',
            'received' => 'required|array|min:1',
            'received.*.denomination_id' => 'required|exists:cash_denominations,id',
            'received.*.quantity' => 'required|integer|min:0',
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
