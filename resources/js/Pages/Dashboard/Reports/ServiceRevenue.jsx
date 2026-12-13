import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import {
    IconCalendar,
    IconDownload,
    IconTrendingUp,
} from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { toDisplayDate } from "@/Utils/datetime";
import { useRealtimeReportHistoryReload } from "@/Hooks/useRealtimeReportHistoryReload";

export default function ServiceRevenueReport({
    report_data,
    filters,
    summary,
}) {
    useRealtimeReportHistoryReload();
    const [formData, setFormData] = useState({
        start_date: filters.start_date,
        end_date: filters.end_date,
        period: filters.period,
    });

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        router.get(route("reports.service-revenue.index"), formData);
    };

    const handleExport = () => {
        router.get(route("reports.export"), {
            type: "revenue",
            start_date: formData.start_date,
            end_date: formData.end_date,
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

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Laporan Pendapatan Servis
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Analisis pendapatan layanan servis dan komponen biaya.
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

                {/* Filters */}
                <Card>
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
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="daily">Harian</option>
                                        <option value="weekly">Mingguan</option>
                                        <option value="monthly">Bulanan</option>
                                    </select>
                                </div>

                                <div className="flex items-end">
                                    <button
                                        type="submit"
                                        className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        Terapkan
                                    </button>
                                </div>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                {/* Summary Stats */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Total Pendapatan
                            </p>
                            <p className="text-2xl font-bold">
                                Rp {summary.total_revenue.toLocaleString("id-ID")}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Total Pesanan
                            </p>
                            <p className="text-2xl font-bold">
                                {summary.total_orders}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Biaya Tenaga Kerja
                            </p>
                            <p className="text-2xl font-bold">
                                Rp {summary.total_labor_cost.toLocaleString("id-ID")}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Biaya Material
                            </p>
                            <p className="text-2xl font-bold">
                                Rp {summary.total_material_cost.toLocaleString("id-ID")}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Nilai Rata-rata
                            </p>
                            <p className="text-2xl font-bold">
                                Rp {summary.average_order_value.toLocaleString("id-ID")}
                            </p>
                        </CardBody>
                    </Card>
                </div>

                {/* Revenue Chart / Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>
                            Pendapatan apa yang masuk per {periodLabels[formData.period].toLowerCase()}?
                        </CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            {formData.period === "daily"
                                                ? "Tanggal"
                                                : formData.period === "weekly"
                                                ? "Minggu"
                                                : "Bulan"}
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Jumlah Pesanan
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Total Pendapatan
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Biaya Tenaga Kerja
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Biaya Material
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Laba Kotor
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {report_data.length > 0 ? (
                                        report_data.map((row, index) => {
                                            const profit =
                                                (row.revenue || 0) -
                                                (row.labor_cost || 0) -
                                                (row.material_cost || 0);

                                            let dateLabel = "";
                                            if (formData.period === "daily") {
                                                dateLabel = toDisplayDate(row.date);
                                            } else if (formData.period === "weekly") {
                                                dateLabel = `Minggu ${row.week}, ${row.year}`;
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
                                                    <td className="py-3 px-4 font-medium">
                                                        {dateLabel}
                                                    </td>
                                                    <td className="py-3 px-4 text-center">
                                                        {row.count}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold">
                                                        Rp{" "}
                                                        {(row.revenue || 0).toLocaleString(
                                                            "id-ID"
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4 text-right">
                                                        Rp{" "}
                                                        {(row.labor_cost || 0).toLocaleString(
                                                            "id-ID"
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4 text-right">
                                                        Rp{" "}
                                                        {(row.material_cost || 0).toLocaleString(
                                                            "id-ID"
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold text-success-700 dark:text-success-300">
                                                        Rp{" "}
                                                        {profit.toLocaleString("id-ID")}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan="6"
                                                className="py-6 text-center text-slate-500 dark:text-slate-400"
                                            >
                                                Tidak ada data pada rentang {formData.start_date} sampai {formData.end_date}. Coba ubah filter tanggal.
                                            </td>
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

