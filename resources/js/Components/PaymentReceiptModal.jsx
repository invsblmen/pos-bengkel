import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconAdjustmentsHorizontal, IconCash, IconCheck, IconCreditCard, IconMinus, IconPlus, IconReceipt, IconRefresh, IconX } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import { useHttp } from '@inertiajs/react';
import Modal from '@/Components/Dashboard/Modal';
import { formatCurrency } from '@/Utils/format';
import { DenominationChip, denominationRowStyle } from '@/Components/DenominationAccent';

// Daftar metode non-tunai yang berlaku sekarang. Tanpa nama bank/rekening:
// tujuan rekening tidak dicatat di sini agar tidak mengarang data.
const nonCashMethods = [
    { value: 'qris', label: 'QRIS' },
    { value: 'transfer', label: 'Transfer Bank' },
    { value: 'edc', label: 'EDC' },
];

const toInt = (value) => Number.parseInt(value || 0, 10) || 0;
const MANUAL_ROUNDING_DENOMINATION = 500;

const roundDownToDenomination = (amount = 0, denomination = MANUAL_ROUNDING_DENOMINATION) => {
    const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
    const safeDenomination = Math.max(1, Number(denomination) || MANUAL_ROUNDING_DENOMINATION);

    return Math.floor(safeAmount / safeDenomination) * safeDenomination;
};

// Nilai lama per bank dipetakan ke metode umum yang berlaku sekarang.
const normalizeNonCashMethod = (value = '') => {
    if (value.startsWith('transfer')) return 'transfer';
    if (value.startsWith('edc')) return 'edc';
    if (value === 'bni' || value === 'bca' || value === 'bri') return 'transfer';
    return value;
};

const newIdempotencyKey = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

