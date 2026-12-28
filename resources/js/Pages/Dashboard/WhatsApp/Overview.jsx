import React, { useState } from "react";
import { Head, Link, router } from "@inertiajs/react";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import StatCard from "@/Components/WhatsApp/StatCard";
import HealthBadge from "@/Components/WhatsApp/HealthBadge";
import { toDisplayDateTime } from "@/Utils/datetime";
import { confirmAction } from "@/Utils/confirm";
import {
    IconBrandWhatsapp,
    IconRefresh,
    IconSend,
    IconSettings,
    IconShieldX,
} from "@tabler/icons-react";

export default function Overview({ summary = {}, monitoring = {}, recentFailed = [] }) {
    const [refreshing, setRefreshing] = useState(false);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });

    const reloadPage = () => {
        setRefreshing(true);
        router.reload({
            only: ["summary", "monitoring", "recentFailed"],
            preserveScroll: true,
            preserveState: true,
            onFinish: () => setRefreshing(false),
        });
    };

    const retryOutbound = async (row) => {
        const id = row.id;
        const key = `${id}:retry`;
        if (pendingActions.has(key)) return;
        const ok = await confirmAction(
            `Kirim ulang pesan WhatsApp ke ${row.phone}? Pesan akan masuk antrean kirim lagi.`,
            { title: "Kirim Ulang Pesan?", confirmText: "Ya, Kirim Ulang" },
        );
        if (!ok) return;
        addPending(key);
        router.post(route("whatsapp.logs.retry", id), {}, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                router.reload({ only: ["summary", "recentFailed"], preserveScroll: true, preserveState: true });
            },
            onFinish: () => clearPending(key),
        });
    };

    return (
        <>
            <Head title="Ringkasan WhatsApp" />

            <PageHeader
                title="Ringkasan WhatsApp"
                description="Satu tempat untuk menjawab: apakah WhatsApp sehat?"
                icon={<IconBrandWhatsapp size={26} className="text-success-600 dark:text-success-400" />}
            >
                <Link href={route("whatsapp.settings.edit")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    <IconSettings size={16} aria-hidden="true" />
                    Konfigurasi
                </Link>
                <button type="button" onClick={reloadPage} disabled={refreshing} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    <IconRefresh size={16} aria-hidden="true" className={refreshing ? "animate-spin" : ""} />
                    {refreshing ? "Memuat..." : "Muat Ulang"}
                </button>
                <Link href={route("whatsapp.messages.index")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950">
                    <IconSend size={16} aria-hidden="true" />
                    Kirim Pesan
                </Link>
            </PageHeader>

            <div className="mb-6 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                <HealthBadge monitoring={monitoring} showWorker detail />
            </div>

            {(summary?.queue_pending ?? 0) > 0 && (
                <div role="alert" className="mb-6 rounded-xl border border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 px-4 py-3 text-sm text-warning-800 dark:text-warning-400">
                    Ada {summary.queue_pending} pekerjaan WhatsApp yang masih antre. Pesan belum terkirim sampai worker antrean berjalan: pastikan proses <span className="font-semibold">php artisan queue:work</span> aktif, lalu pantau halaman Antrean &amp; Worker.
                </div>
            )}

            {(summary?.queue_failed ?? 0) > 0 && (
                <div role="alert" className="mb-6 rounded-xl border border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 px-4 py-3 text-sm text-danger-700 dark:text-danger-400">
                    Ada {summary.queue_failed} pekerjaan gagal di tabel <span className="font-semibold">failed_jobs</span>. Periksa detailnya dengan <span className="font-semibold">php artisan queue:failed</span>, perbaiki penyebabnya, lalu coba kirim lagi dari daftar di bawah.
                </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <StatCard title="Total Pesan Keluar" value={summary?.outbound_total} tone="primary" />
                <StatCard title="Sedang Antre" value={summary?.outbound_queued} tone="warning" />
                <StatCard title="Terkirim" value={summary?.outbound_sent} tone="success" />
                <StatCard title="Gagal" value={summary?.outbound_failed} tone="danger" />
                <StatCard title="Pelanggan Siap Kirim" value={summary?.customers} tone="success" />
                <StatCard title="Pengingat Mendatang" value={summary?.appointments} tone="primary" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Pesan Gagal Terbaru</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Pesan keluar terakhir yang gagal terkirim. Coba lagi langsung dari sini.</p>
                    </div>
                    <Link
                        href={route("whatsapp.logs.index")}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconShieldX size={16} aria-hidden="true" />
                        Semua Catatan
                    </Link>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                        <thead className="bg-slate-50 border-y border-slate-200 dark:bg-slate-800 dark:border-slate-800">
                            <tr>
                                <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Waktu</th>
                                <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Jenis Kejadian</th>
                                <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Nomor</th>
                                <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Penyebab Gagal</th>
                                <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recentFailed.length ? (
                                recentFailed.map((row) => (
                                    <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800 align-top">
                                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">{toDisplayDateTime(row.created_at)}</td>
                                        <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">{row.event_type}</td>
                                        <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-100">{row.phone}</td>
                                        <td className="px-3 py-2.5 text-danger-600 dark:text-danger-400 max-w-[320px] wrap-break-word">{row.error_message || "-"}</td>
                                        <td className="px-3 py-2.5">
                                            {row.dedupe_key ? (
                                                <span className="text-xs text-slate-500 dark:text-slate-400">Terjadwal</span>
                                            ) : (
                                            <button
                                                type="button"
                                                onClick={() => retryOutbound(row)}
                                                disabled={pendingActions.has(`${row.id}:retry`)}
                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-warning-300 bg-warning-50 px-3 py-2 text-xs font-medium text-warning-700 hover:bg-warning-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400 dark:hover:bg-warning-900/50"
                                            >
                                                <IconRefresh size={14} aria-hidden="true" />
                                                {pendingActions.has(`${row.id}:retry`) ? "Memproses..." : "Coba Lagi"}
                                            </button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={5} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">Tidak ada pesan gagal. Antrean pengiriman bersih; pesan baru yang gagal akan muncul di sini untuk dicoba lagi.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}
