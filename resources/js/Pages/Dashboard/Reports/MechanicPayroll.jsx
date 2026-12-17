import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { IconChevronDown, IconChevronRight, IconDownload } from "@tabler/icons-react";
import { useRealtimeReportHistoryReload } from "@/Hooks/useRealtimeReportHistoryReload";
import {
    EstimasiLamaBadge,
    MechanicOrderBreakdown,
    TarifSnapshotList,
} from "@/Components/Dashboard/MechanicReportBreakdown";
import { formatCurrency } from "@/Utils/format";

export default function MechanicPayroll({ mechanics = [], filters = {}, summary = {} }) {
    useRealtimeReportHistoryReload();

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
        router.get(route("reports.export"), {
            type: "mechanic_payroll",
            start_date: filters.start_date,
            end_date: filters.end_date,
        });
    };

    return (
        <>
            <Head title="Laporan Gaji Mekanik" />

            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Laporan Gaji Mekanik</h1>
                        <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
                            {summary.definisi}
                        </p>
                    </div>
                    <button
                        onClick={handleExport}
                        className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconDownload size={18} />
                        Ekspor CSV
                    </button>
                </div>

                <Card>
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
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div className="flex items-end">
                                <button type="submit" className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                    Terapkan
                                </button>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <Card><CardBody><p className="text-sm text-slate-500 dark:text-slate-400">Mekanik Berorder</p><p className="text-2xl font-bold">{summary.total_mechanics}</p></CardBody></Card>
                    <Card><CardBody><p className="text-sm text-slate-500 dark:text-slate-400">Total Upah Menit Standar</p><p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.total_base_salary)}</p></CardBody></Card>
                    <Card><CardBody><p className="text-sm text-slate-500 dark:text-slate-400">Total Insentif</p><p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.total_incentive)}</p></CardBody></Card>
                    <Card><CardBody><p className="text-sm text-slate-500 dark:text-slate-400">Total Upah + Insentif</p><p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.total_take_home_pay)}</p></CardBody></Card>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Berapa upah menit standar dan insentif tiap mekanik?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-4">Nama</th>
                                        <th scope="col" className="text-left py-3 px-4">No. Pegawai</th>
                                        <th scope="col" className="text-center py-3 px-4">Order</th>
                                        <th scope="col" className="text-center py-3 px-4">Menit Standar</th>
                                        <th scope="col" className="text-right py-3 px-4">Tarif/Jam (Snapshot)</th>
                                        <th scope="col" className="text-right py-3 px-4">Upah Menit Standar</th>
                                        <th scope="col" className="text-right py-3 px-4">Insentif</th>
                                        <th scope="col" className="text-right py-3 px-4">Total Upah + Insentif</th>
                                        <th scope="col" className="text-center py-3 px-4">Rincian</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {mechanics.length > 0 ? mechanics.map((mechanic) => (
                                        <React.Fragment key={mechanic.id}>
                                            <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="py-3 px-4 font-medium">
                                                    {mechanic.name}
                                                    <EstimasiLamaBadge mechanic={mechanic} />
                                                </td>
                                                <td className="py-3 px-4">{mechanic.employee_number || "-"}</td>
                                                <td className="py-3 px-4 text-center">{mechanic.total_orders}</td>
                                                <td className="py-3 px-4 text-center">{mechanic.estimated_work_minutes}</td>
                                                <td className="py-3 px-4 text-right">
                                                    <TarifSnapshotList rateSnapshots={mechanic.rate_snapshots} />
                                                </td>
                                                <td className="py-3 px-4 text-right">{formatCurrency(mechanic.base_salary)}</td>
                                                <td className="py-3 px-4 text-right text-success-700 dark:text-success-300 font-semibold">{formatCurrency(mechanic.incentive_amount)}</td>
                                                <td className="py-3 px-4 text-right font-bold">{formatCurrency(mechanic.take_home_pay)}</td>
                                                <td className="py-3 px-4 text-center">
                                                    <button
                                                        type="button"
                                                        aria-expanded={expandedId === mechanic.id}
                                                        aria-label={`Rincian order ${mechanic.name}`}
                                                        onClick={() => setExpandedId(expandedId === mechanic.id ? null : mechanic.id)}
                                                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                                    >
                                                        {expandedId === mechanic.id
                                                            ? <IconChevronDown size={18} aria-hidden="true" />
                                                            : <IconChevronRight size={18} aria-hidden="true" />}
                                                    </button>
                                                </td>
                                            </tr>
                                            {expandedId === mechanic.id && (
                                                <MechanicOrderBreakdown mechanic={mechanic} colSpan={9} />
                                            )}
                                        </React.Fragment>
                                    )) : (
                                        <tr>
                                            <td colSpan="9" className="py-6 text-center text-slate-500 dark:text-slate-400">Tidak ada data pada rentang {filters.start_date} sampai {filters.end_date}. Coba ubah filter tanggal.</td>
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
