import React, { useEffect, useMemo, useRef, useState } from "react";
import { cashFocusClass, cashFocusInsetClass, cashInputFocusClass } from "./CashSummary";
import {
    IconArrowDown,
    IconArrowUp,
    IconArrowsExchange,
    IconCash,
    IconHistory,
    IconRotateClockwise,
    IconScale,
    IconSearch,
} from "@tabler/icons-react";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDateLong, toDisplayDateTime, toDisplayTime } from "@/Utils/datetime";

const filterOptions = [
    ["all", "Semua"],
    ["income", "Uang masuk"],
    ["expense", "Uang keluar"],
    ["owner_deposit", "Setoran pemilik"],
    ["owner_withdrawal", "Pengambilan pemilik"],
    ["correction", "Koreksi"],
    ["exchange", "Tukar Pecahan"],
    ["adjustment", "Cocokkan Laci"],
    ["change_given", "Kembalian"],
];

function transactionMeta(transaction) {
    if (transaction.category === "owner_deposit") return { label: "Setoran pemilik", icon: IconArrowDown, tone: "success" };
    if (transaction.category === "owner_withdrawal") return { label: "Pengambilan pemilik", icon: IconArrowUp, tone: "warning" };
    if (transaction.category === "correction" || transaction.source === "cash-correction") {
        return { label: "Koreksi kas", icon: IconRotateClockwise, tone: "warning" };
    }
    if (transaction.source === "cash-denomination-exchange") return { label: "Tukar pecahan", icon: IconArrowsExchange, tone: "slate" };
    if (transaction.transaction_type === "adjustment") return { label: "Cocokkan Laci", icon: IconScale, tone: "warning" };
    if (transaction.transaction_type === "change_given") return { label: "Kembalian diberikan", icon: IconArrowUp, tone: "danger" };
    if (transaction.transaction_type === "expense") return { label: "Uang keluar", icon: IconArrowUp, tone: "danger" };
    return { label: "Uang masuk", icon: IconArrowDown, tone: "success" };
}

const toneClasses = {
    success: "bg-success-50 text-success-700 ring-success-200 dark:bg-success-950/40 dark:text-success-300 dark:ring-success-800",
    danger: "bg-danger-50 text-danger-700 ring-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:ring-danger-800",
    warning: "bg-warning-50 text-warning-700 ring-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:ring-warning-800",
    slate: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700",
};

const signedLabel = (value) => {
    const amount = Number(value || 0);
    if (amount === 0) return formatCurrency(0);
    return `${amount > 0 ? "+" : "−"}${formatCurrency(Math.abs(amount))}`;
};

