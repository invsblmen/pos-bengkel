import React, { useMemo, useState } from "react";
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
import EmptyState from "@/Components/Dashboard/EmptyState";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDateLong, toDisplayTime } from "@/Utils/datetime";

const filterOptions = [
    ["all", "Semua"],
    ["income", "Uang masuk"],
    ["expense", "Uang keluar"],
    ["owner_deposit", "Setoran pemilik"],
    ["owner_withdrawal", "Pengambilan pemilik"],
    ["correction", "Koreksi"],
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
    onReverse,
}) {
    const [search, setSearch] = useState("");
    const [showAll, setShowAll] = useState(false);
    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (!needle) return transactions;
        return transactions.filter((transaction) =>
            [transaction.description, transaction.created_by, transactionMeta(transaction).label, transaction.source]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(needle),
        );
    }, [transactions, search]);
    const visible = showAll ? filtered : filtered.slice(0, 12);
    const groups = useMemo(() => {
        const map = new Map();
        visible.forEach((transaction) => {
            const day = String(transaction.happened_at || "").slice(0, 10) || "tanpa-tanggal";
            if (!map.has(day)) map.set(day, []);
            map.get(day).push(transaction);
        });
        return [...map.entries()];
    }, [visible]);
    const hasServerFilter = Boolean(filters.date_from || filters.date_to || filters.transaction_type !== "all");

    return (
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 sm:p-5 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-50">
                            <IconHistory size={20} aria-hidden="true" /> Riwayat Kas
                        </h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                            Saldo sesudah transaksi membantu menelusuri selisih laci.
                        </p>
                    </div>
                    {(hasServerFilter || search) && (
                        <button
                            type="button"
                            onClick={() => { setSearch(""); onResetFilters(); }}
                            className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Reset saringan
                        </button>
                    )}
                </div>

                <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_150px_150px]">
                    <label className="relative block">
                        <span className="sr-only">Cari riwayat kas</span>
                        <IconSearch size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari keterangan"
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </label>
                    <label className="block">
                        <span className="sr-only">Tanggal mulai</span>
                        <input
                            type="date"
                            value={filters.date_from || ""}
                            max={filters.date_to || undefined}
                            onChange={(event) => onFiltersChange({ ...filters, date_from: event.target.value })}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </label>
                    <label className="block">
                        <span className="sr-only">Tanggal selesai</span>
                        <input
                            type="date"
                            value={filters.date_to || ""}
                            min={filters.date_from || undefined}
                            onChange={(event) => onFiltersChange({ ...filters, date_to: event.target.value })}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </label>
                </div>

                <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Saringan jenis transaksi">
                    {filterOptions.map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={filters.transaction_type === value}
                            onClick={() => onFiltersChange({ ...filters, transaction_type: value })}
                            className={`min-h-10 flex-none rounded-full border px-3 py-2 text-xs font-semibold transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${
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
                <EmptyState
                    icon={IconCash}
                    title="Tidak ada transaksi yang cocok"
                    description="Ubah kata pencarian, tanggal, atau jenis transaksi. Reset saringan untuk melihat riwayat terakhir lagi."
                    action={(hasServerFilter || search) ? (
                        <button
                            type="button"
                            onClick={() => { setSearch(""); onResetFilters(); }}
                            className="min-h-10 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-slate-50 dark:text-slate-900"
                        >
                            Reset saringan
                        </button>
                    ) : null}
                />
            ) : (
                <div>
                    {groups.map(([day, rows]) => (
                        <div key={day}>
                            <h3 className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600 sm:px-5 dark:bg-slate-950 dark:text-slate-300">
                                {day === "tanpa-tanggal" ? "Tanpa tanggal" : toDisplayDateLong(day)}
                            </h3>
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {rows.map((transaction) => {
                                    const meta = transactionMeta(transaction);
                                    const Icon = meta.icon;
                                    const signed = Number(transaction.amount_signed ?? transaction.amount ?? 0);
                                    const reversed = transaction.meta?.reversed_by_transaction_id;
                                    return (
                                        <li key={transaction.id} className="px-4 py-3 sm:px-5">
                                            <div className="flex items-start gap-3">
                                                <span className={`mt-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-full ring-1 ${toneClasses[meta.tone]}`}>
                                                    <Icon size={17} aria-hidden="true" />
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{meta.label}</p>
                                                        <p className={`text-right font-semibold tabular-nums ${
                                                            signed > 0
                                                                ? "text-success-700 dark:text-success-300"
                                                                : signed < 0
                                                                  ? "text-danger-700 dark:text-danger-300"
                                                                  : "text-slate-600 dark:text-slate-300"
                                                        }`}>
                                                            {signedLabel(signed)}
                                                        </p>
                                                    </div>
                                                    {transaction.description && (
                                                        <p className="mt-0.5 wrap-break-word text-sm text-slate-600 dark:text-slate-300">
                                                            {transaction.description}
                                                        </p>
                                                    )}
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                                        <span>{toDisplayTime(transaction.happened_at || "")} WIB</span>
                                                        {transaction.created_by && <span>oleh {transaction.created_by}</span>}
                                                        <span className="tabular-nums">
                                                            Saldo sesudahnya <strong className="font-semibold text-slate-700 dark:text-slate-200">{formatCurrency(transaction.balance_after || 0)}</strong>
                                                        </span>
                                                        {reversed && (
                                                            <span className="font-medium text-warning-700 dark:text-warning-300">
                                                                Sudah dikoreksi{transaction.meta?.reversed_by_name ? ` oleh ${transaction.meta.reversed_by_name}` : ""}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {(transaction.items || []).length > 0 && (
                                                        <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                            {transaction.items.map((item) =>
                                                                `${item.direction === "in" ? "+" : "−"} ${formatCurrency(item.denomination_value)} × ${item.quantity}`,
                                                            ).join(" · ")}
                                                        </p>
                                                    )}
                                                </div>
                                                {canCorrect && transaction.can_reverse && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onReverse(transaction)}
                                                        className="min-h-10 flex-none rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        Koreksi
                                                    </button>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                    {filtered.length > 12 && (
                        <div className="border-t border-slate-200 p-3 text-center dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => setShowAll((value) => !value)}
                                className="min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:text-primary-300 dark:hover:bg-primary-950/30"
                            >
                                {showAll ? "Tampilkan lebih sedikit" : `Muat ${filtered.length - 12} transaksi lagi`}
                            </button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
