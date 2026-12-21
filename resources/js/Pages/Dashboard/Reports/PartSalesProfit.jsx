import React, { useEffect, useRef, useState } from 'react';
import { Head, router, useHttp } from '@inertiajs/react';
import {
    IconChartBar,
    IconTrendingUp,
    IconShoppingCart,
    IconPackage,
    IconDownload,
    IconX
} from '@tabler/icons-react';
import { formatCurrency, formatNumber } from '@/Utils/format';
import { toDisplayDateShort } from '@/Utils/datetime';
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableNumericCellClass, tableRowClass } from "@/Components/Dashboard/Table";


export default function PartSalesProfit({ transactions = { data: [] }, summary = {}, topParts = [], filters = {}, period = {} }) {
    const filterTimer = useRef(null);
    const supplierHttp = useHttp({});
    const [supplierPerformance, setSupplierPerformance] = useState([]);
    const [supplierLoading, setSupplierLoading] = useState(true);
    const [supplierError, setSupplierError] = useState(null);
    const profitClass = (value) => Number(value) < 0
        ? 'text-danger-700 dark:text-danger-300'
        : 'text-success-700 dark:text-success-300';
    const [formFilters, setFormFilters] = useState({
        start_date: filters.start_date || '',
        end_date: filters.end_date || '',
        invoice: filters.invoice || '',
    });

    useEffect(() => {
        let cancelled = false;
        setSupplierLoading(true);
        setSupplierError(null);

        const params = new URLSearchParams({
            start_date: filters.start_date || '',
            end_date: filters.end_date || '',
            invoice: filters.invoice || '',
        });
        supplierHttp.get(`${route('reports.part-sales-profit.by-supplier')}?${params}`)
            .then((data) => {
                if (!cancelled) {
                    setSupplierPerformance(data.supplier_performance || []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSupplierPerformance([]);
                    setSupplierError('Laba per supplier gagal dimuat. Periksa koneksi lalu muat ulang halaman.');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setSupplierLoading(false);
                }
            });

        return () => {
            cancelled = true;
            supplierHttp.cancel();
        };
    }, [filters.start_date, filters.end_date, filters.invoice]);

    const visitFilters = (next) => {
        router.get(route('reports.part-sales-profit.index'), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleFilterChange = (field, value) => {
        const next = { ...formFilters, [field]: value };
        setFormFilters(next);
        clearTimeout(filterTimer.current);
        if (field === 'invoice') {
            filterTimer.current = setTimeout(() => visitFilters(next), 400);
        } else {
            visitFilters(next);
        }
    };

    useEffect(() => () => clearTimeout(filterTimer.current), []);

    const clearFilters = () => {
        const next = { start_date: '', end_date: '', invoice: '' };
        setFormFilters(next);
        visitFilters(next);
    };

    const handleExport = () => {
        window.location.href = route('reports.part-sales-profit.export', {
            start_date: filters.start_date || '',
            end_date: filters.end_date || '',
            invoice: filters.invoice || '',
        });
    };


    return (
        <>
            <Head title="Laba Sparepart" />

            <div className="space-y-4">

            <PageHeader
                title="Laba Sparepart"
                description="Pendapatan part diserahkan/siap diambil dikurangi modal FIFO neto retur; uang muka bukan laba."
            >
                <button
                    onClick={handleExport}
                    className="inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconDownload size={18} aria-hidden="true" />
                    Ekspor CSV
                </button>
            </PageHeader>

            {/* Filter Panel */}
            <section className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Saringan</h2><p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Periode: {period.label || 'Semua tanggal'}. Tanggal langsung diterapkan.</p>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="profit-start-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Dari tanggal
                                </label>
                                <input
                                    id="profit-start-date"
                                    type="date" lang="id-ID"
                                    value={formFilters.start_date}
                                    onChange={(e) => handleFilterChange('start_date', e.target.value)}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="profit-end-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Sampai tanggal
                                </label>
                                <input
                                    id="profit-end-date"
                                    type="date" lang="id-ID"
                                    value={formFilters.end_date}
                                    onChange={(e) => handleFilterChange('end_date', e.target.value)}
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="profit-invoice" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Nomor penjualan / order
                                </label>
                                <input
                                    id="profit-invoice"
                                    type="text"
                                    value={formFilters.invoice}
                                    onChange={(e) => handleFilterChange('invoice', e.target.value)}
                                    placeholder="Cari nomor penjualan atau order"
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                        </div>
                        {(formFilters.start_date || formFilters.end_date || formFilters.invoice) && (
                            <div className="mt-4 flex justify-end">
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    <IconX size={16} aria-hidden="true" /> Atur Ulang Saringan
                                </button>
                            </div>
                        )}
            </section>

            {/* Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Laba (FIFO)</span>
                            <span className="velora-icon-chip flex h-8 w-8 items-center justify-center rounded-lg"><IconTrendingUp size={17} aria-hidden="true" /></span>
                        </div>
                        <div className={`text-2xl font-bold tabular-nums ${profitClass(summary.laba ?? summary.total_profit)}`}>{formatCurrency(summary.laba ?? summary.total_profit)}</div>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Margin: {summary.profit_margin}%</div>
                        {summary.modal_belum_tercatat_detail_count > 0 && (
                            <div className="mt-1 text-xs text-warning-700 dark:text-warning-300">
                                {summary.modal_belum_tercatat_detail_count} detail modal FIFO belum tercatat, dikecualikan dari laba (data lama tidak terperinci).
                            </div>
                        )}
                    </div>

                    <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Pendapatan Part (modal tercatat)</span>
                            <span className="velora-icon-chip flex h-8 w-8 items-center justify-center rounded-lg"><IconChartBar size={17} aria-hidden="true" /></span>
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(summary.total_revenue)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Modal FIFO: {formatCurrency(summary.total_cost)}</div>
                    </div>

                    <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Total Transaksi</span>
                            <span className="velora-icon-chip flex h-8 w-8 items-center justify-center rounded-lg"><IconShoppingCart size={17} aria-hidden="true" /></span>
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatNumber(summary.orders_count)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Rata-rata laba {formatCurrency(summary.average_profit_per_order)} per {formatNumber(summary.profit_orders_count)} transaksi modal tercatat
                        </div>
                    </div>

                    <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Item Terjual</span>
                            <span className="velora-icon-chip flex h-8 w-8 items-center justify-center rounded-lg"><IconPackage size={17} aria-hidden="true" /></span>
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {formatNumber(summary.items_sold)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Qty neto retur, {formatNumber(summary.items_cost_known)} di antaranya modal tercatat</div>
                    </div>
                </div>


            {summary.by_source && (
                <div className="grid gap-3 md:grid-cols-2">
                    {Object.values(summary.by_source).map((source) => (
                        <div key={source.label} className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="text-sm font-medium text-slate-600 dark:text-slate-400">Laba {source.label}</div>
                            <div className={`mt-1 text-xl font-bold tabular-nums ${profitClass(source.total_profit)}`}>{formatCurrency(source.total_profit)}</div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Pendapatan {formatCurrency(source.total_revenue)} · Modal {formatCurrency(source.total_cost)} · {formatNumber(source.transactions_count)} transaksi · {formatNumber(source.items_sold)} item neto
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Top Performing Parts */}
            {topParts && topParts.length > 0 && (
                    <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">
                            Sparepart Paling Menguntungkan
                        </h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className={tableHeadRowClass}>
                                        <th scope="col" className={tableHeadClass()}>Sparepart</th>
                                        <th scope="col" className={tableHeadClass("center")}>Jumlah Terjual</th>
                                        <th scope="col" className={tableHeadClass("right")}>Total Laba</th>
                                        <th scope="col" className={tableHeadClass("right")}>Margin Rata-rata</th>
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {topParts.map((part, idx) => (
                                        <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                            <td className={tableCellClass()}>
                                                <div className="font-medium text-slate-900 dark:text-slate-50">{part.part_name}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">{part.part_number} · langsung {formatNumber(part.quantity_by_source?.part_sale)} · order servis {formatNumber(part.quantity_by_source?.service_order)}</div>
                                            </td>
                                            <td className={`${tableCellClass("center")} text-slate-700 dark:text-slate-300`}>
                                                {formatNumber(part.total_quantity)}
                                            </td>
                                            <td className={`px-4 py-3 text-right font-semibold ${profitClass(part.total_profit)}`}>
                                                {formatCurrency(part.total_profit)}
                                            </td>
                                            <td className={`${tableNumericCellClass} text-primary-600 dark:text-primary-300 font-medium`}>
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
            <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-50">Transaksi Pembentuk Laba</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className={tableHeadRowClass}>
                                    <th scope="col" className={tableHeadClass()}>Nomor transaksi</th>
                                    <th scope="col" className={tableHeadClass()}>Tanggal</th>
                                    <th scope="col" className={tableHeadClass()}>Kasir</th>
                                    <th scope="col" className={tableHeadClass("right")}>Modal</th>
                                    <th scope="col" className={tableHeadClass("right")}>Pendapatan Part</th>
                                    <th scope="col" className={tableHeadClass("right")}>Laba</th>
                                    <th scope="col" className={tableHeadClass("right")}>Margin</th>
                                </tr>
                            </thead>
                            <tbody className={tableBodyClass}>
                                {transactions.data && transactions.data.length > 0 ? (
                                    transactions.data.map((sale) => (
                                        <tr key={sale.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className={tableCellClass()}>
                                                <span className="font-medium text-primary-600 dark:text-primary-300">{sale.reference}</span>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">{sale.source_label}</div>
                                                {sale.modal_belum_tercatat && (
                                                    <span className="mt-1 inline-block rounded-md border border-warning-200 bg-warning-100 px-2 py-0.5 text-xs font-medium text-warning-700 dark:border-warning-900/50 dark:bg-warning-950/40 dark:text-warning-300">
                                                        {sale.unknown_cost_detail_count} detail modal belum tercatat, dikecualikan
                                                    </span>
                                                )}
                                            </td>
                                            <td className={`${tableCellClass()} text-slate-600 dark:text-slate-400`}>
                                                {toDisplayDateShort(sale.event_at)}
                                            </td>
                                            <td className={`${tableCellClass()} text-slate-700 dark:text-slate-300`}>
                                                {sale.user_name || <span className="text-slate-500 dark:text-slate-400">belum tercatat</span>}
                                            </td>
                                            <td className={`${tableNumericCellClass} text-slate-700 dark:text-slate-300`}>
                                                {formatCurrency(sale.total_cost)}
                                            </td>
                                            <td className={`${tableNumericCellClass} font-medium text-slate-900 dark:text-slate-50`}>
                                                {formatCurrency(sale.total_revenue)}
                                            </td>
                                            <td className={`px-4 py-3 text-right font-semibold ${profitClass(sale.total_profit)}`}>
                                                {formatCurrency(sale.total_profit)}
                                            </td>
                                            <td className={tableNumericCellClass}>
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
                                            Tidak ada transaksi part pada periode {period.label || 'Semua tanggal'}{filters.invoice ? ` dengan nomor ${filters.invoice}` : ''}.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {transactions.links && transactions.links.length > 3 && (
                        <div className="flex justify-center gap-1 mt-6">
                            {transactions.links.map((link, index) => (
                                <button
                                    key={index}
                                    onClick={() => link.url && router.get(link.url)}
                                    disabled={!link.url}
                                    className={`inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                                        link.active
                                            ? 'bg-linear-to-r from-primary-600 to-accent-600 text-white shadow-xs'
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
                <details className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                    <summary className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-100">
                        <IconChartBar size={18} aria-hidden="true" className="text-slate-600 dark:text-slate-300" />
                        Cara modal FIFO dihitung
                    </summary>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                        Modal memakai batch pembelian tertua yang terpakai lebih dulu. Karena harga tiap batch dan supplier bisa berbeda,
                        laba tiap penjualan mengikuti modal batch yang benar-benar keluar. Penjualan lama tanpa rincian modal FIFO
                        ditandai belum tercatat dan tidak ikut dihitung sebagai laba.
                    </p>
                </details>
            </div>

                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">
                        <IconChartBar size={20} className="text-slate-600 dark:text-slate-300" />
                        Laba per Supplier
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className={tableHeadRowClass}>
                                    <th scope="col" className={tableHeadClass()}>Supplier</th>
                                    <th scope="col" className={tableHeadClass("right")}>Pendapatan Part</th>
                                    <th scope="col" className={tableHeadClass("right")}>Total Modal</th>
                                    <th scope="col" className={tableHeadClass("right")}>Total Laba</th>
                                    <th scope="col" className={tableHeadClass("right")}>Margin %</th>
                                    <th scope="col" className={tableHeadClass("center")}>Jumlah Transaksi</th>
                                    <th scope="col" className={tableHeadClass("center")}>Item Terjual</th>
                                </tr>
                            </thead>
                            <tbody className={tableBodyClass}>
                                {supplierLoading ? (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Memuat laba per supplier...
                                        </td>
                                    </tr>
                                ) : supplierError ? (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-danger-700 dark:text-danger-300" role="alert">
                                            {supplierError}
                                        </td>
                                    </tr>
                                ) : supplierPerformance.length > 0 ? (
                                    supplierPerformance.map((supplier) => (
                                        <tr key={supplier.supplier_id ?? supplier.supplier_name} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                            <td className={`${tableCellClass()} font-medium text-slate-900 dark:text-slate-50`}>
                                                {supplier.supplier_name}
                                            </td>
                                            <td className={`${tableNumericCellClass} text-slate-700 dark:text-slate-300`}>
                                                {formatCurrency(supplier.total_revenue)}
                                            </td>
                                            <td className={`${tableNumericCellClass} text-slate-700 dark:text-slate-300`}>
                                                {formatCurrency(supplier.total_cost)}
                                            </td>
                                            <td className={`px-4 py-3 text-right font-semibold ${profitClass(supplier.total_profit)}`}>
                                                {formatCurrency(supplier.total_profit)}
                                            </td>
                                            <td className={`${tableNumericCellClass} text-primary-600 dark:text-primary-300 font-medium`}>
                                                {Number(supplier.profit_margin || 0).toFixed(2)}%
                                            </td>
                                            <td className={`${tableCellClass("center")} text-slate-700 dark:text-slate-300`}>
                                                {formatNumber(supplier.sales_count)}
                                            </td>
                                            <td className={`${tableCellClass("center")} text-slate-700 dark:text-slate-300`}>
                                                {formatNumber(supplier.items_sold)}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="7" className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                                            Tidak ada laba supplier pada periode {period.label || 'Semua tanggal'}.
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
