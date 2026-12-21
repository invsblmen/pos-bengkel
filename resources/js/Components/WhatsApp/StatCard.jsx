import React from "react";

/**
 * Kartu statistik bersama area WhatsApp.
 * Permukaan selalu netral; warna tone hanya aksen kecil pada kotak ikon.
 * Nama tone lama (amber/emerald/red/blue) tetap diterima sebagai alias.
 */
export default function StatCard({ title, value, icon, tone = "slate", helper }) {
    const toneClass = {
        slate: "text-slate-600 dark:text-slate-300",
        primary: "text-primary-600 dark:text-primary-400",
        success: "text-success-600 dark:text-success-400",
        warning: "text-warning-600 dark:text-warning-400",
        danger: "text-danger-600 dark:text-danger-400",
        amber: "text-warning-600 dark:text-warning-400",
        emerald: "text-success-600 dark:text-success-400",
        red: "text-danger-600 dark:text-danger-400",
        blue: "text-primary-600 dark:text-primary-400",
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{value ?? 0}</p>
                    {helper ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{helper}</p> : null}
                </div>
                {icon ? (
                    <span
                        aria-hidden="true"
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900 ${toneClass[tone] ?? toneClass.slate}`}
                    >
                        {icon}
                    </span>
                ) : null}
            </div>
        </div>
    );
}
