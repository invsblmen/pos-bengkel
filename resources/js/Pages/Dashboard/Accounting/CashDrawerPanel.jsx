import React, { useEffect, useMemo, useState } from "react";
import { cashFocusClass, cashFocusInsetClass, cashInputFocusClass } from "./CashSummary";
import { IconCash, IconChevronDown, IconMinus, IconPlus } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { denominationTotal, parseCashInteger, MAX_DENOMINATION_QUANTITY } from "./CashDenominationEditor";
import { DenominationChip, denominationRowStyle } from "@/Components/DenominationAccent";

const unitLabel = (value) => (Number(value) < 1000 ? "keping" : "lembar");
const signedNumber = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(Math.abs(value))}`;

export default function CashDrawerPanel({
    denominations,
    changes = {},
    countedValues = null,
    onCountedChange = null,
    reconcile = false,
    disabled = false,
    previewNote = "",
}) {
    const [open, setOpen] = useState(reconcile);
    const [inputErrors, setInputErrors] = useState({});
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
        if (disabled) return;
        const parsed = typeof raw === "number"
            ? { value: Math.max(0, raw), error: raw > MAX_DENOMINATION_QUANTITY ? `Hasil hitung melebihi batas ${formatNumber(MAX_DENOMINATION_QUANTITY)}.` : "" }
            : parseCashInteger(raw, { max: MAX_DENOMINATION_QUANTITY, label: "Hasil hitung" });
        if (parsed.error || parsed.value === null) {
            setInputErrors((current) => ({ ...current, [denomination.id]: parsed.error }));
            return;
        }
        setInputErrors((current) => ({ ...current, [denomination.id]: undefined }));
        onCountedChange?.({ ...countedValues, [denomination.id]: parsed.value });
    };

    return (
        <section
            aria-label="Isi laci dan pecahan"
            className="flex max-h-[calc(100dvh-7rem)] min-w-0 flex-col overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)] dark:border-slate-800 dark:bg-slate-900"
        >
            <div className="flex flex-none items-start justify-between gap-3 px-3.5 pb-2 pt-3 dark:border-slate-800">
                <div>
                    <h2 className="flex items-center gap-[7px] text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                        <IconCash size={17} aria-hidden="true" className="text-primary-600 dark:text-primary-300" />
                        Isi Laci
                    </h2>
                    <p className="mt-0.5 whitespace-nowrap text-xs leading-4 text-slate-600 dark:text-slate-300">
                        {reconcile ? "Isi hitung fisik di kolom kanan." : "Pecahan berubah sebelum simpan."}
                    </p>
                </div>
                <div className="flex flex-none items-center gap-2">
                    <div className="text-right">
                        <p className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(currentTotal)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">saldo catatan</p>
                    </div>
                    <button
                        type="button"
                        aria-expanded={open}
                        aria-controls="cash-drawer-panel-body"
                        onClick={() => setOpen((value) => !value)}
                        className={`flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-700 ${cashFocusClass} xl:hidden dark:border-slate-700 dark:text-slate-200`}
                    >
                        {open ? "Tutup pecahan" : "Lihat pecahan"}
                        <IconChevronDown size={15} aria-hidden="true" className={open ? "rotate-180 motion-reduce:rotate-0" : ""} />
                    </button>
                </div>
            </div>

            {sorted.length === 0 ? (
                <div className="border-t border-slate-200 px-4 py-5 text-sm dark:border-slate-800" role="alert">
                    <p className="font-semibold text-warning-800 dark:text-warning-200">Pecahan laci belum diatur</p>
                    <p className="mt-1 leading-5 text-slate-600 dark:text-slate-300">Saldo belum bisa dipastikan, jadi angka Rp 0 tidak ditampilkan sebagai fakta. Minta manajerial memeriksa master pecahan kas.</p>
                </div>
            ) : (<>
            {!open && hasPreview && (
                <p className="border-b border-slate-200 px-4 py-2 text-sm font-medium tabular-nums text-slate-700 xl:hidden dark:border-slate-800 dark:text-slate-200">
                    {sorted.filter((denomination) => Number(afterValues[denomination.id] || 0) !== Number(denomination.quantity || 0)).length} pecahan berubah. Sesudah simpan {formatCurrency(afterTotal)}
                </p>
            )}
            <div id="cash-drawer-panel-body" className={`${open ? "flex" : "hidden"} min-h-0 flex-1 flex-col xl:flex`}>
                <div tabIndex={0} role="region" className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${cashFocusInsetClass}`} aria-label={reconcile ? "Daftar pecahan Cocokkan Laci, dapat digulir untuk pecahan berikutnya" : "Daftar pecahan Isi Laci, dapat digulir"}>
                    {reconcile ? (
                        <div>
                            <div className="grid grid-cols-[minmax(0,1fr)_64px_auto] gap-3 border-b border-slate-200 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-normal text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                <span>Pecahan</span><span className="text-right">Tercatat</span>
                                <span>Hitung fisik</span>
                            </div>
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {sorted.map((denomination) => {
                                    const stock = Number(denomination.quantity || 0);
                                    const after = Number(afterValues[denomination.id] || 0);
                                    const change = after - stock;
                                    const changed = change !== 0;
                                    const inputId = `drawer-count-${denomination.id}`;
                                    return (
                                        <li key={denomination.id} style={denominationRowStyle(denomination.value, after > 0 && !changed)} className={`denom-accent-row py-1 pl-5 pr-3.5 ${changed ? (change > 0 ? "bg-success-50 dark:bg-success-950/30" : "bg-danger-50 dark:bg-danger-950/30") : ""}`}>
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="flex items-center gap-1.5 font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                        <DenominationChip value={denomination.value} />
                                                        {formatCurrency(denomination.value)}
                                                        <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">{unitLabel(denomination.value)}</span>
                                                    </p>
                                                    {changed && (
                                                        <p className={`mt-px whitespace-nowrap text-xs font-semibold tabular-nums ${change > 0 ? "text-success-700 dark:text-success-300" : "text-danger-700 dark:text-danger-300"}`}>
                                                            selisih {signedNumber(change)}
                                                        </p>
                                                    )}
                                                </div>
                                                <span className="w-16 flex-none text-right text-sm font-semibold tabular-nums text-slate-600 dark:text-slate-300">{formatNumber(stock)}</span>
                                                <div className="flex flex-none items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        aria-label={`Kurangi hasil hitung ${formatCurrency(denomination.value)}`}
                                                        onClick={() => setCounted(denomination, after - 1)}
                                                        disabled={disabled || after <= 0}
                                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200`}
                                                    >
                                                        <IconMinus size={16} />
                                                    </button>
                                                    <label className="sr-only" htmlFor={inputId}>Hasil hitung {formatCurrency(denomination.value)}</label>
                                                    <input
                                                        id={inputId}
                                                        type="text"
                                                        inputMode="numeric"
                                                        disabled={disabled}
                                                        value={after === 0 ? "" : formatNumber(after)}
                                                        placeholder="0"
                                                        aria-invalid={Boolean(inputErrors[denomination.id])}
                                                        aria-describedby={inputErrors[denomination.id] ? `${inputId}-error` : undefined}
                                                        onChange={(event) => setCounted(denomination, event.target.value)}
                                                        className={`h-11 w-16 rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-semibold tabular-nums text-slate-900 ${cashInputFocusClass} disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50`}
                                                    />
                                                    <button
                                                        type="button"
                                                        aria-label={`Tambah hasil hitung ${formatCurrency(denomination.value)}`}
                                                        onClick={() => setCounted(denomination, after + 1)}
                                                        disabled={disabled}
                                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 text-slate-700 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200`}
                                                    >
                                                        <IconPlus size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                            {inputErrors[denomination.id] && (
                                                <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs font-medium text-danger-700 dark:text-danger-300">{inputErrors[denomination.id]}</p>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ) : (
                        <table className="w-full text-[12.5px]">
                            <caption className="sr-only">Isi laci per pecahan, jumlah lembar atau keping, perubahan, dan saldo sesudah simpan dalam rupiah</caption>
                            <thead>
                                <tr className="border-b border-slate-200 text-xs uppercase tracking-normal text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                    <th scope="col" className="px-2.5 py-1 text-left font-bold">Pecahan</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Di laci</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Berubah</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Sesudah simpan</th>
                                </tr>
                            </thead>
                            <tbody className="[&_tr]:border-b [&_tr]:border-dashed [&_tr]:border-slate-200 dark:[&_tr]:border-slate-800">
                                {sorted.map((denomination) => {
                                    const stock = Number(denomination.quantity || 0);
                                    const after = Number(afterValues[denomination.id] || 0);
                                    const change = after - stock;
                                    const changed = change !== 0;
                                    return (
                                        <tr key={denomination.id} className={changed ? (change > 0 ? "bg-success-50 dark:bg-success-950/30" : "bg-danger-50 dark:bg-danger-950/30") : ""}>
                                            <th scope="row" style={denominationRowStyle(denomination.value)} className="whitespace-nowrap py-[5px] pl-4 pr-2.5 text-left font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                <span className="mr-1.5 inline-flex align-middle"><DenominationChip value={denomination.value} /></span>
                                                {formatCurrency(denomination.value)}
                                                <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">{unitLabel(denomination.value)}</span>
                                            </th>
                                            <td className="px-2.5 py-[5px] text-right tabular-nums text-slate-700 dark:text-slate-200">{formatNumber(stock)}</td>
                                            <td className={`px-2.5 py-[5px] text-right font-semibold tabular-nums ${change > 0 ? "text-success-700 dark:text-success-300" : change < 0 ? "text-danger-700 dark:text-danger-300" : "text-slate-500 dark:text-slate-400"}`}>
                                                {changed ? signedNumber(change) : "—"}
                                            </td>
                                            <td className={`px-2.5 py-[5px] text-right font-semibold tabular-nums ${changed ? "text-slate-900 dark:text-slate-50" : "text-slate-600 dark:text-slate-300"}`}>
                                                {formatNumber(after)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
                <div className="flex flex-none flex-wrap items-baseline justify-between gap-2 border-t border-slate-200 px-3.5 pb-3 pt-2.5 dark:border-slate-800 dark:bg-slate-950">
                    <span className="text-[12.5px] text-slate-600 dark:text-slate-300">
                        {hasPreview ? "Saldo sesudah simpan" : "Belum ada perubahan pecahan"}
                    </span>
                    <strong className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatCurrency(afterTotal)}
                    </strong>
                    <span className="w-full text-xs text-slate-500 dark:text-slate-400">
                        {previewNote || (reconcile
                            ? "Baris berwarna = hitung fisik beda dari tercatat."
                            : "Kolom Berubah mengikuti formulir.")}
                    </span>
                </div>
            </div>
            </>)}
        </section>
    );
}
