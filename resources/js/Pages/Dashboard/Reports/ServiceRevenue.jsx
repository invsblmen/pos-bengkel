import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import { IconDownload } from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { toDisplayDate, toDisplayDateShort } from "@/Utils/datetime";
import { formatCurrency } from "@/Utils/format";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import EmptyState from "@/Components/Dashboard/EmptyState";
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableNumericCellClass, tableRowClass } from "@/Components/Dashboard/Table";

export default function ServiceRevenueReport({
    report_data = [],
    filters = {},
    summary = {},
    opl = {},
}) {
    const [formData, setFormData] = useState({
        start_date: filters.start_date,
        end_date: filters.end_date,
        period: filters.period,
    });

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        const next = { ...formData, [name]: value };
        setFormData(next);
        if (name === "period") {
            router.get(route("reports.service-revenue.index"), next, { preserveScroll: true });
        }
    };

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        router.get(route("reports.service-revenue.index"), formData);
    };

    const handleExport = () => {
        // Ekspor mengikuti data yang sedang tampil, bukan form yang
        // belum diterapkan.
        window.location.href = route("reports.export", {
            type: "revenue",
            start_date: filters.start_date,
            end_date: filters.end_date,
            period: filters.period,
        });
    };

    const periodLabels = {
        daily: "Harian",
        weekly: "Mingguan",
        monthly: "Bulanan",
    };

    return (
        <>
            <Head title="Laporan Pendapatan Servis" />

            <div className="space-y-4">
                <PageHeader
                    title="Laporan Pendapatan Servis"
                    description="Pendapatan order servis diakui saat siap diambil pada periode ini; uang muka dan sisa tertunggak tidak termasuk pendapatan."
                >
                    <button
                        onClick={handleExport}
                        className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconDownload size={18} aria-hidden="true" />
                        Ekspor CSV
                    </button>
                </PageHeader>

                {/* Filters */}
                <Card className="velora-layered">
                    <CardBody>
                        <form onSubmit={handleFilterSubmit} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <div>
                                    <label htmlFor="service-revenue-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tanggal Mulai
                                    </label>
                                    <input
                                        type="date"
                                        id="service-revenue-start-date"
                                    name="start_date"
                                        value={formData.start_date}
                                        onChange={handleFilterChange}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>

                                <div>
                                    <label htmlFor="service-revenue-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tanggal Akhir
                                    </label>
                                    <input
                                        type="date"
                                        id="service-revenue-end-date"
                                    name="end_date"
                                        value={formData.end_date}
                                        onChange={handleFilterChange}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>

                                <div>
                                    <label htmlFor="service-revenue-period" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Periode
                                    </label>
                                    <select
                                        id="service-revenue-period"
                                        name="period"
                                        value={formData.period}
                                        onChange={handleFilterChange}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="daily">Harian</option>
                                        <option value="weekly">Mingguan</option>
                                        <option value="monthly">Bulanan</option>
                                    </select>
                                </div>

                                <div className="flex items-end">
                                    <button
                                        type="submit"
                                        className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        Terapkan
                                    </button>
                                </div>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                <StatStrip
                    items={[
                        {
                            title: "Pendapatan Servis (siap diambil/selesai)",
                            value: summary.total_revenue ?? summary.revenue,
                            subtitle: `Periode ${toDisplayDateShort(filters.start_date)} - ${toDisplayDateShort(filters.end_date)}`,
                            tone: "primary",
                            format: "currency",
                        },
                        { title: "Total Pesanan", value: summary.total_orders, tone: "slate" },
                        { title: "Nilai Jual Jasa", value: summary.nilai_jual_jasa ?? summary.total_labor_cost, tone: "accent", format: "currency" },
                        { title: "Nilai Jual Part", value: summary.nilai_jual_part ?? summary.total_material_cost, tone: "warning", format: "currency" },
                        { title: "Nilai Rata-rata", value: summary.average_order_value, tone: "success", format: "currency" },
                    ]}
                />

                <Card className="velora-layered">
                    <CardHeader>
                        <CardTitle>Jasa Luar (OPL)</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-5">
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Pekerjaan</p>
                                <p className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-50">{opl.jobs ?? 0}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Pendapatan konsumen</p>
                                <p className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(opl.revenue ?? 0)}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Biaya tukang tercatat</p>
                                <p className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(opl.external_cost ?? 0)}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Margin tercatat</p>
                                <p className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(opl.margin ?? 0)}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Biaya belum diketahui</p>
                                <p className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-50">{opl.unknown_cost_jobs ?? 0} pekerjaan</p>
                            </div>
                        </div>
                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{opl.definisi}</p>
                    </CardBody>
                </Card>

                {/* Revenue Chart / Table */}
                <Card className="velora-layered">
                    <CardHeader>
                        <CardTitle>
                            Pendapatan Servis Siap Diambil per {periodLabels[filters.period]} · {toDisplayDateShort(filters.start_date)} sampai {toDisplayDateShort(filters.end_date)}
                        </CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={tableHeadRowClass}>
                                    <tr>
                                        <th scope="col" className={tableHeadClass()}>
                                            {filters.period === "daily"
                                                ? "Tanggal"
                                                : filters.period === "weekly"
                                                ? "Minggu"
                                                : "Bulan"}
                                        </th>
                                        <th scope="col" className={tableHeadClass("center")}>
                                            Jumlah Pesanan
                                        </th>
                                        <th scope="col" className={tableHeadClass("right")}>
                                            Total Pendapatan
                                        </th>
                                        <th scope="col" className={tableHeadClass("right")}>
                                            Nilai Jual Jasa
                                        </th>
                                        <th scope="col" className={tableHeadClass("right")}>
                                            Nilai Jual Part
                                        </th>
                                        <th scope="col" className={tableHeadClass("right")}>
                                            Selisih Diskon/Pajak Header
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {report_data.length > 0 ? (
                                        report_data.map((row, index) => {
                                            const profit =
                                                (row.revenue || 0) -
                                                (row.labor_cost || 0) -
                                                (row.material_cost || 0);

                                            let dateLabel = "";
                                            if (filters.period === "daily") {
                                                dateLabel = toDisplayDate(row.date);
                                            } else if (filters.period === "weekly") {
                                                dateLabel = `${toDisplayDate(row.week_start)} - ${toDisplayDate(row.week_end)} (${row.year}-W${String(row.week).padStart(2, "0")})`;
                                            } else {
                                                const months = [
                                                    "Jan",
                                                    "Feb",
                                                    "Mar",
                                                    "Apr",
                                                    "Mei",
                                                    "Jun",
                                                    "Jul",
                                                    "Agu",
                                                    "Sep",
                                                    "Okt",
                                                    "Nov",
                                                    "Des",
                                                ];
                                                dateLabel = `${months[row.month - 1]} ${row.year}`;
                                            }

                                            return (
                                                <tr
                                                    key={index}
                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                >
                                                    <td className={`${tableCellClass()} font-medium`}>
                                                        {dateLabel}
                                                    </td>
                                                    <td className={tableCellClass("center")}>
                                                        {row.count}
                                                    </td>
                                                    <td className={`${tableNumericCellClass} font-semibold`}>
                                                        {formatCurrency(row.revenue)}
                                                    </td>
                                                    <td className={tableNumericCellClass}>
                                                        {formatCurrency(row.labor_cost)}
                                                    </td>
                                                    <td className={tableNumericCellClass}>
                                                        {formatCurrency(row.material_cost)}
                                                    </td>
                                                    <td className={`${tableNumericCellClass} font-semibold text-success-700 dark:text-success-300`}>
                                                        {formatCurrency(profit)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan="6"><EmptyState title="Tidak ada data pada rentang ini" description={`Rentang ${filters.start_date} sampai ${filters.end_date}. Coba ubah filter tanggal.`} className="py-10" /></td>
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

