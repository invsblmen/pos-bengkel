<?php

namespace App\Services;

use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\CashTransactionItem;
use App\Models\PartPurchase;
use App\Models\PartSale;
use App\Models\PaymentRecord;
use App\Models\ServiceOrder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Satu pintu pencatatan pembayaran ServiceOrder, PartSale, dan
 * PartPurchase. Semua nominal dihitung ulang di server dari pecahan
 * kas di database; klaim klien (applied_amount, pembulatan manual)
 * yang tidak sama dengan hitungan server ditolak sebelum mutasi.
 *
 * Arah in: uang pelanggan masuk. Arah out: uang diserahkan ke supplier,
 * kembalian dari supplier masuk laci. Reversal adalah record baru
 * bernilai negatif dengan reversal_of_id, bukan penghapusan record lama.
 * paid_amount lama tanpa record dianggap saldo awal: record baru
 * menambahnya, dan pembalikan bagian lama itu tidak mengutak-atik
 * pecahan laci karena komposisinya tidak diketahui.
 */
class PaymentRecordingService
{
    public function __construct(
        private CashChangeSuggestionService $changeSuggestion
    ) {
    }

    /**
     * Catat satu pembayaran (DP atau pelunasan) sebesar komposisi input.
     * Input menerima bentuk modal pembayaran yang sudah hidup:
     * payment_method, transfer_destination, payment_meta (cash_breakdown,
     * non_cash_amount, manual_rounding_*), received_denominations atau
     * given_denominations, applied_amount/paid_amount sebagai klaim
     * pembayaran ini, payment_amount sebagai klaim total tunai.
     */
    public function record(Model $payable, array $input, string $direction, ?int $userId, ?string $idempotencyKey = null): PaymentRecord
    {
        $idempotencyKey ??= $input['idempotency_key'] ?? ($input['payment_meta']['idempotency_key'] ?? null);

        return DB::transaction(function () use ($payable, $input, $direction, $userId, $idempotencyKey) {
            if ($idempotencyKey !== null && $idempotencyKey !== '') {
                $existing = PaymentRecord::query()
                    ->where('idempotency_key', $idempotencyKey)
                    ->first();
                if ($existing !== null) {
                    if ($existing->payable_type !== $payable::class || (int) $existing->payable_id !== (int) $payable->id) {
                        $this->fail('idempotency_key', 'Kunci idempotensi sudah dipakai untuk transaksi lain.');
                    }

                    return $existing;
                }
            }

            $order = $this->lockPayable($payable);
            $this->assertPayable($order, $direction);

            $normalized = $this->normalizeInput($input, $order);
            $method = $normalized['method'];
            $meta = $normalized['meta'];

            $grandTotal = max(0, (int) $order->grand_total);
            $paidBefore = max(0, (int) $order->paid_amount);
            $remaining = $grandTotal - $paidBefore;
            if ($remaining <= 0) {
                $this->fail('applied_amount', 'Tagihan sudah lunas, tidak ada sisa yang bisa dibayar.');
            }

            $values = $this->denominationValues(array_keys($normalized['rows']));
            $cashReceived = $method === 'credit' ? 0 : $this->rowsTotal($normalized['rows'], $values);
            $cashRows = $method === 'credit' ? [] : $normalized['rows'];

            // Pembulatan manual: hanya tunai/campuran, target dihitung
            // server dari sisa tagihan, potongan 0..499 menurunkan
            // grand_total. syncCumulative bisa sudah menurunkan
            // grand_total di tingkat kumulatif formulir; potongan itu
            // diteruskan sebagai atribusi record ini.
            $preAppliedDiscount = max(0, (int) ($input['_manual_rounding_amount'] ?? 0));
            $discount = $preAppliedDiscount;
            $target = $remaining;
            if ($preAppliedDiscount === 0 && $normalized['rounding_enabled']) {
                $serverTarget = intdiv($remaining, 500) * 500;
                $claimedDiscount = $normalized['rounding_payable_claim'] !== null
                    ? $remaining - $normalized['rounding_payable_claim']
                    : $remaining - $serverTarget;
                if ($method === 'credit' && $claimedDiscount > 0) {
                    $this->fail('payment_meta', 'Pembulatan manual hanya berlaku untuk pembayaran tunai atau campuran.');
                }
                if ($method !== 'credit') {
                    if ($normalized['rounding_total_due_claim'] !== null
                        && $normalized['rounding_total_due_claim'] !== $remaining) {
                        $this->fail('payment_meta', 'Total tagihan pada pembulatan manual tidak sama dengan sisa tagihan server. Muat ulang halaman lalu coba lagi.');
                    }
                    if ($normalized['rounding_payable_claim'] !== null
                        && $normalized['rounding_payable_claim'] !== $serverTarget) {
                        $this->fail('payment_meta', 'Pembulatan manual melebihi ketentuan. Target sah adalah ' . $this->rupiah($serverTarget) . ' dari sisa ' . $this->rupiah($remaining) . '.');
                    }
                    $discount = $remaining - $serverTarget;
                    $target = $serverTarget;
                    if ($target <= 0) {
                        $this->fail('payment_meta', 'Sisa tagihan terlalu kecil untuk pembulatan manual. Matikan pembulatan manual untuk melunasi sisa ini.');
                    }
                }
            }

            $nonCashAmount = $method === 'cash' ? 0 : ($normalized['non_cash_amount'] ?? $normalized['claim_applied'] ?? 0);
            if ($nonCashAmount < 0 || $nonCashAmount > $target) {
                $this->fail('non_cash_amount', 'Nominal non-tunai harus antara Rp 0 dan sisa tagihan ' . $this->rupiah($target) . '.');
            }
            if ($nonCashAmount > 0 && ($normalized['non_cash_method'] === null || $normalized['non_cash_method'] === '')) {
                $this->fail('transfer_destination', 'Pilih metode non-tunai (QRIS/transfer/EDC) untuk nominal non-tunai.');
            }

            $cashDue = $target - $nonCashAmount;
            $applied = $nonCashAmount + min($cashReceived, $cashDue);
            $change = max(0, $cashReceived - $cashDue);

            if ($normalized['payment_amount_claim'] !== null && $method !== 'credit'
                && $cashRows !== [] && $normalized['payment_amount_claim'] !== $cashReceived) {
                $this->fail('payment_amount', 'Total pecahan uang tunai harus sama dengan jumlah pembayaran tunai.');
            }
            if ($applied <= 0) {
                $this->fail('applied_amount', $method === 'credit'
                    ? 'Isi nominal non-tunai yang dibayar.'
                    : 'Isi pecahan uang tunai atau nominal non-tunai yang dibayar.');
            }
            if ($normalized['claim_applied'] !== null && $normalized['claim_applied'] !== $applied) {
                $this->fail('applied_amount', 'Nominal pembayaran tidak cocok dengan hitungan server. Pecahan dan non-tunai yang diisi bernilai ' . $this->rupiah($applied) . ', bukan ' . $this->rupiah($normalized['claim_applied']) . '. Periksa kembali isian pembayaran.');
            }

            // Kembalian dan ketersediaan laci diverifikasi sebelum
            // mutasi apa pun; kembalian tidak pas ditolak, bukan diam.
            $drawer = $this->lockDrawer(array_keys($cashRows));
            $changeRows = [];
            if ($direction === PaymentRecord::DIRECTION_IN && $change > 0) {
                $available = $this->drawerAvailableByValue($drawer);
                foreach ($cashRows as $denominationId => $quantity) {
                    $value = $values[$denominationId];
                    $available[$value] = ($available[$value] ?? 0) + $quantity;
                }
                $suggestion = $this->changeSuggestion->suggest($change, $available);
                if (!$suggestion['exact']) {
                    $this->fail('received_denominations', 'Stok laci tidak cukup untuk kembalian pas ' . $this->rupiah($change) . '. Tambah stok pecahan kecil di kas atau minta uang pas.');
                }
                $changeRows = $this->suggestionRows($suggestion);
            }
            if ($direction === PaymentRecord::DIRECTION_OUT) {
                foreach ($cashRows as $denominationId => $quantity) {
                    $stock = (int) ($drawer[$denominationId]->quantity ?? 0);
                    if ($quantity > $stock) {
                        $this->fail('given_denominations', 'Stok pecahan ' . $this->rupiah($values[$denominationId]) . ' di laci tidak mencukupi untuk diserahkan ke supplier.');
                    }
                }
                if ($change > 0) {
                    if ($normalized['change_claim_rows'] === null) {
                        $this->fail('change_denominations', 'Isi pecahan kembalian yang benar-benar diterima dari supplier sebesar ' . $this->rupiah($change) . '.');
                    }
                    $changeRows = $this->validatedChangeClaimRows($normalized['change_claim_rows'], $change);
                }
            }

            if ($discount > 0 && $preAppliedDiscount === 0) {
                $order->grand_total = $grandTotal - $discount;
                $order->rounding_adjustment = (int) ($order->rounding_adjustment ?? 0) - $discount;
            }
            $order->paid_amount = $paidBefore + $applied;
            $order->payment_method = $method;
            if ($normalized['non_cash_method'] !== null && $normalized['non_cash_method'] !== '') {
                $order->transfer_destination = $normalized['non_cash_method'];
            }

            $record = PaymentRecord::create([
                'payable_type' => $order::class,
                'payable_id' => $order->id,
                'direction' => $direction,
                'method' => $method,
                'non_cash_method' => $nonCashAmount > 0 ? $normalized['non_cash_method'] : null,
                'applied_amount' => $applied,
                'cash_received' => $cashReceived,
                'change_amount' => $change,
                'non_cash_amount' => $nonCashAmount,
                'manual_rounding_amount' => $discount,
                'idempotency_key' => $idempotencyKey !== '' ? $idempotencyKey : null,
                'created_by' => $userId,
                'paid_at' => Carbon::now('Asia/Jakarta'),
                'meta' => [
                    'cash_breakdown' => $this->breakdownRows($cashRows, $values),
                    'change_breakdown' => $this->breakdownRows($changeRows, $this->denominationValues(array_keys($changeRows))),
                    'remaining_before' => $remaining,
                    'grand_total_after' => (int) $order->grand_total,
                ],
            ]);

            $this->applyCashMovement($order, $record, $direction, $cashRows, $changeRows, $values, $userId, false);
            $this->saveHeader($order, $input['_header_meta'] ?? $meta);
            $this->syncBack($payable, $order);

            return $record;
        });
    }

