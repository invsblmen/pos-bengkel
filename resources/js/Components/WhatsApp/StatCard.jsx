import React from "react";
import { StatTileChip } from "@/Components/Dashboard/PageHeader";

/**
 * Kartu statistik bersama area WhatsApp.
 * Tile KPI pola resmi yang sama dengan modul lain: chip titik status
 * gradien StatTileChip (meredup hanya saat nol), tanpa glyph ikon dan
 * tanpa kotak netral khusus. Nama tone lama (amber/emerald/red/blue)
 * tetap diterima sebagai alias.
 */
export default function StatCard({ title, value, tone = "slate", helper }) {
    const toneAlias = { amber: "warning", emerald: "success", red: "danger", blue: "primary" };
    const count = Number(value) || 0;

    return (
        <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{title}</p>
                    <p className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${count === 0 ? "text-slate-600 dark:text-slate-300" : "text-slate-900 dark:text-slate-50"}`}>{value ?? 0}</p>
                    {helper ? <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{helper}</p> : null}
                </div>
                <StatTileChip tone={toneAlias[tone] ?? tone} count={count} />
            </div>
        </div>
    );
}
