import React, { useMemo, useState } from "react";
import { IconChevronDown, IconMinus, IconPlus } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";

const unitLabel = (value) => (Number(value) < 1000 ? "keping" : "lembar");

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
}) {
    const [open, setOpen] = useState(defaultOpen);
    const [stockMessage, setStockMessage] = useState("");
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
        let quantity = Math.max(0, Number(String(raw).replace(/\D/g, "")) || 0);
        if (limitToStock && quantity > Number(denomination.quantity || 0)) {
            quantity = Number(denomination.quantity || 0);
            setStockMessage(`Stok laci ${formatCurrency(denomination.value)} hanya ${formatNumber(quantity)} ${unitLabel(denomination.value)}. Jumlah disesuaikan ke stok itu.`);
        } else {
            setStockMessage("");
        }
        onChange({ ...values, [denomination.id]: quantity });
    };

    return (
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls={`${idPrefix}-panel`}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50"
            >
                <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {title}
                        {manual && <span className="rounded-full bg-warning-100 px-2 py-0.5 text-xs font-semibold text-warning-800 dark:bg-warning-950/50 dark:text-warning-200">Manual, nominal mengikuti pecahan</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-300" title={summary || helper}>
                        {summary || helper || "Belum ada pecahan dipilih"}
                    </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                    <span className="text-right">
                        <span className="block text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(total)}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {formatNumber(pieces)} lembar/keping
                        </span>
                    </span>
                    <span className="text-xs font-semibold text-primary-700 dark:text-primary-300">{open ? "Tutup" : "Ubah"}</span>
                    <IconChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
                    />
                </span>
            </button>

            {stockMessage && <p role="status" className="border-t border-warning-200 bg-warning-50 px-4 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">{stockMessage}</p>}
            {open && (
                <div id={`${idPrefix}-panel`} className="grid gap-2 border-t border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-800">
                    {sorted.map((denomination) => {
                        const quantity = Number(values[denomination.id] || 0);
                        const changed = markChanged && quantity !== Number(denomination.quantity || 0);
                        const difference = quantity - Number(denomination.quantity || 0);
                        const inputId = `${idPrefix}-${denomination.id}`;
                        return (
                            <div
                                key={denomination.id}
                                className={`rounded-lg border bg-white p-3 dark:bg-slate-900 ${
                                    changed
                                        ? "border-warning-400 ring-1 ring-warning-500/30 dark:border-warning-600"
                                        : "border-slate-200 dark:border-slate-800"
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <label htmlFor={inputId} className="min-w-0">
                                        <span className="block text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                            {formatCurrency(denomination.value)}
                                        </span>
                                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                                            {showStock
                                                ? `Stok laci ${formatNumber(denomination.quantity)} ${unitLabel(denomination.value)}`
                                                : unitLabel(denomination.value)}
                                        </span>
                                    </label>
                                    <span className="text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                                        Subtotal
                                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">
                                            {formatCurrency(denomination.value * quantity)}
                                        </span>
                                    </span>
                                </div>
                                <div className="mt-2 flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-label={`Kurangi pecahan ${formatCurrency(denomination.value)}`}
                                        onClick={() => setQuantity(denomination, quantity - 1)}
                                        disabled={disabled || quantity <= 0}
                                        className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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
                                        aria-describedby={changed ? `${inputId}-diff` : undefined}
                                        className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                    <button
                                        type="button"
                                        aria-label={`Tambah pecahan ${formatCurrency(denomination.value)}`}
                                        onClick={() => setQuantity(denomination, quantity + 1)}
                                        disabled={disabled || (limitToStock && quantity >= Number(denomination.quantity || 0))}
                                        className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        <IconPlus size={16} />
                                    </button>
                                    <span className="w-12 flex-none text-xs text-slate-500 dark:text-slate-400">
                                        {unitLabel(denomination.value)}
                                    </span>
                                </div>
                                {changed && (
                                    <p id={`${inputId}-diff`} className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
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
