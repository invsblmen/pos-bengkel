import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { IconTicket, IconX } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';

const normalize = (value) => (value || '').toString().trim().toUpperCase();

// Pratinjau dan saran voucher dinilai server lewat endpoint preview,
// jalur hitung yang sama dengan simpan: persen/nominal, batas
// maksimum, minimum belanja, hanya item yang memenuhi syarat, dan
// snapshot nominal transaksi lama. Klien tidak menghitung sendiri.
export default function VoucherInput({
    value = '',
    onChange,
    previewContext = {},
    preservedVoucher = null,
    transactionDiscount = 0,
    errors = null,
    onPreviewChange = null,
}) {
    const [query, setQuery] = useState(normalize(value));
    const [isFocused, setIsFocused] = useState(false);
    const [blurred, setBlurred] = useState(false);
    const [suggestions, setSuggestions] = useState([]);
    const [preview, setPreview] = useState(null);
    const [checking, setChecking] = useState(false);
    const blurTimerRef = useRef(null);
    const requestRef = useRef(0);
    const reportRef = useRef(onPreviewChange);
    reportRef.current = onPreviewChange;

    useEffect(() => {
        setQuery(normalize(value));
    }, [value]);

    useEffect(() => () => {
        if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    }, []);

    const code = normalize(value);
    const isPreserved = Boolean(preservedVoucher?.code) && normalize(preservedVoucher.code) === code && code !== '';
    const contextKey = JSON.stringify(previewContext || {});

    useEffect(() => {
        const context = JSON.parse(contextKey);
        const requestId = requestRef.current + 1;
        requestRef.current = requestId;
        setChecking(true);
        const timer = setTimeout(async () => {
            try {
                const response = await axios.post(route('vouchers.preview'), {
                    ...context,
                    code: code || null,
                    query: query || null,
                    preserve_voucher_code: isPreserved ? preservedVoucher.code : null,
                    preserve_discount_amount: isPreserved ? Number(preservedVoucher.amount || 0) : null,
                });
                if (requestRef.current !== requestId) return;
                const data = response.data || {};
                setSuggestions(data.suggestions || []);
                const next = {
                    code,
                    context_key: contextKey,
                    status: code ? 'ok' : 'idle',
                    discount_amount: Number(data.discount_amount || 0),
                    eligible_subtotal: Number(data.eligible_subtotal || 0),
                    subtotal: Number(data.subtotal || 0),
                    voucher: data.voucher || null,
                    reason: null,
                };
                setPreview(next);
                reportRef.current?.(next);
            } catch (error) {
                if (requestRef.current !== requestId) return;
                const data = error.response?.data || {};
                if (data.suggestions) setSuggestions(data.suggestions);
                const reason = data.errors?.voucher_code?.[0] || null;
                const next = {
                    code,
                    context_key: contextKey,
                    status: 'error',
                    discount_amount: 0,
                    eligible_subtotal: 0,
                    // Tanpa subtotal server (mis. koneksi gagal) jangan
                    // mengarang 0; induk menandai pratinjau belum pasti.
                    subtotal: data.subtotal === undefined ? null : Number(data.subtotal || 0),
                    voucher: null,
                    reason: reason || 'Voucher tidak bisa diperiksa. Periksa koneksi lalu coba lagi.',
                };
                setPreview(next);
                reportRef.current?.(next);
            } finally {
                if (requestRef.current === requestId) setChecking(false);
            }
        }, 400);

        return () => clearTimeout(timer);
        // query ikut agar saran tersaring kata yang diketik.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, query, contextKey, isPreserved]);

    const apply = (nextCode) => {
        if (blurTimerRef.current) {
            clearTimeout(blurTimerRef.current);
            blurTimerRef.current = null;
        }
        setQuery(normalize(nextCode));
        setBlurred(false);
        onChange?.(normalize(nextCode));
        setIsFocused(false);
    };

    const clear = () => apply('');

    // Error pratinjau ditampilkan bila kode sudah utuh (cocok dengan
    // saran) atau kasir selesai mengetik, bukan di tengah ketikan.
    const showPreviewError = Boolean(
        preview?.status === 'error' && preview.code === code
        && (blurred || suggestions.some((entry) => normalize(entry.code) === code) || isPreserved),
    );
    const totalDiscount = (preview?.status === 'ok' ? preview.discount_amount : 0) + Number(transactionDiscount || 0);
    const scopeLabel = useMemo(() => ({
        item_part: 'Sparepart tertentu',
        item_service: 'Jasa tertentu',
        transaction: 'Seluruh transaksi',
    }), []);

    return (
        <div>
            <label htmlFor="voucher-code" className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                <IconTicket size={16} aria-hidden="true" /> Kode Voucher
            </label>
            <div className="relative">
                <input
                    id="voucher-code"
                    type="text"
                    value={query}
                    onChange={(event) => {
                        const next = event.target.value.toUpperCase();
                        setQuery(next);
                        setBlurred(false);
                        onChange?.(next.trim());
                    }}
                    onFocus={() => {
                        if (blurTimerRef.current) {
                            clearTimeout(blurTimerRef.current);
                            blurTimerRef.current = null;
                        }
                        setIsFocused(true);
                    }}
                    onBlur={() => {
                        setBlurred(true);
                        blurTimerRef.current = setTimeout(() => {
                            setIsFocused(false);
                            blurTimerRef.current = null;
                        }, 150);
                    }}
                    placeholder="Contoh: RAMADAN2026"
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-invalid={Boolean(errors || showPreviewError) || undefined}
                    aria-describedby={errors || showPreviewError ? 'voucher-code-error' : undefined}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold uppercase text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                />
                {isFocused && suggestions.length > 0 && (
                    <div role="listbox" aria-label="Saran voucher" className="absolute inset-x-0 z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
                        {suggestions.map((entry) => (
                            <button
                                key={entry.id}
                                type="button"
                                role="option"
                                aria-selected={normalize(entry.code) === code}
                                disabled={!entry.eligible}
                                onMouseDownCapture={(event) => {
                                    event.preventDefault();
                                    if (entry.eligible) apply(entry.code);
                                }}
                                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left enabled:cursor-pointer enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:enabled:hover:bg-slate-800"
                            >
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{entry.code} · {entry.name}</span>
                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                        {entry.eligible
                                            ? `${scopeLabel[entry.scope] || entry.scope} · potongan ${formatCurrency(entry.discount_amount)}`
                                            : entry.reason}
                                    </span>
                                </span>
                                <span className="shrink-0 text-sm font-semibold tabular-nums text-success-700 dark:text-success-300">
                                    {entry.discount_type === 'percent' ? `${entry.discount_value}%` : formatCurrency(entry.discount_value)}
                                </span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div aria-live="polite">
                {checking && code && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Memeriksa voucher {code}...</p>
                )}

                {(errors || showPreviewError) && (
                    <div id="voucher-code-error" className="mt-2 rounded-lg border border-danger-200 bg-danger-50 p-3 dark:border-danger-900 dark:bg-danger-950/30">
                        <p className="text-sm text-danger-700 dark:text-danger-300">{errors || preview.reason}</p>
                        <button
                            type="button"
                            onClick={clear}
                            className="mt-2 inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg border border-danger-300 bg-white px-3 text-sm font-medium text-danger-700 hover:bg-danger-100 dark:border-danger-800 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/50"
                        >
                            <IconX size={16} aria-hidden="true" /> Hapus voucher dan simpan tanpa voucher
                        </button>
                    </div>
                )}

                {!errors && preview?.status === 'ok' && preview.code === code && (
                    <div className="mt-2 rounded-lg border border-success-200 bg-success-50 p-3 dark:border-success-900 dark:bg-success-950/30">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
                                    {preview.voucher?.name || code} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({code})</span>
                                </p>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                    Potongan voucher: <span className="font-semibold tabular-nums">-{formatCurrency(preview.discount_amount)}</span>
                                    {preview.eligible_subtotal > 0 && preview.eligible_subtotal < preview.subtotal && (
                                        <> dari item yang memenuhi syarat {formatCurrency(preview.eligible_subtotal)}</>
                                    )}
                                </p>
                                {isPreserved && (
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Nominal terkunci dari transaksi awal, tidak berubah walau definisi voucher diubah.</p>
                                )}
                                {Number(transactionDiscount || 0) > 0 && (
                                    <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Total potongan dengan diskon manual: <span className="tabular-nums">-{formatCurrency(totalDiscount)}</span>
                                    </p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={clear}
                                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <IconX size={16} aria-hidden="true" /> Lepas
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
