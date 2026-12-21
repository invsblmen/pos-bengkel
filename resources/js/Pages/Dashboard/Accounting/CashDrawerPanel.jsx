import React, { useEffect, useMemo, useState } from "react";
import { IconCash, IconChevronDown, IconMinus, IconPlus } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { denominationTotal } from "./CashDenominationEditor";

const unitLabel = (value) => (Number(value) < 1000 ? "keping" : "lembar");
const signedNumber = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(Math.abs(value))}`;

export default function CashDrawerPanel({
    denominations,
    changes = {},
    countedValues = null,
    onCountedChange = null,
    reconcile = false,
}) {
    const [open, setOpen] = useState(reconcile);
    const sorted = useMemo(
        () => [...denominations].sort((left, right) => right.value - left.value),
        [denominations],
    );
    const currentTotal = denominationTotal(sorted, Object.fromEntries(
        sorted.map((denomination) => [denomination.id, denomination.quantity]),
    ));
    const afterValues = Object.fromEntries(sorted.map((denomination) => [
        denomination.id,
        reconcile
            ? Number(countedValues?.[denomination.id] || 0)
            : Number(denomination.quantity || 0) + Number(changes[denomination.id] || 0),
    ]));
    const afterTotal = denominationTotal(sorted, afterValues);
    const hasPreview = reconcile || sorted.some((denomination) => Number(changes[denomination.id] || 0) !== 0);

    useEffect(() => {
        if (reconcile) setOpen(true);
    }, [reconcile]);

    const setCounted = (denomination, raw) => {
        const quantity = Math.max(0, Number(String(raw).replace(/\D/g, "")) || 0);
        onCountedChange?.({ ...countedValues, [denomination.id]: quantity });
    };

    return (
        <section
            aria-label="Isi laci dan pecahan"
            className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 xl:sticky xl:top-24"
        >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                    <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-50">
                        <IconCash size={19} aria-hidden="true" className="text-primary-600 dark:text-primary-300" />
                        Isi Laci
                    </h2>
                    <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                        {reconcile
                            ? "Isi hasil hitung fisik pada kolom Sesudah simpan."
                            : "Lihat pecahan berubah sebelum menyimpan."}
                    </p>
                </div>
                <div className="flex flex-none items-center gap-2">
                    <div className="text-right">
                        <p className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(currentTotal)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">saldo catatan</p>
                    </div>
                    <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpen((value) => !value)}
                        className="flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 xl:hidden dark:border-slate-700 dark:text-slate-200"
                    >
                        {open ? "Tutup" : "Lihat"}
                        <IconChevronDown size={15} aria-hidden="true" className={open ? "rotate-180" : ""} />
                    </button>
                </div>
            </div>

            <div className={`${open ? "block" : "hidden"} xl:block`}>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[340px] text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <th scope="col" className="px-4 py-2 text-left font-semibold">Pecahan</th>
                                <th scope="col" className="px-2 py-2 text-right font-semibold">Di laci</th>
                                <th scope="col" className="px-2 py-2 text-right font-semibold">Berubah</th>
                                <th scope="col" className="px-4 py-2 text-right font-semibold">Sesudah simpan</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {sorted.map((denomination) => {
                                const stock = Number(denomination.quantity || 0);
                                const after = Number(afterValues[denomination.id] || 0);
                                const change = after - stock;
                                const changed = change !== 0;
                                const inputId = `drawer-count-${denomination.id}`;
                                return (
                                    <tr key={denomination.id} className={changed ? "bg-warning-50 dark:bg-warning-950/30" : ""}>
                                        <th scope="row" className="px-4 py-2 text-left font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                            {formatCurrency(denomination.value)}
                                            <span className="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                                {unitLabel(denomination.value)}
                                            </span>
                                        </th>
                                        <td className="px-2 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                            {formatNumber(stock)}
                                        </td>
                                        <td className={`px-2 py-2 text-right font-semibold tabular-nums ${
                                            change > 0
                                                ? "text-success-700 dark:text-success-300"
                                                : change < 0
                                                  ? "text-danger-700 dark:text-danger-300"
                                                  : "text-slate-400 dark:text-slate-500"
                                        }`}>
                                            {changed ? signedNumber(change) : "—"}
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                            {reconcile ? (
                                                <div className="ml-auto flex w-[132px] items-center gap-1">
                                                    <button
                                                        type="button"
                                                        aria-label={`Kurangi hasil hitung ${formatCurrency(denomination.value)}`}
                                                        onClick={() => setCounted(denomination, after - 1)}
                                                        disabled={after <= 0}
                                                        className="flex h-9 w-8 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                                                    >
                                                        <IconMinus size={14} />
                                                    </button>
                                                    <label className="sr-only" htmlFor={inputId}>
                                                        Hasil hitung {formatCurrency(denomination.value)}
                                                    </label>
                                                    <input
                                                        id={inputId}
                                                        type="text"
                                                        inputMode="numeric"
                                                        value={after === 0 ? "" : formatNumber(after)}
                                                        placeholder="0"
                                                        onChange={(event) => setCounted(denomination, event.target.value)}
                                                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-semibold tabular-nums text-slate-900 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                    />
                                                    <button
                                                        type="button"
                                                        aria-label={`Tambah hasil hitung ${formatCurrency(denomination.value)}`}
                                                        onClick={() => setCounted(denomination, after + 1)}
                                                        className="flex h-9 w-8 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200"
                                                    >
                                                        <IconPlus size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className={`font-semibold tabular-nums ${changed ? "text-slate-900 dark:text-slate-50" : "text-slate-600 dark:text-slate-300"}`}>
                                                    {formatNumber(after)}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                    <span className="text-sm text-slate-600 dark:text-slate-300">
                        {hasPreview ? "Saldo sesudah simpan" : "Belum ada perubahan pecahan"}
                    </span>
                    <strong className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatCurrency(afterTotal)}
                    </strong>
                    <span className="w-full text-xs text-slate-500 dark:text-slate-400">
                        {reconcile
                            ? "Baris kuning berarti hasil hitung berbeda dari catatan."
                            : "Kolom Berubah mengikuti nominal dan pecahan pada formulir."}
                    </span>
                </div>
            </div>
        </section>
    );
}