export default function PaymentReceiptModal({
    show = false,
    onClose = () => {},
    onConfirm = () => {},
    totalAmount = 0,
    cashDenominations = [],
    initialPayment = {},
    direction = 'receive',
    serverError = '',
    errors = {},
}) {
    const isPay = direction === 'pay';
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [transferDestination, setTransferDestination] = useState('');
    const [nonCashAmount, setNonCashAmount] = useState(0);
    const [cashQuantities, setCashQuantities] = useState({});
    const [changeQuantities, setChangeQuantities] = useState({});
    const [cashSuggestion, setCashSuggestion] = useState(null);
    const [suggestionAccepted, setSuggestionAccepted] = useState(false);
    const [manualRoundingEnabled, setManualRoundingEnabled] = useState(false);
    const [cashNote, setCashNote] = useState('');
    const [formError, setFormError] = useState('');
    const [loadingSuggestion, setLoadingSuggestion] = useState(false);
    const idempotencyKeyRef = useRef('');
    const wasShownRef = useRef(false);
    const suggestionTokenRef = useRef(0);
    const suggestionHttp = useHttp({});

    const denominationList = useMemo(() => {
        return [...(cashDenominations || [])].sort((left, right) => Number(right.value) - Number(left.value));
    }, [cashDenominations]);

    // Inisialisasi hanya saat modal dibuka, bukan setiap render induk,
    // agar isian kasir tidak ter-reset oleh props inline pemanggil.
    useEffect(() => {
        if (!show) {
            wasShownRef.current = false;
            return;
        }
        if (wasShownRef.current) return;
        wasShownRef.current = true;
        idempotencyKeyRef.current = newIdempotencyKey();

        const meta = initialPayment.payment_meta || {};
        const breakdown = Array.isArray(meta.cash_breakdown) ? meta.cash_breakdown : [];
        const changeBreakdown = Array.isArray(meta.change_breakdown) ? meta.change_breakdown : [];
        const nextQuantities = {};
        const nextChangeQuantities = {};

        denominationList.forEach((denomination) => {
            const match = breakdown.find((item) => Number(item.denomination_id) === Number(denomination.id));
            nextQuantities[denomination.id] = Number(match?.quantity || 0);
            const changeMatch = changeBreakdown.find((item) => Number(item.denomination_id) === Number(denomination.id));
            nextChangeQuantities[denomination.id] = Number(changeMatch?.quantity || 0);
        });

        setPaymentMethod(initialPayment.payment_method || 'cash');
        setTransferDestination(normalizeNonCashMethod(initialPayment.transfer_destination || meta.non_cash_method || ''));
        // Nominal non-tunai tidak diisi penuh otomatis: DP sebagian sah,
        // kasir mengisi nominal yang benar-benar diterima/dibayarkan.
        setNonCashAmount(Number(meta.non_cash_amount ?? initialPayment.non_cash_amount ?? 0));
        setCashQuantities(nextQuantities);
        setChangeQuantities(nextChangeQuantities);
        setCashSuggestion(isPay ? null : (meta.cash_change_suggestion || null));
        setSuggestionAccepted(isPay ? false : Boolean(meta.cash_change_suggestion_accepted));
        setManualRoundingEnabled(Boolean(meta.manual_rounding_enabled));
        setCashNote('');
        setFormError('');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    const roundedPayableAmount = useMemo(() => {
        if (!manualRoundingEnabled || paymentMethod === 'credit') {
            return Number(totalAmount || 0);
        }

        return roundDownToDenomination(totalAmount, MANUAL_ROUNDING_DENOMINATION);
    }, [manualRoundingEnabled, paymentMethod, totalAmount]);

    const manualRoundingAdjustment = roundedPayableAmount - Number(totalAmount || 0);
    const manualRoundingDiscount = Math.max(0, Number(totalAmount || 0) - roundedPayableAmount);

    const cashBreakdown = useMemo(() => {
        return denominationList
            .map((denomination) => ({
                denomination_id: denomination.id,
                value: Number(denomination.value || 0),
                quantity: toInt(cashQuantities[denomination.id]),
            }))
            .filter((row) => row.quantity > 0);
    }, [cashQuantities, denominationList]);

    const cashReceivedTotal = useMemo(() => {
        return cashBreakdown.reduce((total, row) => total + row.value * row.quantity, 0);
    }, [cashBreakdown]);

    const changeBreakdown = useMemo(() => denominationList
        .map((denomination) => ({
            denomination_id: denomination.id,
            value: Number(denomination.value || 0),
            quantity: toInt(changeQuantities[denomination.id]),
        }))
        .filter((row) => row.quantity > 0), [changeQuantities, denominationList]);
    const changeClaimTotal = useMemo(
        () => changeBreakdown.reduce((total, row) => total + row.value * row.quantity, 0),
        [changeBreakdown],
    );

    const cashDueAmount = useMemo(() => {
        if (paymentMethod === 'cash') {
            return Number(roundedPayableAmount || 0);
        }

        if (paymentMethod === 'mixed') {
            return Math.max(0, Number(roundedPayableAmount || 0) - Number(nonCashAmount || 0));
        }

        return 0;
    }, [nonCashAmount, paymentMethod, roundedPayableAmount]);

    const nonCashApplied = paymentMethod === 'cash'
        ? 0
        : Math.min(Number(nonCashAmount || 0), Number(roundedPayableAmount || 0));
    const cashApplied = paymentMethod === 'credit'
        ? 0
        : Math.min(cashReceivedTotal, cashDueAmount);
    const totalPaidAmount = Math.min(nonCashApplied + cashApplied, Number(roundedPayableAmount || 0));

    const cashChangeAmount = paymentMethod === 'credit' ? 0 : Math.max(0, cashReceivedTotal - cashDueAmount);
    const remainingAmount = Math.max(0, Number(roundedPayableAmount || 0) - totalPaidAmount);
    const changeNotExact = !isPay && cashChangeAmount > 0 && cashSuggestion && !cashSuggestion.exact;
    const overDrawerStock = isPay && cashBreakdown.some((row) => {
        const denomination = denominationList.find((item) => Number(item.id) === Number(row.denomination_id));
        return denomination && row.quantity > toInt(denomination.quantity);
    });

    const toggleManualRounding = () => {
        setManualRoundingEnabled((previous) => !previous);
        setSuggestionAccepted(false);
        setFormError('');
    };

    const updateCashQuantity = (denominationId, delta) => {
        setSuggestionAccepted(false);
        setFormError('');
        setCashQuantities((previous) => ({
            ...previous,
            [denominationId]: Math.max(0, toInt(previous[denominationId]) + delta),
        }));
    };

    const setCashQuantity = (denominationId, value) => {
        setSuggestionAccepted(false);
        setFormError('');
        setCashQuantities((previous) => ({
            ...previous,
            [denominationId]: Math.max(0, toInt(value)),
        }));
    };

    const setChangeQuantity = (denominationId, value) => {
        setFormError('');
        setChangeQuantities((previous) => ({
            ...previous,
            [denominationId]: Math.max(0, toInt(value)),
        }));
    };

    // Tambah nominal cepat sebagai pecahan: pakai lembar bernilai sama bila
    // ada, selain itu pecah serakah dari pecahan terbesar yang tersedia.
    const addQuickCash = (amount) => {
        setSuggestionAccepted(false);
        setFormError('');
        setCashQuantities((previous) => {
            const next = { ...previous };
            let remaining = amount;
            denominationList.forEach((denomination) => {
                const value = Number(denomination.value || 0);
                if (value <= 0 || remaining <= 0) return;
                const count = Math.floor(remaining / value);
                if (count > 0) {
                    next[denomination.id] = toInt(next[denomination.id]) + count;
                    remaining -= count * value;
                }
            });
            return next;
        });
    };

    // Isi pecahan pas kebutuhan cash yang belum tertutup.
    const fillExactCash = () => {
        const needed = Math.max(0, cashDueAmount - cashReceivedTotal);
        if (needed <= 0) return;
        addQuickCash(needed);
    };

    const clearCash = () => {
        setSuggestionAccepted(false);
        setCashQuantities({});
    };

    useEffect(() => {
        if (!show || isPay) return undefined;

        const timer = setTimeout(async () => {
            if (paymentMethod === 'credit' || cashDueAmount <= 0 || cashReceivedTotal <= cashDueAmount) {
                setCashSuggestion(null);
                setSuggestionAccepted(false);
                setCashNote(
                    cashReceivedTotal > 0 && cashReceivedTotal < cashDueAmount
                        ? `Cash masih kurang ${formatCurrency(cashDueAmount - cashReceivedTotal)} dari kebutuhan cash; sisanya tercatat sebagai sisa tagihan (DP).`
                        : ''
                );
                return;
            }

            const token = ++suggestionTokenRef.current;
            setLoadingSuggestion(true);
            let serverMessage = '';
            try {
                suggestionHttp.transform(() => ({
                    total_due: cashDueAmount,
                    received: cashBreakdown.map((row) => ({
                        denomination_id: row.denomination_id,
                        quantity: row.quantity,
                    })),
                }));
                const data = await suggestionHttp.post(route('cash-management.change.suggest'), {
                    onHttpException: (response) => {
                        try { serverMessage = JSON.parse(response.data)?.message || ''; } catch { serverMessage = ''; }
                    },
                });

                if (token !== suggestionTokenRef.current) return;
                const suggestion = data?.suggestion || null;
                setCashSuggestion(suggestion);
                setSuggestionAccepted(false);
                setCashNote(suggestion?.exact
                    ? 'Kembalian bisa disiapkan pas dari stok laci.'
                    : 'Kembalian pas tidak cukup dari stok laci.');
            } catch (error) {
                if (token !== suggestionTokenRef.current) return;
                setCashSuggestion(null);
                setSuggestionAccepted(false);
                setCashNote(serverMessage || 'Gagal menghitung saran kembalian.');
            } finally {
                if (token === suggestionTokenRef.current) setLoadingSuggestion(false);
            }
        }, 250);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, cashBreakdown, cashDueAmount, cashReceivedTotal, paymentMethod]);

    const fail = (message) => {
        setFormError(message);
        toast.error(message);
    };

    const handleConfirm = () => {
        if (paymentMethod !== 'cash' && !transferDestination) {
            fail('Pilih metode non-tunai (QRIS, transfer, atau EDC) terlebih dahulu.');
            return;
        }

        if (paymentMethod !== 'cash' && Number(nonCashAmount || 0) <= 0) {
            fail('Isi nominal non-tunai yang benar-benar diterima/dibayarkan. DP sebagian boleh, tidak harus penuh.');
            return;
        }

        if (Number(nonCashAmount || 0) > Number(roundedPayableAmount || 0)) {
            fail(`Nominal non-tunai melebihi tagihan ${formatCurrency(roundedPayableAmount)}. Kurangi nominalnya.`);
            return;
        }

        if (paymentMethod !== 'credit' && cashBreakdown.length === 0) {
            fail(isPay
                ? 'Isi pecahan uang yang diserahkan ke supplier. Jumlah tiap pecahan harus pasti.'
                : 'Isi pecahan uang yang diterima. Jumlah tiap pecahan harus pasti.');
            return;
        }

        if (paymentMethod === 'mixed' && cashDueAmount <= 0) {
            fail('Nominal non-tunai sudah menutup seluruh tagihan. Pakai metode Non-Tunai, atau kurangi nominal non-tunai untuk campuran.');
            return;
        }

        if (overDrawerStock) {
            fail('Pecahan yang diserahkan melebihi stok laci. Periksa jumlah tiap pecahan.');
            return;
        }

        if (changeNotExact) {
            fail('Kembalian tidak bisa disiapkan pas dari stok laci, server akan menolak pembayaran ini. Tukar pecahan dulu, minta pecahan lain, atau aktifkan pembulatan manual.');
            return;
        }

        if (isPay && cashChangeAmount > 0 && changeClaimTotal !== cashChangeAmount) {
            fail(`Isi pecahan kembalian fisik dari supplier sampai pas ${formatCurrency(cashChangeAmount)}. Sekarang terisi ${formatCurrency(changeClaimTotal)}.`);
            return;
        }

        if (totalPaidAmount <= 0) {
            fail('Belum ada nominal pembayaran yang bisa disimpan.');
            return;
        }

        setFormError('');
        const paymentRecords = [];
        if (paymentMethod !== 'credit') {
            paymentRecords.push({
                method: 'cash',
                amount: cashApplied,
                cash_received_total: cashReceivedTotal,
                cash_change_amount: cashChangeAmount,
                cash_breakdown: cashBreakdown,
                change_breakdown: isPay ? changeBreakdown : [],
            });
        }
        if (paymentMethod !== 'cash') {
            paymentRecords.push({
                method: transferDestination,
                amount: nonCashApplied,
            });
        }

        onConfirm({
            payment_method: paymentMethod,
            transfer_destination: paymentMethod === 'cash' ? '' : transferDestination,
            paid_amount: totalPaidAmount,
            applied_amount: totalPaidAmount,
            non_cash_amount: nonCashApplied,
            idempotency_key: idempotencyKeyRef.current,
            payment_records: paymentRecords,
            change_denominations: isPay ? changeBreakdown : [],
            payment_meta: {
                payment_method: paymentMethod,
                idempotency_key: idempotencyKeyRef.current,
                payment_records: paymentRecords,
                cash_breakdown: cashBreakdown,
                cash_received_total: cashReceivedTotal,
                cash_due_amount: cashDueAmount,
                cash_change_amount: cashChangeAmount,
                change_breakdown: isPay ? changeBreakdown : [],
                cash_change_suggestion: cashSuggestion,
                cash_change_suggestion_accepted: suggestionAccepted,
                manual_rounding_enabled: manualRoundingEnabled,
                manual_rounding_denomination: manualRoundingEnabled ? MANUAL_ROUNDING_DENOMINATION : null,
                manual_rounding_adjustment: manualRoundingAdjustment,
                payable_total_after_manual_rounding: roundedPayableAmount,
                non_cash_method: paymentMethod === 'cash' ? '' : transferDestination,
                non_cash_amount: nonCashApplied,
                total_due: Number(totalAmount || 0),
                total_paid: totalPaidAmount,
                remaining_amount: remainingAmount,
            },
        });
    };

    const applySuggestion = () => {
        if (!cashSuggestion?.items?.length) return;
        setSuggestionAccepted(true);
        setCashNote('Saran kembalian ditandai untuk disiapkan. Uang diterima tidak berubah.');
    };

    const serverMessages = [
        serverError,
        ...(errors && typeof errors === 'object' ? Object.values(errors).flat() : []),
    ].filter(Boolean);

    const balanceTitle = cashChangeAmount > 0
        ? 'Kembalian'
        : remainingAmount > 0
            ? (isPay ? 'Sisa Pembayaran' : 'Sisa Tagihan')
            : 'Lunas Pas';
    const balanceValue = cashChangeAmount > 0 ? cashChangeAmount : remainingAmount;
    const balanceHint = cashChangeAmount > 0
        ? (isPay ? 'Kelebihan yang dikembalikan supplier.' : 'Siapkan dari laci sesuai saran kembalian.')
        : remainingAmount > 0
            ? 'Tercatat sebagai uang muka (DP), tagihan belum lunas.'
            : 'Tidak ada sisa dan tidak ada kembalian.';

    return (
        <Modal show={show} onClose={onClose} maxWidth="5xl" scrollable={false}>
            <div className="flex max-h-[calc(100vh-5rem)] flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
                <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
                    <div>
                        <div className="flex items-center gap-2">
                            <IconReceipt size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{isPay ? 'Pembayaran ke Supplier' : 'Terima Pembayaran'}</h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isPay
                                ? 'Jumlah tiap pecahan harus pasti. DP sebagian boleh, sisanya tercatat sebagai utang supplier.'
                                : 'Jumlah tiap pecahan harus pasti. DP sebagian boleh, sisanya tercatat sebagai sisa tagihan.'}
                        </p>
                    </div>
                    <button aria-label="Tutup" type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800">
                        <IconX size={18} aria-hidden="true" />
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {(formError || serverMessages.length > 0) && (
                        <div role="alert" className="mb-4 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700 dark:border-danger-900/50 dark:bg-danger-950/30 dark:text-danger-200">
                            {formError && <p>{formError}</p>}
                            {serverMessages.map((message, index) => (
                                <p key={index}>{message}</p>
                            ))}
                        </div>
                    )}

                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.85fr)]">
                        <div className="space-y-5">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <div className="mb-3">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Metode Pembayaran</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">Pilih cara bayar sebelum mengisi nominal.</p>
                                </div>
                                <div className="grid grid-cols-3 gap-3" role="group" aria-label="Metode pembayaran">
                                    {[
                                        { value: 'cash', label: 'Cash', description: isPay ? 'Serahkan uang fisik' : 'Terima uang fisik', icon: IconCash },
                                        { value: 'credit', label: 'Non-Tunai', description: 'QRIS / transfer / EDC', icon: IconCreditCard },
                                        { value: 'mixed', label: 'Campuran', description: 'Cash + non-tunai', icon: IconRefresh },
                                    ].map((option) => {
                                        const Icon = option.icon;
                                        const active = paymentMethod === option.value;

                                        return (
                                            <button
                                                key={option.value}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => {
                                                    setSuggestionAccepted(false);
                                                    setFormError('');
                                                    if (option.value === 'credit') {
                                                        setManualRoundingEnabled(false);
                                                    }
                                                    setPaymentMethod(option.value);
                                                }}
                                                className={`min-h-11 rounded-xl border p-4 text-left transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                                                    active
                                                        ? 'border-slate-900 bg-slate-100 text-slate-900 shadow-xs dark:border-slate-50 dark:bg-slate-800 dark:text-slate-50'
                                                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-900'
                                                }`}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <div className={`rounded-lg p-2 ${active ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'bg-white text-slate-500 dark:bg-slate-900 dark:text-slate-300'}`}>
                                                        <Icon size={18} aria-hidden="true" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold">{option.label}</p>
                                                        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{option.description}</p>
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {(paymentMethod === 'credit' || paymentMethod === 'mixed') && (
                                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                    <div className="mb-4">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pembayaran Non-Tunai</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Nominal selalu diisi manual sesuai yang benar-benar {isPay ? 'dibayarkan' : 'diterima'}, tidak otomatis penuh. DP sebagian boleh.
                                        </p>
                                    </div>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <div>
                                            <label htmlFor="payment-non-cash-method" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">Metode Non-Tunai</label>
                                            <select
                                                id="payment-non-cash-method"
                                                value={transferDestination}
                                                onChange={(event) => { setTransferDestination(event.target.value); setFormError(''); }}
                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs outline-hidden focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            >
                                                <option value="">Pilih metode</option>
                                                {nonCashMethods.map((method) => (
                                                    <option key={method.value} value={method.value}>
                                                        {method.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label htmlFor="payment-non-cash-amount" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">Nominal Non-Tunai (Rp)</label>
                                            <div className="flex gap-2">
                                                <input
                                                    id="payment-non-cash-amount"
                                                    type="number"
                                                    min="0"
                                                    max={roundedPayableAmount}
                                                    value={nonCashAmount || ''}
                                                    placeholder="0"
                                                    onChange={(event) => { setNonCashAmount(toInt(event.target.value)); setFormError(''); }}
                                                    className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 shadow-xs outline-hidden focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setNonCashAmount(Math.max(0, Number(roundedPayableAmount || 0) - cashApplied))}
                                                    className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    Pas Tagihan
                                                </button>
                                            </div>
                                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                {paymentMethod === 'mixed'
                                                    ? `Sisa yang harus ditutup cash: ${formatCurrency(cashDueAmount)}.`
                                                    : `Tagihan ${formatCurrency(roundedPayableAmount)}. Isi sebagian untuk DP.`}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {paymentMethod !== 'credit' && (
                                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className={`rounded-lg p-2 ${manualRoundingEnabled ? 'bg-warning-500 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'}`}>
                                                <IconAdjustmentsHorizontal size={18} aria-hidden="true" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pembulatan Manual Pembayaran</p>
                                                <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">
                                                    Satu-satunya pembulatan pembayaran: tagihan dibulatkan turun ke kelipatan {formatCurrency(MANUAL_ROUNDING_DENOMINATION)} bila pecahan kecil tidak tersedia.
                                                    Ini berbeda dari pembulatan tagihan Rp 100 yang sudah termasuk di total tagihan.
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            aria-pressed={manualRoundingEnabled}
                                            onClick={toggleManualRounding}
                                            className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                                                manualRoundingEnabled
                                                    ? 'border-warning-500 bg-warning-500 text-white'
                                                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            {manualRoundingEnabled ? <IconCheck size={14} aria-hidden="true" /> : null}
                                            {manualRoundingEnabled ? 'Pembulatan aktif' : 'Bulatkan'}
                                        </button>
                                    </div>

                                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                                        <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950">
                                            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">{isPay ? 'Total Asli' : 'Tagihan Asli'}</p>
                                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(totalAmount)}</p>
                                        </div>
                                        <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950">
                                            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Dipakai Bayar</p>
                                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(roundedPayableAmount)}</p>
                                        </div>
                                        <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950">
                                            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Penyesuaian</p>
                                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                {manualRoundingDiscount > 0 ? `-${formatCurrency(manualRoundingDiscount)}` : formatCurrency(0)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {paymentMethod !== 'credit' && (
                                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{isPay ? 'Pecahan Uang Diberikan' : 'Pecahan Uang Diterima'}</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Pecahan cash tetap wajib diisi pasti, termasuk untuk DP. Stok laci tampil di tiap pecahan.
                                            </p>
                                        </div>
                                        <div className="rounded-xl bg-slate-100 px-4 py-3 text-right dark:bg-slate-800">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Cash</p>
                                            <p className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(cashReceivedTotal)}</p>
                                        </div>
                                    </div>

                                    <div className="mb-4 flex flex-wrap gap-2">
                                        <button type="button" onClick={() => addQuickCash(50000)} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Tambah Rp 50.000
                                        </button>
                                        <button type="button" onClick={() => addQuickCash(100000)} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Tambah Rp 100.000
                                        </button>
                                        <button type="button" onClick={fillExactCash} disabled={cashDueAmount - cashReceivedTotal <= 0} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Pas Tagihan Cash
                                        </button>
                                        <button type="button" onClick={clearCash} disabled={cashReceivedTotal <= 0} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Kosongkan
                                        </button>
                                    </div>

                                    {denominationList.length === 0 ? (
                                        <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">
                                            Data pecahan kas belum tersedia. Periksa master pecahan di Akuntansi Kas.
                                        </p>
                                    ) : (
                                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                            {denominationList.map((denomination) => {
                                                const quantity = toInt(cashQuantities[denomination.id]);
                                                const drawerStock = toInt(denomination.quantity);
                                                const overStock = isPay && quantity > drawerStock;

                                                return (
                                                    <div key={denomination.id} style={denominationRowStyle(denomination.value, quantity > 0 && !overStock)} className={`denom-accent-row rounded-xl border p-4 pl-5 ${overStock ? 'border-danger-300 bg-danger-50 dark:border-danger-900/60 dark:bg-danger-950/20' : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950'}`}>
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div>
                                                                <p className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50"><DenominationChip value={denomination.value} />{formatCurrency(denomination.value)}</p>
                                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Stok laci {drawerStock} lembar</p>
                                                            </div>
                                                            {quantity > 0 && (
                                                                <span className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold tabular-nums text-slate-600 shadow-xs dark:bg-slate-900 dark:text-slate-300">
                                                                    {formatCurrency(Number(denomination.value) * quantity)}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="mt-4 flex items-center justify-between gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => updateCashQuantity(denomination.id, -1)}
                                                                disabled={quantity <= 0}
                                                                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                aria-label={`Kurangi ${formatCurrency(denomination.value)}`}
                                                            >
                                                                <IconMinus size={16} aria-hidden="true" />
                                                            </button>

                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={quantity || ''}
                                                                placeholder="0"
                                                                onChange={(event) => setCashQuantity(denomination.id, event.target.value)}
                                                                aria-label={`Jumlah lembar ${formatCurrency(denomination.value)}`}
                                                                className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-center text-base font-semibold tabular-nums text-slate-900 shadow-xs outline-hidden focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
                                                            />

                                                            <button
                                                                type="button"
                                                                onClick={() => updateCashQuantity(denomination.id, 1)}
                                                                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                aria-label={`Tambah ${formatCurrency(denomination.value)}`}
                                                            >
                                                                <IconPlus size={16} aria-hidden="true" />
                                                            </button>
                                                        </div>
                                                        {overStock && (
                                                            <p className="mt-2 text-xs text-danger-600 dark:text-danger-300">Melebihi stok laci.</p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {loadingSuggestion && (
                                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">Menghitung saran kembalian...</p>
                                    )}

                                    {cashNote && !cashSuggestion && (
                                        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400" aria-live="polite">{cashNote}</p>
                                    )}


                                    {isPay && cashChangeAmount > 0 && (
                                        <div className="mt-4 rounded-xl border border-warning-300 bg-warning-50 p-4 dark:border-warning-900/60 dark:bg-warning-950/20">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pecahan Kembalian dari Supplier</p>
                                                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                                        Catat lembar fisik yang benar-benar kembali ke laci. Total harus pas {formatCurrency(cashChangeAmount)}; sekarang {formatCurrency(changeClaimTotal)}.
                                                    </p>
                                                </div>
                                                <span className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${changeClaimTotal === cashChangeAmount ? 'bg-success-100 text-success-700 dark:bg-success-950/40 dark:text-success-300' : 'bg-white text-warning-800 dark:bg-slate-900 dark:text-warning-300'}`}>
                                                    {changeClaimTotal === cashChangeAmount ? 'Pas' : `Selisih ${formatCurrency(Math.abs(cashChangeAmount - changeClaimTotal))}`}
                                                </span>
                                            </div>
                                            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                                {denominationList.map((denomination) => (
                                                    <label key={`change-${denomination.id}`} style={denominationRowStyle(denomination.value, toInt(changeQuantities[denomination.id]) > 0)} className="denom-accent-row flex items-center justify-between gap-3 rounded-lg bg-white py-2 pl-4 pr-3 shadow-xs dark:bg-slate-900">
                                                        <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200"><DenominationChip value={denomination.value} />{formatCurrency(denomination.value)}</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={toInt(changeQuantities[denomination.id]) || ''}
                                                            placeholder="0"
                                                            onChange={(event) => setChangeQuantity(denomination.id, event.target.value)}
                                                            aria-label={`Kembalian supplier ${formatCurrency(denomination.value)}`}
                                                            className="h-10 w-20 rounded-lg border border-slate-300 bg-white px-2 text-center font-semibold tabular-nums text-slate-900 shadow-xs outline-hidden focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                        />
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {cashSuggestion && !isPay && (
                                        <div className={`mt-4 rounded-xl border p-4 ${changeNotExact ? 'border-warning-300 bg-warning-50 dark:border-warning-900/60 dark:bg-warning-950/20' : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950'}`}>
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Saran Kembalian {formatCurrency(cashChangeAmount)}</p>
                                                    <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                                                        {changeNotExact
                                                            ? 'Saran ini tidak pas. Server akan menolak pembayaran bila kembalian tidak bisa disiapkan pas, jadi tukar pecahan dulu, minta pecahan lain, atau aktifkan pembulatan manual.'
                                                            : 'Pecahan yang perlu dikeluarkan dari laci. Uang diterima tetap tidak berubah.'}
                                                    </p>
                                                </div>
                                                {!changeNotExact && (
                                                    <button
                                                        type="button"
                                                        onClick={applySuggestion}
                                                        aria-pressed={suggestionAccepted}
                                                        className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                                                            suggestionAccepted
                                                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        {suggestionAccepted ? <IconCheck size={14} aria-hidden="true" /> : null}
                                                        {suggestionAccepted ? 'Saran dipakai' : 'Pakai untuk kembalian'}
                                                    </button>
                                                )}
                                            </div>

                                            {(cashSuggestion.items || []).length > 0 && (
                                                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                                    {(cashSuggestion.items || []).map((item) => (
                                                        <div key={`${item.denomination_id}-${item.value}`} className="rounded-lg bg-white px-3 py-2 text-sm shadow-xs dark:bg-slate-900">
                                                            <div className="flex items-center justify-between gap-3">
                                                                <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                                                    {formatCurrency(item.value)} x {item.quantity}
                                                                </span>
                                                                <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(item.line_total)}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {cashNote && (
                                                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{cashNote}</p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="space-y-4 self-start lg:sticky lg:top-5">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{isPay ? 'Total Pembelian' : 'Total Tagihan'}</p>
                                <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(roundedPayableAmount)}</p>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {manualRoundingDiscount > 0
                                        ? `Asli ${formatCurrency(totalAmount)}, pembulatan manual -${formatCurrency(manualRoundingDiscount)}.`
                                        : 'Sudah termasuk pembulatan tagihan Rp 100 bila ada.'}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Dibayar</p>
                                <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(totalPaidAmount)}</p>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {paymentMethod === 'mixed'
                                        ? `Cash ${formatCurrency(cashApplied)} + non-tunai ${formatCurrency(nonCashApplied)}.`
                                        : paymentMethod === 'credit'
                                            ? 'Sepenuhnya non-tunai.'
                                            : 'Berdasarkan pecahan cash yang diisi, di luar kembalian.'}
                                </p>
                            </div>

                            <div className={`rounded-xl border p-4 shadow-xs ${changeNotExact ? 'border-warning-300 bg-warning-50 dark:border-warning-900/60 dark:bg-warning-950/20' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`} aria-live="polite">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{balanceTitle}</p>
                                <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(balanceValue)}</p>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {changeNotExact ? 'Kembalian tidak pas dari stok laci. Server akan menolak pembayaran ini.' : balanceHint}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconReceipt size={16} aria-hidden="true" />
                        {remainingAmount > 0 && totalPaidAmount > 0 ? 'Simpan Uang Muka (DP)' : 'Simpan Pembayaran'}
                    </button>
                </div>
            </div>
        </Modal>
    );
}
