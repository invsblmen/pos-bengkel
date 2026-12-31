import React, { useCallback, useEffect, useState } from "react";
import { Head, useForm, useHttp, } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import Checkbox from "@/Components/Dashboard/Checkbox";
import AuditReasonField from "@/Components/Dashboard/AuditReasonField";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import {
    IconBell,
    IconBrandWhatsapp,
    IconDeviceFloppy,
    IconPlugConnected,
    IconRefresh,
    IconCalendarRepeat,
} from "@tabler/icons-react";

function TogglePill({ checked, onChange, disabled = false, label }) {
    return (
        <div
            className={`flex min-h-10 shrink-0 items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                disabled ? "pointer-events-none opacity-50" : ""
            } ${
                checked
                    ? "border-success-200 bg-success-50 text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
        >
            <Checkbox
                label={checked ? "Aktif" : "Nonaktif"}
                aria-label={label ? `${label}: ${checked ? "aktif" : "nonaktif"}` : undefined}
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
        </div>
    );
}

function ToggleRow({ title, description, checked, onChange, disabled = false, indented = false }) {
    return (
        <div
            className={`flex items-start justify-between gap-4 py-4 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0 first:pt-0 ${
                indented ? "ml-6 pl-4 border-l-2 border-l-slate-100 dark:border-l-slate-800" : ""
            } ${disabled ? "opacity-50" : ""}`}
        >
            <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
            </div>
            <TogglePill checked={checked} onChange={onChange} disabled={disabled} label={title} />
        </div>
    );
}

function FollowUpRow({ title, description, enabled, days, onEnabled, onDays, errors }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 py-4 last:border-0 last:pb-0 first:pt-0 dark:border-slate-800">
            <div className="min-w-56 flex-1">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{title}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
            </div>
            <div className="flex items-start gap-3">
                <div className="w-36">
                    <Input label="Jarak (hari)" type="number" min="1" max="365" value={days} disabled={!enabled} onChange={(e) => onDays(e.target.value)} errors={errors} />
                </div>
                <div className="pt-7"><TogglePill label={title} checked={enabled} onChange={onEnabled} /></div>
            </div>
        </div>
    );
}

export default function Settings({ setting }) {
    const [health, setHealth] = useState(null);
    const [checkingHealth, setCheckingHealth] = useState(false);

    const { data, setData, put, errors, processing, isDirty } = useForm({
        enabled: setting?.enabled ?? false,
        api_base_url: setting?.api_base_url ?? "",
        api_timeout_seconds: setting?.api_timeout_seconds ?? 15,
        api_device_id: setting?.api_device_id ?? "",
        api_username: setting?.api_username ?? "",
        api_password: "",
        notify_service_order_created: setting?.notify_service_order_created ?? true,
        notify_service_order_updated: setting?.notify_service_order_updated ?? false,
        notify_part_sale_order_ready: setting?.notify_part_sale_order_ready ?? true,
        part_sale_auto_waiting_pickup: setting?.part_sale_auto_waiting_pickup ?? true,
        notify_appointment: setting?.notify_appointment ?? false,
        service_follow_up_1_enabled: setting?.service_follow_up_1_enabled ?? true,
        service_follow_up_1_days: setting?.service_follow_up_1_days ?? 5,
        service_follow_up_2_enabled: setting?.service_follow_up_2_enabled ?? true,
        service_follow_up_2_days: setting?.service_follow_up_2_days ?? 7,
        service_follow_up_3_enabled: setting?.service_follow_up_3_enabled ?? true,
        service_follow_up_3_days: setting?.service_follow_up_3_days ?? 90,
        audit_reason: "",
    });

    const healthHttp = useHttp({});

    const checkHealth = useCallback(async () => {
        setCheckingHealth(true);
        let serverMessage = "";
        try {
            const result = await healthHttp.get(route("whatsapp.health.check"), {
                onHttpException: (response) => {
                    try { serverMessage = JSON.parse(response.data)?.message || ""; } catch { serverMessage = ""; }
                },
            }) || {};
            setHealth({
                status: result.status || "unknown",
                message: result.message || "Tidak ada respons dari endpoint health-check.",
                latency_ms: result.latency_ms ?? null,
            });
        } catch (error) {
            setHealth({
                status: "down",
                message: serverMessage || error?.message || "Gagal cek status service WhatsApp Go.",
                latency_ms: null,
            });
        } finally {
            setCheckingHealth(false);
        }
    }, []);

    useEffect(() => {
        checkHealth();
    }, [checkHealth]);

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route("whatsapp.settings.update"), { preserveScroll: true });
    };

    const healthPill = (() => {
        if (checkingHealth && !health) {
            return { label: "Memeriksa koneksi...", className: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300", dot: "bg-slate-400" };
        }
        if (health?.status === "up") {
            return { label: `Terhubung${health.latency_ms != null ? ` • ${health.latency_ms} ms` : ""}`, className: "border-success-200 bg-success-50 text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400", dot: "bg-success-500" };
        }
        if (health?.status === "auth_required") {
            return { label: "Perangkat belum terhubung", className: "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400", dot: "bg-warning-500" };
        }
        return { label: "Layanan tidak terhubung", className: "border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-900 dark:bg-danger-950/50 dark:text-danger-400", dot: "bg-danger-500" };
    })();

    return (
        <>
            <Head title="Konfigurasi WhatsApp" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
            <PageHeader
                title="Konfigurasi WhatsApp"
                description="Kirim WhatsApp otomatis dan notifikasi pelanggan. Mematikan saklar utama menghentikan semua kiriman, termasuk pesan yang sudah antre dan tombol Coba Lagi, sampai dinyalakan lagi. Nilai di halaman ini menimpa nilai .env; kolom yang dikosongkan kembali memakai nilai .env."
                icon={<IconBrandWhatsapp size={26} className="text-success-600 dark:text-success-400" />}
            >
                <span
                    className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium ${healthPill.className}`}
                    title={health?.message || ""}
                >
                    <span className={`w-2 h-2 rounded-full ${healthPill.dot}`} />
                    {healthPill.label}
                </span>
                <button
                    type="button"
                    onClick={checkHealth}
                    disabled={checkingHealth}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    title="Periksa ulang koneksi"
                    aria-label="Periksa ulang koneksi GOWA"
                >
                    <IconRefresh size={16} aria-hidden="true" className={checkingHealth ? "animate-spin" : ""} />
                </button>
            </PageHeader>
            </div>

            {health && health.status !== "up" && (
                <div role="alert" className="mx-auto mb-6 w-full max-w-4xl rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400">
                    {health.status === "auth_required"
                        ? "Perangkat WhatsApp belum terhubung: layanan GOWA berjalan, tetapi sesi belum login. Buka dashboard GOWA dari halaman Perangkat GOWA dan pindai ulang kode QR."
                        : "Layanan GOWA tidak terhubung. Periksa alamat API di bawah dan pastikan layanan Go berjalan di halaman Perangkat GOWA; notifikasi WhatsApp belum bisa terkirim sampai koneksi pulih."}
                </div>
            )}

            <form onSubmit={handleSubmit} className="settings-sticky-form mx-auto w-full max-w-4xl space-y-6">
                {/* Saklar utama kirim WhatsApp */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            <IconPlugConnected size={18} aria-hidden="true" className="text-slate-500 dark:text-slate-400" />
                            Kirim WhatsApp otomatis
                        </h2>
                        <TogglePill
                            label="Kirim WhatsApp otomatis"
                            checked={data.enabled}
                            onChange={(value) => setData("enabled", value)}
                        />
                    </div>
                    {!data.enabled && (
                        <p role="status" className="mb-4 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400">
                            Saklar mati: tidak ada WhatsApp yang terkirim, termasuk pesan yang sudah antre dan tombol Coba Lagi di log. Pesan antre ditandai gagal dengan alasan saklar mati dan bisa dicoba lagi sesudah saklar dinyalakan.
                        </p>
                    )}
                    <div className={`space-y-4 ${!data.enabled ? "opacity-50 pointer-events-none" : ""}`}>
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="Alamat API GOWA"
                                type="text"
                                value={data.api_base_url}
                                onChange={(e) => setData("api_base_url", e.target.value)}
                                errors={errors?.api_base_url}
                                placeholder="http://127.0.0.1:3000"
                            />
                            <Input
                                label="Timeout (detik)"
                                type="number"
                                min="1"
                                max="120"
                                value={data.api_timeout_seconds}
                                onChange={(e) => setData("api_timeout_seconds", e.target.value)}
                                errors={errors?.api_timeout_seconds}
                                placeholder="15"
                            />
                        </div>
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="Device ID"
                                type="text"
                                value={data.api_device_id}
                                onChange={(e) => setData("api_device_id", e.target.value)}
                                errors={errors?.api_device_id}
                                placeholder="Device ID GOWA"
                            />
                            <Input
                                label="Username API"
                                type="text"
                                value={data.api_username}
                                onChange={(e) => setData("api_username", e.target.value)}
                                errors={errors?.api_username}
                                placeholder="Username Basic Auth GOWA"
                            />
                        </div>
                        <Input
                            label="Password API"
                            type="password"
                            value={data.api_password}
                            onChange={(e) => setData("api_password", e.target.value)}
                            errors={errors?.api_password}
                            placeholder={setting?.has_password ? "•••••••• (tersimpan, kosongkan bila tidak diubah)" : "Belum diatur"}
                        />
                    </div>
                </div>

                {/* Notifikasi Otomatis */}
                <div className={`rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${!data.enabled ? "opacity-50 pointer-events-none" : ""}`} aria-disabled={!data.enabled}>
                    <h2 className="mb-2 flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        <IconBell size={18} aria-hidden="true" className="text-slate-500 dark:text-slate-400" />
                        Notifikasi Otomatis
                    </h2>
                    <ToggleRow
                        title="Service order dibuat"
                        description="Kirim ringkasan WhatsApp ke konsumen saat service order baru dibuat."
                        checked={data.notify_service_order_created}
                        onChange={(value) => setData("notify_service_order_created", value)}
                    />
                    <ToggleRow
                        title="Service order diperbarui"
                        description="Kirim ringkasan WhatsApp ke konsumen saat service order diperbarui."
                        checked={data.notify_service_order_updated}
                        onChange={(value) => setData("notify_service_order_updated", value)}
                    />
                    <ToggleRow
                        title="Pesanan sparepart siap"
                        description="Beritahu konsumen lewat WhatsApp saat pesanan sparepart-nya sudah datang dan siap diambil."
                        checked={data.notify_part_sale_order_ready}
                        onChange={(value) => setData("notify_part_sale_order_ready", value)}
                    />
                    <ToggleRow
                        title="Kabar booking"
                        description="Kirim WhatsApp otomatis saat booking dibuat, jadwal berubah, dibatalkan, dan pengingat H-1. Mati berarti tidak ada kabar booking otomatis; pengingat manual tetap bisa dikirim."
                        checked={data.notify_appointment}
                        onChange={(value) => setData("notify_appointment", value)}
                    />
                    <ToggleRow
                        title="Otomatis Menunggu Diambil"
                        description="Setelah notifikasi terkirim, status penjualan langsung maju menjadi Menunggu Diambil."
                        checked={data.part_sale_auto_waiting_pickup}
                        onChange={(value) => setData("part_sale_auto_waiting_pickup", value)}
                        disabled={!data.notify_part_sale_order_ready}
                        indented
                    />
                </div>

                <div className={`rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${!data.enabled ? "opacity-50 pointer-events-none" : ""}`} aria-disabled={!data.enabled}>
                    <h2 className="mb-2 flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        <IconCalendarRepeat size={18} aria-hidden="true" className="text-slate-500 dark:text-slate-400" />
                        Follow-up Sesudah Servis
                    </h2>
                    <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Pesan dikirim pukul 08.00 Asia/Jakarta tepat pada jarak hari sesudah servis selesai. Tahap yang dimatikan tidak dikirim.</p>
                    {[1, 2, 3].map((stage) => (
                        <FollowUpRow
                            key={stage}
                            title={`Tahap ${stage}`}
                            description={stage === 3 ? "Pengingat servis berkala berikutnya." : "Menanyakan kondisi motor sesudah servis."}
                            enabled={data[`service_follow_up_${stage}_enabled`]}
                            days={data[`service_follow_up_${stage}_days`]}
                            onEnabled={(value) => setData(`service_follow_up_${stage}_enabled`, value)}
                            onDays={(value) => setData(`service_follow_up_${stage}_days`, value)}
                            errors={errors?.[`service_follow_up_${stage}_days`]}
                        />
                    ))}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <AuditReasonField
                        value={data.audit_reason}
                        onChange={(e) => setData("audit_reason", e.target.value)}
                        errors={errors?.audit_reason}
                        label="Alasan perubahan pengaturan"
                        placeholder="Contoh: Matikan pengingat booking sementara"
                    />
                </div>

                {/* Bilah simpan lengket */}
                <div className="sticky bottom-4 z-10">
                    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {isDirty ? "Ada perubahan yang belum disimpan." : "Semua perubahan tersimpan."}
                        </p>
                        <button
                            type="submit"
                            disabled={processing || !isDirty}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                        >
                            <IconDeviceFloppy size={18} aria-hidden="true" />
                            {processing ? "Menyimpan..." : "Simpan Konfigurasi"}
                        </button>
                    </div>
                </div>
            </form>
        </>
    );
}
