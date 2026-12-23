import React, { useRef } from "react";
import { createPortal } from "react-dom";
import {
    IconArrowDown,
    IconArrowUp,
    IconArrowsExchange,
    IconDeviceFloppy,
    IconLoader2,
    IconScale,
    IconUserDollar,
} from "@tabler/icons-react";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDateTime } from "@/Utils/datetime";

export const cashActions = [
    { id: "in", label: "Uang Masuk", shortLabel: "Masuk", icon: IconArrowDown },
    { id: "out", label: "Uang Keluar", shortLabel: "Keluar", icon: IconArrowUp },
    { id: "owner", label: "Setoran & Pengambilan Pemilik", shortLabel: "Pemilik", icon: IconUserDollar, managerial: true },
    { id: "exchange", label: "Tukar Pecahan", shortLabel: "Tukar", icon: IconArrowsExchange },
    { id: "reconcile", label: "Cocokkan Laci", shortLabel: "Cocokkan", icon: IconScale, managerial: true },
];

export const signedCurrency = (value) => {
    const amount = Number(value || 0);
    if (amount === 0) return formatCurrency(0);
    return `${amount > 0 ? "+" : "−"}${formatCurrency(Math.abs(amount))}`;
};

export const cashFocusClass = "scroll-mt-24 scroll-mb-28 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900";
export const cashFocusInsetClass = "scroll-mt-24 scroll-mb-28 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/60";
export const cashInputFocusClass = "scroll-mt-24 scroll-mb-28 focus:border-primary-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40";

