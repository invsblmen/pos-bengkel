import React, { useCallback, useEffect, useRef, useState } from "react";
import { Head, useHttp } from "@inertiajs/react";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import {
    IconAlertTriangle,
    IconDeviceMobile,
    IconExternalLink,
    IconPlayerPlay,
    IconPlayerStop,
    IconRefresh,
} from "@tabler/icons-react";

const serviceHealthBadge = {
    up: {
        label: "Layanan Go aktif",
        className: "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400",
        dotClassName: "bg-success-500",
    },
    auth_required: {
        label: "Layanan Go butuh autentikasi",
        className: "border-warning-200 bg-warning-50 dark:border-warning-900 dark:bg-warning-950/50 text-warning-700 dark:text-warning-400",
        dotClassName: "bg-warning-500",
    },
    down: {
        label: "Layanan Go tidak aktif",
        className: "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400",
        dotClassName: "bg-danger-500",
    },
    unknown: {
        label: "Status layanan Go belum diketahui",
        className: "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 text-slate-700 dark:text-slate-300",
        dotClassName: "bg-slate-500",
    },
};

export default function Device() {
    const [serviceHealth, setServiceHealth] = useState({
        status: "unknown",
        message: "Belum dicek",
        http_status: null,
        latency_ms: null,
    });
    const [isCheckingHealth, setIsCheckingHealth] = useState(false);
    const [isManagingService, setIsManagingService] = useState(false);
    const [lastHealthCheckedAt, setLastHealthCheckedAt] = useState(null);
    const [healthToast, setHealthToast] = useState(null);

    const previousServiceHealthStatusRef = useRef("unknown");
    const toastTimeoutRef = useRef(null);

    const playDownAlertBeep = useCallback(() => {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;

            const ctx = new AudioCtx();
            const oscillator = ctx.createOscillator();
            const gain = ctx.createGain();

            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(880, ctx.currentTime);

            gain.gain.setValueAtTime(0.0001, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);

            oscillator.connect(gain);
            gain.connect(ctx.destination);

            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + 0.25);

            oscillator.onended = () => {
                if (typeof ctx.close === "function") {
                    ctx.close();
                }
            };
        } catch (_) {
            // Ignore browser autoplay/audio restrictions.
        }
    }, []);

    const healthHttp = useHttp({});
    const serviceHttp = useHttp({});

    const checkWhatsAppGoHealth = useCallback(async () => {
        setIsCheckingHealth(true);

        let serverMessage = "";
        try {
            const data = await healthHttp.get(route("whatsapp.health.check"), {
                onHttpException: (response) => {
                    try { serverMessage = JSON.parse(response.data)?.message || ""; } catch { serverMessage = ""; }
                },
            }) || {};

            setServiceHealth({
                status: data.status || "unknown",
                message: data.message || "Tidak ada respons dari endpoint health-check.",
                http_status: data.http_status ?? null,
                latency_ms: data.latency_ms ?? null,
            });
            setLastHealthCheckedAt(new Date());
        } catch (error) {
            setServiceHealth({
                status: "down",
                message: serverMessage || error?.message || "Gagal cek status service WhatsApp Go.",
                http_status: null,
                latency_ms: null,
            });
            setLastHealthCheckedAt(new Date());
        } finally {
            setIsCheckingHealth(false);
        }
    }, []);

    const manageGoService = useCallback(async (action) => {
        setIsManagingService(true);
        let serverError = "";
        const captureServerError = {
            onHttpException: (response) => {
                try {
                    const parsed = JSON.parse(response.data);
                    serverError = parsed?.error || parsed?.message || "";
                } catch { serverError = ""; }
            },
        };
        try {
            // Prefer local binary endpoints if available
            let useLocal = false;
            try {
                await serviceHttp.get(route('whatsapp.go.local.status'));
                useLocal = true;
            } catch (e) {
                // 404 or not found -> fallback to docker
                useLocal = false;
            }

            let response;
            if (useLocal) {
                if (action === 'status') response = await serviceHttp.get(route('whatsapp.go.local.status'), captureServerError);
                if (action === 'start') response = await serviceHttp.post(route('whatsapp.go.local.start'), captureServerError);
                if (action === 'stop') response = await serviceHttp.post(route('whatsapp.go.local.stop'), captureServerError);
                if (action === 'restart') {
                    await serviceHttp.post(route('whatsapp.go.local.stop'), captureServerError);
                    response = await serviceHttp.post(route('whatsapp.go.local.start'), captureServerError);
                }
            } else {
                if (action === 'status') response = await serviceHttp.get(route('whatsapp.go.docker.status'), captureServerError);
                if (action === 'start') response = await serviceHttp.post(route('whatsapp.go.docker.start'), captureServerError);
                if (action === 'stop') response = await serviceHttp.post(route('whatsapp.go.docker.stop'), captureServerError);
                if (action === 'restart') response = await serviceHttp.post(route('whatsapp.go.docker.restart'), captureServerError);
            }

            setHealthToast({ tone: 'success', message: `Perintah ${action} dikirim.` });
            setTimeout(() => setHealthToast(null), 4000);
            // refresh health after action
            setTimeout(() => checkWhatsAppGoHealth(), 1500);
            return response;
        } catch (error) {
            setHealthToast({ tone: 'danger', message: `Gagal menjalankan ${action}: ${serverError || error?.message}` });
            setTimeout(() => setHealthToast(null), 6000);
            throw error;
        } finally {
            setIsManagingService(false);
        }
    }, [checkWhatsAppGoHealth]);

    useEffect(() => {
        checkWhatsAppGoHealth();
    }, [checkWhatsAppGoHealth]);

    useEffect(() => {
        const intervalId = setInterval(() => {
            checkWhatsAppGoHealth();
        }, 30000);

        return () => clearInterval(intervalId);
    }, [checkWhatsAppGoHealth]);

    useEffect(() => {
        const previousStatus = previousServiceHealthStatusRef.current;
        const currentStatus = serviceHealth.status;

        if (previousStatus !== currentStatus && (currentStatus === "up" || currentStatus === "down")) {
            setHealthToast({
                tone: currentStatus === "up" ? "success" : "danger",
                message: currentStatus === "up"
                    ? "Layanan WhatsApp Go kembali normal."
                    : "Layanan WhatsApp Go terdeteksi tidak aktif.",
            });

            if (toastTimeoutRef.current) {
                clearTimeout(toastTimeoutRef.current);
            }

            if (currentStatus === "down") {
                playDownAlertBeep();
            }

            toastTimeoutRef.current = setTimeout(() => {
                setHealthToast(null);
            }, 5000);
        }

        previousServiceHealthStatusRef.current = currentStatus;
    }, [serviceHealth.status, playDownAlertBeep]);

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) {
                clearTimeout(toastTimeoutRef.current);
            }
        };
    }, []);

    const activeServiceHealthBadge = serviceHealthBadge[serviceHealth.status] || serviceHealthBadge.unknown;

    const toastClassName = healthToast?.tone === "success"
        ? "border-success-200 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400"
        : "border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 text-danger-700 dark:text-danger-400";

    return (
        <>
            <Head title="Perangkat GOWA" />

            {healthToast && (
                <div role={healthToast.tone === "success" ? "status" : "alert"} className={`fixed left-4 right-4 top-4 z-50 sm:left-auto sm:right-5 sm:top-5 sm:w-full sm:max-w-sm rounded-lg border px-4 py-3 text-sm shadow-lg ${toastClassName}`}>
                    {healthToast.message}
                </div>
            )}

            <PageHeader
                title="Perangkat GOWA"
                description="Nyalakan atau matikan layanan WhatsApp Go (Docker atau binary lokal), lalu kelola sesi perangkat di dashboard GOWA."
                icon={<IconDeviceMobile size={26} className="text-success-600 dark:text-success-400" />}
            />

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Status Layanan</h2>
                        <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${activeServiceHealthBadge.className}`}>
                            <span className={`h-2 w-2 rounded-full ${activeServiceHealthBadge.dotClassName}`}></span>
                            <span>{activeServiceHealthBadge.label}</span>
                        </div>
                    </div>

                    <div role="status" aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        <div className="font-medium">Status layanan WhatsApp Go: {isCheckingHealth ? "sedang memeriksa koneksi..." : serviceHealth.message}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            HTTP: {serviceHealth.http_status ?? "-"} | Latensi: {serviceHealth.latency_ms ?? "-"} ms
                            {lastHealthCheckedAt ? ` | Terakhir diperiksa: ${lastHealthCheckedAt.toLocaleTimeString()}` : ""}
                        </div>
                    </div>

                    {serviceHealth.status === "down" && (
                        <div role="alert" className="mt-4 rounded-lg border border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 px-4 py-3 text-sm text-danger-700 dark:text-danger-400">
                            <div className="flex items-center gap-2 font-semibold">
                                <IconAlertTriangle size={16} aria-hidden="true" />
                                Layanan WhatsApp Go tidak terhubung
                            </div>
                            <div className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                Pesan WhatsApp belum bisa terkirim. Tekan Nyalakan Layanan, tunggu beberapa detik, lalu tekan Periksa Layanan Go. Pemeriksaan otomatis berjalan setiap 30 detik.
                            </div>
                        </div>
                    )}

                    {serviceHealth.status === "auth_required" && (
                        <div role="alert" className="mt-4 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400">
                            <div className="flex items-center gap-2 font-semibold">
                                <IconAlertTriangle size={16} aria-hidden="true" />
                                Perangkat WhatsApp belum terhubung
                            </div>
                            <div className="mt-1 text-xs">
                                Layanan Go berjalan, tetapi sesi WhatsApp belum login atau sudah kedaluwarsa. Buka dashboard GOWA di samping, lalu pindai ulang kode QR dengan WhatsApp di ponsel bengkel.
                            </div>
                        </div>
                    )}

                    <div className="mt-6 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => manageGoService('start')}
                            disabled={isManagingService}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-success-300 bg-success-50 px-4 py-2.5 text-sm font-medium text-success-700 shadow-xs hover:bg-success-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400 dark:hover:bg-success-900/50"
                        >
                            <IconPlayerPlay size={16} aria-hidden="true" />
                            Nyalakan Layanan
                        </button>
                        <button
                            type="button"
                            onClick={() => manageGoService('stop')}
                            disabled={isManagingService}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-danger-300 bg-danger-50 px-4 py-2.5 text-sm font-medium text-danger-700 shadow-xs hover:bg-danger-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-danger-900 dark:bg-danger-950/50 dark:text-danger-400 dark:hover:bg-danger-900/50"
                        >
                            <IconPlayerStop size={16} aria-hidden="true" />
                            Matikan Layanan
                        </button>
                        <button
                            type="button"
                            onClick={() => manageGoService('restart')}
                            disabled={isManagingService}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconRefresh size={16} aria-hidden="true" />
                            Nyalakan Ulang
                        </button>
                        <button
                            type="button"
                            onClick={checkWhatsAppGoHealth}
                            disabled={isCheckingHealth}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconRefresh size={16} aria-hidden="true" className={isCheckingHealth ? "animate-spin" : ""} />
                            <span>{isCheckingHealth ? "Memeriksa..." : "Periksa Layanan Go"}</span>
                        </button>
                    </div>

                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                        Kontrol otomatis memilih binary lokal bila tersedia, dan beralih ke Docker bila tidak. Status layanan diperiksa otomatis setiap 30 detik.
                    </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 shadow-xs flex flex-col">
                    <h2 className="mb-2 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Dashboard GOWA</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                        Kelola perangkat WhatsApp, sesi, dan pemindaian kode QR langsung di dashboard bawaan GOWA. Tautan dibuka di tab baru.
                    </p>
                    <a
                        href={route("whatsapp.go.index")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                    >
                        <IconExternalLink size={18} aria-hidden="true" />
                        Buka Dashboard GOWA
                    </a>
                </div>
            </div>
        </>
    );
}
