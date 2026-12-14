import React, { useEffect, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    IconChartBar,
    IconTrendingUp,
    IconShoppingCart,
    IconPackage,
    IconFilter,
    IconDownload,
    IconX
} from '@tabler/icons-react';
import { useRealtimeReportHistoryReload } from '@/Hooks/useRealtimeReportHistoryReload';
import { formatCurrency } from '@/Utils/format';

const formatDateId = (value) =>
    value
        ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T00:00:00`))
        : "-";

export default function PartSalesProfit({ sales, summary = {}, topParts = [], filters = {} }) {
    useRealtimeReportHistoryReload();
    const [showFilters, setShowFilters] = useState(false);
    const [supplierPerformance, setSupplierPerformance] = useState([]);
    const [supplierLoading, setSupplierLoading] = useState(true);
    const [formFilters, setFormFilters] = useState({
        start_date: filters.start_date || '',
        end_date: filters.end_date || '',
        invoice: filters.invoice || '',
    });

    useEffect(() => {
        let cancelled = false;
        setSupplierLoading(true);

        axios.get(route('reports.part-sales-profit.by-supplier'), {
            params: {
                start_date: filters.start_date || '',
                end_date: filters.end_date || '',
            },
        })
            .then(({ data }) => {
                if (!cancelled) {
                    setSupplierPerformance(data.supplier_performance || []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSupplierPerformance([]);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setSupplierLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [filters.start_date, filters.end_date]);

    const handleFilterChange = (field, value) => {
        setFormFilters(prev => ({ ...prev, [field]: value }));
    };

    const applyFilters = () => {
        router.get(route('reports.part-sales-profit.index'), formFilters, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const clearFilters = () => {
        setFormFilters({
            start_date: '',
            end_date: '',
            invoice: '',
        });
        router.get(route('reports.part-sales-profit.index'), {}, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const handleExport = () => {
        window.location.href = route('reports.part-sales-profit.export', formFilters);
    };


    const formatDate = (dateString) => {
        return new Date(dateString).toLocaleDateString('id-ID', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <>
            <Head title="Laporan Laba Penjualan Sparepart" />

            <div className="space-y-6">

            {/* Header */}
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"><IconTrendingUp size={20} /></span>
                            Laporan Laba Sparepart
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Laba dihitung dari penjualan selesai/diserahkan dengan modal FIFO. Pendapatan di sini bukan penerimaan uang; DP dan tertunggak dicatat terpisah. Data lama tanpa rincian modal FIFO ditandai tidak terperinci bila backend menandainya.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleExport}
                            className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDownload size={18} />
                            Ekspor CSV
                        </button>
                        <button
                            onClick={() => setShowFilters(!showFilters)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconFilter size={18} />
                            Filter
                        </button>
                    </div>
                </div>

            {/* Filter Panel */}
            {showFilters && (
                    <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Filter Laporan</h3>
                            <button
                                onClick={() => setShowFilters(false)}
                                aria-label="Tutup filter" title="Tutup filter" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                                <IconX size={20} />
                            </button>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="profit-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Dari Tanggal
                                </label>
                                <input
                                    id="profit-start-date"
                                    type="date"
                                    value={formFilters.start_date}
                                    onChange={(e) => handleFilterChange('start_date', e.target.value)}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="profit-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Sampai Tanggal
                                </label>
                                <input
                                    id="profit-end-date"
                                    type="date"
                                    value={formFilters.end_date}
                                    onChange={(e) => handleFilterChange('end_date', e.target.value)}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="profit-invoice" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Invoice
                                </label>
                                <input
                                    id="profit-invoice"
                                    type="text"
                                    value={formFilters.invoice}
                                    onChange={(e) => handleFilterChange('invoice', e.target.value)}
                                    placeholder="Cari invoice..."
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                        </div>
                        <div className="flex gap-3 mt-4">
                            <button
                                onClick={applyFilters}
                                className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                Terapkan Filter
                            </button>
                            <button
                                onClick={clearFilters}
                                className="inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                )}

            {/* Summary Cards */}
            <div className="grid gap-4 md:grid-cols-4 mb-6">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Laba (FIFO)</span>
                            <IconTrendingUp size={24} className="text-success-700 dark:text-success-300" />
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-success-700 dark:text-success-300">{formatCurrency(summary.laba ?? summary.total_profit)}</div>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Margin: {summary.profit_margin}%</div>
                        {summary.modal_belum_tercatat_detail_count > 0 && (
                            <div className="mt-1 text-xs text-warning-700 dark:text-warning-300">
                                {summary.modal_belum_tercatat_detail_count} detail modal FIFO belum tercatat, dikecualikan dari laba (data lama tidak terperinci).
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Pendapatan Penjualan Part</span>
                            <IconChartBar size={24} className="text-primary-600 dark:text-primary-300" />
                        </div>
                        <div className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                            {formatCurrency(summary.total_revenue)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Modal FIFO: {formatCurrency(summary.total_cost)}</div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Total Transaksi</span>
                            <IconShoppingCart size={24} className="text-primary-600 dark:text-primary-300" />
                        </div>
                        <div className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                            {summary.orders_count}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Rata-rata laba: {formatCurrency(summary.average_profit_per_order)}
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Item Terjual</span>
                            <IconPackage size={24} className="text-warning-700 dark:text-warning-300" />
                        </div>
                        <div className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                            {summary.items_sold}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Total sparepart</div>
                    </div>
                </div>

            {/* Top Performing Parts */}
            {topParts && topParts.length > 0 && (
                    <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">
                            Sparepart mana yang paling menguntungkan?
                        </h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Sparepart</th>
                                        <th scope="col" className="px-4 py-3 text-center font-semibold">Jumlah Terjual</th>
                                        <th scope="col" className="px-4 py-3 text-right font-semibold">Total Keuntungan</th>
                                        <th scope="col" className="px-4 py-3 text-right font-semibold">Margin Rata-rata</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topParts.map((part, idx) => (
                                        <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-slate-900 dark:text-slate-50">{part.part_name}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">{part.part_number}</div>
                                            </td>
                                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                                                {part.total_quantity}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold text-success-700 dark:text-success-300">
                                                {formatCurrency(part.total_profit)}
                                            </td>
                                            <td className="px-4 py-3 text-right text-primary-600 dark:text-primary-300 font-medium">
                                                {part.avg_margin.toFixed(2)}%
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

            {/* Sales Table */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-50">Transaksi apa saja yang membentuk keuntungan?</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Invoice</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Tanggal</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Kasir</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Modal</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Pendapatan Penjualan</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Keuntungan</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Margin</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.data && sales.data.length > 0 ? (
                                    sales.data.map((sale) => (
                                        <tr key={sale.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3">
                                                <span className="font-medium text-primary-600 dark:text-primary-300">{sale.invoice}</span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                                                {formatDate(sale.created_at)}
                                            </td>
                                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                {sale.user?.name || '-'}
                                            </td>
                                            <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                                                {formatCurrency(sale.total_cost)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-50">
                                                {formatCurrency(sale.total_revenue)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold text-success-700 dark:text-success-300">
                                                {formatCurrency(sale.total_profit)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${
                                                    sale.profit_margin >= 20
                                                        ? 'bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50'
                                                        : sale.profit_margin >= 10
                                                        ? 'bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50'
                                                        : 'bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50'
                                                }`}>
                                                    {sale.profit_margin.toFixed(2)}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Tidak ada data transaksi pada rentang {formatDateId(formFilters.start_date)} sampai {formatDateId(formFilters.end_date)}. Coba ubah filter.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {sales.links && sales.links.length > 3 && (
                        <div className="flex justify-center gap-1 mt-6">
                            {sales.links.map((link, index) => (
                                <button
                                    key={index}
                                    onClick={() => link.url && router.get(link.url)}
                                    disabled={!link.url}
                                    className={`inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                                        link.active
                                            ? 'bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900'
                                            : link.url
                                            ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                    }`}
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            ))}
                        </div>
                    )}
                {/* Info Box */}
                <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex gap-3">
                        <div className="flex-shrink-0">
                            <IconChartBar size={20} className="text-slate-600 dark:text-slate-300" />
                        </div>
                        <div className="text-sm text-slate-700 dark:text-slate-300">
                            <p className="font-semibold mb-1">Tentang perhitungan biaya FIFO</p>
                            <p>
                                Keuntungan dihitung menggunakan <strong>metode FIFO</strong> (First In First Out).
                                Setiap penjualan menggunakan harga beli dari batch pembelian tertua yang tersedia.
                                Margin berbeda per supplier dan batch pembelian, sehingga laporan ini memberikan
                                gambaran keuntungan yang akurat berdasarkan biaya aktual.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">
                        <IconChartBar size={20} className="text-slate-600 dark:text-slate-300" />
                        Supplier mana yang paling menguntungkan?
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Supplier</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Pendapatan Penjualan</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Total Modal</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Total Keuntungan</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Margin %</th>
                                    <th scope="col" className="px-4 py-3 text-center font-semibold">Jumlah Penjualan</th>
                                    <th scope="col" className="px-4 py-3 text-center font-semibold">Item Terjual</th>
                                </tr>
                            </thead>
                            <tbody>
                                {supplierLoading ? (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Memuat keuntungan per supplier...
                                        </td>
                                    </tr>
                                ) : supplierPerformance.length > 0 ? (
                                    supplierPerformance.map((supplier) => (
                                        <tr key={supplier.supplier_id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-50">
                                                {supplier.supplier_name}
                                            </td>
                                            <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                                                {formatCurrency(supplier.total_revenue)}
                                            </td>
                                            <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                                                {formatCurrency(supplier.total_cost)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold text-success-700 dark:text-success-300">
                                                {formatCurrency(supplier.total_profit)}
                                            </td>
                                            <td className="px-4 py-3 text-right text-primary-600 dark:text-primary-300 font-medium">
                                                {Number(supplier.profit_margin || 0).toFixed(2)}%
                                            </td>
                                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                                                {supplier.sales_count}
                                            </td>
                                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                                                {supplier.items_sold}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Tidak ada data keuntungan supplier pada periode ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </>
    );
}