export default function CashHistory({
    transactions,
    filters,
    onFiltersChange,
    onResetFilters,
    canCorrect = false,
    canRequestCorrection = false,
    onReverse,
    onRequestCorrection,
    onRejectCorrectionRequest,
    disabled = false,
    loading = false,
    historyMeta = {},
}) {
    const [search, setSearch] = useState(filters.search || "");
    const searchTimer = useRef(null);
    const searchInputRef = useRef(null);
    useEffect(() => { setSearch(filters.search || ""); }, [filters.search]);
    useEffect(() => () => window.clearTimeout(searchTimer.current), []);
    const filtered = transactions;
    const visible = filtered;
    const groups = useMemo(() => {
        const map = new Map();
        visible.forEach((transaction) => {
            const day = String(transaction.happened_at || "").slice(0, 10) || "tanpa-tanggal";
            if (!map.has(day)) map.set(day, []);
            map.get(day).push(transaction);
        });
        return [...map.entries()];
    }, [visible]);
    const hasServerFilter = Boolean(filters.date_from || filters.date_to || filters.transaction_type !== "all" || filters.search);
    const total = Number(historyMeta.total ?? transactions.length);
    const currentPage = Number(historyMeta.current_page ?? filters.page ?? 1);
    const lastPage = Number(historyMeta.last_page ?? 1);
    // Tombol Reset hilang begitu saringan bersih, jadi fokus dipindah
    // sengaja ke input cari agar tidak jatuh ke body.
    const resetFilters = () => {
        window.clearTimeout(searchTimer.current);
        setSearch("");
        onResetFilters();
        searchInputRef.current?.focus();
    };
    const changeSearch = (value) => {
        setSearch(value);
        window.clearTimeout(searchTimer.current);
        searchTimer.current = window.setTimeout(() => {
            onFiltersChange({ ...filters, search: value.trim(), page: 1 });
        }, 350);
    };

    return (
        <section className="min-w-0 overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)] dark:border-slate-800 dark:bg-slate-900">
            <div className="px-4 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 id="cash-history-heading" tabIndex={-1} className="flex items-center gap-2 rounded-lg focus:outline-hidden focus-visible:ring-1 focus-visible:ring-primary-500/40 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                            <IconHistory size={17} aria-hidden="true" /> Riwayat Kas
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            Saldo sesudah transaksi membantu menelusuri selisih laci.
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400" aria-live="polite">
                            {loading
                                ? "Mencari di seluruh riwayat sesuai saringan..."
                                : `Menampilkan ${historyMeta.from ?? (transactions.length ? 1 : 0)}-${historyMeta.to ?? transactions.length} dari ${total} transaksi. Pencarian memeriksa seluruh riwayat sesuai saringan tanggal dan jenis.`}
                        </p>
                    </div>
                    {(hasServerFilter || search) && (
                        <button
                            type="button"
                            disabled={disabled}
                            onClick={resetFilters}
                            className={`min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                        >
                            Reset saringan
                        </button>
                    )}
                </div>

                <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] items-end gap-2.5 sm:grid-cols-[minmax(0,1fr)_150px_150px]">
                    <label className="relative block">
                        <span className="sr-only">Cari riwayat kas</span>
                        <IconSearch size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            ref={searchInputRef}
                            disabled={disabled}
                            readOnly={loading}
                            aria-busy={loading}
                            type="search"
                            value={search}
                            onChange={(event) => changeSearch(event.target.value)}
                            placeholder="Cari keterangan, pencatat, nomor, atau nominal"
                            className={`h-11 w-full rounded-[9px] border border-slate-300 bg-white pl-9 pr-3 text-[13.5px] text-slate-900 shadow-xs ${cashInputFocusClass} dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50`}
                        />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Dari tanggal</span>
                        <input
                            disabled={disabled}
                            readOnly={loading}
                            aria-busy={loading}
                            type="date"
                            value={filters.date_from || ""}
                            max={filters.date_to || undefined}
                            onChange={(event) => onFiltersChange({ ...filters, date_from: event.target.value, page: 1 })}
                            className={`h-11 w-full rounded-[9px] border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs ${cashInputFocusClass} dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50`}
                        />
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Sampai tanggal</span>
                        <input
                            disabled={disabled}
                            readOnly={loading}
                            aria-busy={loading}
                            type="date"
                            value={filters.date_to || ""}
                            min={filters.date_from || undefined}
                            onChange={(event) => onFiltersChange({ ...filters, date_to: event.target.value, page: 1 })}
                            className={`h-11 w-full rounded-[9px] border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs ${cashInputFocusClass} dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50`}
                        />
                    </label>
                </div>

                <div role="group" className="mt-2 flex gap-1.5 overflow-x-auto pb-2" aria-label="Saringan jenis transaksi">
                    {filterOptions.map(([value, label], chipIndex) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={filters.transaction_type === value}
                            aria-disabled={disabled || loading}
                            tabIndex={filters.transaction_type === value ? 0 : -1}
                            disabled={disabled}
                            onKeyDown={(event) => {
                                const buttons = [...event.currentTarget.parentElement.querySelectorAll("button:not(:disabled)")];
                                const at = buttons.indexOf(event.currentTarget);
                                const keys = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 };
                                if (!(event.key in keys)) return;
                                event.preventDefault();
                                const next = buttons[(keys[event.key] + buttons.length) % buttons.length];
                                next?.focus();
                                next?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                            }}
                            onClick={(event) => { if (loading) return; event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); onFiltersChange({ ...filters, transaction_type: value, page: 1 }); }}
                            className={`min-h-11 flex-none rounded-full border px-2.5 py-1 text-xs font-semibold transition motion-reduce:transition-none ${cashFocusClass} ${loading ? "cursor-wait opacity-60" : ""} ${
                                filters.transaction_type === value
                                    ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {groups.length === 0 ? (
                <div className="px-4 py-6 text-center">
                    <IconCash size={24} strokeWidth={1.5} aria-hidden="true" className="mx-auto text-slate-400 dark:text-slate-500" />
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {(hasServerFilter || search) ? "Tidak ditemukan di seluruh riwayat sesuai saringan" : "Belum ada transaksi kas"}
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                        {(hasServerFilter || search)
                            ? `Tidak ada hasil untuk saringan${search ? ` \u201c${search}\u201d` : ""}${filters.date_from || filters.date_to ? " pada rentang tanggal terpilih" : ""}${filters.transaction_type !== "all" ? " dengan jenis terpilih" : ""}. Ubah kata pencarian, tanggal, atau jenis transaksi.`
                            : "Transaksi kas yang dicatat akan tampil di sini beserta saldo sesudahnya."}
                    </p>
                    {(hasServerFilter || search) && (
                        <button
                            type="button"
                            disabled={disabled}
                            onClick={resetFilters}
                            className={`mt-3 min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900`}
                        >
                            Reset saringan
                        </button>
                    )}
                </div>
            ) : (
                <div className={`overflow-x-auto ${cashFocusInsetClass}`} tabIndex={0} role="region" aria-label="Tabel riwayat kas, dapat digulir mendatar">
                    <table className="w-full text-sm">
                        <caption className="sr-only">Riwayat transaksi kas per hari, nominal dan saldo sesudahnya dalam rupiah</caption>
                        <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase tracking-normal text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <th scope="col" className="px-2 py-1.5 text-left font-bold sm:px-3">Waktu</th>
                                <th scope="col" className="px-2 py-1.5 text-left font-bold sm:px-3">Keterangan</th>
                                <th scope="col" className="hidden px-3 py-1.5 text-left font-bold lg:table-cell">Jenis</th>
                                <th scope="col" className="whitespace-nowrap px-2 py-1.5 text-right font-bold sm:px-3">Nominal</th>
                                <th scope="col" className="hidden px-3 py-1.5 text-right font-bold sm:table-cell">Saldo sesudahnya</th>
                                <th scope="col" className="sticky right-0 z-10 min-w-[76px] border-l border-slate-200 bg-white px-2 py-1.5 text-right font-bold sm:min-w-[96px] sm:px-3 shadow-[-8px_0_12px_-12px_rgba(24,24,27,0.45)] dark:border-slate-800 dark:bg-slate-900">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {groups.map(([day, rows]) => (
                                <React.Fragment key={day}>
                                    <tr className="bg-slate-100 dark:bg-slate-950">
                                        <th scope="rowgroup" colSpan={6} className="px-3 py-[5px] text-left text-xs font-bold uppercase tracking-wide text-slate-600 sm:px-3 dark:text-slate-300">
                                            {day === "tanpa-tanggal" ? "Tanpa tanggal" : toDisplayDateLong(day)}
                                        </th>
                                    </tr>
                                    {rows.map((transaction) => {
                                        const meta = transactionMeta(transaction);
                                        const Icon = meta.icon;
                                        const signed = Number(transaction.amount_signed ?? transaction.amount ?? 0);
                                        const reversed = transaction.meta?.reversed_by_transaction_id;
                                        return (
                                            <tr key={transaction.id} className="group border-t border-slate-100 align-top hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                                <td className="whitespace-nowrap px-2 py-1.5 text-xs tabular-nums text-slate-600 sm:px-3 sm:text-[13px] dark:text-slate-300">
                                                    {toDisplayTime(transaction.happened_at || "")} WIB
                                                </td>
                                                <td className="min-w-0 px-2 py-1.5 sm:px-3">
                                                    <p className={`text-[13px] font-semibold text-slate-900 dark:text-slate-50 ${reversed ? "line-through decoration-warning-500" : ""}`}>
                                                        {transaction.description || meta.label}
                                                    </p>
                                                    <p className="mt-px text-xs leading-4 text-slate-500 dark:text-slate-400">
                                                        <span className="lg:hidden">{meta.label} · </span>
                                                        {transaction.created_by ? `oleh ${transaction.created_by}` : "tanpa nama pencatat"}
                                                        <span className="sm:hidden"> · saldo {formatCurrency(transaction.balance_after || 0)}</span>
                                                    </p>
                                                    {transaction.correction_request?.status === "pending" && (
                                                        <p className="mt-0.5 text-xs font-semibold text-warning-700 dark:text-warning-300">
                                                            Koreksi diminta{transaction.correction_request.requested_by_name ? ` oleh ${transaction.correction_request.requested_by_name}` : ""}
                                                            {transaction.correction_request.requested_at ? ` · ${toDisplayDateTime(transaction.correction_request.requested_at)} WIB` : ""}: {transaction.correction_request.reason}
                                                        </p>
                                                    )}
                                                    {transaction.correction_request?.status === "rejected" && (
                                                        <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                                            Permintaan koreksi ditolak, selesai tanpa koreksi
                                                            {transaction.correction_request.closed_by_name ? ` oleh ${transaction.correction_request.closed_by_name}` : ""}
                                                            {transaction.correction_request.closed_at ? ` · ${toDisplayDateTime(transaction.correction_request.closed_at)} WIB` : ""}
                                                            {transaction.correction_request.closure_reason ? `: ${transaction.correction_request.closure_reason}` : ""}
                                                            {". Kasir bisa mengajukan lagi bila perlu."}
                                                        </p>
                                                    )}
                                                    {(transaction.correction_request_history || []).map((request, index) => (
                                                        <p key={`${request.requested_at || "permintaan"}-${index}`} className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                            Jejak permintaan sebelumnya: {request.status === "rejected" ? "ditolak, selesai tanpa koreksi" : request.status === "fulfilled" ? "selesai dengan koreksi" : request.status}
                                                            {request.closed_by_name || request.fulfilled_by_name ? ` oleh ${request.closed_by_name || request.fulfilled_by_name}` : ""}
                                                            {(request.closed_at || request.fulfilled_at) ? ` · ${toDisplayDateTime(request.closed_at || request.fulfilled_at)} WIB` : ""}
                                                            {request.closure_reason ? `: ${request.closure_reason}` : ""}
                                                        </p>
                                                    ))}
                                                    {reversed && (
                                                        <p className="mt-0.5 text-xs font-medium text-warning-700 dark:text-warning-300">
                                                            Sudah dikoreksi{transaction.meta?.reversed_by_name ? ` oleh ${transaction.meta.reversed_by_name}` : ""}
                                                            {transaction.meta?.reversed_at ? ` · ${transaction.meta.reversed_at}` : ""}
                                                        </p>
                                                    )}
                                                    {(transaction.items || []).length > 0 && (
                                                        <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                            {transaction.items.map((item) =>
                                                                `${item.direction === "in" ? "+" : "−"} ${formatCurrency(item.denomination_value)} × ${item.quantity}`,
                                                            ).join(" · ")}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="hidden px-3 py-1.5 lg:table-cell">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${toneClasses[meta.tone]}`}>
                                                        <Icon size={14} aria-hidden="true" /> {meta.label}
                                                    </span>
                                                </td>
                                                <td className={`whitespace-nowrap px-2 py-1.5 text-right text-[13.5px] font-bold tabular-nums sm:px-3 ${
                                                    signed > 0
                                                        ? "text-success-700 dark:text-success-300"
                                                        : signed < 0
                                                          ? "text-danger-700 dark:text-danger-300"
                                                          : "text-slate-600 dark:text-slate-300"
                                                }`}>
                                                    {signedLabel(signed)}
                                                </td>
                                                <td className="hidden whitespace-nowrap px-3 py-1.5 text-right font-semibold tabular-nums text-slate-800 sm:table-cell dark:text-slate-100">
                                                    {formatCurrency(transaction.balance_after || 0)}
                                                </td>
                                                <td className="sticky right-0 border-l border-slate-100 bg-white px-2 py-1.5 text-right shadow-[-8px_0_12px_-12px_rgba(24,24,27,0.45)] group-hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:group-hover:bg-slate-800 sm:px-3">
                                                    {canCorrect && transaction.can_reverse ? (
                                                        <span className="flex flex-col items-end gap-1">
                                                            <button
                                                                type="button"
                                                                disabled={disabled}
                                                                aria-label={`Koreksi transaksi ${transaction.description || meta.label}`}
                                                                onClick={(event) => onReverse(transaction, event.currentTarget)}
                                                                className={`min-h-11 rounded-[7px] border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                                                            >
                                                                Koreksi
                                                            </button>
                                                            {transaction.can_close_correction_request && (
                                                                <button
                                                                    type="button"
                                                                    disabled={disabled}
                                                                    aria-label={`Tolak permintaan koreksi transaksi ${transaction.description || meta.label}, selesai tanpa koreksi`}
                                                                    onClick={(event) => onRejectCorrectionRequest?.(transaction, event.currentTarget)}
                                                                    className={`min-h-11 rounded-[7px] px-2.5 py-1 text-xs font-semibold text-danger-700 transition motion-reduce:transition-none hover:bg-danger-50 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:text-danger-300 dark:hover:bg-danger-950/40`}
                                                                >
                                                                    Tolak permintaan
                                                                </button>
                                                            )}
                                                        </span>
                                                    ) : transaction.correction_request?.status === "pending" ? (
                                                        <span className="inline-flex min-h-11 items-center rounded-[7px] bg-warning-50 px-2.5 py-1 text-xs font-semibold text-warning-800 ring-1 ring-warning-200 dark:bg-warning-950/40 dark:text-warning-200 dark:ring-warning-800">Diminta</span>
                                                    ) : canRequestCorrection && transaction.can_request_correction !== false && ["manual-entry", "owner-deposit", "owner-withdrawal"].includes(transaction.source) && ["income", "expense"].includes(transaction.transaction_type) && !reversed ? (
                                                        <button
                                                            type="button"
                                                            disabled={disabled}
                                                            aria-label={`Minta koreksi transaksi ${transaction.description || meta.label} ke manajerial`}
                                                            onClick={(event) => onRequestCorrection?.(transaction, event.currentTarget)}
                                                            className={`min-h-11 rounded-[7px] border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                                                        >
                                                            Minta koreksi
                                                        </button>
                                                    ) : (
                                                        <span title="Transaksi ini tidak bisa dikoreksi dari Akuntansi Kas" aria-label="Tidak ada aksi koreksi untuk transaksi ini" className="inline-flex min-h-11 items-center px-2.5 text-slate-400 dark:text-slate-500">—</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </React.Fragment>
                            ))}
                        </tbody>
                    </table>
                    {lastPage > 1 && (
                        <nav aria-label="Halaman riwayat kas" className="flex items-center justify-between gap-3 border-t border-slate-200 p-3 dark:border-slate-800">
                            <button type="button" disabled={disabled} aria-disabled={loading || currentPage <= 1} onClick={() => { if (loading || currentPage <= 1) return; onFiltersChange({ ...filters, page: currentPage - 1 }); }} className={`min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 ${loading || currentPage <= 1 ? "cursor-not-allowed opacity-45" : ""} dark:border-slate-700 dark:text-slate-200`}>Sebelumnya</button>
                            <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">Halaman {currentPage} dari {lastPage}</span>
                            <button type="button" disabled={disabled} aria-disabled={loading || currentPage >= lastPage} onClick={() => { if (loading || currentPage >= lastPage) return; onFiltersChange({ ...filters, page: currentPage + 1 }); }} className={`min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 ${loading || currentPage >= lastPage ? "cursor-not-allowed opacity-45" : ""} dark:border-slate-700 dark:text-slate-200`}>Berikutnya</button>
                        </nav>
                    )}
                </div>
            )}
        </section>
    );
}
