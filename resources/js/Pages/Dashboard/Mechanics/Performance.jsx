import React, { useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import { IconArrowLeft, IconFileDescription } from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import EmptyState from "@/Components/Dashboard/EmptyState";
import Pagination from "@/Components/Dashboard/Pagination";
import { StatStrip } from "@/Components/Dashboard/PageHeader";
import {
    tableBodyClass,
    tableCellClass,
    tableHeadClass,
    tableHeadRowClass,
    tableRowClass,
} from "@/Components/Dashboard/Table";
import { toDisplayDateTime } from "@/Utils/datetime";
import { formatPlate } from "@/Utils/plate";

const statusBadges = {
    pending: {
        label: "Menunggu",
        className: "bg-warning-100 border-warning-200 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800",
    },
    in_progress: {
        label: "Dikerjakan",
        className: "bg-primary-100 border-primary-200 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800",
    },
    ready_to_pickup: {
        label: "Siap Diambil",
        className: "bg-success-100 border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800",
    },
};

const statusMarkers = {
    inactive: "Nonaktif",
    on_leave: "Cuti",
};

const inputClass =
    "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50";

export default function MechanicPerformance({ mechanic, stats, active_orders, filters }) {
    const { errors } = usePage().props;
    const [form, setForm] = useState({
        start_date: filters.start_date,
        end_date: filters.end_date,
    });
    const detailId = mechanic.id ?? "tanpa-mekanik";

    const submit = (e) => {
        e.preventDefault();
        router.get(route("mechanics.performance.show", detailId), form);
    };

    return (
        <>
            <Head title={`Beban Kerja ${mechanic.name}`} />

            <div className="space-y-4">
                <div className="flex items-center gap-4">
                    <Link
                        href={route("mechanics.performance.dashboard", filters)}
                        aria-label="Kembali ke papan beban kerja mekanik"
                        title="Kembali"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {mechanic.name}
                            {statusMarkers[mechanic.status] && (
                                <span className="ml-2 align-middle text-xs font-medium text-slate-500 dark:text-slate-400">
                                    ({statusMarkers[mechanic.status]})
                                </span>
                            )}
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            {mechanic.specialization?.length
                                ? mechanic.specialization.join(", ")
                                : "Tanpa spesialisasi tercatat"}
                        </p>
                    </div>
                </div>

                <Card>
                    <CardBody>
                        <form onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="performa-detail-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Periode Selesai/Batal Mulai
                                </label>
                                <input
                                    type="date"
                                    id="performa-detail-start-date"
                                    value={form.start_date}
                                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                                    className={inputClass}
                                />
                                {errors?.start_date && (
                                    <p className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors.start_date}</p>
                                )}
                            </div>
                            <div>
                                <label htmlFor="performa-detail-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Periode Selesai/Batal Akhir
                                </label>
                                <input
                                    type="date"
                                    id="performa-detail-end-date"
                                    value={form.end_date}
                                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                                    className={inputClass}
                                />
                                {errors?.end_date && (
                                    <p className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors.end_date}</p>
                                )}
                            </div>
                            <div className="flex items-end">
                                <button
                                    type="submit"
                                    className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    Terapkan
                                </button>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                <StatStrip
                    items={[
                        { title: "Menunggu", value: stats.pending_orders, subtitle: "Saat ini", tone: "warning" },
                        { title: "Dikerjakan", value: stats.in_progress_orders, subtitle: "Saat ini", tone: "primary" },
                        { title: "Siap Diambil", value: stats.ready_orders, subtitle: "Saat ini", tone: "accent" },
                        { title: "Beban Aktif", value: stats.active_orders, subtitle: "Saat ini", tone: "slate" },
                        { title: "Selesai", value: stats.completed_orders, subtitle: "Periode terpilih", tone: "success" },
                        { title: "Batal", value: stats.cancelled_orders, subtitle: "Periode, bukan beban", tone: "danger" },
                    ]}
                />

                <Card>
                    <CardHeader>
                        <CardTitle>Order Aktif</CardTitle>
                    </CardHeader>
                    {active_orders.data.length > 0 ? (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[760px] text-sm">
                                    <thead>
                                        <tr className={tableHeadRowClass}>
                                            <th scope="col" className={tableHeadClass()}>Nomor Order</th>
                                            <th scope="col" className={tableHeadClass()}>Plat</th>
                                            <th scope="col" className={tableHeadClass()}>Tipe Motor</th>
                                            <th scope="col" className={tableHeadClass("center")}>Status</th>
                                            <th scope="col" className={tableHeadClass()}>Tanggal Masuk</th>
                                            <th scope="col" className={tableHeadClass()}>Siap Diambil Sejak</th>
                                        </tr>
                                    </thead>
                                    <tbody className={tableBodyClass}>
                                        {active_orders.data.map((order) => (
                                            <tr key={order.id} className={tableRowClass}>
                                                <td className={tableCellClass()}>
                                                    <Link
                                                        href={route("service-orders.show", order.id)}
                                                        className="font-medium text-primary-700 hover:underline focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:text-primary-300"
                                                    >
                                                        {order.order_number}
                                                    </Link>
                                                </td>
                                                <td className={`${tableCellClass()} tabular-nums`}>
                                                    {order.plate_number ? formatPlate(order.plate_number) : "-"}
                                                </td>
                                                <td className={tableCellClass()}>{order.vehicle_type || "-"}</td>
                                                <td className={tableCellClass("center")}>
                                                    <span className={`inline-block rounded-md border px-3 py-1 text-xs font-medium ${statusBadges[order.status]?.className ?? ""}`}>
                                                        {statusBadges[order.status]?.label ?? order.status}
                                                    </span>
                                                </td>
                                                <td className={`${tableCellClass()} tabular-nums`}>
                                                    {toDisplayDateTime(order.created_at)}
                                                </td>
                                                <td className={`${tableCellClass()} tabular-nums`}>
                                                    {order.ready_to_pickup_at ? toDisplayDateTime(order.ready_to_pickup_at) : "-"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <Pagination links={active_orders.links} />
                        </>
                    ) : (
                        <EmptyState
                            icon={IconFileDescription}
                            title="Tidak ada order aktif"
                            description="Order menunggu, dikerjakan, dan siap diambil untuk mekanik ini akan tampil di sini."
                        />
                    )}
                </Card>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Order aktif diurutkan dari yang paling lama masuk. Selesai dan batal mengikuti periode terpilih (bawaan hari ini) dan tidak masuk daftar order aktif.
                </p>
            </div>
        </>
    );
}