    /**
     * Samakan paid_amount header dengan target kumulatif formulir.
     * Komposisi formulir bersifat kumulatif (modal diisi dari pembayaran
     * sebelumnya), jadi pembayaran baru adalah selisih komposisi
     * terhadap buku; target yang turun membalik pembayaran terakhir.
     */
    public function syncCumulative(Model $payable, int $targetPaid, array $input, string $direction, ?int $userId): ?PaymentRecord
    {
        return DB::transaction(function () use ($payable, $targetPaid, $input, $direction, $userId) {
            if ($targetPaid < 0) {
                $this->fail('paid_amount', 'Nominal dibayar tidak boleh negatif.');
            }

            $order = $this->lockPayable($payable);
            $paidBefore = max(0, (int) $order->paid_amount);
            $delta = $targetPaid - $paidBefore;

            if (($order->status ?? null) === 'cancelled' && $delta > 0) {
                $this->fail('paid_amount', 'Transaksi yang sudah dibatalkan tidak bisa menerima pembayaran.');
            }

            $normalized = $this->normalizeInput($input, $order);
            $meta = $normalized['meta'];

            // Pembulatan manual formulir dihitung modal dari grand_total
            // penuh. Terima hanya klaim yang persis hitungan server;
            // klaim basi saat tidak ada pembayaran baru diabaikan karena
            // grand_total bisa berubah oleh edit item.
            $discount = 0;
            if ($normalized['rounding_enabled'] && $normalized['rounding_payable_claim'] !== null) {
                $basis = $normalized['rounding_total_due_claim'];
                $payableClaim = $normalized['rounding_payable_claim'];
                $validClaim = $basis !== null
                    && $payableClaim === intdiv($basis, 500) * 500
                    && $basis - $payableClaim >= 0
                    && $basis - $payableClaim <= 499;
                if ($validClaim && (int) $order->grand_total === $basis && $basis !== $payableClaim) {
                    if ($normalized['method'] === 'credit' && $delta > 0) {
                        $this->fail('payment_meta', 'Pembulatan manual hanya berlaku untuk pembayaran tunai atau campuran.');
                    }
                    $discount = $basis - $payableClaim;
                    $order->grand_total = $payableClaim;
                    $order->rounding_adjustment = (int) ($order->rounding_adjustment ?? 0) - $discount;
                    $order->save();
                } elseif ($validClaim && (int) $order->grand_total === $payableClaim
                    && $paidBefore === 0 && $delta > 0) {
                    // grand_total sudah diturunkan recalculateTotals;
                    // potongannya tetap diatribusikan ke record pertama.
                    $discount = $basis - $payableClaim;
                } elseif (!($validClaim && (int) $order->grand_total === $payableClaim) && $delta > 0) {
                    $this->fail('payment_meta', 'Pembulatan manual tidak cocok dengan hitungan server. Muat ulang halaman lalu isi pembayaran kembali.');
                }
            }

            if ($delta === 0) {
                $order->payment_method = $normalized['method'];
                if ($normalized['non_cash_method'] !== null && $normalized['non_cash_method'] !== '') {
                    $order->transfer_destination = $normalized['non_cash_method'];
                }
                $this->saveHeader($order, $meta);
                $this->syncBack($payable, $order);

                return null;
            }

            if ($delta < 0) {
                $this->syncBack($payable, $order);
                $this->reversePartial($payable, -$delta, $userId, 'Nominal dibayar diturunkan lewat formulir');
                $order = $this->lockPayable($payable);
                $this->saveHeader($order, $meta);
                $this->syncBack($payable, $order);

                return null;
            }

            $previousMeta = is_array($input['previous_payment_meta'] ?? null)
                ? $input['previous_payment_meta']
                : (is_array($order->payment_meta) ? $order->payment_meta : []);
            $baseline = $this->baselineComposition($order, $previousMeta);

            $method = $normalized['method'];
            $cumulativeNonCash = $method === 'cash'
                ? 0
                : ($normalized['non_cash_amount'] ?? ($method === 'credit' ? $targetPaid : 0));
            $deltaNonCash = max(0, $cumulativeNonCash - $baseline['non_cash_amount']);

            $deltaRows = [];
            if ($method !== 'credit') {
                foreach ($normalized['rows'] as $denominationId => $quantity) {
                    $added = $quantity - (int) ($baseline['rows'][$denominationId] ?? 0);
                    if ($added > 0) {
                        $deltaRows[] = ['denomination_id' => $denominationId, 'quantity' => $added];
                    }
                }
            }

            // Klaim kembalian formulir bersifat kumulatif; record baru
            // hanya menerima selisihnya terhadap buku.
            $deltaChangeRows = null;
            if ($normalized['change_claim_rows'] !== null) {
                $baselineChange = [];
                foreach (PaymentRecord::query()
                    ->where('payable_type', $order::class)->where('payable_id', $order->id)
                    ->where('applied_amount', '>', 0)->get() as $record) {
                    foreach (($record->meta['change_breakdown'] ?? []) as $row) {
                        $id = (int) ($row['denomination_id'] ?? 0);
                        if ($id > 0) $baselineChange[$id] = ($baselineChange[$id] ?? 0) + (int) ($row['quantity'] ?? 0);
                    }
                }
                $deltaChangeRows = [];
                foreach ($normalized['change_claim_rows'] as $id => $qty) {
                    $added = $qty - (int) ($baselineChange[$id] ?? 0);
                    if ($added > 0) $deltaChangeRows[] = ['denomination_id' => $id, 'quantity' => $added];
                }
            }

            $deltaMeta = $meta;
            unset(
                $deltaMeta['change_breakdown'],
                $deltaMeta['cash_change_breakdown'],
                $deltaMeta['manual_rounding_enabled'],
                $deltaMeta['manual_rounding_denomination'],
                $deltaMeta['manual_rounding_adjustment'],
                $deltaMeta['payable_total_after_manual_rounding'],
                $deltaMeta['total_due'],
                $deltaMeta['total_paid'],
                $deltaMeta['non_cash_amount'],
                $deltaMeta['cash_breakdown'],
                $deltaMeta['cash_received_total'],
                $deltaMeta['cash_given_total'],
                $deltaMeta['cash_change_amount']
            );

            $this->syncBack($payable, $order);

            return $this->record($payable, [
                'payment_method' => $method,
                'transfer_destination' => $normalized['non_cash_method'],
                'non_cash_amount' => $deltaNonCash,
                'received_denominations' => $deltaRows,
                'given_denominations' => $deltaRows,
                'change_denominations' => $deltaChangeRows,
                'applied_amount' => $delta,
                'payment_meta' => $deltaMeta,
                '_manual_rounding_amount' => $discount,
                '_header_meta' => $meta,
            ], $direction, $userId);
        });
    }

