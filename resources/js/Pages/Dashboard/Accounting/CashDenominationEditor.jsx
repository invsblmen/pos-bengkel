import React, { useMemo, useState } from "react";
import { cashFocusClass, cashFocusInsetClass, cashInputFocusClass } from "./CashSummary";
import { IconChevronDown, IconMinus, IconPlus } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { DenominationTile } from "@/Components/DenominationAccent";

const unitLabel = (value) => (Number(value) < 1000 ? "keping" : "lembar");

export const MAX_CASH_AMOUNT = 1000000000;
export const MAX_DENOMINATION_QUANTITY = 100000;

// Terima format Indonesia yang wajar (100000, 100.000, Rp 100.000).
// Desimal, tanda negatif, dan huruf ditolak terang-terangan, bukan
// dibuang diam-diam menjadi angka lain.
export function parseCashInteger(raw, { max = MAX_CASH_AMOUNT, label = "Nominal" } = {}) {
    const text = String(raw ?? "").trim();
    if (text === "") return { value: 0, error: "" };
    const normalized = text.replace(/^rp\.?\s*/i, "").replace(/\s+/g, "");
    if (/^-/.test(normalized)) return { value: null, error: `${label} tidak boleh negatif.` };
    if (normalized.includes(",")) return { value: null, error: `${label} harus bilangan bulat rupiah, tanpa desimal koma.` };
    // Nilai tampil terformat ribuan (1.700); mengetik digit berikutnya
    // menghasilkan 1.7000 sebelum diformat ulang menjadi 17.000.
    const typedAfterFormatted = /^\d{1,3}(\.\d{3})*\.\d{4}$/.test(normalized);
    if (!typedAfterFormatted && !/^\d{1,3}(\.\d{3})*$|^\d+$/.test(normalized)) {
        return { value: null, error: `${label} hanya boleh berisi angka dan pemisah ribuan titik.` };
    }
    const value = Number(normalized.replace(/\./g, ""));
    if (!Number.isSafeInteger(value) || value > max) {
        return { value: null, error: `${label} melebihi batas ${formatCurrency(max)}. Periksa lagi isianmu.` };
    }
    return { value, error: "" };
}

export function denominationTotal(denominations, values) {
    return denominations.reduce(
        (total, denomination) => total + denomination.value * Number(values[denomination.id] || 0),
        0,
    );
}

export function splitAmount(denominations, amount, useStockLimit = false) {
    let remaining = Math.max(0, Number(amount || 0));
    const breakdown = {};
    [...denominations]
        .sort((left, right) => right.value - left.value)
        .forEach((denomination) => {
            const wanted = Math.floor(remaining / denomination.value);
            const quantity = useStockLimit ? Math.min(wanted, Number(denomination.quantity || 0)) : wanted;
            breakdown[denomination.id] = quantity;
            remaining -= quantity * denomination.value;
        });
    return { breakdown, remaining };
}

