import React from "react";
import { Head, Link } from "@inertiajs/react";
import { IconClock, IconAlertCircle } from "@tabler/icons-react";
import { toDisplayDate } from "@/Utils/datetime";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { useRealtimeReportHistoryReload } from "@/Hooks/useRealtimeReportHistoryReload";
import { formatCurrency } from "@/Utils/format";

export default function OutstandingPaymentsReport({ orders, partSales = { data: [] }, summary = {} }) {
    useRealtimeReportHistoryReload();
    const paidStatusColors = {
        unpaid: "bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
        partial: "bg-primary-100 text-primary-700 border border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
        unknown: "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    };

    const paidStatusLabels = {
        unpaid: "Belum Bayar",
        partial: "Sebagian",
        unknown: "Belum Lunas",
    };

    return (
        <>
            <Head title="Laporan Tertunggak" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Laporan Tertunggak
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Tertunggak adalah sisa tagihan order servis siap diambil/selesai dan penjualan part siap diserahkan/selesai yang belum lunas. Uang muka yang sudah diterima tercatat terpisah dan mengurangi sisa ini.
                        </p>
                    </div>
                </div>

                {/* Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                    Total Tertunggak
                                </p>
                                <p className="text-2xl font-bold tabular-nums">
                                    {formatCurrency(summary.total_outstanding)}
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    Order servis {formatCurrency(summary.tertunggak?.service)} · Penjualan part {formatCurrency(summary.tertunggak?.part)}
                                </p>
                            </div>
                            <IconAlertCircle
                                size={32}
                                strokeWidth={1.5}
                                className="text-danger-600 dark:text-danger-300"
                            />
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                    Jumlah Tagihan Tertunggak
                                </p>
                                <p className="text-2xl font-bold tabular-nums">
                                    {summary.count_outstanding}
                                </p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    {summary.tertunggak?.service_count ?? 0} order servis · {summary.tertunggak?.part_count ?? 0} penjualan part
                                </p>
                            </div>
                            <IconClock
                                size={32}
                                strokeWidth={1.5}
                                className="text-warning-700 dark:text-warning-300"
                            />
                        </CardBody>
                    </Card>
                </div>

                {(summary.uang_muka || summary.utang_supplier) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {summary.uang_muka && (
                            <Card><CardBody>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Uang Muka (terpisah)</p>
                                <p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.uang_muka.total ?? summary.uang_muka)}</p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pembayaran pekerjaan/barang belum diserahkan, bukan tertunggak.</p>
                            </CardBody></Card>
                        )}
                        {summary.utang_supplier && (
                            <Card><CardBody>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Utang Supplier (terpisah)</p>
                                <p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.utang_supplier.total ?? summary.utang_supplier)}</p>
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sisa pembelian part diterima yang belum lunas.</p>
                            </CardBody></Card>
                        )}
                    </div>
                )}

                {/* Outstanding Payments Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>Order servis mana yang belum lunas?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            No. SO
                                        </th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            Pelanggan
                                        </th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            Kendaraan
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Sisa Tagihan
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Status Pembayaran
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Umur Tunggakan
                                        </th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            Tanggal
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {orders.data.length > 0 ? (
                                        orders.data.map((order) => {
                                            const paymentStatus =
                                                order.payment_status === "unpaid" ||
                                                order.payment_status === "partial"
                                                    ? order.payment_status
                                                    : "unknown";
                                            const statusClass =
                                                paidStatusColors[paymentStatus] ||
                                                paidStatusColors.unknown;
                                            const statusLabel =
                                                paidStatusLabels[paymentStatus] ||
                                                paidStatusLabels.unknown;

                                            return (
                                                <tr
                                                    key={order.id}
                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                >
                                                    <td className="py-3 px-4 font-medium">
                                                        <Link
                                                            href={route(
                                                                "service-orders.show",
                                                                order.id
                                                            )}
                                                            className="text-primary-600 dark:text-primary-300 hover:underline"
                                                        >
                                                            {order.order_number}
                                                        </Link>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        {order.customer_name}
                                                    </td>
                                                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                                        {order.vehicle_plate || "-"}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                                                        {formatCurrency(order.outstanding_amount)}
                                                    </td>
                                                    <td className="py-3 px-4 text-center">
                                                        <span
                                                            className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${statusClass}`}
                                                        >
                                                            {statusLabel}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-4 text-center font-semibold">
                                                        {order.days_outstanding} hari
                                                    </td>
                                                    <td className="py-3 px-4 text-sm text-slate-500 dark:text-slate-400">
                                                         {toDisplayDate(order.created_at)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan="7"
                                                className="py-6 text-center text-slate-500 dark:text-slate-400"
                                            >
                                                Tidak ada order servis tertunggak.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {orders.links && orders.links.length > 0 && (
                            <div className="flex justify-center mt-6 gap-2">
                                {orders.links.map((link, index) => (
                                    <Link
                                        key={index}
                                        href={link.url || "#"}
                                        className={`inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-medium ${
                                            link.active
                                                ? "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
                                                : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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

                <Card>
                    <CardHeader>
                        <CardTitle>Penjualan part mana yang belum lunas?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">No. Penjualan</th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">Pelanggan</th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">Sisa Tagihan</th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">Status Pembayaran</th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">Status Penjualan</th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">Umur Tunggakan</th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">Tanggal</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {partSales.data.length > 0 ? (
                                        partSales.data.map((sale) => {
                                            const paymentStatus =
                                                sale.payment_status === "unpaid" || sale.payment_status === "partial"
                                                    ? sale.payment_status
                                                    : "unknown";
                                            return (
                                                <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <td className="py-3 px-4 font-medium">
                                                        <Link
                                                            href={route("part-sales.show", sale.id)}
                                                            className="text-primary-600 dark:text-primary-300 hover:underline"
                                                        >
                                                            {sale.sale_number}
                                                        </Link>
                                                    </td>
                                                    <td className="py-3 px-4">{sale.customer_name || "-"}</td>
                                                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                                                        {formatCurrency(sale.outstanding_amount)}
                                                    </td>
                                                    <td className="py-3 px-4 text-center">
                                                        <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${paidStatusColors[paymentStatus]}`}>
                                                            {paidStatusLabels[paymentStatus]}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-4 text-center">{sale.status_label}</td>
                                                    <td className="py-3 px-4 text-center font-semibold">{sale.days_outstanding} hari</td>
                                                    <td className="py-3 px-4 text-sm text-slate-500 dark:text-slate-400">
                                                        {toDisplayDate(sale.created_at)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan="7" className="py-6 text-center text-slate-500 dark:text-slate-400">
                                                Tidak ada penjualan part tertunggak.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {partSales.links && partSales.links.length > 3 && (
                            <div className="flex justify-center mt-6 gap-2">
                                {partSales.links.map((link, index) => (
                                    <Link
                                        key={index}
                                        href={link.url || "#"}
                                        className={`inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-medium ${
                                            link.active
                                                ? "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
                                                : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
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

