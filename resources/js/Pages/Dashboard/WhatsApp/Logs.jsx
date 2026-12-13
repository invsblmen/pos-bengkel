import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import Pagination from "@/Components/Dashboard/Pagination";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import StatCard from "@/Components/WhatsApp/StatCard";
import { toDisplayDateTime } from "@/Utils/datetime";
import { useRealtimeEvents } from "@/Hooks/useRealtimeEvents";
import {
    IconClockHour4,
    IconSend,
    IconAlertTriangle,
    IconWebhook,
    IconShieldX,
    IconRefresh,
} from "@tabler/icons-react";

const statusClassName = {
    queued: "border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 text-warning-700 dark:text-warning-400",
    sent: "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400",
    failed: "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400",
};

const statusLabel = {
    all: "Semua status",
    queued: "Antre",
    sent: "Terkirim",
    failed: "Gagal",
};

export default function Logs({ filters, summary, outboundStatuses, webhookEvents, outboundLogs, webhookLogs }) {
    const { props } = usePage();
    const flash = props?.flash || {};

    const [outboundQueryText, setOutboundQueryText] = useState(filters?.outbound_q || "");
    const [webhookQueryText, setWebhookQueryText] = useState(filters?.webhook_q || "");
    const [dateFrom, setDateFrom] = useState(filters?.date_from || "");
    const [dateTo, setDateTo] = useState(filters?.date_to || "");
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });

    const outboundStatusValue = filters?.outbound_status || "all";
    const webhookEventValue = filters?.webhook_event || "all";

    const debounceRef = useRef(null);
    const fallbackPollingRef = useRef(null);

    const outboundCountLabel = useMemo(() => {
        if (!outboundLogs?.total) return "0 data";
        return `${outboundLogs.total} data`;
    }, [outboundLogs?.total]);

    const webhookCountLabel = useMemo(() => {
        if (!webhookLogs?.total) return "0 data";
        return `${webhookLogs.total} data`;
    }, [webhookLogs?.total]);

    const applyFilters = (nextFilters) => {
        router.get(route("whatsapp.logs.index"), nextFilters, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const currentFilters = useMemo(() => ({
        outbound_q: outboundQueryText,
        outbound_status: outboundStatusValue,
        webhook_q: webhookQueryText,
        webhook_event: webhookEventValue,
        date_from: dateFrom,
        date_to: dateTo,
    }), [outboundQueryText, outboundStatusValue, webhookQueryText, webhookEventValue, dateFrom, dateTo]);

    const scheduleRealtimeReload = useCallback(() => {
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
        }

        debounceRef.current = setTimeout(() => {
            router.reload({
                only: ["summary", "outboundLogs", "webhookLogs", "webhookEvents"],
                preserveScroll: true,
                preserveState: true,
            });
        }, 500);
    }, []);

    const { status: realtimeConnectionStatus } = useRealtimeEvents({
        enabled: true,
        domains: ["whatsapp"],
        onEvent: (payload) => {
            if (payload?.domain !== "whatsapp") return;
            scheduleRealtimeReload();
        },
    });

    const realtimeStatus = realtimeConnectionStatus === "connected"
        ? "connected"
        : realtimeConnectionStatus === "connecting"
            ? "checking"
            : "disconnected";

    useEffect(() => {
        setOutboundQueryText(filters?.outbound_q || "");
        setWebhookQueryText(filters?.webhook_q || "");
        setDateFrom(filters?.date_from || "");
        setDateTo(filters?.date_to || "");
    }, [filters]);

    useEffect(() => {
        return () => {
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (fallbackPollingRef.current) {
            clearInterval(fallbackPollingRef.current);
            fallbackPollingRef.current = null;
        }

        if (realtimeStatus === "connected") {
            return undefined;
        }

        fallbackPollingRef.current = setInterval(() => {
            router.reload({
                only: ["summary", "outboundLogs", "webhookLogs", "webhookEvents"],
                preserveScroll: true,
                preserveState: true,
            });
        }, 12000);

        return () => {
            if (fallbackPollingRef.current) {
                clearInterval(fallbackPollingRef.current);
                fallbackPollingRef.current = null;
            }
        };
    }, [realtimeStatus]);

    const realtimeStatusBadge = {
        connected: {
            label: "Pembaruan langsung terhubung",
            className: "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400",
            dotClassName: "bg-success-500",
        },
        disconnected: {
            label: "Pembaruan langsung terputus, memeriksa berkala",
            className: "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400",
            dotClassName: "bg-danger-500",
        },
        checking: {
            label: "Memeriksa pembaruan langsung",
            className: "border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 text-warning-700 dark:text-warning-400",
            dotClassName: "bg-warning-500",
        },
    };

    const activeRealtimeBadge = realtimeStatusBadge[realtimeStatus] || realtimeStatusBadge.checking;

    const submitFilterForm = (event) => {
        event.preventDefault();
        applyFilters(currentFilters);
    };

    const clearFilters = () => {
        const reset = {
            outbound_q: "",
            outbound_status: "all",
            webhook_q: "",
            webhook_event: "all",
            date_from: "",
            date_to: "",
        };
        setOutboundQueryText("");
        setWebhookQueryText("");
        setDateFrom("");
        setDateTo("");
        applyFilters(reset);
    };

    const retryOutbound = (id) => {
        const key = `${id}:retry`;
        if (pendingActions.has(key)) return;
        addPending(key);
        router.post(route("whatsapp.logs.retry", id), {}, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                router.reload({ only: ["outboundLogs"], preserveScroll: true, preserveState: true });
            },
            onError: () => {
                // keep existing behavior
            },
            onFinish: () => clearPending(key),
        });
    };

    const hasActiveFilters = Boolean(
        outboundQueryText || webhookQueryText || dateFrom || dateTo
        || outboundStatusValue !== "all" || webhookEventValue !== "all"
    );

    return (
        <>
            <Head title="Catatan Pesan WhatsApp" />

            <PageHeader
                title="Catatan Pesan"
                description="Pantau pesan keluar dan kejadian webhook dari layanan Go."
            >
                <Link
                    href={route("whatsapp.messages.index")}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                >
                    <IconSend size={16} aria-hidden="true" />
                    Kirim Pesan
                </Link>
                <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${activeRealtimeBadge.className}`}>
                    <span className={`h-2 w-2 rounded-full ${activeRealtimeBadge.dotClassName}`}></span>
                    <span>{activeRealtimeBadge.label}</span>
                </div>
            </PageHeader>

            {flash?.success && (
                <div role="status" className="mb-4 rounded-lg border border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 px-4 py-3 text-sm text-success-700 dark:text-success-400">
                    {flash.success}
                </div>
            )}

            <form onSubmit={submitFilterForm} className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                        <label htmlFor="outbound-q" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Cari pesan keluar (nomor, isi, atau kejadian)</label>
                        <input
                            id="outbound-q"
                            type="search"
                            value={outboundQueryText}
                            onChange={(e) => setOutboundQueryText(e.target.value)}
                            className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            placeholder="Contoh: 62812"
                        />
                    </div>
                    <div>
                        <label htmlFor="webhook-q" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Cari webhook (kejadian atau perangkat)</label>
                        <input
                            id="webhook-q"
                            type="search"
                            value={webhookQueryText}
                            onChange={(e) => setWebhookQueryText(e.target.value)}
                            className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            placeholder="Contoh: message.ack"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label htmlFor="date-from" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Dari tanggal</label>
                            <input
                                id="date-from"
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            />
                        </div>
                        <div>
                            <label htmlFor="date-to" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Sampai tanggal</label>
                            <input
                                id="date-to"
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            />
                        </div>
                    </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                    <button type="submit" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950">
                        Terapkan Filter
                    </button>
                    <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        Atur Ulang Filter
                    </button>
                </div>
            </form>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <StatCard title="Total Pesan Keluar" value={summary?.outbound_total} icon={<IconSend size={18} />} tone="primary" />
                <StatCard title="Sedang Antre" value={summary?.outbound_queued} icon={<IconClockHour4 size={18} />} tone="warning" />
                <StatCard title="Terkirim" value={summary?.outbound_sent} icon={<IconSend size={18} />} tone="success" />
                <StatCard title="Gagal" value={summary?.outbound_failed} icon={<IconAlertTriangle size={18} />} tone="danger" />
                <StatCard title="Pekerjaan Antre" value={summary?.queue_pending} icon={<IconClockHour4 size={18} />} tone="warning" />
                <StatCard title="Pekerjaan Gagal" value={summary?.queue_failed} icon={<IconShieldX size={18} />} tone="danger" />
                <StatCard title="Total Webhook" value={summary?.webhook_total} icon={<IconWebhook size={18} />} tone="slate" />
                <StatCard title="Tanda Tangan Tidak Valid" value={summary?.webhook_invalid_signature} icon={<IconShieldX size={18} />} tone="danger" />
            </div>

            {(summary?.queue_pending ?? 0) > 0 && (
                <div role="alert" className="mb-6 rounded-xl border border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 px-4 py-3 text-sm text-warning-800 dark:text-warning-400">
                    Ada {summary.queue_pending} pekerjaan WhatsApp yang masih antre. Worker antrean mungkin mati: pastikan proses <span className="font-semibold">php artisan queue:work</span> berjalan, lalu pantau halaman Antrean &amp; Worker.
                </div>
            )}

            {(summary?.queue_failed ?? 0) > 0 && (
                <div role="alert" className="mb-6 rounded-xl border border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 px-4 py-3 text-sm text-danger-700 dark:text-danger-400">
                    Ada {summary.queue_failed} pekerjaan gagal di tabel <span className="font-semibold">failed_jobs</span>. Periksa detailnya dengan <span className="font-semibold">php artisan queue:failed</span>, perbaiki penyebabnya, lalu coba lagi pesan yang gagal.
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pesan Keluar</h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{outboundCountLabel} tercatat</span>
                    </div>

                    <div className="mb-4">
                        <label htmlFor="outbound-status" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Filter status pesan</label>
                        <select
                            id="outbound-status"
                            className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            value={outboundStatusValue}
                            onChange={(e) => applyFilters({
                                ...currentFilters,
                                outbound_status: e.target.value,
                            })}
                        >
                            {outboundStatuses.map((status) => (
                                <option key={status} value={status}>
                                    {statusLabel[status] ?? status}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-sm">
                            <thead className="bg-slate-50 border-y border-slate-200 dark:bg-slate-800 dark:border-slate-800">
                                <tr>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Waktu</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Nomor</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Status</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">ID Pesan</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Penyebab Gagal</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {outboundLogs?.data?.length ? (
                                    outboundLogs.data.map((row) => (
                                        <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800 align-top">
                                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{toDisplayDateTime(row.created_at)}</td>
                                            <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-100">{row.phone}</td>
                                            <td className="px-3 py-2.5">
                                                <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-medium ${statusClassName[row.status] ?? "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"}`}>
                                                    {statusLabel[row.status] ?? row.status}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{row.external_message_id || "-"}</td>
                                            <td className="px-3 py-2.5 text-danger-600 dark:text-danger-400 max-w-[280px] break-words">{row.error_message || "-"}</td>
                                            <td className="px-3 py-2.5">
                                                {row.status === "failed" ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => retryOutbound(row.id)}
                                                        disabled={pendingActions.has(`${row.id}:retry`)}
                                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-warning-300 bg-warning-50 px-3 py-2 text-xs font-medium text-warning-700 hover:bg-warning-100 focus:outline-none focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400 dark:hover:bg-warning-900/50"
                                                    >
                                                        <IconRefresh size={14} aria-hidden="true" />
                                                        {pendingActions.has(`${row.id}:retry`) ? "Memproses..." : "Coba Lagi"}
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-slate-500 dark:text-slate-400" aria-label="Tidak ada aksi">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={6} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">{hasActiveFilters ? "Tidak ada pesan keluar yang cocok dengan filter ini. Atur ulang filter untuk melihat semua catatan." : "Belum ada pesan keluar. Pesan WhatsApp yang dikirim akan tercatat di sini."}</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-4">
                        <Pagination links={outboundLogs?.links || []} />
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kejadian Webhook</h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{webhookCountLabel} tercatat</span>
                    </div>

                    <div className="mb-4">
                        <label htmlFor="webhook-event" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Filter kejadian webhook</label>
                        <select
                            id="webhook-event"
                            className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                            value={webhookEventValue}
                            onChange={(e) => applyFilters({
                                ...currentFilters,
                                webhook_event: e.target.value,
                            })}
                        >
                            {webhookEvents.map((event) => (
                                <option key={event} value={event}>
                                    {event}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-sm">
                            <thead className="bg-slate-50 border-y border-slate-200 dark:bg-slate-800 dark:border-slate-800">
                                <tr>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Waktu</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Kejadian</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Tanda Tangan</th>
                                    <th scope="col" className="text-left py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300">Isi Data</th>
                                </tr>
                            </thead>
                            <tbody>
                                {webhookLogs?.data?.length ? (
                                    webhookLogs.data.map((row) => (
                                        <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800 align-top">
                                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{toDisplayDateTime(row.created_at)}</td>
                                            <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-100">{row.event || "Tidak diketahui"}</td>
                                            <td className="px-3 py-2.5">
                                                {row.signature_valid ? (
                                                    <span className="inline-flex rounded-md border border-success-200 bg-success-50 px-2 py-1 text-xs font-medium text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400">Valid</span>
                                                ) : (
                                                    <span className="inline-flex rounded-md border border-danger-200 bg-danger-50 px-2 py-1 text-xs font-medium text-danger-700 dark:border-danger-900 dark:bg-danger-950/50 dark:text-danger-400">Tidak valid</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400 max-w-[320px]">
                                                <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] leading-4 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                                    {JSON.stringify(row.payload, null, 2)}
                                                </pre>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={4} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">{hasActiveFilters ? "Tidak ada kejadian webhook yang cocok dengan filter ini. Atur ulang filter untuk melihat semua catatan." : "Belum ada kejadian webhook. Kejadian dari GOWA akan tercatat di sini setelah perangkat terhubung dan mengirim atau menerima pesan."}</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-4">
                        <Pagination links={webhookLogs?.links || []} />
                    </div>
                </div>
            </div>
        </>
    );
}