    /** Balik seluruh pembayaran tercatat dan saldo awal header. */
    public function reverseAll(Model $payable, ?int $userId, string $reason = ''): array
    {
        $paid = max(0, (int) $payable->paid_amount);
        if ($paid <= 0) {
            return [];
        }

        return $this->reversePartial($payable, $paid, $userId, $reason !== '' ? $reason : 'Pembatalan transaksi');
    }

    /**
     * Balik sebagian pembayaran dari record terbaru. Porsi tunai
     * dikembalikan lebih dulu; kembalian tunai ke pelanggan harus bisa
     * dibentuk pas dari stok laci, selain itu ditolak sebelum mutasi.
     */
    public function reversePartial(Model $payable, int $amount, ?int $userId, string $reason = ''): array
    {
        return DB::transaction(function () use ($payable, $amount, $userId, $reason) {
            $order = $this->lockPayable($payable);
            $paidBefore = max(0, (int) $order->paid_amount);
            if ($amount <= 0) {
                return [];
            }
            if ($amount > $paidBefore) {
                $this->fail('paid_amount', 'Nominal pembalikan melebihi nominal yang sudah dibayar.');
            }

            $originals = PaymentRecord::query()
                ->where('payable_type', $order::class)
                ->where('payable_id', $order->id)
                ->where('applied_amount', '>', 0)
                ->orderByDesc('id')
                ->lockForUpdate()
                ->get();

            $plan = [];
            $remainingToReverse = $amount;
            foreach ($originals as $original) {
                if ($remainingToReverse <= 0) {
                    break;
                }
                $alreadyReversed = (int) PaymentRecord::query()
                    ->where('reversal_of_id', $original->id)
                    ->sum('applied_amount');
                $netApplied = (int) $original->applied_amount + $alreadyReversed;
                if ($netApplied <= 0) {
                    continue;
                }
                $reversedNonCash = (int) PaymentRecord::query()
                    ->where('reversal_of_id', $original->id)
                    ->sum('non_cash_amount');
                $netNonCash = (int) $original->non_cash_amount + $reversedNonCash;
                $netCashApplied = max(0, $netApplied - $netNonCash);

                $take = min($remainingToReverse, $netApplied);
                $takeCash = min($take, $netCashApplied);
                $takeNonCash = $take - $takeCash;
                $plan[] = [
                    'original' => $original,
                    'take' => $take,
                    'take_cash' => $takeCash,
                    'take_non_cash' => $takeNonCash,
                    'full' => $take === $netApplied && $alreadyReversed === 0,
                ];
                $remainingToReverse -= $take;
            }
            $legacyAmount = $remainingToReverse;

            // Rencanakan pecahan pengembalian tunai sebelum mutasi.
            $drawer = $this->lockDrawer([]);
            $available = $this->drawerAvailableByValue($drawer);
            foreach ($plan as $index => $step) {
                $step['cash_rows'] = [];
                if ($step['take_cash'] > 0) {
                    if ($step['original']->direction === PaymentRecord::DIRECTION_IN) {
                        $suggestion = $this->changeSuggestion->suggest($step['take_cash'], $available);
                        if (!$suggestion['exact']) {
                            $this->fail('paid_amount', 'Stok laci tidak cukup untuk mengembalikan tunai pas ' . $this->rupiah($step['take_cash']) . '. Tambah stok pecahan kecil di kas terlebih dahulu.');
                        }
                        $step['cash_rows'] = $this->suggestionRows($suggestion);
                        foreach ($step['cash_rows'] as $denominationId => $quantity) {
                            $value = (int) CashDenomination::whereKey($denominationId)->value('value');
                            $available[$value] = ($available[$value] ?? 0) - $quantity;
                        }
                    } else {
                        $step['cash_rows'] = $this->originalCashRows($step['original'], $step['take_cash']);
                    }
                }
                $plan[$index] = $step;
            }

            $created = [];
            foreach ($plan as $step) {
                $original = $step['original'];
                $discountRestored = $step['full'] ? (int) $original->manual_rounding_amount : 0;
                $values = $this->denominationValues(array_keys($step['cash_rows']));

                $reversal = PaymentRecord::create([
                    'payable_type' => $order::class,
                    'payable_id' => $order->id,
                    'direction' => $original->direction,
                    'method' => $original->method,
                    'non_cash_method' => $step['take_non_cash'] > 0 ? $original->non_cash_method : null,
                    'applied_amount' => -$step['take'],
                    'cash_received' => -$step['take_cash'],
                    'change_amount' => 0,
                    'non_cash_amount' => -$step['take_non_cash'],
                    'manual_rounding_amount' => -$discountRestored,
                    'reversal_of_id' => $original->id,
                    'created_by' => $userId,
                    'paid_at' => Carbon::now('Asia/Jakarta'),
                    'meta' => [
                        'reason' => $reason,
                        'cash_breakdown' => $this->breakdownRows($step['cash_rows'], $values),
                    ],
                ]);
                $created[] = $reversal;

                if ($discountRestored > 0) {
                    $order->grand_total = (int) $order->grand_total + $discountRestored;
                    $order->rounding_adjustment = (int) ($order->rounding_adjustment ?? 0) + $discountRestored;
                }
                $this->applyReversalCashMovement($order, $reversal, $step['cash_rows'], $values, $userId);
            }

            if ($legacyAmount > 0) {
                // Saldo awal sebelum buku pembayaran: komposisi tunai /
                // non-tunai dan pecahannya tidak diketahui, jadi laci
                // tidak diubah dan record ditandai legacy.
                $created[] = PaymentRecord::create([
                    'payable_type' => $order::class,
                    'payable_id' => $order->id,
                    'direction' => $order instanceof PartPurchase
                        ? PaymentRecord::DIRECTION_OUT
                        : PaymentRecord::DIRECTION_IN,
                    'method' => $order->payment_method ?: 'cash',
                    'non_cash_method' => null,
                    'applied_amount' => -$legacyAmount,
                    'cash_received' => 0,
                    'change_amount' => 0,
                    'non_cash_amount' => 0,
                    'manual_rounding_amount' => 0,
                    'created_by' => $userId,
                    'paid_at' => Carbon::now('Asia/Jakarta'),
                    'meta' => ['reason' => $reason, 'legacy' => true, 'cash_breakdown' => []],
                ]);
            }

            $order->paid_amount = $paidBefore - $amount;
            $this->saveHeader($order, is_array($order->payment_meta) ? $order->payment_meta : []);
            $this->syncBack($payable, $order);

            return $created;
        });
    }