export function CashSummary({ summary, loading = false }) {
    const drawerReady = summary.drawer_ready !== false && summary.total_cash !== null && summary.total_cash !== undefined;
    const periodLabel = summary.period_label || "Bulan berjalan";
    const operationalNet = Number(summary.period_operational_net ?? 0);
    const ownerNet = Number(summary.period_owner_net ?? 0);
    const reconcileDifference = Number(summary.period_reconcile_difference ?? 0);
    const periodNet = Number(summary.period_net ?? operationalNet + ownerNet);
    const cells = [
        {
            label: "Saldo laci sekarang",
            value: drawerReady ? formatCurrency(summary.total_cash || 0) : "Belum siap",
            note: !drawerReady
                ? "Pecahan laci belum diatur"
                : summary.last_transaction_at
                  ? `Terakhir berubah ${toDisplayDateTime(summary.last_transaction_at)}`
                  : "Hanya uang tunai di laci",
            primary: true,
        },
        {
            label: "Masuk tunai",
            value: signedCurrency(summary.period_operational_income || 0),
            note: `${periodLabel} · operasional`,
            className: Number(summary.period_operational_income || 0) === 0 ? "text-slate-600 dark:text-slate-300" : "text-success-700 dark:text-success-300",
        },
        {
            label: "Keluar tunai",
            value: signedCurrency(-Math.abs(Number(summary.period_operational_expense || 0))),
            note: `${periodLabel} · operasional`,
            className: Number(summary.period_operational_expense || 0) === 0 ? "text-slate-600 dark:text-slate-300" : "text-danger-700 dark:text-danger-300",
        },
        {
            label: "Non-tunai",
            value: signedCurrency(summary.period_non_cash_net || 0),
            note: Number(summary.period_non_cash_in || 0) === 0 && Number(summary.period_non_cash_out || 0) === 0
                ? "Belum ada QRIS/transfer"
                : Number(summary.period_non_cash_net || 0) === 0
                  ? "Masuk = keluar · tidak masuk laci"
                  : "QRIS/transfer · tidak masuk laci",
            noteTitle: `Dari pembayaran, tidak masuk laci. Masuk ${formatCurrency(summary.period_non_cash_in || 0)}, keluar ${formatCurrency(summary.period_non_cash_out || 0)}`,
        },
        {
            label: "Pemilik",
            value: signedCurrency(ownerNet),
            note: ownerNet < 0
                ? "Pengambilan lebih besar"
                : ownerNet > 0
                  ? "Setoran lebih besar"
                  : Number(summary.period_owner_deposit || 0) === 0 && Number(summary.period_owner_withdrawal || 0) === 0
                    ? "Belum ada aliran pemilik"
                    : "Setoran = pengambilan",
            noteTitle: `Setoran ${formatCurrency(summary.period_owner_deposit || 0)}, pengambilan ${formatCurrency(summary.period_owner_withdrawal || 0)}`,
        },
    ];

    return (
        <section aria-label="Ringkasan kas" aria-busy={loading} className="relative overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)] before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-linear-to-r before:from-primary-600 before:to-accent-500 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-2 pt-[3px] xl:flex xl:flex-nowrap xl:items-stretch">
                {cells.map((cell, index) => (
                    <div
                        key={cell.label}
                        className={`min-w-0 border-slate-200 px-4 pb-2.5 pt-2.5 dark:border-slate-800 ${cell.primary ? "xl:flex-[1.25] xl:pr-6" : "xl:flex-1"} ${
                            cell.primary ? "col-span-2 border-b xl:col-span-1 xl:border-b-0" : ""
                        } ${index > 0 ? "border-t sm:border-t-0 xl:border-l" : ""} ${
                            index === 2 || index === 4 ? "border-l xl:border-l" : ""
                        } ${index > 2 ? "border-t xl:border-t-0" : ""}`}
                    >
                        <p className="whitespace-nowrap text-xs font-semibold leading-4 text-slate-600 dark:text-slate-300">{cell.label}</p>
                        <p className={`mt-0.5 whitespace-nowrap font-bold tabular-nums ${
                            cell.primary
                                ? "text-[26px] font-extrabold leading-[1.15] tracking-tight text-slate-900 dark:text-slate-50"
                                : `text-base leading-6 ${cell.className || "text-slate-900 dark:text-slate-50"}`
                        }`}>
                            {cell.value}
                        </p>
                        <p title={cell.noteTitle || cell.note} className="text-xs leading-4 text-slate-500 dark:text-slate-400">{cell.note}</p>
                    </div>
                ))}
            </div>
            {loading && <p aria-hidden="true" className="border-t border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">Memuat saringan riwayat dan angka periode {periodLabel}...</p>}
            <details className="border-t border-slate-200 px-4 py-1.5 dark:border-slate-800">
                <summary className={`flex min-h-11 cursor-pointer items-center rounded-lg px-1 py-2 text-[13px] font-semibold text-slate-700 ${cashFocusClass} dark:text-slate-200`}>
                    Rekonsiliasi {periodLabel}: saldo awal + neto + selisih = saldo akhir
                </summary>
                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
                    {[
                        ["Saldo awal periode", formatCurrency(summary.period_opening_balance || 0)],
                        ["Operasional tunai neto", signedCurrency(operationalNet)],
                        ["Pemilik, neto sesudah koreksi", signedCurrency(ownerNet)],
                        ["Neto periode", signedCurrency(periodNet)],
                        ["Selisih Cocokkan Laci", signedCurrency(reconcileDifference)],
                        ["Saldo akhir periode", formatCurrency(summary.period_closing_balance || 0)],
                    ].map(([label, value]) => (
                        <div key={label} className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-2 dark:border-slate-800">
                            <dt className="text-slate-600 dark:text-slate-300">{label}</dt>
                            <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{value}</dd>
                        </div>
                    ))}
                </dl>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Angka periode mengikuti saringan tanggal riwayat. Non-tunai tidak masuk saldo laci.
                </p>
            </details>
        </section>
    );
}

const visibleActions = (canManagerial) =>
    cashActions.filter((action) => canManagerial || !action.managerial);

export function CashWorkTabs({ activeMode, onChoose, canManagerial = false, disabled = false, draftModes = [] }) {
    const actions = visibleActions(canManagerial);
    const tabRefs = useRef({});
    const onKeyDown = (event, index) => {
        const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: actions.length - 1 };
        if (!(event.key in keys) || disabled) return;
        event.preventDefault();
        const next = actions[(keys[event.key] + actions.length) % actions.length];
        onChoose(next.id);
        tabRefs.current[next.id]?.focus();
    };
    return (
        <div
            role="tablist"
            aria-label="Pekerjaan kas"
            className="hidden flex-wrap gap-1 rounded-[10px] border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950 md:flex"
        >
            {actions.map((action, index) => {
                const Icon = action.icon;
                const active = activeMode === action.id;
                return (
                    <button
                        key={action.id}
                        ref={(node) => { tabRefs.current[action.id] = node; }}
                        type="button"
                        role="tab"
                        id={`cash-tab-${action.id}`}
                        aria-selected={active}
                        aria-controls="cash-work-panel"
                        tabIndex={active ? 0 : -1}
                        onKeyDown={(event) => onKeyDown(event, index)}
                        aria-label={draftModes.includes(action.id) ? `${action.label}, ada draf belum disimpan` : action.label}
                        title={draftModes.includes(action.id) ? "Ada draf belum disimpan di pekerjaan ini" : undefined}
                        disabled={disabled}
                        onClick={() => onChoose(action.id)}
                        className={`flex min-h-11 flex-auto items-center justify-center gap-[7px] whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-semibold leading-tight transition motion-reduce:transition-none ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 ${
                            active
                                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-50 dark:ring-slate-700"
                                : "text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-50"
                        }`}
                    >
                        <Icon size={17} aria-hidden="true" className={`flex-none ${active ? "text-primary-600 dark:text-primary-300" : ""}`} />
                        <span>{action.label}</span>
                        {draftModes.includes(action.id) && <span className="inline-flex flex-none items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-warning-700 dark:text-warning-300"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-warning-500 ring-2 ring-warning-100 dark:ring-warning-950" />Draf</span>}
                    </button>
                );
            })}
        </div>
    );
}

