import React, { useEffect, useRef, useState } from "react";
import { Head, router } from "@inertiajs/react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { IconChartInfographic, IconDownload, IconFilter } from "@tabler/icons-react";
import { useRealtimeReportHistoryReload } from "@/Hooks/useRealtimeReportHistoryReload";
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateTime } from '@/Utils/datetime';


const sourceLabel = {
    service_order: "Order Servis",
    part_sale: "Penjualan Part",
    cash_transaction: "Transaksi Kas",
};

const sourceBadgeClass = {
    service_order: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
    part_sale: "bg-accent-100 text-accent-700 border-accent-200 dark:bg-accent-950/40 dark:text-accent-300 dark:border-accent-900/50",
    cash_transaction: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
};

const flowBadgeClass = {
    in: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    out: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50",
    neutral: "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

const flowLabel = {
    in: "Masuk",
    out: "Keluar",
    neutral: "Netral",
};

const statusBadgeClass = {
    completed: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    paid: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    draft: "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    confirmed: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
    waiting_stock: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
    ready_to_notify: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
    waiting_pickup: "bg-accent-100 text-accent-700 border-accent-200 dark:bg-accent-950/40 dark:text-accent-300 dark:border-accent-900/50",
    cancelled: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50",
    income: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    expense: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50",
    change_given: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
    adjustment: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
};

const FILTER_STORAGE_KEY = "overall-report-filters-v1";

const toDateInput = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const getDefaultFilterValues = () => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    return {
        start_date: toDateInput(startOfMonth),
        end_date: toDateInput(now),
        source: "all",
        status: "all",
        per_page: 20,
    };
};

const normalizeFilterValues = (values) => ({
    start_date: values?.start_date || "",
    end_date: values?.end_date || "",
    source: values?.source || "all",
    status: values?.status || "all",
    per_page: Number(values?.per_page || 20),
});

const isSameFilters = (left, right) => {
    const a = normalizeFilterValues(left);
    const b = normalizeFilterValues(right);

    return (
        a.start_date === b.start_date &&
        a.end_date === b.end_date &&
        a.source === b.source &&
        a.status === b.status &&
        a.per_page === b.per_page
    );
};