    private function assertPayable(Model $order, string $direction): void
    {
        if (!in_array($direction, [PaymentRecord::DIRECTION_IN, PaymentRecord::DIRECTION_OUT], true)) {
            $this->fail('direction', 'Arah pembayaran tidak valid.');
        }
        if (($order->status ?? null) === 'cancelled') {
            $this->fail('applied_amount', 'Transaksi yang sudah dibatalkan tidak bisa menerima pembayaran.');
        }
    }

    private function normalizeInput(array $input, Model $order): array
    {
        $meta = is_array($input['payment_meta'] ?? null) ? $input['payment_meta'] : [];
        $method = $input['payment_method'] ?? $input['method'] ?? $meta['payment_method'] ?? $order->payment_method ?? 'cash';
        if (!in_array($method, ['cash', 'credit', 'mixed'], true)) {
            $this->fail('payment_method', 'Metode pembayaran tidak valid.');
        }

        $nonCashMethod = $input['transfer_destination']
            ?? $input['non_cash_method']
            ?? $meta['non_cash_method']
            ?? null;
        $nonCashMethod = $nonCashMethod === '' ? null : $nonCashMethod;
        if ($nonCashMethod !== null && !preg_match('/^[a-z0-9_]+$/i', (string) $nonCashMethod)) {
            $this->fail('transfer_destination', 'Metode non-tunai tidak valid.');
        }

        $rowsSource = $input['received_denominations']
            ?? $input['given_denominations']
            ?? $input['cash_breakdown']
            ?? $meta['cash_breakdown']
            ?? [];
        $rows = [];
        foreach (is_array($rowsSource) ? $rowsSource : [] as $row) {
            $denominationId = (int) ($row['denomination_id'] ?? 0);
            $quantity = (int) ($row['quantity'] ?? 0);
            if ($quantity < 0) {
                $this->fail('received_denominations', 'Jumlah pecahan tidak boleh negatif.');
            }
            if ($denominationId > 0 && $quantity > 0) {
                $rows[$denominationId] = ($rows[$denominationId] ?? 0) + $quantity;
            }
        }

        $changeClaimSource = $input['change_denominations']
            ?? $meta['change_breakdown']
            ?? $meta['cash_change_breakdown']
            ?? null;
        $changeClaimRows = null;
        if (is_array($changeClaimSource) && $changeClaimSource !== []) {
            $changeClaimRows = [];
            foreach ($changeClaimSource as $row) {
                $denominationId = (int) ($row['denomination_id'] ?? 0);
                $quantity = (int) ($row['quantity'] ?? 0);
                if ($denominationId > 0 && $quantity > 0) {
                    $changeClaimRows[$denominationId] = ($changeClaimRows[$denominationId] ?? 0) + $quantity;
                }
            }
        }

        return [
            'method' => $method,
            'meta' => $meta,
            'non_cash_method' => $nonCashMethod,
            'non_cash_amount' => isset($input['non_cash_amount'])
                ? (int) $input['non_cash_amount']
                : (isset($meta['non_cash_amount']) ? (int) $meta['non_cash_amount'] : null),
            'rows' => $rows,
            'change_claim_rows' => $changeClaimRows,
            'claim_applied' => isset($input['applied_amount'])
                ? (int) $input['applied_amount']
                : (isset($input['paid_amount'])
                    ? (int) $input['paid_amount']
                    : (isset($meta['total_paid']) ? (int) $meta['total_paid'] : null)),
            'payment_amount_claim' => isset($input['payment_amount']) ? (int) $input['payment_amount'] : null,
            'rounding_enabled' => !empty($meta['manual_rounding_enabled']),
            'rounding_payable_claim' => isset($meta['payable_total_after_manual_rounding'])
                ? (int) $meta['payable_total_after_manual_rounding']
                : null,
            'rounding_total_due_claim' => isset($meta['total_due']) ? (int) $meta['total_due'] : null,
        ];
    }

