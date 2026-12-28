import React, { useEffect, useMemo, useRef, useState } from "react";
import { Head, Link, router, usePoll } from "@inertiajs/react";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import StatCard from "@/Components/WhatsApp/StatCard";
import HealthBadge from "@/Components/WhatsApp/HealthBadge";
import { toDisplayDateTime } from "@/Utils/datetime";
import {
    IconAlertTriangle,
    IconBrandWhatsapp,
    IconCheck,
    IconRefresh,
    IconSend,
} from "@tabler/icons-react";
import { confirmAction } from '@/Utils/confirm';

function formatAgeSeconds(seconds) {
    if (seconds === null || seconds === undefined) return "-";
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (total < 60) return `${total} detik`;
    const minutes = Math.floor(total / 60);
    if (minutes < 60) return `${minutes} menit ${total % 60} detik`;
    const hours = Math.floor(minutes / 60);
    return `${hours} jam ${minutes % 60} menit`;
}

export default function QueueMonitor({ summary = {}, monitoring = {}, recentOutbound = [], refreshIntervalSeconds = 15 }) {
    const [refreshing, setRefreshing] = useState(false);
    const [lastRefreshAt, setLastRefreshAt] = useState(null);
    const [toast, setToast] = useState(null);
    const prevWorkerActive = useRef(monitoring?.worker_active ?? false);
    const refreshTimeoutRef = useRef(null);

    const getCsrfToken = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');

    const workerBadge = monitoring?.worker_active
        ? {
            label: "Worker antrean aktif",
            className: "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400",
            dotClassName: "bg-success-500",
        }
        : {
            label: "Worker antrean tidak aktif",
            className: "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400",
            dotClassName: "bg-danger-500",
        };

    const queueAlert = useMemo(() => {
        if ((summary?.queue_pending ?? 0) > 0) {
            return {
                tone: "warning",
                text: `Ada ${summary.queue_pending} pekerjaan masih antre. Pesan belum terkirim sampai worker antrean memprosesnya; bila tanda hidup worker berhenti, jalankan php artisan queue:work.`,
            };
        }

        if (!monitoring?.worker_active) {
            return {
                tone: "danger",
                text: "Worker antrean mati: belum ada tanda hidup (heartbeat). Pesan WhatsApp akan menumpuk. Jalankan php artisan queue:work, atau tekan Jalankan Worker Sekali untuk memproses antrean saat ini.",
            };
        }

        return {
            tone: "success",
            text: "Worker antrean aktif dan antrean kosong. Pesan baru akan langsung diproses.",
        };
    }, [monitoring?.worker_active, summary?.queue_pending]);

    const reloadPage = () => {
        setRefreshing(true);
        router.reload({
            only: ["summary", "monitoring", "recentOutbound", "refreshIntervalSeconds"],
            preserveScroll: true,
            preserveState: true,
            onFinish: () => {
                setRefreshing(false);
                setLastRefreshAt(new Date());
            },
        });
    };

    const reloadPageAfterWorkerAction = () => {
        if (refreshTimeoutRef.current) {
            clearTimeout(refreshTimeoutRef.current);
        }

        refreshTimeoutRef.current = setTimeout(() => {
            reloadPage();
        }, 2500);
    };

    // Polling status antrean lewat usePoll Inertia; tombol manual tetap reloadPage.
    usePoll(Math.max(5, refreshIntervalSeconds) * 1000, {
        only: ["summary", "monitoring", "recentOutbound", "refreshIntervalSeconds"],
        preserveScroll: true,
        preserveState: true,
        onStart: () => setRefreshing(true),
        onFinish: () => {
            setRefreshing(false);
            setLastRefreshAt(new Date());
        },
    });

    useEffect(() => () => {
        if (refreshTimeoutRef.current) {
            clearTimeout(refreshTimeoutRef.current);
        }
    }, []);

    // Visual notification when worker becomes inactive
    useEffect(() => {
        const currentlyActive = !!monitoring?.worker_active;
        const previouslyActive = !!prevWorkerActive.current;

        if (previouslyActive && !currentlyActive) {
            const message = "Worker queue terdeteksi tidak aktif. Periksa proses php artisan queue:work.";
            setToast({ message, tone: "danger" });

            // Try browser notification
            try {
                if ("Notification" in window) {
                    if (Notification.permission === "granted") {
                        new Notification("Antrean WhatsApp: worker tidak aktif", { body: message });
                    } else if (Notification.permission !== "denied") {
                        Notification.requestPermission().then((perm) => {
                            if (perm === "granted") new Notification("Antrean WhatsApp: worker tidak aktif", { body: message });
                        });
                    }
                }
            } catch (e) {
                // ignore
            }

            // Short beep via WebAudio
            try {
                const ctx = new (window.AudioContext || window.webkitAudioContext)();
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = "sine";
                o.frequency.value = 880;
                g.gain.value = 0.03;
                o.connect(g);
                g.connect(ctx.destination);
                o.start();
                setTimeout(() => {
                    o.stop();
                    try { ctx.close(); } catch (e) {}
                }, 250);
            } catch (e) {
                // ignore audio errors
            }

            // auto-hide toast
            setTimeout(() => setToast(null), 10000);
        }

        prevWorkerActive.current = currentlyActive;
    }, [monitoring?.worker_active]);

    useEffect(() => {
        setLastRefreshAt(new Date());
    }, []);

    return (
        <>
            <Head title="Antrean & Worker WhatsApp" />

            {toast ? (
                <div className="fixed left-4 right-4 top-4 z-50 sm:left-auto sm:w-full sm:max-w-sm">
                    <div
                        role={toast.tone === "success" ? "status" : "alert"}
                        className={`rounded-lg border p-3 shadow-lg ${toast.tone === "success" ? "border-success-200 bg-success-50 text-success-800 dark:border-success-900 dark:bg-success-950 dark:text-success-400" : "border-danger-200 bg-danger-50 text-danger-800 dark:border-danger-900 dark:bg-danger-950 dark:text-danger-400"}`}
                    >
                        <div className="flex items-start gap-3">
                            <div className="mt-0.5" aria-hidden="true">
                                {toast.tone === "success" ? <IconCheck size={20} /> : <IconAlertTriangle size={20} />}
                            </div>
                            <div className="flex-1 text-sm">
                                <div className="font-semibold">{toast.tone === "success" ? "Berhasil" : "Worker antrean bermasalah"}</div>
                                <div className="mt-1 text-xs">{toast.message}</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setToast(null)}
                                aria-label="Tutup pemberitahuan"
                                title="Tutup pemberitahuan"
                                className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium underline focus:outline-hidden focus:ring-2 focus:ring-primary-500/25"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            <PageHeader
                title="Antrean & Worker"
                description="Pantau worker antrean, tanda hidupnya, dan antrean pesan WhatsApp."
            >
                    <Link
                        href={route("whatsapp.logs.index")}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconSend size={16} aria-hidden="true" />
                        Catatan Pesan
                    </Link>
                    <Link
                        href={route("whatsapp.messages.index")}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconBrandWhatsapp size={16} aria-hidden="true" />
                        Kirim Pesan
                    </Link>
                    <button
                        type="button"
                        onClick={reloadPage}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        disabled={refreshing}
                    >
                        <IconRefresh size={16} aria-hidden="true" className={refreshing ? "animate-spin" : ""} />
                        {refreshing ? "Memuat..." : "Muat Ulang"}
                    </button>
                    <button
                        type="button"
                        onClick={async () => {
                            setRefreshing(true);
                            try {
                                const csrfToken = getCsrfToken();
                                const res = await fetch(route('whatsapp.worker.run-once'), {
                                    method: 'POST',
                                    headers: {
                                        'X-Requested-With': 'XMLHttpRequest',
                                        'Accept': 'application/json',
                                        ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
                                    },
                                });
                                if (res.ok) {
                                    setToast({ message: 'Worker antrean dijalankan sekali untuk memproses antrean saat ini.', tone: 'success' });
                                    reloadPageAfterWorkerAction();
                                } else {
                                    const j = await res.json().catch(() => ({}));
                                    setToast({ message: j.message || 'Gagal menjalankan worker.', tone: 'danger' });
                                }
                            } catch (e) {
                                setToast({ message: 'Gagal menjalankan worker: ' + e.message, tone: 'danger' });
                            }
                            setRefreshing(false);
                        }}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                    >
                        Jalankan Worker Sekali
                    </button>
                    <button
                        type="button"
                        onClick={async () => {
                            if (!(await confirmAction('Kirim perintah nyalakan ulang ke worker antrean yang dijalankan supervisor?'))) return;
                            setRefreshing(true);
                            try {
                                const csrfToken = getCsrfToken();
                                const res = await fetch(route('whatsapp.worker.restart'), {
                                    method: 'POST',
                                    headers: {
                                        'X-Requested-With': 'XMLHttpRequest',
                                        'Accept': 'application/json',
                                        ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
                                    },
                                });
                                if (res.ok) {
                                    setToast({ message: 'Perintah nyalakan ulang worker antrean dikirim.', tone: 'success' });
                                    reloadPageAfterWorkerAction();
                                } else {
                                    const j = await res.json().catch(() => ({}));
                                    setToast({ message: j.message || 'Gagal mengirim perintah nyalakan ulang.', tone: 'danger' });
                                }
                            } catch (e) {
                                setToast({ message: 'Gagal mengirim perintah nyalakan ulang: ' + e.message, tone: 'danger' });
                            }
                            setRefreshing(false);
                        }}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Nyalakan Ulang Worker
                    </button>
            </PageHeader>

            <div role={queueAlert.tone === "success" ? "status" : "alert"} className={`mb-6 rounded-xl border px-4 py-3 text-sm ${queueAlert.tone === "success" ? "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400" : queueAlert.tone === "warning" ? "border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 text-warning-800 dark:text-warning-400" : "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400"}`}>
                <div className="flex items-center gap-2 font-semibold">
                    {queueAlert.tone === "success" ? <IconCheck size={16} aria-hidden="true" /> : <IconAlertTriangle size={16} aria-hidden="true" />}
                    {queueAlert.text}
                </div>
                <div className="mt-1 text-xs opacity-80">
                    Halaman dimuat ulang otomatis setiap {Math.max(5, refreshIntervalSeconds)} detik.
                    {lastRefreshAt ? ` Terakhir dimuat ulang pukul ${lastRefreshAt.toLocaleTimeString()}.` : ""}
                </div>
            </div>

            <div className="mb-6 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Status Layanan Go</h2>
                <HealthBadge detail />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
                <StatCard
                    title="Status Worker Antrean"
                    value={monitoring?.worker_active ? "Aktif" : "Tidak aktif"}
                    tone={monitoring?.worker_active ? "success" : "danger"}
                    helper={monitoring?.worker_active ? `Tanda hidup terakhir ${toDisplayDateTime(monitoring?.worker_last_heartbeat) || "-"} WIB` : "Tidak ada tanda hidup baru. Jalankan php artisan queue:work."}
                />
                <StatCard title="Pekerjaan Antre" value={summary?.queue_pending} tone="warning" helper="Masih antre di tabel jobs" />
                <StatCard title="Pekerjaan Gagal" value={summary?.queue_failed} tone="danger" helper="Gagal diproses worker antrean" />
                <StatCard title="Pesan Menunggu Kirim" value={summary?.outbound_queued} tone="primary" helper="Pesan WhatsApp yang menunggu kirim" />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Ringkasan Antrean</h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Status antrean di database dan tanda hidup worker terakhir.</p>
                        </div>
                        <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${workerBadge.className}`}>
                            <span className={`h-2 w-2 rounded-full ${workerBadge.dotClassName}`}></span>
                            {workerBadge.label}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Batas Tanda Hidup</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{monitoring?.heartbeat_ttl_seconds ?? 90} detik</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kunci Tanda Hidup</p>
                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-50 break-all">whatsapp:queue:heartbeat</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">PID Worker</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{monitoring?.heartbeat?.pid ?? "-"}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 p-4">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Host Worker</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{monitoring?.heartbeat?.host ?? "-"}</p>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                    <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Status Cepat</h2>
                    <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                            <span>Total pesan keluar</span>
                            <span className="font-semibold tabular-nums">{summary?.outbound_total ?? 0}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                            <span>Terkirim</span>
                            <span className="font-semibold tabular-nums text-success-700 dark:text-success-400">{summary?.outbound_sent ?? 0}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                            <span>Gagal</span>
                            <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-400">{summary?.outbound_failed ?? 0}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                            <span>Umur tanda hidup</span>
                            <span className="font-semibold tabular-nums">{formatAgeSeconds(monitoring?.worker_age_seconds)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pesan Keluar Terbaru</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">10 pesan WhatsApp terbaru yang masuk antrean.</p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-sm">
                        <thead className="bg-slate-50 border-y border-slate-200 dark:bg-slate-800 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                            <tr>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">Waktu</th>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">Jenis Kejadian</th>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">Nomor</th>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">Status</th>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">Catatan</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recentOutbound.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">
                                        Antrean kosong: belum ada pesan keluar terbaru. Pesan yang dikirim akan muncul di sini beserta statusnya.
                                    </td>
                                </tr>
                            ) : recentOutbound.map((item) => (
                                <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                                    <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-slate-400">{toDisplayDateTime(item.created_at)}</td>
                                    <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">{item.event_type}</td>
                                    <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">{item.phone}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                        <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-medium ${item.status === "sent" ? "border-success-200 bg-success-50 text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400" : item.status === "failed" ? "border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-900 dark:bg-danger-950/50 dark:text-danger-400" : "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400"}`}>
                                            {item.status === "sent" ? "Terkirim" : item.status === "failed" ? "Gagal" : "Antre"}
                                        </span>
                                    </td>
                                    <td className="px-3 py-3 text-slate-600 dark:text-slate-400">
                                        {item.status === "failed" ? item.error_message || "-" : item.status === "sent" ? toDisplayDateTime(item.sent_at) : "Menunggu worker antrean"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}
