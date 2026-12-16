import React from "react";
import { Head, Link } from "@inertiajs/react";
import {
    IconArrowLeft,
    IconFileDescription,
    IconCircleCheck,
    IconClock,
    IconAlertCircle,
    IconTrendingUp,
} from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { toDisplayDate } from "@/Utils/datetime";

export default function MechanicPerformance({ mechanic, service_orders, stats, monthly_earnings, can_view_managerial = false }) {
    const statusColors = {
        pending: "bg-warning-100 border border-warning-200 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800",
        in_progress: "bg-primary-100 border border-primary-200 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800",
        completed: "bg-success-100 border border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800",
        cancelled: "bg-danger-100 border border-danger-200 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800",
    };

    const statusLabels = {
        pending: "Menunggu",
        in_progress: "Dikerjakan",
        completed: "Selesai",
        cancelled: "Dibatalkan",
    };

    return (
        <>
            <Head title={`Performa ${mechanic.name}`} />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link
                            href={route("mechanics.performance.dashboard")}
                            aria-label="Kembali ke performa mekanik"
                            title="Kembali"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft
                                size={20}
                                strokeWidth={1.5}
                            />
                        </Link>
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{mechanic.name}</h1>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                {mechanic.specialty || "Mekanik"}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Total Order Layanan
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    {stats.total_orders}
                                </p>
                            </div>
                            <IconFileDescription
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>

                    {can_view_managerial && (
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Total Penghasilan
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    Rp {stats.total_earnings.toLocaleString('id-ID')}
                                </p>
                            </div>
                            <IconTrendingUp
                                size={32}
                                strokeWidth={1.5}
                                className="text-success-700"
                                aria-hidden="true"
                            />
                        </CardBody>
                    </Card>
                    )}

                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Tingkat Penyelesaian
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    {stats.completion_rate}%
                                </p>
                            </div>
                            <IconCircleCheck
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>
                </div>

                {/* Detailed Stats */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <IconCircleCheck
                                    size={24}
                                    strokeWidth={1.5}
                                    className="text-success-700"
                                />
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Selesai
                                    </p>
                                    <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                        {stats.completed_orders}
                                    </p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <IconClock
                                    size={24}
                                    strokeWidth={1.5}
                                    className="text-warning-700"
                                />
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Menunggu
                                    </p>
                                    <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                        {stats.pending_orders}
                                    </p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <IconAlertCircle
                                    size={24}
                                    strokeWidth={1.5}
                                    className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                                />
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Dikerjakan
                                    </p>
                                    <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                        {stats.in_progress_orders}
                                    </p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>

                    {can_view_managerial && (
                    <Card>
                        <CardBody>
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Nilai Rata-rata Order
                                </p>
                                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                    Rp {stats.average_order_value.toLocaleString('id-ID')}
                                </p>
                            </div>
                        </CardBody>
                    </Card>
                    )}
                </div>

                {/* Service Orders Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>Order Layanan</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Nomor Order
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Pelanggan
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Kendaraan
                                        </th>
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Status
                                        </th>
                                        {can_view_managerial && (
                                        <th scope="col" className="text-right px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Total
                                        </th>
                                        )}
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Tanggal Dibuat
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {service_orders.data.length > 0 ? (
                                        service_orders.data.map((order) => (
                                            <tr
                                                key={order.id}
                                                className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="py-3 px-4 font-medium">
                                                    <Link
                                                        href={route(
                                                            "service-orders.show",
                                                            order.id
                                                        )}
                                                        className="font-medium text-primary-700 hover:underline dark:text-primary-300"
                                                    >
                                                        {order.order_number}
                                                    </Link>
                                                </td>
                                                <td className="py-3 px-4">
                                                    {order.customer?.name || "-"}
                                                </td>
                                                <td className="py-3 px-4">
                                                    {order.vehicle?.plate_number ||
                                                        "-"}
                                                </td>
                                                <td className="py-3 px-4 text-center">
                                                    <span
                                                        className={`inline-block px-3 py-1 rounded-md text-xs font-medium ${
 statusColors[order.status]
 }`}
                                                    >
                                                        {statusLabels[order.status]}
                                                    </span>
                                                </td>
                                                {can_view_managerial && (
                                                <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-900 dark:text-slate-50">
                                                    Rp{" "}
                                                    {order.total.toLocaleString(
                                                        "id-ID"
                                                    )}
                                                </td>
                                                )}
                                                <td className="px-4 py-3 text-center text-sm tabular-nums text-slate-500 dark:text-slate-400">
                                                    {toDisplayDate(order.created_at)}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="6" className="px-4 py-10 text-center">
                                                <IconFileDescription size={28} className="mx-auto mb-3 text-slate-400" aria-hidden="true" />
                                                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Belum ada order layanan</p>
                                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Order yang ditugaskan ke mekanik ini akan tampil di sini.</p>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {service_orders.links.length > 0 && (
                            <div className="flex justify-center mt-6 gap-2">
                                {service_orders.links.map((link, index) => (
                                    <Link
                                        key={index}
                                        href={link.url || "#"}
                                        aria-current={link.active ? "page" : undefined}
                                        className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
 link.active
 ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
 : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
 }`}
                                        dangerouslySetInnerHTML={{
                                            __html: link.label,
                                        }}
                                    />
                                ))}
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