    private function baselineComposition(Model $order, array $previousMeta): array
    {
        $records = PaymentRecord::query()
            ->where('payable_type', $order::class)
            ->where('payable_id', $order->id)
            ->orderBy('id')
            ->get();

        if ($records->isNotEmpty()) {
            $rows = [];
            $nonCash = 0;
            foreach ($records as $record) {
                $nonCash += (int) $record->non_cash_amount;
                $sign = (int) $record->applied_amount < 0 ? -1 : 1;
                foreach (($record->meta['cash_breakdown'] ?? []) as $row) {
                    $denominationId = (int) ($row['denomination_id'] ?? 0);
                    if ($denominationId > 0) {
                        $rows[$denominationId] = ($rows[$denominationId] ?? 0)
                            + $sign * (int) ($row['quantity'] ?? 0);
                    }
                }
            }

            // Samakan dengan ringkasan header yang ditampilkan formulir:
            // baris pecahan bersih tidak pernah negatif.
            $rows = array_filter($rows, fn ($quantity) => $quantity > 0);

            return ['non_cash_amount' => max(0, $nonCash), 'rows' => $rows];
        }

        $rows = [];
        foreach (($previousMeta['cash_breakdown'] ?? []) as $row) {
            $denominationId = (int) ($row['denomination_id'] ?? 0);
            if ($denominationId > 0) {
                $rows[$denominationId] = ($rows[$denominationId] ?? 0) + (int) ($row['quantity'] ?? 0);
            }
        }
        $nonCash = isset($previousMeta['non_cash_amount'])
            ? (int) $previousMeta['non_cash_amount']
            : (($order->payment_method ?? null) === 'credit' ? (int) $order->paid_amount : 0);

        return ['non_cash_amount' => max(0, $nonCash), 'rows' => $rows];
    }