export function CashMobileActionBar({ activeMode, onChoose, canManagerial = false, disabled = false, draftModes = [] }) {
    const actions = visibleActions(canManagerial);
    // Portal ke body: animasi masuk halaman membuat fixed di dalam
    // konten menempel ke tinggi halaman, bukan viewport mobile.
    return createPortal(
        <nav
            aria-label="Pekerjaan kas cepat"
            className={`fixed inset-x-0 bottom-0 z-40 grid ${actions.length === 5 ? "grid-cols-5" : "grid-cols-3"} gap-1 border-t border-slate-200 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-lg backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95`}
        >
            {actions.map((action) => {
                const Icon = action.icon;
                const active = activeMode === action.id;
                return (
                    <button
                        key={action.id}
                        type="button"
                        aria-pressed={active}
                        aria-label={draftModes.includes(action.id) ? `${action.label}, ada draf belum disimpan` : action.label}
                        title={draftModes.includes(action.id) ? "Ada draf belum disimpan di pekerjaan ini" : undefined}
                        disabled={disabled}
                        onClick={() => onChoose(action.id)}
                        className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-[9px] px-1 py-1 text-xs font-semibold leading-tight ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 ${
                            active
                                ? "bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300"
                                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                    >
                        <Icon size={19} aria-hidden="true" />
                        {action.shortLabel}
                        {draftModes.includes(action.id) && <span aria-hidden="true" title="Draf belum disimpan" className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-warning-100 px-1 py-px text-[10px] font-bold uppercase tracking-wide text-warning-800 dark:bg-warning-950 dark:text-warning-200"><span className="h-1.5 w-1.5 rounded-full bg-warning-500" />Draf</span>}
                    </button>
                );
            })}
        </nav>,
        document.body,
    );
}

export const inputClass = `h-11 w-full min-w-0 rounded-[9px] border border-slate-300 bg-white px-3 text-[13.5px] text-slate-900 shadow-xs placeholder:text-slate-500 ${cashInputFocusClass} disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400`;
export const labelClass = "mb-[5px] block text-xs font-semibold text-slate-800 dark:text-slate-100";

export function FieldError({ id, message }) {
    if (!message) return null;
    return <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-danger-700 dark:text-danger-300">{message}</p>;
}

export function SaveBar({ summary, reason, disabled, pending, confirming = false, label, onSubmit }) {
    return (
        <div className="sticky bottom-24 z-20 mx-2.5 mb-2.5 rounded-[10px] border border-slate-300 bg-white/95 px-3 py-2.5 shadow-[0_12px_32px_rgba(24,24,27,0.18)] backdrop-blur md:bottom-2.5 dark:border-slate-700 dark:bg-slate-900/95">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                    <p className="text-[13.5px] font-bold tabular-nums text-slate-900 dark:text-slate-50">{summary}</p>
                    {reason && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{reason}</p>}
                </div>
                <button
                    type="button"
                    onClick={onSubmit}
                    disabled={disabled || pending || confirming}
                    className={`inline-flex min-h-11 flex-none items-center justify-center gap-2 rounded-[9px] bg-slate-900 px-[18px] py-2 text-[13.5px] font-bold text-white shadow-xs transition motion-reduce:transition-none hover:bg-slate-800 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white`}
                >
                    {pending
                        ? <IconLoader2 size={17} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                        : <IconDeviceFloppy size={17} aria-hidden="true" />}
                    {pending ? "Menyimpan..." : confirming ? "Menunggu konfirmasi..." : label}
                </button>
            </div>
        </div>
    );
}