export default function CashDenominationEditor({
    denominations,
    values,
    onChange,
    title = "Pecahan",
    helper,
    defaultOpen = false,
    showStock = true,
    limitToStock = false,
    markChanged = false,
    idPrefix,
    disabled = false,
    manual = false,
    compactRows = false,
}) {
    const [open, setOpen] = useState(defaultOpen);
    const [stockMessage, setStockMessage] = useState("");
    const [inputErrors, setInputErrors] = useState({});
    const sorted = useMemo(
        () => [...denominations].sort((left, right) => right.value - left.value),
        [denominations],
    );
    const total = denominationTotal(sorted, values);
    const pieces = sorted.reduce((sum, denomination) => sum + Number(values[denomination.id] || 0), 0);
    const summary = sorted
        .filter((denomination) => Number(values[denomination.id] || 0) > 0)
        .map((denomination) => `${formatCurrency(denomination.value)} × ${values[denomination.id]}`)
        .join(" · ");

    const setQuantity = (denomination, raw) => {
        if (disabled) return;
        const parsed = typeof raw === "number"
            ? { value: Math.max(0, raw), error: raw > MAX_DENOMINATION_QUANTITY ? `Jumlah pecahan melebihi batas ${formatNumber(MAX_DENOMINATION_QUANTITY)}.` : "" }
            : parseCashInteger(raw, { max: MAX_DENOMINATION_QUANTITY, label: "Jumlah pecahan" });
        if (parsed.error || parsed.value === null) {
            setInputErrors((current) => ({ ...current, [denomination.id]: parsed.error }));
            return;
        }
        setInputErrors((current) => ({ ...current, [denomination.id]: undefined }));
        let quantity = parsed.value;
        if (limitToStock && quantity > Number(denomination.quantity || 0)) {
            quantity = Number(denomination.quantity || 0);
            setStockMessage(`Stok laci ${formatCurrency(denomination.value)} hanya ${formatNumber(quantity)} ${unitLabel(denomination.value)}. Jumlah disesuaikan ke stok itu.`);
        } else {
            setStockMessage("");
        }
        onChange({ ...values, [denomination.id]: quantity });
    };

    return (
        <section className="min-w-0 overflow-hidden rounded-[9px] border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls={`${idPrefix}-panel`}
                className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left ${cashFocusInsetClass}`}
            >
                <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-slate-900 dark:text-slate-50">
                        {title}
                        {manual && <span className="rounded-full bg-warning-100 px-2 py-0.5 text-xs font-semibold text-warning-800 dark:bg-warning-950/50 dark:text-warning-200">Manual, nominal mengikuti pecahan</span>}
                    </span>
                    <span className="mt-px block text-xs leading-4 text-slate-600 dark:text-slate-300" title={summary || helper}>
                        {summary || helper || "Belum ada pecahan dipilih"}
                    </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                    <span className="text-right">
                        <span className="block text-[12.5px] font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(total)}
                        </span>
                        <span className="block text-xs text-slate-600 dark:text-slate-300">
                            {formatNumber(pieces)} lembar/keping
                        </span>
                    </span>
                    <span className="text-xs font-semibold text-primary-700 dark:text-primary-300">{open ? "Tutup" : "Ubah"}</span>
                    <IconChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`text-slate-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180 motion-reduce:rotate-0" : ""}`}
                    />
                </span>
            </button>

            {stockMessage && <p role="status" className="border-t border-warning-200 bg-warning-50 px-4 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">{stockMessage}</p>}
            {open && (
                <div id={`${idPrefix}-panel`} className="border-t border-slate-200 bg-white px-3 pb-2 pt-1 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-baseline justify-between gap-2 pb-1.5 pt-1">
                        <span className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-50">Pilih Pecahan Uang</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">Klik untuk tambah</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pb-2">
                        {[...sorted].reverse().map((denomination) => (
                            <DenominationTile
                                key={`tile-${denomination.id}`}
                                value={denomination.value}
                                quantity={Number(values[denomination.id] || 0)}
                                disabled={disabled || (limitToStock && Number(values[denomination.id] || 0) >= Number(denomination.quantity || 0))}
                                onAdd={() => setQuantity(denomination, Number(values[denomination.id] || 0) + 1)}
                            />
                        ))}
                    </div>
                    {sorted.map((denomination) => {
                        const quantity = Number(values[denomination.id] || 0);
                        const changed = markChanged && quantity !== Number(denomination.quantity || 0);
                        const difference = quantity - Number(denomination.quantity || 0);
                        const inputId = `${idPrefix}-${denomination.id}`;
                        return (
                            <div
                                key={denomination.id}
                                className={`border-b border-dashed border-slate-200 py-1.5 last:border-b-0 dark:border-slate-800 ${
                                    changed ? "-mx-2 rounded-lg bg-warning-50 px-2 dark:bg-warning-950/30" : ""
                                }`}
                            >
                                <div className={`grid items-center gap-x-2.5 gap-y-1 ${compactRows ? "grid-cols-[minmax(84px,1fr)_auto_64px]" : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[104px_auto_96px] sm:justify-between"}`}>
                                    <label htmlFor={inputId} className="min-w-0">
                                        <span className="text-[12.5px] font-bold tabular-nums text-slate-900 dark:text-slate-50">
                                            {formatCurrency(denomination.value)}
                                        </span>
                                        {!compactRows && (
                                            <span className="block text-xs text-slate-600 dark:text-slate-300">
                                                {showStock
                                                    ? `Stok laci ${formatNumber(denomination.quantity)} ${unitLabel(denomination.value)}`
                                                    : unitLabel(denomination.value)}
                                            </span>
                                        )}
                                        {compactRows && showStock && (
                                            <span className="block text-xs text-slate-600 dark:text-slate-300">
                                                stok {formatNumber(denomination.quantity)}
                                            </span>
                                        )}
                                    </label>
                                    <span className={`text-right text-[12.5px] font-semibold tabular-nums text-slate-900 dark:text-slate-50 ${compactRows ? "order-3" : "sm:order-3"}`}>
                                        {formatCurrency(denomination.value * quantity)}
                                    </span>
                                <div className={`flex items-center gap-1.5 ${compactRows ? "order-2" : "col-span-2 justify-self-end sm:col-span-1 sm:order-2 sm:justify-self-auto"}`}>
                                    <button
                                        type="button"
                                        aria-label={`Kurangi pecahan ${formatCurrency(denomination.value)}`}
                                        onClick={() => setQuantity(denomination, quantity - 1)}
                                        disabled={disabled || quantity <= 0}
                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                                    >
                                        <IconMinus size={16} />
                                    </button>
                                    <input
                                        id={inputId}
                                        type="text"
                                        inputMode="numeric"
                                        value={quantity === 0 ? "" : formatNumber(quantity)}
                                        placeholder="0"
                                        disabled={disabled}
                                        onChange={(event) => setQuantity(denomination, event.target.value)}
                                        aria-invalid={Boolean(inputErrors[denomination.id])}
                                        aria-describedby={inputErrors[denomination.id] ? `${inputId}-error` : changed ? `${inputId}-diff` : undefined}
                                        className={`h-11 ${compactRows ? "w-12" : "w-16"} flex-none rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-xs ${cashInputFocusClass} dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 disabled:cursor-not-allowed disabled:opacity-60`}
                                    />
                                    <button
                                        type="button"
                                        aria-label={`Tambah pecahan ${formatCurrency(denomination.value)}`}
                                        onClick={() => setQuantity(denomination, quantity + 1)}
                                        disabled={disabled || (limitToStock && quantity >= Number(denomination.quantity || 0))}
                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                                    >
                                        <IconPlus size={16} />
                                    </button>
                                </div>
                                </div>
                                {inputErrors[denomination.id] && (
                                    <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs font-medium text-danger-700 dark:text-danger-300">{inputErrors[denomination.id]}</p>
                                )}
                                {changed && (
                                    <p id={`${inputId}-diff`} className="mt-1 text-xs font-medium text-warning-700 dark:text-warning-300">
                                        Berubah {difference > 0 ? "+" : "−"}{formatNumber(Math.abs(difference))} {unitLabel(denomination.value)}
                                        {" "}({difference > 0 ? "+" : "−"}{formatCurrency(Math.abs(difference * denomination.value))})
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