    private function applyCashMovement(Model $order, PaymentRecord $record, string $direction, array $cashRows, array $changeRows, array $values, ?int $userId, bool $reversal): void
    {
        [$prefix, $label, $number] = $this->payableLabel($order);
        $changeValues = $this->denominationValues(array_keys($changeRows));
        $cashTotal = $this->rowsTotal($cashRows, $values);
        $changeTotal = $this->rowsTotal($changeRows, $changeValues);

        if ($cashTotal > 0) {
            $this->createCashTransaction(
                $direction === PaymentRecord::DIRECTION_IN ? 'income' : 'expense',
                $cashTotal,
                $prefix . '-payment',
                $direction === PaymentRecord::DIRECTION_IN
                    ? "Pembayaran cash {$label} {$number}"
                    : "Pembayaran cash {$label} {$number}",
                $order,
                $record,
                $userId,
                $cashRows,
                $values,
                $direction === PaymentRecord::DIRECTION_IN ? 'in' : 'out'
            );
            $this->applyDrawerDelta($cashRows, $direction === PaymentRecord::DIRECTION_IN ? 1 : -1);
        }

        if ($changeTotal > 0) {
            $this->createCashTransaction(
                $direction === PaymentRecord::DIRECTION_IN ? 'change_given' : 'income',
                $changeTotal,
                $prefix . '-change',
                "Kembalian cash {$label} {$number}",
                $order,
                $record,
                $userId,
                $changeRows,
                $changeValues,
                $direction === PaymentRecord::DIRECTION_IN ? 'out' : 'in'
            );
            $this->applyDrawerDelta($changeRows, $direction === PaymentRecord::DIRECTION_IN ? -1 : 1);
        }
    }

    private function applyReversalCashMovement(Model $order, PaymentRecord $record, array $cashRows, array $values, ?int $userId): void
    {
        $total = $this->rowsTotal($cashRows, $values);
        if ($total <= 0) {
            return;
        }
        [$prefix, $label, $number] = $this->payableLabel($order);
        $refundToCustomer = $record->direction === PaymentRecord::DIRECTION_IN;

        $this->createCashTransaction(
            $refundToCustomer ? 'expense' : 'income',
            $total,
            $prefix . '-payment-reversal',
            "Pembalikan pembayaran cash {$label} {$number}",
            $order,
            $record,
            $userId,
            $cashRows,
            $values,
            $refundToCustomer ? 'out' : 'in'
        );
        $this->applyDrawerDelta($cashRows, $refundToCustomer ? -1 : 1);
    }

