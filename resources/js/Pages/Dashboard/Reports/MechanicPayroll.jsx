import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { IconChevronDown, IconChevronRight, IconDownload } from "@tabler/icons-react";
import {
    EstimasiLamaBadge,
    MechanicOrderBreakdown,
    TarifSnapshotList,
} from "@/Components/Dashboard/MechanicReportBreakdown";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDateShort } from "@/Utils/datetime";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import EmptyState from "@/Components/Dashboard/EmptyState";
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableNumericCellClass, tableRowClass } from "@/Components/Dashboard/Table";

export default function MechanicPayroll({ mechanics = [], filters = {}, summary = {}, mechanicOrders }) {

    const [formData, setFormData] = useState({
        start_date: filters.start_date,
        end_date: filters.end_date,
    });
    const [expandedId, setExpandedId] = useState(null);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        router.get(route("reports.mechanic-payroll.index"), formData);
    };

    // Ekspor mengikuti filter yang sedang tampil, bukan isian form
    // yang belum diterapkan.
    const handleExport = () => {
        window.location.href = route("reports.export", {
            type: "mechanic_payroll",
            start_date: filters.start_date,
            end_date: filters.end_date,
        });
    };

    return (
        <>
            <Head title="Laporan Gaji Mekanik" />

            <div className="space-y-4">
                <PageHeader title="Laporan Gaji Mekanik" description="Upah menit standar dan insentif jasa per mekanik untuk order yang siap diambil pada periode ini. Total upah dan insentif bukan gaji tetap, dan laporan ini tidak memuat potongan." wrapDescription>
                    <button
                        onClick={handleExport}
                        className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconDownload size={18} aria-hidden="true" />
                        Ekspor CSV
                    </button>
                </PageHeader>

                {summary.definisi && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-950">
                        <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-100">
                            Definisi perhitungan gaji mekanik
                        </summary>
                        <p className="pb-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{summary.definisi}</p>
                    </details>
                )}

                <Card className="velora-layered">
                    <CardBody>
                        <form onSubmit={handleFilterSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label htmlFor="payroll-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal Mulai</label>
                                <input
                                    type="date"
                                    id="payroll-start-date"
                                    name="start_date"
                                    value={formData.start_date}
                                    onChange={handleFilterChange}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="payroll-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal Akhir</label>
                                <input
                                    type="date"
                                    id="payroll-end-date"
                                    name="end_date"
                                    value={formData.end_date}
                                    onChange={handleFilterChange}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div className="flex items-end">
                                <button type="submit" className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                    Terapkan
                                </button>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                <StatStrip
                    items={[
                        { title: "Mekanik Berorder", value: summary.total_mechanics, tone: "slate" },
                        { title: "Total Upah Menit Standar", value: summary.total_base_salary, tone: "primary", format: "currency" },
                        { title: "Total Insentif", value: summary.total_incentive, tone: "success", format: "currency" },
                        { title: "Total Upah + Insentif", value: summary.total_take_home_pay, tone: "accent", format: "currency" },
                    ]}
                />

                <Card className="velora-layered">
                    <CardHeader>
                        <CardTitle>Upah dan Insentif per Mekanik · {toDisplayDateShort(filters.start_date)} sampai {toDisplayDateShort(filters.end_date)}</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={tableHeadRowClass}>
                                    <tr>
                                        <th scope="col" className={tableHeadClass()}>Nama</th>
                                        <th scope="col" className={tableHeadClass()}>No. Pegawai</th>
                                        <th scope="col" className={tableHeadClass("center")}>Order</th>
                                        <th scope="col" className={tableHeadClass("center")}>Menit Standar</th>
                                        <th scope="col" className={tableHeadClass("right")}>Tarif/Jam (Snapshot)</th>
                                        <th scope="col" className={tableHeadClass("right")}>Upah Menit Standar</th>
                                        <th scope="col" className={tableHeadClass("right")}>Insentif</th>
                                        <th scope="col" className={tableHeadClass("right")}>Total Upah + Insentif</th>
                                        <th scope="col" className={tableHeadClass("center")}>Rincian</th>
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {mechanics.length > 0 ? mechanics.map((mechanic) => (
                                        <React.Fragment key={mechanic.id}>
                                            <tr className={tableRowClass}>
                                                <td className={`${tableCellClass()} font-medium`}>
                                                    {mechanic.name}
                                                    <EstimasiLamaBadge mechanic={mechanic} />
                                                </td>
                                                <td className={tableCellClass()}>{mechanic.employee_number || "-"}</td>
                                                <td className={tableCellClass("center")}>{mechanic.total_orders}</td>
                                                <td className={tableCellClass("center")}>{mechanic.estimated_work_minutes}</td>
                                                <td className={tableNumericCellClass}>
                                                    <TarifSnapshotList rateSnapshots={mechanic.rate_snapshots} />
                                                </td>
                                                <td className={tableNumericCellClass}>{formatCurrency(mechanic.base_salary)}</td>
                                                <td className={`${tableNumericCellClass} text-success-700 dark:text-success-300 font-semibold`}>{formatCurrency(mechanic.incentive_amount)}</td>
                                                <td className={`${tableNumericCellClass} font-bold`}>{formatCurrency(mechanic.take_home_pay)}</td>
                                                <td className={tableCellClass("center")}>
                                                    <button
                                                        type="button"
                                                        aria-expanded={expandedId === mechanic.id}
                                                        aria-label={`Rincian order ${mechanic.name}`}
                                                        onClick={() => setExpandedId(expandedId === mechanic.id ? null : mechanic.id)}
                                                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                                    >
                                                        {expandedId === mechanic.id
                                                            ? <IconChevronDown size={18} aria-hidden="true" />
                                                            : <IconChevronRight size={18} aria-hidden="true" />}
                                                    </button>
                                                </td>
                                            </tr>
                                            {expandedId === mechanic.id && (
                                                <MechanicOrderBreakdown mechanic={mechanic} orders={mechanicOrders?.[mechanic.id]} colSpan={9} />
                                            )}
                                        </React.Fragment>
                                    )) : (
                                        <tr>
                                            <td colSpan="9"><EmptyState title="Tidak ada data pada rentang ini" description={`Rentang ${filters.start_date} sampai ${filters.end_date}. Coba ubah filter tanggal.`} className="py-10" /></td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
