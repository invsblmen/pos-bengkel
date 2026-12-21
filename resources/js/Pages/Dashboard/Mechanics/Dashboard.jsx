import React, { useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import { IconCheck, IconClock, IconDownload, IconPackageExport, IconTool, IconUsers, IconX } from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import {
    tableBodyClass,
    tableCellClass,
    tableHeadClass,
    tableHeadRowClass,
    tableNumericCellClass,
    tableRowClass,
} from "@/Components/Dashboard/Table";
import { formatNumber } from "@/Utils/format";

const statusMarkers = {
    inactive: "Nonaktif",
    on_leave: "Cuti",
};

const inputClass =
    "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50";

export default function MechanicDashboard({ mechanics, summary, filters }) {
    const { errors } = usePage().props;
    const [form, setForm] = useState({
        start_date: filters.start_date,
        end_date: filters.end_date,
    });

    const submit = (e) => {
        e.preventDefault();
        router.get(route("mechanics.performance.dashboard"), form);
    };

    const countCell = (value, strong = false) => (
        <td
            className={`${tableNumericCellClass} ${strong ? "font-semibold text-slate-900 dark:text-slate-50" : ""} ${value === 0 ? "text-slate-500 dark:text-slate-400" : ""}`}
        >
            {formatNumber(value)}
        </td>
    );

    return (
        <>
            <Head title="Performa Mekanik" />

            <div className="space-y-4">
                <PageHeader
                    title="Performa Mekanik"
                    description="Antrean aktif saat ini; selesai dan batal pada periode terpilih."
                >
                    <a
                        href={route("mechanics.performance.export", filters)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconDownload size={18} strokeWidth={1.5} aria-hidden="true" />
                        Ekspor CSV
                    </a>
                </PageHeader>

                <Card className="velora-layered">
                    <CardBody>
                        <form onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="performa-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Periode Selesai/Batal Mulai
                                </label>
                                <input
                                    type="date"
                                    id="performa-start-date"
                                    value={form.start_date}
                                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                                    className={inputClass}
                                />
                                {errors?.start_date && (
                                    <p className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors.start_date}</p>
                                )}
                            </div>
                            <div>
                                <label htmlFor="performa-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Periode Selesai/Batal Akhir
                                </label>
                                <input
                                    type="date"
                                    id="performa-end-date"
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
                        { title: "Mekanik Aktif", value: summary.active_mechanics, tone: "slate", icon: IconUsers },
                        { title: "Menunggu", value: summary.pending_orders, subtitle: "Saat ini", tone: "warning", icon: IconClock },
                        { title: "Dikerjakan", value: summary.in_progress_orders, subtitle: "Saat ini", tone: "primary", icon: IconTool },
                        { title: "Siap Diambil", value: summary.ready_orders, subtitle: "Saat ini", tone: "accent", icon: IconPackageExport },
                        { title: "Selesai", value: summary.completed_orders, subtitle: "Periode terpilih", tone: "success", icon: IconCheck },
                        { title: "Batal", value: summary.cancelled_orders, subtitle: "Periode, bukan beban", tone: "danger", icon: IconX },
                    ]}
                />

                <Card className="velora-layered">
                    <CardHeader>
                        <CardTitle>Beban Kerja per Mekanik</CardTitle>
                    </CardHeader>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] text-sm">
                            <thead>
                                <tr className={tableHeadRowClass}>
                                    <th scope="col" className={tableHeadClass()}>Nama</th>
                                    <th scope="col" className={tableHeadClass()}>Spesialisasi</th>
                                    <th scope="col" className={tableHeadClass("right")}>Menunggu</th>
                                    <th scope="col" className={tableHeadClass("right")}>Dikerjakan</th>
                                    <th scope="col" className={tableHeadClass("right")}>Siap Diambil</th>
                                    <th scope="col" className={tableHeadClass("right")}>Beban Aktif</th>
                                    <th scope="col" className={tableHeadClass("right")}>Selesai</th>
                                    <th scope="col" className={tableHeadClass("right")}>Batal</th>
                                    <th scope="col" className={tableHeadClass("right")}>Aksi</th>
                                </tr>
                            </thead>
                            <tbody className={tableBodyClass}>
                                {mechanics.map((mechanic) => (
                                    <tr key={mechanic.id ?? "tanpa-mekanik"} className={tableRowClass}>
                                        <td className={`${tableCellClass()} font-medium text-slate-900 dark:text-slate-50`}>
                                            {mechanic.name}
                                            {statusMarkers[mechanic.status] && (
                                                <span className="ml-2 inline-block rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                    {statusMarkers[mechanic.status]}
                                                </span>
                                            )}
                                        </td>
                                        <td className={tableCellClass()}>
                                            {mechanic.specialization?.length ? mechanic.specialization.join(", ") : "-"}
                                        </td>
                                        {countCell(mechanic.pending_orders)}
                                        {countCell(mechanic.in_progress_orders)}
                                        {countCell(mechanic.ready_orders)}
                                        {countCell(mechanic.active_orders, true)}
                                        {countCell(mechanic.completed_orders)}
                                        {countCell(mechanic.cancelled_orders)}
                                        <td className={`${tableCellClass("right")}`}>
                                            <Link
                                                href={route("mechanics.performance.show", {
                                                    id: mechanic.id ?? "tanpa-mekanik",
                                                    ...filters,
                                                })}
                                                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                Detail
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="border-t border-slate-200 bg-slate-50 font-semibold dark:border-slate-800 dark:bg-slate-800/60">
                                    <td className={`${tableCellClass()} font-semibold text-slate-900 dark:text-slate-50`} colSpan="2">
                                        Total
                                    </td>
                                    {countCell(summary.pending_orders, true)}
                                    {countCell(summary.in_progress_orders, true)}
                                    {countCell(summary.ready_orders, true)}
                                    {countCell(summary.active_orders, true)}
                                    {countCell(summary.completed_orders, true)}
                                    {countCell(summary.cancelled_orders, true)}
                                    <td className={tableCellClass()} />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </Card>

                <p className="max-w-4xl text-[13px] leading-6 text-slate-600 dark:text-slate-300">
                    Menunggu, Dikerjakan, dan Siap Diambil adalah beban saat ini tanpa batas tanggal, jadi order lama yang belum beres tetap terlihat. Selesai dihitung dari waktu selesai pada periode terpilih (bawaan hari ini); batal dari waktu terakhir diubah dan tidak menambah beban aktif. Mekanik nonaktif hanya tampil bila masih punya beban atau riwayat pada periode, dan tidak dihitung pada Mekanik Aktif.
                </p>
            </div>
        </>
    );
}
