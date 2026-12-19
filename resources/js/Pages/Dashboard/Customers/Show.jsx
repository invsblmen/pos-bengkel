import React, { useState, useEffect } from "react";
import { Head, Link, useHttp } from "@inertiajs/react";
import {
    IconArrowLeft,
    IconPencilCog,
    IconUser,
    IconPhone,
    IconMail,
    IconId,
    IconMapPin,
    IconCar,
    IconTool,
    IconCalendar,
    IconReceipt,
    IconBrandWhatsapp,
    IconRefresh,
} from "@tabler/icons-react";
import { toDisplayDateTime } from "@/Utils/datetime";
import toast from "react-hot-toast";

export default function Show({ customer }) {
    const [liveCustomer, setLiveCustomer] = useState(customer);
    const [whatsappCheck, setWhatsappCheck] = useState(null);
    const [checkingWhatsApp, setCheckingWhatsApp] = useState(false);
    const whatsappHttp = useHttp({});

    useEffect(() => setLiveCustomer(customer), [customer]);
    const currentData = liveCustomer || customer;
    const vehicles = currentData?.vehicles || [];
    const serviceOrders = currentData?.service_orders || [];

    const handleWhatsAppCheck = async () => {
        if (!currentData?.id) return;

        setCheckingWhatsApp(true);

        let serverMessage = "";
        try {
            const data = await whatsappHttp.post(route("customers.whatsapp.check", currentData.id), {
                onHttpException: (response) => {
                    try { serverMessage = JSON.parse(response.data)?.message || ""; } catch { serverMessage = ""; }
                },
            }) || {};

            setWhatsappCheck({
                success: data.success ?? true,
                is_on_whatsapp: !!data.is_on_whatsapp,
                message: data.message || (data.is_on_whatsapp ? "Nomor terdaftar di WhatsApp." : "Nomor tidak terdaftar di WhatsApp."),
                normalized_phone: data.normalized_phone || null,
            });

            toast.success(data.message || "Pengecekan WhatsApp selesai.");
        } catch (error) {
            const message = serverMessage || error?.message || "Gagal mengecek nomor WhatsApp.";
            setWhatsappCheck({
                success: false,
                is_on_whatsapp: false,
                message,
                normalized_phone: null,
            });
            toast.error(message);
        } finally {
            setCheckingWhatsApp(false);
        }
    };

    const whatsappBadgeClass = whatsappCheck?.is_on_whatsapp
        ? "bg-success-100 border border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800"
        : "bg-danger-100 border border-danger-200 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800";

    const statusBadgeClass = (status) => {
        const map = {
            pending: "bg-warning-100 border-warning-200 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800",
            in_progress: "bg-primary-100 border-primary-200 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800",
            completed: "bg-success-100 border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800",
            paid: "bg-success-100 border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800",
            cancelled: "bg-danger-100 border-danger-200 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800",
        };

        return map[status] || "bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
    };

    const statusLabel = (status) => {
        const map = {
            pending: "Menunggu",
            in_progress: "Dikerjakan",
            completed: "Selesai",
            paid: "Dibayar",
            cancelled: "Dibatalkan",
        };

        return map[status] || status || "-";
    };

    return (
        <>
            <Head title={`Detail Pelanggan - ${currentData?.name || "-"}`} />

            <div className="space-y-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <Link
                            href={route("customers.index")}
                            className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                        >
                            <IconArrowLeft size={16} />
                            Kembali ke Pelanggan
                        </Link>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Detail Pelanggan</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{currentData?.name || "Pelanggan"}</p>
                    </div>

                    <Link
                        href={route("customers.edit", customer.id)}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconPencilCog size={18} />
                        Edit Pelanggan
                    </Link>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center gap-2">
                        <IconUser size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Informasi Utama</h2>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Nama</p>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{customer?.name || "-"}</p>
                        </div>
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Telepon</p>
                            <div className="flex flex-col gap-2">
                                <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                                    <IconPhone size={16} className="text-slate-400" />
                                    {customer?.phone || "-"}
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleWhatsAppCheck}
                                        disabled={checkingWhatsApp || !customer?.phone}
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-sm font-medium text-success-700 transition-colors hover:bg-success-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-success-800 dark:bg-success-900/20 dark:text-success-300 dark:hover:bg-success-900/40"
                                    >
                                        <IconRefresh size={14} className={checkingWhatsApp ? "animate-spin" : ""} />
                                        {checkingWhatsApp ? "Mengecek..." : "Cek WhatsApp"}
                                    </button>
                                    {whatsappCheck && (
                                        <span className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-[11px] font-semibold ${whatsappBadgeClass}`}>
                                            <IconBrandWhatsapp size={12} />
                                            {whatsappCheck.is_on_whatsapp ? "Aktif di WhatsApp" : "Tidak terdaftar"}
                                        </span>
                                    )}
                                </div>
                                {whatsappCheck?.message && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{whatsappCheck.message}</p>
                                )}
                            </div>
                        </div>
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Email</p>
                            <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                                <IconMail size={16} className="text-slate-400" />
                                {customer?.email || "-"}
                            </p>
                        </div>
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Alamat</p>
                            <p className="flex items-start gap-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                                <IconMapPin size={16} className="mt-0.5 text-slate-400" />
                                <span>{customer?.address || "-"}</span>
                            </p>
                        </div>
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Tipe Identitas</p>
                            <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                                <IconId size={16} className="text-slate-400" />
                                {customer?.identity_type || "-"}
                            </p>
                        </div>
                        <div>
                            <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Nomor Identitas</p>
                            <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-50">
                                <IconId size={16} className="text-slate-400" />
                                {customer?.identity_number || "-"}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            <IconCar size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            Kendaraan
                        </h2>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                            {vehicles.length} unit
                        </span>
                    </div>

                    {vehicles.length === 0 ? (
                        <div className="py-8 text-center"><IconCar size={28} className="mx-auto mb-3 text-slate-400" aria-hidden="true" /><p className="text-sm font-medium text-slate-700 dark:text-slate-200">Belum ada kendaraan terdaftar</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Kendaraan pelanggan akan tampil di sini setelah dicatat.</p></div>
                    ) : (
                        <div className="space-y-3">
                            {vehicles.map((vehicle) => (
                                <div
                                    key={vehicle.id}
                                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-slate-900 dark:text-slate-50">
                                                {vehicle.plate_number || "-"}
                                            </p>
                                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                                {[vehicle.brand, vehicle.model, vehicle.year]
                                                    .filter(Boolean)
                                                    .join(" • ") || "-"}
                                            </p>
                                        </div>
                                        <Link
                                            href={route("vehicles.show", vehicle.id)}
                                            className="inline-flex min-h-10 items-center text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
                                        >
                                            Lihat detail
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            <IconReceipt size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            Riwayat Order Layanan
                        </h2>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                            {serviceOrders.length} terbaru
                        </span>
                    </div>

                    {serviceOrders.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada service order untuk pelanggan ini.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                        <th scope="col" className="py-3 pr-4">Nomor Order</th>
                                        <th scope="col" className="py-3 pr-4">Kendaraan</th>
                                        <th scope="col" className="py-3 pr-4">Mekanik</th>
                                        <th scope="col" className="py-3 pr-4">Status</th>
                                        <th scope="col" className="py-3 pr-4">Tanggal</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {serviceOrders.map((order) => (
                                        <tr key={order.id} className="border-b border-slate-100 dark:border-slate-800">
                                            <td className="py-3 pr-4">
                                                <Link
                                                    href={route("service-orders.show", order.id)}
                                                    className="font-medium text-primary-700 hover:underline dark:text-primary-300"
                                                >
                                                    {order.order_number}
                                                </Link>
                                            </td>
                                            <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <IconCar size={14} className="text-slate-400" />
                                                    {order.vehicle?.plate_number || "-"}
                                                </span>
                                            </td>
                                            <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <IconTool size={14} className="text-slate-400" />
                                                    {order.mechanic?.name || "-"}
                                                </span>
                                            </td>
                                            <td className="py-3 pr-4">
                                                <span className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(order.status)}`}>
                                                    {statusLabel(order.status)}
                                                </span>
                                            </td>
                                            <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <IconCalendar size={14} className="text-slate-400" />
                                                    {toDisplayDateTime(order.created_at)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
