import React from "react";
import { Head, useForm } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import Checkbox from "@/Components/Dashboard/Checkbox";
import AuditReasonField from "@/Components/Dashboard/AuditReasonField";
import {
    IconCreditCard,
    IconDeviceFloppy,
    IconBrandStripe,
    IconCash,
} from "@tabler/icons-react";

export default function Payment({ setting, supportedGateways = [] }) {

    const { data, setData, put, errors, processing } = useForm({
        default_gateway: setting?.default_gateway ?? "cash",
        midtrans_enabled: setting?.midtrans_enabled ?? false,
        midtrans_server_key: "",
        midtrans_client_key: "",
        midtrans_production: setting?.midtrans_production ?? false,
        xendit_enabled: setting?.xendit_enabled ?? false,
        xendit_secret_key: "",
        xendit_public_key: "",
        xendit_production: setting?.xendit_production ?? false,
        audit_reason: "",
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route("settings.payments.update"), { preserveScroll: true });
    };

    const isGatewaySelectable = (gateway) => {
        if (gateway === "cash") return true;
        if (gateway === "midtrans") return data.midtrans_enabled;
        if (gateway === "xendit") return data.xendit_enabled;
        return false;
    };

    return (
        <>
            <Head title="Pengaturan Pembayaran" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
                <PageHeader title="Pengaturan Gerbang Pembayaran" description="Konfigurasi metode pembayaran dan gerbang pembayaran.">
                    <button type="submit" form="payment-settings-form" disabled={processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                        <IconDeviceFloppy size={18} aria-hidden="true" />
                        {processing ? "Menyimpan..." : "Simpan Konfigurasi"}
                    </button>
                </PageHeader>
            </div>

            <form id="payment-settings-form" onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl space-y-6">
                {/* Default Gateway */}
                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                        <IconCash size={18} />
                        Gerbang Bawaan
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                        Gerbang pembayaran bawaan yang digunakan kasir saat
                        membuka halaman transaksi.
                    </p>
                    <div>
                        <label htmlFor="payment-default-gateway" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Pilih Gerbang
                        </label>
                        <select
                            id="payment-default-gateway"
                            value={data.default_gateway}
                            onChange={(e) =>
                                setData("default_gateway", e.target.value)
                            }
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            {supportedGateways.map((gw) => (
                                <option
                                    key={gw.value}
                                    value={gw.value}
                                    disabled={!isGatewaySelectable(gw.value)}
                                >
                                    {gw.label}
                                    {!isGatewaySelectable(gw.value) &&
                                        " (nonaktif)"}
                                </option>
                            ))}
                        </select>
                        {errors?.default_gateway && (
                            <small className="text-xs text-danger-600 dark:text-danger-300 mt-1">
                                {errors.default_gateway}
                            </small>
                        )}
                    </div>
                </div>

                {/* Midtrans */}
                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                            <IconBrandStripe size={18} />
                            Midtrans Snap
                        </h3>
                        <label
                            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                                data.midtrans_enabled
                                    ? "border-success-200 bg-success-100 text-success-700 dark:border-success-900/50 dark:bg-success-950/40 dark:text-success-300"
                                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                        >
                            <Checkbox
                                checked={data.midtrans_enabled}
                                onChange={(e) =>
                                    setData(
                                        "midtrans_enabled",
                                        e.target.checked
                                    )
                                }
                            />
                            {data.midtrans_enabled ? "Aktif" : "Nonaktif"}
                        </label>
                    </div>
                    <div
                        className={`space-y-4 ${
                            !data.midtrans_enabled
                                ? "opacity-50 pointer-events-none"
                                : ""
                        }`}
                    >
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="Server Key"
                                type="password"
                                autoComplete="new-password"
                                value={data.midtrans_server_key}
                                onChange={(e) =>
                                    setData(
                                        "midtrans_server_key",
                                        e.target.value
                                    )
                                }
                                errors={errors?.midtrans_server_key}
                                placeholder={setting?.has_midtrans_server_key ? "Sudah tersimpan, kosongkan bila tidak diganti" : "SB-Mid-server-xxx"}
                            />
                            <Input
                                label="Client Key"
                                type="password"
                                autoComplete="new-password"
                                value={data.midtrans_client_key}
                                onChange={(e) =>
                                    setData(
                                        "midtrans_client_key",
                                        e.target.value
                                    )
                                }
                                errors={errors?.midtrans_client_key}
                                placeholder={setting?.has_midtrans_client_key ? "Sudah tersimpan, kosongkan bila tidak diganti" : "SB-Mid-client-xxx"}
                            />
                        </div>
                        <label className="flex min-h-10 cursor-pointer items-center gap-2">
                            <Checkbox
                                checked={data.midtrans_production}
                                onChange={(e) =>
                                    setData(
                                        "midtrans_production",
                                        e.target.checked
                                    )
                                }
                            />
                            <span className="text-sm text-slate-700 dark:text-slate-200">
                                Mode Produksi
                            </span>
                        </label>
                    </div>
                </div>

                {/* Xendit */}
                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                            <IconCreditCard size={18} />
                            Xendit Invoice
                        </h3>
                        <label
                            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                                data.xendit_enabled
                                    ? "border-success-200 bg-success-100 text-success-700 dark:border-success-900/50 dark:bg-success-950/40 dark:text-success-300"
                                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                        >
                            <Checkbox
                                checked={data.xendit_enabled}
                                onChange={(e) =>
                                    setData("xendit_enabled", e.target.checked)
                                }
                            />
                            {data.xendit_enabled ? "Aktif" : "Nonaktif"}
                        </label>
                    </div>
                    <div
                        className={`space-y-4 ${
                            !data.xendit_enabled
                                ? "opacity-50 pointer-events-none"
                                : ""
                        }`}
                    >
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input
                                label="Secret Key"
                                type="password"
                                autoComplete="new-password"
                                value={data.xendit_secret_key}
                                onChange={(e) =>
                                    setData("xendit_secret_key", e.target.value)
                                }
                                errors={errors?.xendit_secret_key}
                                placeholder={setting?.has_xendit_secret_key ? "Sudah tersimpan, kosongkan bila tidak diganti" : "xnd_development_xxx"}
                            />
                            <Input
                                label="Public Key"
                                type="password"
                                autoComplete="new-password"
                                value={data.xendit_public_key}
                                onChange={(e) =>
                                    setData("xendit_public_key", e.target.value)
                                }
                                errors={errors?.xendit_public_key}
                                placeholder={setting?.has_xendit_public_key ? "Sudah tersimpan, kosongkan bila tidak diganti" : "xnd_public_development_xxx"}
                            />
                        </div>
                        <label className="flex min-h-10 cursor-pointer items-center gap-2">
                            <Checkbox
                                checked={data.xendit_production}
                                onChange={(e) =>
                                    setData(
                                        "xendit_production",
                                        e.target.checked
                                    )
                                }
                            />
                            <span className="text-sm text-slate-700 dark:text-slate-200">
                                Mode Produksi
                            </span>
                        </label>
                    </div>
                </div>

                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <AuditReasonField
                        value={data.audit_reason}
                        onChange={(e) => setData("audit_reason", e.target.value)}
                        errors={errors?.audit_reason}
                        label="Alasan perubahan pengaturan"
                        placeholder="Contoh: Ganti gerbang pembayaran sesuai arahan pemilik"
                    />
                </div>

                {/* Submit */}
                <div className="sticky bottom-4 flex justify-end rounded-xl border border-slate-200 bg-white/90 p-3 shadow-xs backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90">
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-xs transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconDeviceFloppy size={18} />
                        {processing ? "Menyimpan..." : "Simpan Konfigurasi"}
                    </button>
                </div>
            </form>
        </>
    );
}
