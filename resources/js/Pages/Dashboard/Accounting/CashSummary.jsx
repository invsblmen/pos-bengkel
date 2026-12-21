import React from "react";
import { createPortal } from "react-dom";
import {
    IconArrowDown,
    IconArrowUp,
    IconArrowsExchange,
    IconDeviceFloppy,
    IconScale,
} from "@tabler/icons-react";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDateTime } from "@/Utils/datetime";

export const cashActions = [
    { id: "in", label: "Uang Masuk", hint: "Catat tunai masuk laci", icon: IconArrowDown, tone: "success" },
    { id: "out", label: "Uang Keluar", hint: "Catat tunai keluar laci", icon: IconArrowUp, tone: "danger" },
    { id: "exchange", label: "Tukar Pecahan", hint: "Saldo tetap, pecahan berubah", icon: IconArrowsExchange, tone: "slate" },
    { id: "reconcile", label: "Cocokkan Laci", hint: "Hitung uang fisik di laci", icon: IconScale, tone: "warning" },
];

const toneClasses = {
    success: "bg-success-50 text-success-700 ring-success-200 dark:bg-success-950/40 dark:text-success-300 dark:ring-success-800",
    danger: "bg-danger-50 text-danger-700 ring-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:ring-danger-800",
    warning: "bg-warning-50 text-warning-700 ring-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:ring-warning-800",
    slate: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700",
};

export const signedCurrency = (value) => {
    const amount = Number(value || 0);
    if (amount === 0) return formatCurrency(0);
    return `${amount > 0 ? "+" : "−"}${formatCurrency(Math.abs(amount))}`;
};

export function CashSummary({ summary }) {
    const periodLabel = summary.period_label || "Bulan berjalan";
    const operationalNet = Number(summary.period_operational_net ?? 0);
    const ownerNet = Number(summary.period_owner_net ?? 0);
    const reconcileDifference = Number(summary.period_reconcile_difference ?? 0);
    const periodNet = Number(summary.period_net ?? operationalNet + ownerNet);
    const netClass = (value) => value < 0
        ? "text-danger-700 dark:text-danger-300"
        : "text-slate-900 dark:text-slate-50";

    return (
        <section className="grid gap-3 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.6fr)]">
            <div className="velora-layered rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Saldo Laci Fisik</p>
                <p className="mt-2 wrap-break-word text-3xl font-semibold tracking-tight tabular-nums text-slate-900 sm:text-4xl dark:text-slate-50">
                    {formatCurrency(summary.total_cash || 0)}
                </p>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    Hanya uang tunai dari jumlah tiap pecahan.
                    {summary.last_transaction_at && <> Terakhir berubah {toDisplayDateTime(summary.last_transaction_at)}.</>}
                </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-semibold text-slate-900 dark:text-slate-50">Rekonsiliasi {periodLabel}</h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Mengikuti saringan tanggal riwayat</span>
                </div>
                <dl className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-slate-600 dark:text-slate-300">Saldo awal periode</dt>
                        <dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(summary.period_opening_balance || 0)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-slate-600 dark:text-slate-300">
                            Operasional tunai neto
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                                di luar pemilik · masuk {formatCurrency(summary.period_operational_income || 0)} · keluar {formatCurrency(summary.period_operational_expense || 0)}
                            </span>
                        </dt>
                        <dd className={`text-sm font-semibold tabular-nums ${netClass(operationalNet)}`}>
                            {signedCurrency(operationalNet)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-slate-600 dark:text-slate-300">
                            Aliran pemilik neto
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                                neto koreksi · setoran {formatCurrency(summary.period_owner_deposit || 0)} · pengambilan {formatCurrency(summary.period_owner_withdrawal || 0)}
                            </span>
                        </dt>
                        <dd className={`text-sm font-semibold tabular-nums ${netClass(ownerNet)}`}>
                            {signedCurrency(ownerNet)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm font-medium text-slate-700 dark:text-slate-200">Neto periode</dt>
                        <dd className={`text-sm font-semibold tabular-nums ${netClass(periodNet)}`}>
                            {signedCurrency(periodNet)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-slate-600 dark:text-slate-300">Selisih Cocokkan Laci</dt>
                        <dd className={`text-sm font-semibold tabular-nums ${reconcileDifference !== 0 ? "text-warning-700 dark:text-warning-300" : "text-slate-900 dark:text-slate-50"}`}>
                            {signedCurrency(reconcileDifference)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm font-medium text-slate-700 dark:text-slate-200">Saldo akhir periode</dt>
                        <dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(summary.period_closing_balance || 0)}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-slate-600 dark:text-slate-300">
                            Non-tunai <span className="text-xs">(tidak masuk laci)</span>
                        </dt>
                        <dd className="text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {signedCurrency(summary.period_non_cash_net || 0)}
                            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                                masuk {formatCurrency(summary.period_non_cash_in || 0)} · keluar {formatCurrency(summary.period_non_cash_out || 0)}
                            </span>
                        </dd>
                    </div>
                </dl>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Saldo awal + neto periode + selisih Cocokkan Laci = saldo akhir periode.
                </p>
            </div>
        </section>
    );
}

export function CashActionCards({ activeMode, onChoose, canManagerial = false }) {
    const actions = canManagerial ? cashActions : cashActions.filter((action) => action.id !== "reconcile");
    return (
        <nav aria-label="Pekerjaan kas" className={`grid grid-cols-2 gap-3 ${actions.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
            {actions.map((action) => {
                const Icon = action.icon;
                const active = activeMode === action.id;
                return (
                    <button
                        key={action.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChoose(action.id)}
                        className={`min-h-24 rounded-xl border bg-white p-4 text-left shadow-xs transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-900 ${
                            active
                                ? "border-primary-400 ring-1 ring-primary-500/40 dark:border-primary-600"
                                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                        }`}
                    >
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${toneClasses[action.tone]}`}>
                            <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className="mt-3 block font-semibold text-slate-900 dark:text-slate-50">{action.label}</span>
                        <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-300">{action.hint}</span>
                    </button>
                );
            })}
        </nav>
    );
}