    private function createCashTransaction(string $type, int $amount, string $source, string $description, Model $order, PaymentRecord $record, ?int $userId, array $rows, array $values, string $itemDirection): void
    {
        $meta = [
            'payable_type' => $order::class,
            'payable_id' => $order->id,
            'payment_record_id' => $record->id,
            'applied_amount' => (int) $record->applied_amount,
            'received_total' => abs((int) $record->cash_received),
            'change_amount' => (int) $record->change_amount,
        ];
        if ($order instanceof ServiceOrder) {
            $meta['service_order_id'] = $order->id;
            $meta['order_number'] = $order->order_number;
        } elseif ($order instanceof PartSale) {
            $meta['part_sale_id'] = $order->id;
            $meta['sale_number'] = $order->sale_number;
        } elseif ($order instanceof PartPurchase) {
            $meta['part_purchase_id'] = $order->id;
            $meta['purchase_number'] = $order->purchase_number;
        }

        $transaction = CashTransaction::create([
            'transaction_type' => $type,
            'amount' => $amount,
            'source' => $source,
            'description' => $description,
            'meta' => $meta,
            'happened_at' => Carbon::now('Asia/Jakarta'),
            'created_by' => $userId,
        ]);

        foreach ($rows as $denominationId => $quantity) {
            if ($quantity <= 0) {
                continue;
            }
            CashTransactionItem::create([
                'cash_transaction_id' => $transaction->id,
                'denomination_id' => $denominationId,
                'direction' => $itemDirection,
                'quantity' => $quantity,
                'line_total' => $values[$denominationId] * $quantity,
            ]);
        }
    }