const formatDateId = (value) =>
    value
        ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T00:00:00`))
        : "-";

export default function OverallReport({ summary = {}, filters = {}, transactions, statusOptions = [], statusSummary = [] }) {
    // Tahan props lama/baru: kartu terperinci hanya tampil bila backend
    // mengirimnya. Saldo berjalan di tabel adalah saldo buku, bukan laci.
    const totalOf = (value) => (value && typeof value === "object" ? value.total : value);
    const financeCards = [
        ["Penerimaan Tunai", summary.penerimaan_tunai ?? summary.cash_received, "Porsi tunai diterima per tanggal terima, termasuk DP, neto sesudah kembalian."],
        ["Penerimaan Non-Tunai", summary.penerimaan_non_tunai ?? summary.non_cash_received, "QRIS, transfer, dan EDC per tanggal terima, termasuk DP."],
        ["Kembalian", summary.kembalian, "Kembalian cash tercatat terpisah dari penerimaan."],
        ["Saldo Laci Fisik", summary.saldo_laci_fisik ?? summary.drawer_balance, "Uang tunai di laci saat ini dari jumlah tiap pecahan."],
        ["Tertunggak", totalOf(summary.tertunggak ?? summary.outstanding), "Sisa order siap/selesai dan penjualan part siap diserahkan/selesai."],
        ["Uang Muka", totalOf(summary.uang_muka ?? summary.down_payment), "Pembayaran pekerjaan/barang belum diserahkan, terpisah dari pendapatan."],
        ["Utang Supplier", totalOf(summary.utang_supplier ?? summary.supplier_debt), "Sisa pembelian part diterima yang belum lunas."],
        ["Penerimaan Lama Tak Terperinci", totalOf(summary.penerimaan_lama_tak_terperinci), "Data lama tanpa rincian metode/tanggal; tidak masuk penerimaan periode."],
        ["Laba", summary.laba ?? summary.profit ?? summary.total_profit, "Laba FIFO transaksi selesai/diserahkan."],
    ].filter(([, value]) => value !== undefined && value !== null);
    useRealtimeReportHistoryReload();
    const startDateInputRef = useRef(null);
    const [savedFilterActive, setSavedFilterActive] = useState(false);

    const transactionData = Array.isArray(transactions)
        ? transactions
        : transactions?.data || [];

    const [formData, setFormData] = useState(() => {
        if (typeof window === "undefined") {
            return {
                start_date: filters.start_date,
                end_date: filters.end_date,
                source: filters.source || "all",
                status: filters.status || "all",
                per_page: Number(filters.per_page || 20),
            };
        }

        try {
            const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
            if (!raw) {
                return {
                    start_date: filters.start_date,
                    end_date: filters.end_date,
                    source: filters.source || "all",
                    status: filters.status || "all",
                    per_page: Number(filters.per_page || 20),
                };
            }

            const parsed = JSON.parse(raw);
            return {
                start_date: parsed.start_date || filters.start_date,
                end_date: parsed.end_date || filters.end_date,
                source: parsed.source || filters.source || "all",
                status: parsed.status || filters.status || "all",
                per_page: Number(parsed.per_page || filters.per_page || 20),
            };
        } catch {
            return {
                start_date: filters.start_date,
                end_date: filters.end_date,
                source: filters.source || "all",
                status: filters.status || "all",
                per_page: Number(filters.per_page || 20),
            };
        }
    });

    useEffect(() => {
        if (typeof window === "undefined") {
            return;
        }

        const defaultFilters = getDefaultFilterValues();
        if (isSameFilters(formData, defaultFilters)) {
            window.localStorage.removeItem(FILTER_STORAGE_KEY);
            setSavedFilterActive(false);
            return;
        }

        window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(formData));
        setSavedFilterActive(true);
    }, [formData]);

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        router.get(route("reports.overall.index"), formData);
    };

    const handleResetFilter = () => {
        const reset = {
            start_date: filters.start_date,
            end_date: filters.end_date,
            source: "all",
            status: "all",
            per_page: Number(filters.per_page || 20),
        };

        setFormData(reset);
        router.get(route("reports.overall.index"), reset);
    };

    const handleClearSavedFilter = () => {
        if (typeof window !== "undefined") {
            window.localStorage.removeItem(FILTER_STORAGE_KEY);
        }

        const reset = getDefaultFilterValues();
        setFormData(reset);
        router.get(route("reports.overall.index"), reset);
    };

    const handleExport = () => {
        router.get(route("reports.export"), {
            type: "overall",
            start_date: formData.start_date,
            end_date: formData.end_date,
            source: formData.source,
            status: formData.status,
        });
    };

    const handlePaginate = (page) => {
        router.get(route("reports.overall.index"), {
            ...formData,
            page,
        });
    };

    const applyRange = (range) => {
        if (range === "custom") {
            if (startDateInputRef.current?.focus) {
                startDateInputRef.current.focus();
            }
            if (startDateInputRef.current?.showPicker) {
                startDateInputRef.current.showPicker();
            }
            return;
        }

        const today = new Date();
        const endDate = toDateInput(today);
        let startDate = endDate;

        if (range === "last7") {
            const start = new Date(today);
            start.setDate(start.getDate() - 6);
            startDate = toDateInput(start);
        }

        if (range === "month") {
            const start = new Date(today.getFullYear(), today.getMonth(), 1);
            startDate = toDateInput(start);
        }

        const next = {
            ...formData,
            start_date: startDate,
            end_date: endDate,
        };

        setFormData(next);
        router.get(route("reports.overall.index"), next);
    };

    return (
        <>
            <Head title="Laporan Keseluruhan" />

            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Laporan Keseluruhan</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Pendapatan dihitung saat transaksi selesai/diserahkan, bukan saat uang diterima. Penerimaan dihitung per metode dan tanggal terima, termasuk DP, dengan kembalian tercatat terpisah. Saldo berjalan adalah saldo buku, bukan saldo laci fisik. Data lama tanpa rincian metode ditandai tidak terperinci.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleExport}
                            className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDownload size={16} />
                            Ekspor CSV
                        </button>
                        <div className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            <IconChartInfographic size={18} />
                            <span className="text-sm font-semibold">Semua Sumber Data</span>
                        </div>
                    </div>
                </div>

                <Card>
                    <CardBody>
                        <div className="mb-3 flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Filter laporan keseluruhan</p>
                            <span
                                className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${
                                    savedFilterActive
                                        ? "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50"
                                        : "bg-slate-100 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                                }`}
                            >
                                {savedFilterActive ? "Filter tersimpan aktif" : "Filter default"}
                            </span>
                        </div>

                        <form onSubmit={handleFilterSubmit} className="grid grid-cols-1 md:grid-cols-6 gap-4">
                            <div>
                                <label htmlFor="overall-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal Mulai</label>
                                <input
                                    ref={startDateInputRef}
                                    id="overall-start-date"
                                    type="date"
                                    value={formData.start_date}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, start_date: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="overall-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal Akhir</label>
                                <input
                                    id="overall-end-date"
                                    type="date"
                                    value={formData.end_date}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, end_date: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="overall-source" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Sumber</label>
                                <select
                                    id="overall-source"
                                    value={formData.source}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, source: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua</option>
                                    <option value="service_order">Order Servis</option>
                                    <option value="part_sale">Penjualan Part</option>
                                    <option value="cash_transaction">Transaksi Kas</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="overall-status" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Status</label>
                                <select
                                    id="overall-status"
                                    value={formData.status}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua Status</option>
                                    {statusOptions.map((status) => (
                                        <option key={status.value} value={status.value}>
                                            {status.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="overall-per-page" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Per Halaman</label>
                                <select
                                    id="overall-per-page"
                                    value={formData.per_page}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, per_page: Number(e.target.value) }))}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </div>
                            <div className="flex items-end">
                                <div className="w-full grid grid-cols-2 gap-2">
                                    <button
                                        type="submit"
                                        className="inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconFilter size={16} />
                                        Terapkan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleResetFilter}
                                        className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Reset
                                    </button>
                                </div>
                            </div>
                        </form>

                        <div className="mt-3 flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => applyRange("today")}
                                className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Hari Ini
                            </button>
                            <button
                                type="button"
                                onClick={() => applyRange("last7")}
                                className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                7 Hari
                            </button>
                            <button
                                type="button"
                                onClick={() => applyRange("month")}
                                className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Bulan Ini
                            </button>
                            <button
                                type="button"
                                onClick={() => applyRange("custom")}
                                className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Rentang Bebas
                            </button>
                            <button
                                type="button"
                                onClick={handleClearSavedFilter}
                                className="inline-flex min-h-10 items-center rounded-lg border border-danger-300 bg-white px-3 py-1.5 text-xs font-medium text-danger-700 shadow-sm transition hover:bg-danger-50 dark:border-danger-900/50 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/30"
                            >
                                Hapus Filter Tersimpan
                            </button>
                        </div>

                        <div className={`mt-4 grid grid-cols-1 gap-3 ${statusOptions.length > 0 ? "lg:grid-cols-2" : ""}`}>
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Legenda Sumber</p>
                                <div className="flex flex-wrap gap-2">
                                    {Object.keys(sourceLabel).map((sourceKey) => (
                                        <span
                                            key={sourceKey}
                                            title={sourceLabel[sourceKey]}
                                            className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${sourceBadgeClass[sourceKey] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                        >
                                            {sourceLabel[sourceKey]}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {statusOptions.length > 0 ? (
                            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Legenda Status</p>
                                <div className="flex flex-wrap gap-2">
                                    {statusOptions.map((status) => (
                                        <span
                                            key={status.value}
                                            title={status.label}
                                            className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${statusBadgeClass[status.value] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                        >
                                            {status.label}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            ) : null}
                        </div>
                    </CardBody>
                </Card>

                {statusSummary.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {statusSummary.map((item) => (
                            <Card key={item.value}>
                                <CardBody>
                                    <span
                                        title={item.label}
                                        className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${statusBadgeClass[item.value] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                    >
                                        {item.label}
                                    </span>
                                    <p className="text-lg font-bold">{item.count} transaksi</p>
                                    <p className={`text-sm font-semibold ${item.net_amount >= 0 ? "text-success-700 dark:text-success-300" : "text-danger-600 dark:text-danger-300"}`}>
                                        {formatCurrency(item.net_amount)}
                                    </p>
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Pendapatan Servis Selesai</p>
                            <p className="text-xl font-bold">{formatCurrency(summary.service_revenue)}</p>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Pendapatan Sparepart Diserahkan</p>
                            <p className="text-xl font-bold">{formatCurrency(summary.part_revenue)}</p>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Total Pendapatan</p>
                            <p className="text-xl font-bold text-success-700 dark:text-success-300">{formatCurrency(summary.total_revenue)}</p>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Jumlah Transaksi</p>
                            <p className="text-xl font-bold">{summary.transaction_count}</p>
                        </CardBody>
                    </Card>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Uang Masuk (Buku)</p>
                            <p className="text-xl font-bold text-success-700 dark:text-success-300">{formatCurrency(summary.cash_in)}</p>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Uang Keluar (Buku)</p>
                            <p className="text-xl font-bold text-danger-600 dark:text-danger-300">{formatCurrency(summary.cash_out)}</p>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Neto Buku Periode Ini</p>
                            <p className={`text-xl font-bold ${summary.net_cash_flow >= 0 ? "text-primary-600 dark:text-primary-300" : "text-danger-600 dark:text-danger-300"}`}>
                                {formatCurrency(summary.net_cash_flow)}
                            </p>
                        </CardBody>
                    </Card>
                </div>

                {financeCards.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {financeCards.map(([label, value, hint]) => (
                            <Card key={label}>
                                <CardBody>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
                                    <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(value)}</p>
                                    <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Transaksi apa saja pada rentang ini?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-3 font-semibold">Tanggal</th>
                                        <th scope="col" className="text-left py-3 px-3 font-semibold">Sumber</th>
                                        <th scope="col" className="text-left py-3 px-3 font-semibold">Referensi</th>
                                        <th scope="col" className="text-left py-3 px-3 font-semibold">Keterangan</th>
                                        <th scope="col" className="text-center py-3 px-3 font-semibold">Arus</th>
                                        <th scope="col" className="text-right py-3 px-3 font-semibold">Nominal</th>
                                        <th scope="col" className="text-left py-3 px-3 font-semibold">Status</th>
                                        <th scope="col" className="text-right py-3 px-3 font-semibold">Saldo Buku Berjalan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {transactionData.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                                                Tidak ada data transaksi pada rentang {formatDateId(formData.start_date)} sampai {formatDateId(formData.end_date)}. Coba ubah filter atau reset.
                                            </td>
                                        </tr>
                                    ) : (
                                        transactionData.map((item) => (
                                            <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="py-3 px-3 whitespace-nowrap">{item.date ? toDisplayDateTime(item.date) : "-"}</td>
                                                <td className="py-3 px-3">
                                                    <span
                                                        title={sourceLabel[item.source] || item.source}
                                                        className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${sourceBadgeClass[item.source] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                                    >
                                                        {sourceLabel[item.source] || item.source}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 font-medium">
                                                    {item.reference || "-"}
                                                    {(item.is_legacy || item.detailed === false || item.payment_detail_missing) && (
                                                        <span className="ml-2 inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                            Data lama, tidak terperinci
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-3">{item.description || "-"}</td>
                                                <td className="py-3 px-3 text-center">
                                                    <span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${flowBadgeClass[item.flow] || flowBadgeClass.neutral}`}>
                                                        {flowLabel[item.flow] || item.flow}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 text-right font-semibold">{formatCurrency(item.amount)}</td>
                                                <td className="py-3 px-3">
                                                    <span
                                                        title={item.status_label || item.status || "-"}
                                                        className={`inline-flex rounded-md px-2 py-1 text-xs font-medium border ${statusBadgeClass[item.status] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                                    >
                                                        {item.status_label || item.status || "-"}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 text-right font-semibold">{formatCurrency(item.running_balance || 0)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {!Array.isArray(transactions) && transactions?.last_page > 1 && (
                            <div className="mt-4 flex items-center justify-between">
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Halaman {transactions.current_page} dari {transactions.last_page}
                                </p>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handlePaginate(transactions.current_page - 1)}
                                        disabled={transactions.current_page <= 1}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Sebelumnya
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handlePaginate(transactions.current_page + 1)}
                                        disabled={transactions.current_page >= transactions.last_page}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Berikutnya
                                    </button>
                                </div>
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>
        </>
    );
}