export function CashMobileActionBar({ activeMode, onChoose, canManagerial = false }) {
    const actions = canManagerial ? cashActions : cashActions.filter((action) => action.id !== "reconcile");
    // Portal ke body: animasi masuk halaman membuat fixed di dalam
    // konten menempel ke tinggi halaman, bukan viewport mobile.
    return createPortal(
        <nav aria-label="Pekerjaan kas cepat" className={`fixed inset-x-3 bottom-3 z-40 grid ${actions.length === 4 ? "grid-cols-4" : "grid-cols-3"} gap-1 rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95`}>
            {actions.map((action) => {
                const Icon = action.icon;
                const active = activeMode === action.id;
                return (
                    <button
                        key={action.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChoose(action.id)}
                        className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-semibold leading-tight focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${
                            active
                                ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900"
                                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                    >
                        <Icon size={19} aria-hidden="true" />
                        {action.label}
                    </button>
                );
            })}
        </nav>,
        document.body,
    );
}

export const inputClass = "h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50";
export const labelClass = "mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-100";

export function FieldError({ id, message }) {
    if (!message) return null;
    return <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-danger-700 dark:text-danger-300">{message}</p>;
}

export function SaveBar({ summary, reason, disabled, pending, label, onSubmit }) {
    return (
        <div className="sticky bottom-24 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5 md:bottom-4 dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                    <p className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{summary}</p>
                    {reason && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{reason}</p>}
                </div>
                <button
                    type="button"
                    onClick={onSubmit}
                    disabled={disabled || pending}
                    className="inline-flex min-h-11 flex-none items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                >
                    <IconDeviceFloppy size={17} aria-hidden="true" />
                    {pending ? "Menyimpan..." : label}
                </button>
            </div>
        </div>
    );
}
