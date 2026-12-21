import React, { useCallback, useEffect, useState } from "react";
import { useHttp } from "@inertiajs/react";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";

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

/**
 * Satu-satunya implementasi indikator status koneksi GOWA & worker.
 *
 * - Mengecek endpoint whatsapp.health.check saat mount dan berkala (default 30 detik).
 * - Pil worker ditampilkan bila prop `monitoring` diberikan dan `showWorker` aktif.
 * - Mode `detail` menambahkan panel pesan status, tombol cek manual, dan
 *   peringatan persisten saat service down (pengganti panel health di Logs lama).
 */
export default function HealthBadge({ monitoring = null, showWorker = false, detail = false, pollSeconds = 30 }) {
    const [serviceHealth, setServiceHealth] = useState({
        status: "unknown",
        message: "Belum dicek",
        http_status: null,
        latency_ms: null,
    });
    const [isCheckingHealth, setIsCheckingHealth] = useState(false);
    const [lastHealthCheckedAt, setLastHealthCheckedAt] = useState(null);
    const healthHttp = useHttp({});

    const checkHealth = useCallback(async () => {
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

    useEffect(() => {
        checkHealth();
    }, [checkHealth]);

    useEffect(() => {
        if (!pollSeconds || pollSeconds <= 0) {
            return undefined;
        }

        const intervalId = setInterval(() => {
            checkHealth();
        }, pollSeconds * 1000);

        return () => clearInterval(intervalId);
    }, [checkHealth, pollSeconds]);

    const activeServiceHealthBadge = serviceHealthBadge[serviceHealth.status] || serviceHealthBadge.unknown;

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

    const pills = (
        <>
            <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${activeServiceHealthBadge.className}`}>
                <span className={`h-2 w-2 rounded-full ${activeServiceHealthBadge.dotClassName}`}></span>
                <span>{activeServiceHealthBadge.label}</span>
            </div>
            {showWorker && monitoring ? (
                <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${workerBadge.className}`}>
                    <span className={`h-2 w-2 rounded-full ${workerBadge.dotClassName}`}></span>
                    <span>{workerBadge.label}</span>
                </div>
            ) : null}
            {detail ? (
                <button
                    type="button"
                    onClick={checkHealth}
                    disabled={isCheckingHealth}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconRefresh size={16} aria-hidden="true" className={isCheckingHealth ? "animate-spin" : ""} />
                    <span>{isCheckingHealth ? "Memeriksa..." : "Periksa Layanan Go"}</span>
                </button>
            ) : null}
        </>
    );

    if (!detail) {
        return pills;
    }

    return (
        <div>
            <div className="flex flex-wrap items-center gap-2">{pills}</div>

            <div role="status" aria-live="polite" className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200">
                <div className="font-medium">
                    {isCheckingHealth
                        ? "Sedang memeriksa koneksi layanan WhatsApp Go..."
                        : serviceHealth.status === "up"
                          ? "Layanan WhatsApp Go terhubung dan siap mengirim pesan."
                          : serviceHealth.status === "auth_required"
                            ? "Layanan WhatsApp Go berjalan, sesi WhatsApp perlu masuk ulang."
                            : serviceHealth.status === "down"
                              ? "Layanan WhatsApp Go belum bisa dihubungi."
                              : "Status layanan WhatsApp Go belum diketahui."}
                </div>
                <details className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    <summary className="cursor-pointer font-medium">Detail teknis</summary>
                    <div className="mt-1 wrap-break-word">{serviceHealth.message}</div>
                    <div className="mt-1">
                        HTTP: {serviceHealth.http_status ?? "-"} | Latensi: {serviceHealth.latency_ms ?? "-"} ms
                        {lastHealthCheckedAt ? ` | Terakhir diperiksa: ${lastHealthCheckedAt.toLocaleTimeString("id-ID")}` : ""}
                    </div>
                </details>
            </div>

            {serviceHealth.status === "down" && (
                <div role="alert" className="mt-4 rounded-lg border border-danger-200 bg-danger-50 dark:border-danger-900 dark:bg-danger-950/50 px-4 py-3 text-sm text-danger-700 dark:text-danger-400">
                    <div className="flex items-center gap-2 font-semibold">
                        <IconAlertTriangle size={16} aria-hidden="true" />
                        Layanan WhatsApp Go tidak terhubung
                    </div>
                    <div className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                        Pesan WhatsApp belum bisa terkirim selama layanan mati. Nyalakan layanan di halaman Perangkat GOWA, lalu tekan Periksa Layanan Go. Pemeriksaan otomatis berjalan setiap {pollSeconds} detik.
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
                        Layanan Go berjalan, tetapi sesi WhatsApp belum login atau sudah kedaluwarsa. Buka dashboard GOWA dari halaman Perangkat GOWA, lalu pindai ulang kode QR dengan WhatsApp di ponsel bengkel.
                    </div>
                </div>
            )}
        </div>
    );
}
