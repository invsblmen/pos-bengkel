import React from "react";

/**
 * Kartu statistik bersama area WhatsApp.
 * Permukaan selalu netral; warna tone hanya titik status kecil
 * (pola resmi tile KPI, tanpa glyph ikon). Nama tone lama
 * (amber/emerald/red/blue) tetap diterima sebagai alias.
 */
export default function StatCard({ title, value, tone = "slate", helper }) {
    const dotClass = {
        slate: "bg-slate-400 dark:bg-slate-500",
        primary: "bg-primary-500",
        success: "bg-success-500",
        warning: "bg-warning-500",
        danger: "bg-danger-500",
        amber: "bg-warning-500",
        emerald: "bg-success-500",
        red: "bg-danger-500",
        blue: "bg-primary-500",
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{value ?? 0}</p>
                    {helper ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{helper}</p> : null}
                </div>
                <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
                >
                    <span className={`h-2.5 w-2.5 rounded-full ${dotClass[tone] ?? dotClass.slate}`} />
                </span>
            </div>
        </div>
    );
}
