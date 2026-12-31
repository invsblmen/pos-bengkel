import React, { useMemo } from "react";
import { IconCash } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { denominationTotal, denominationUnitLabel } from "@/Utils/denominations";
import { DenominationLabel } from "@/Components/DenominationAccent";

const signedNumber = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(Math.abs(value))}`;

// Ringkasan baca saja: hanya pecahan yang berubah sebelum simpan.
// Input pecahan satu-satunya ada di formulir (DenominationInput),
// panel ini tidak lagi jadi tabel/input pecahan kedua.
export default function CashDrawerPanel({ denominations, changes = {}, previewNote = "" }) {
    const sorted = useMemo(
        () => [...denominations].sort((left, right) => Number(left.value) - Number(right.value)),
        [denominations],
    );
    const currentTotal = denominationTotal(sorted, Object.fromEntries(
        sorted.map((denomination) => [denomination.id, denomination.quantity]),
    ));
    const changedRows = sorted
        .map((denomination) => {
            const stock = Number(denomination.quantity || 0);
            const change = Number(changes[denomination.id] || 0);
            return { denomination, stock, change, after: stock + change };
        })
        .filter((row) => row.change !== 0);
    const afterTotal = currentTotal + changedRows.reduce(
        (total, row) => total + row.change * Number(row.denomination.value || 0),
        0,
    );

    return (
        <section
            aria-label="Isi laci dan pecahan berubah"
            className="min-w-0 overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)] dark:border-slate-800 dark:bg-slate-900"
        >
            <div className="flex items-start justify-between gap-3 px-3.5 pb-2 pt-3">
                <div>
                    <h2 className="flex items-center gap-[7px] text-[14.5px] font-bold text-slate-900 dark:text-slate-50">
                        <IconCash size={17} aria-hidden="true" className="text-primary-600 dark:text-primary-300" />
                        Isi Laci
                    </h2>
                    <p className="mt-0.5 text-xs leading-4 text-slate-600 dark:text-slate-300">
                        Hanya pecahan berubah sebelum simpan.
                    </p>
                </div>
                <div className="flex-none text-right">
                    <p className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatCurrency(currentTotal)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">saldo catatan</p>
                </div>
            </div>

            {sorted.length === 0 ? (
                <div className="border-t border-slate-200 px-4 py-5 text-sm dark:border-slate-800" role="alert">
                    <p className="font-semibold text-warning-800 dark:text-warning-200">Pecahan laci belum diatur</p>
                    <p className="mt-1 leading-5 text-slate-600 dark:text-slate-300">Saldo belum bisa dipastikan, jadi angka Rp 0 tidak ditampilkan sebagai fakta. Minta manajerial memeriksa master pecahan kas.</p>
                </div>
            ) : (
                <>
                    {changedRows.length === 0 ? (
                        <p className="border-t border-slate-200 px-3.5 py-3 text-[12.5px] text-slate-600 dark:border-slate-800 dark:text-slate-300">
                            Belum ada pecahan berubah.
                        </p>
                    ) : (
                        <table className="w-full border-t border-slate-200 text-[12.5px] dark:border-slate-800">
                            <caption className="sr-only">Pecahan yang berubah sebelum simpan, jumlah di laci, perubahan, dan jumlah sesudah simpan</caption>
                            <thead>
                                <tr className="border-b border-slate-200 text-xs uppercase tracking-normal text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                    <th scope="col" className="px-2.5 py-1 text-left font-bold">Pecahan</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Di laci</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Berubah</th>
                                    <th scope="col" className="px-2.5 py-1 text-right font-bold">Sesudah simpan</th>
                                </tr>
                            </thead>
                            <tbody className="[&_tr]:border-b [&_tr]:border-dashed [&_tr]:border-slate-200 dark:[&_tr]:border-slate-800">
                                {changedRows.map(({ denomination, stock, change, after }) => (
                                    <tr key={denomination.id} className={change > 0 ? "bg-success-50 dark:bg-success-950/30" : "bg-danger-50 dark:bg-danger-950/30"}>
                                        <th scope="row" className="whitespace-nowrap py-[5px] pl-2.5 pr-2.5 text-left">
                                            <DenominationLabel value={denomination.value} className="text-sm text-slate-900 dark:text-slate-50">
                                                {formatCurrency(denomination.value)}
                                            </DenominationLabel>
                                            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                                {denominationUnitLabel(denomination.value)}
                                            </span>
                                        </th>
                                        <td className="px-2.5 py-[5px] text-right tabular-nums text-slate-700 dark:text-slate-200">{formatNumber(stock)}</td>
                                        <td className={`px-2.5 py-[5px] text-right font-semibold tabular-nums ${change > 0 ? "text-success-700 dark:text-success-300" : "text-danger-700 dark:text-danger-300"}`}>
                                            {signedNumber(change)}
                                        </td>
                                        <td className="px-2.5 py-[5px] text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                            {formatNumber(after)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-200 px-3.5 pb-3 pt-2.5 dark:border-slate-800 dark:bg-slate-950">
                        <span className="text-[12.5px] text-slate-600 dark:text-slate-300">
                            {changedRows.length > 0 ? "Saldo sesudah simpan" : "Belum ada perubahan pecahan"}
                        </span>
                        <strong className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(afterTotal)}
                        </strong>
                        <span className="w-full text-xs text-slate-500 dark:text-slate-400">
                            {previewNote || "Baris berubah mengikuti formulir."}
                        </span>
                    </div>
                </>
            )}
        </section>
    );
}