    /** Kunci baris laci; buat baris kosong untuk pecahan yang terlibat. */
    private function lockDrawer(array $denominationIds): array
    {
        foreach ($denominationIds as $denominationId) {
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

    private function drawerAvailableByValue(array $drawer): array
    {
        $values = CashDenomination::query()->pluck('value', 'id');
        $available = [];
        foreach ($drawer as $denominationId => $row) {
            $value = (int) ($values[$denominationId] ?? 0);
            if ($value > 0) {
                $available[$value] = ($available[$value] ?? 0) + (int) $row->quantity;
            }
        }

        return $available;
    }

    private function applyDrawerDelta(array $rows, int $sign): void
    {
        foreach ($rows as $denominationId => $quantity) {
            if ($quantity <= 0) {
                continue;
            }
            $drawer = CashDrawerDenomination::query()
                ->where('denomination_id', $denominationId)
                ->lockForUpdate()
                ->first()
                ?? CashDrawerDenomination::create([
                    'denomination_id' => $denominationId,
                    'quantity' => 0,
                ]);
            $newQuantity = (int) $drawer->quantity + $sign * $quantity;
            if ($newQuantity < 0) {
                $this->fail('received_denominations', 'Stok kas pecahan tidak mencukupi untuk transaksi ini.');
            }
            $drawer->update(['quantity' => $newQuantity]);
        }
    }

    private function suggestionRows(array $suggestion): array
    {
        $valueToId = CashDenomination::query()->pluck('id', 'value');
        $rows = [];
        foreach ($suggestion['items'] as $item) {
            $denominationId = (int) ($valueToId[(int) $item['value']] ?? 0);
            if ($denominationId > 0) {
                $rows[$denominationId] = ($rows[$denominationId] ?? 0) + (int) $item['quantity'];
            }
        }

        return $rows;
    }

    /** Pengembalian dari supplier memakai pecahan pembayaran aslinya. */
    private function originalCashRows(PaymentRecord $original, int $amount): array
    {
        $available = [];
        foreach (($original->meta['cash_breakdown'] ?? []) as $row) {
            $value = (int) ($row['value'] ?? 0);
            if ($value > 0) {
                $available[$value] = ($available[$value] ?? 0) + (int) ($row['quantity'] ?? 0);
            }
        }
        // Pecahan yang sudah dikembalikan reversal sebelumnya tidak
        // boleh dipakai lagi untuk reversal berikutnya.
        foreach (PaymentRecord::query()->where('reversal_of_id', $original->id)->get() as $reversal) {
            foreach (($reversal->meta['cash_breakdown'] ?? []) as $row) {
                $value = (int) ($row['value'] ?? 0);
                if ($value > 0) {
                    $available[$value] = max(0, ($available[$value] ?? 0) - (int) ($row['quantity'] ?? 0));
                }
            }
        }
        $suggestion = $this->changeSuggestion->suggest($amount, $available);
        if (!$suggestion['exact']) {
            $this->fail('paid_amount', 'Pecahan pembayaran asli tidak bisa membentuk pengembalian supplier pas ' . $this->rupiah($amount) . '. Catat koreksinya lewat kas manual agar komposisi laci jujur.');
        }

        return $this->suggestionRows($suggestion);
    }

    private function validatedChangeClaimRows(array $rows, int $change): array
    {
        $values = $this->denominationValues(array_keys($rows));
        if ($this->rowsTotal($rows, $values) !== $change) {
            $this->fail('change_denominations', 'Total pecahan kembalian harus sama dengan kembalian ' . $this->rupiah($change) . '.');
        }

        return $rows;
    }

    private function denominationValues(array $denominationIds): array
    {
        if ($denominationIds === []) {
            return [];
        }
        $values = CashDenomination::query()
            ->whereIn('id', $denominationIds)
            ->pluck('value', 'id')
            ->map(fn ($value) => (int) $value)
            ->all();
        foreach ($denominationIds as $denominationId) {
            if (!isset($values[$denominationId]) || $values[$denominationId] <= 0) {
                $this->fail('received_denominations', 'Pecahan kas yang dipilih tidak ditemukan.');
            }
        }

        return $values;
    }

    private function rowsTotal(array $rows, array $values): int
    {
        $total = 0;
        foreach ($rows as $denominationId => $quantity) {
            $total += (int) ($values[$denominationId] ?? 0) * (int) $quantity;
        }

        return $total;
    }

    private function breakdownRows(array $rows, array $values): array
    {
        $breakdown = [];
        foreach ($rows as $denominationId => $quantity) {
            if ($quantity > 0) {
                $breakdown[] = [
                    'denomination_id' => (int) $denominationId,
                    'value' => (int) ($values[$denominationId] ?? 0),
                    'quantity' => (int) $quantity,
                ];
            }
        }

        return $breakdown;
    }

    /**
     * Simpan header dengan ringkasan payment_meta dari buku pembayaran.
     * Info lama yang tidak terkait pembayaran dipertahankan; kunci
     * ringkasan selalu dihitung server, termasuk payment_received_at.
     */
    private function saveHeader(Model $order, array $inputMeta): void
    {
        $records = PaymentRecord::query()
            ->where('payable_type', $order::class)
            ->where('payable_id', $order->id)
            ->orderBy('id')
            ->get();

        $rows = [];
        $nonCashTotal = 0;
        $cashReceivedTotal = 0;
        $changeTotal = 0;
        $manualRoundingTotal = 0;
        foreach ($records as $record) {
            $nonCashTotal += (int) $record->non_cash_amount;
            $cashReceivedTotal += (int) $record->cash_received;
            $changeTotal += (int) $record->change_amount;
            $manualRoundingTotal += (int) $record->manual_rounding_amount;
            $sign = (int) $record->applied_amount < 0 ? -1 : 1;
            foreach (($record->meta['cash_breakdown'] ?? []) as $row) {
                $denominationId = (int) ($row['denomination_id'] ?? 0);
                if ($denominationId > 0) {
                    $rows[$denominationId] = ($rows[$denominationId] ?? 0)
                        + $sign * (int) ($row['quantity'] ?? 0);
                }
            }
        }
        $rows = array_filter($rows, fn ($quantity) => $quantity > 0);
        $values = $this->denominationValues(array_keys($rows));

        $oldMeta = is_array($order->payment_meta) ? $order->payment_meta : [];
        $meta = array_merge($oldMeta, $inputMeta);
        $meta['payment_method'] = $order->payment_method;
        $meta['non_cash_method'] = $order->transfer_destination ?: '';
        $meta['non_cash_amount'] = max(0, $nonCashTotal);
        $meta['cash_breakdown'] = $this->breakdownRows($rows, $values);
        $meta['cash_received_total'] = max(0, $cashReceivedTotal);
        $meta['cash_given_total'] = max(0, $cashReceivedTotal);
        $meta['cash_change_amount'] = max(0, $changeTotal);
        $meta['total_due'] = max(0, (int) $order->grand_total);
        $meta['total_paid'] = max(0, (int) $order->paid_amount);
        $meta['manual_rounding_enabled'] = $manualRoundingTotal > 0
            || !empty($inputMeta['manual_rounding_enabled']);
        $meta['payable_total_after_manual_rounding'] = max(0, (int) $order->grand_total);
        if ((int) $order->paid_amount > 0) {
            $meta['payment_received_at'] = Carbon::now('Asia/Jakarta')->toIso8601String();
        } else {
            unset($meta['payment_received_at']);
        }

        $order->payment_meta = $meta;
        $order->applyPaymentSettlementStatus();
        $order->save();
    }

    private function payableLabel(Model $order): array
    {
        return match (true) {
            $order instanceof ServiceOrder => ['service-order', 'service order', $order->order_number],
            $order instanceof PartSale => ['part-sale', 'penjualan', $order->sale_number],
            $order instanceof PartPurchase => ['part-purchase', 'pembelian', $order->purchase_number],
            default => ['payment', 'transaksi', '#' . $order->id],
        };
    }

    private function lockPayable(Model $payable): Model
    {
        if (!$payable->exists || $payable->id === null) {
            $this->fail('applied_amount', 'Transaksi pembayaran tidak ditemukan.');
        }

        return $payable::query()->lockForUpdate()->findOrFail($payable->id);
    }

    private function syncBack(Model $original, Model $worked): void
    {
        $original->setRawAttributes($worked->getAttributes(), true);
        $original->exists = true;
    }

    private function rupiah(int $amount): string
    {
        return 'Rp ' . number_format($amount, 0, ',', '.');
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => [$message]]);
    }
}
