import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { IconFilter, IconArrowUp, IconArrowDown, IconDatabaseOff, IconDownload } from '@tabler/icons-react';
import { toDisplayDateTime, dateToLocalDateInput } from '@/Utils/datetime';
import { useRealtimeReportHistoryReload } from '@/Hooks/useRealtimeReportHistoryReload';

const defaultFilters = { q: '', part_id: '', type: '', date_from: '', date_to: '' };

const typeColors = {
    purchase_received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    purchase_order_received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    sales_order: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
    purchase_reversal: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    purchase_order_reversal: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    sales_order_reversal: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    adjustment: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    stock_in: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    stock_out: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
    in: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    out: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
    purchase: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    sale: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const typeLabels = {
    purchase_received: 'Pembelian Diterima',
    purchase_order_received: 'PO Diterima',
    sales_order: 'Sales Order',
    purchase_reversal: 'Pembatalan Pembelian',
    purchase_order_reversal: 'Pembatalan PO',
    sales_order_reversal: 'Pembatalan SO',
    adjustment: 'Penyesuaian',
    stock_in: 'Stok Masuk',
    stock_out: 'Stok Keluar',
    in: 'Stok Masuk (Manual)',
    out: 'Stok Keluar (Manual)',
    purchase: 'Pembelian Sparepart',
    sale: 'Penjualan Sparepart',
};

export default function Index({ movements, parts, types, filters }) {
    const [filterData, setFilterData] = useState({
        ...defaultFilters,
        ...(typeof filters !== 'undefined' ? filters : {}),
    });
    const [showFilters, setShowFilters] = useState(false);

    useRealtimeReportHistoryReload();

    const formatDateInput = (dateObj) => dateToLocalDateInput(dateObj);

    const applyPreset = (days) => {
        const today = new Date();
        const from = new Date();
        from.setDate(today.getDate() - days + 1);
        const next = {
            ...filterData,
            date_from: formatDateInput(from),
            date_to: formatDateInput(today),
        };
        setFilterData(next);
        router.get(route('part-stock-history.index'), next, {
            preserveScroll: true,
            preserveState: true,
            replace: true,
        });
        setShowFilters(false);
    };

    useEffect(() => {
        setFilterData({
            ...defaultFilters,
            ...(typeof filters !== 'undefined' ? filters : {}),
        });
    }, [filters]);

    const handleChange = (field, value) => {
        setFilterData((prev) => ({ ...prev, [field]: value }));
    };

    const applyFilters = (event) => {
        event.preventDefault();
        router.get(route('part-stock-history.index'), filterData, {
            preserveScroll: true,
            preserveState: true
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('part-stock-history.index'), defaultFilters, {
            preserveScroll: true,
            preserveState: true,
            replace: true
        });
    };

    const formatDate = (dateString) => (dateString ? toDisplayDateTime(dateString) : '-');

    const hasActiveFilters = filterData.q || filterData.part_id || filterData.type || filterData.date_from || filterData.date_to;

    const getReferenceLabel = (m) => {
        if (!m?.reference) return null;
        if (m.reference.purchase_number) return m.reference.purchase_number;
        if (m.reference.order_number) return m.reference.order_number;
        if (m.reference.po_number) return m.reference.po_number;
        if (m.reference.invoice) return m.reference.invoice;
        return null;
    };

    const getReferenceLink = (m) => {
        switch (m.reference_type) {
            case 'App\\Models\\PartPurchase':
                return route('part-purchases.show', m.reference_id);
            // Part Sales Orders and Part Purchase Orders are disabled
            // case 'App\\Models\\PartSalesOrder':
            //     return route('part-sales-orders.show', m.reference_id);
            // case 'App\\Models\\PartPurchaseOrder':
            //     return route('part-purchase-orders.show', m.reference_id);
            default:
                return null;
        }
    };

    return (
        <>
            <Head title="Riwayat Transaksi Sparepart" />
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Riwayat Transaksi Sparepart</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{movements?.total || 0} mutasi & transaksi stok</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link
                            href={route('parts.stock.in.create')}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconArrowUp size={16} />
                            <span>Sparepart Masuk</span>
                        </Link>
                        <Link
                            href={route('parts.stock.out.create')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-50 dark:border-slate-700 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/40"
                        >
                            <IconArrowDown size={16} />
                            <span>Sparepart Keluar</span>
                        </Link>
                        <a
                            href={route('part-stock-history.export', filterData)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDownload size={16} />
                            <span>Ekspor CSV</span>
                        </a>
                        <button
                            onClick={() => setShowFilters(!showFilters)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                                showFilters || hasActiveFilters
                                    ? "bg-primary-50 border-primary-200 text-primary-700 dark:bg-primary-950/40 dark:border-primary-800 dark:text-primary-300"
                                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            }`}
                        >
                            <IconFilter size={18} />
                            <span>Filter</span>
                            {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-primary-500"></span>}
                        </button>
                    </div>
                </div>

                {showFilters && (
                    <form onSubmit={applyFilters} className="mb-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                            <div>
                                <label htmlFor="stock-filter-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Cari</label>
                                <input id="stock-filter-1"
                                    type="text"
                                    placeholder="Catatan atau referensi..."
                                    value={filterData.q}
                                    onChange={(e) => handleChange('q', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 transition-colors"
                                />
                            </div>

                            <div>
                                <label htmlFor="stock-filter-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Sparepart</label>
                                <select id="stock-filter-2"
                                    value={filterData.part_id}
                                    onChange={(e) => handleChange('part_id', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 transition-colors"
                                >
                                    <option value="">Semua Sparepart</option>
                                    {parts.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="stock-filter-3" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Jenis Mutasi</label>
                                <select id="stock-filter-3"
                                    value={filterData.type}
                                    onChange={(e) => handleChange('type', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 transition-colors"
                                >
                                    <option value="">Semua Jenis</option>
                                    {types.map((t) => (
                                        <option key={t} value={t}>{typeLabels[t] || t}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="stock-filter-4" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Rentang Tanggal</label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input id="stock-filter-4"
                                        type="date"
                                        value={filterData.date_from}
                                        onChange={(e) => handleChange('date_from', e.target.value)}
                                        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 transition-colors"
                                    />
                                    <input
                                        type="date"
                                        aria-label="Tanggal akhir" value={filterData.date_to}
                                        onChange={(e) => handleChange('date_to', e.target.value)}
                                        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 transition-colors"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-2 mt-2 text-xs">
                                    <button type="button" onClick={() => applyPreset(1)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Hari Ini</button>
                                    <button type="button" onClick={() => applyPreset(7)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">7 Hari</button>
                                    <button type="button" onClick={() => applyPreset(30)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">30 Hari</button>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-lg text-white transition-colors text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                Terapkan Filter
                            </button>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="min-h-10 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors text-sm font-medium"
                            >
                                Reset
                            </button>
                        </div>
                    </form>
                )}

                {movements?.data?.length > 0 ? (
                    <>
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto max-h-[600px]">
                                <table className="min-w-[1320px] w-full">
                                    <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10">
                                        <tr>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Tanggal</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Sparepart</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Jenis</th>
                                            <th scope="col" className="text-center py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Jumlah</th>
                                            <th scope="col" className="text-center py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Sebelum</th>
                                            <th scope="col" className="text-center py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Sesudah</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Referensi</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Supplier</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Pengguna</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Catatan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {movements.data.map((m) => (
                                            <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                                                <td className="py-4 px-6 text-sm text-slate-700 dark:text-slate-300">{formatDate(m.created_at)}</td>
                                                <td className="py-4 px-6 text-sm font-medium text-slate-900 dark:text-slate-50">{m.part?.name}</td>
                                                <td className="py-4 px-6">
                                                    <span className={`inline-flex items-center px-2 py-1 rounded-md border text-xs font-medium ${typeColors[m.type] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'}`}>
                                                        {typeLabels[m.type] || m.type}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-6 text-center">
                                                    <div className="inline-flex items-center gap-1">
                                                        {['sale', 'stock_out', 'out', 'sales_order', 'sales_order_reversal', 'purchase_reversal'].includes(m.type) ? (
                                                            <>
                                                                <IconArrowDown size={16} className="text-danger-600 dark:text-danger-400" />
                                                                <span className="font-medium tabular-nums text-danger-700 dark:text-danger-300">-{m.qty}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <IconArrowUp size={16} className="text-success-700 dark:text-success-300" />
                                                                <span className="font-medium tabular-nums text-success-700 dark:text-success-300">+{m.qty}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6 text-center text-sm tabular-nums text-slate-700 dark:text-slate-300">{m.before_stock}</td>
                                                <td className="py-4 px-6 text-center text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">
                                                    {m.after_stock <= 0 ? (
                                                        <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-danger-200 bg-danger-100 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300 font-semibold">
                                                            {m.after_stock}
                                                        </span>
                                                    ) : m.after_stock <= 5 ? (
                                                        <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-warning-200 bg-warning-100 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300 font-semibold">
                                                            {m.after_stock}
                                                        </span>
                                                    ) : (
                                                        m.after_stock
                                                    )}
                                                </td>
                                                <td className="py-4 px-6 text-sm text-slate-600 dark:text-slate-400">
                                                    {(() => {
                                                        const label = getReferenceLabel(m);
                                                        const href = getReferenceLink(m);
                                                        if (href && label) {
                                                            return <Link href={href} className="font-medium text-primary-700 hover:text-primary-800 dark:text-primary-300 dark:hover:text-primary-200">{label}</Link>;
                                                        }
                                                        return label || '-';
                                                    })()}
                                                </td>
                                                <td className="py-4 px-6 text-sm text-slate-600 dark:text-slate-400">{m.supplier?.name || '-'}</td>
                                                <td className="py-4 px-6 text-sm text-slate-600 dark:text-slate-400">{m.user?.name || '-'}</td>
                                                <td className="py-4 px-6 text-sm text-slate-600 dark:text-slate-400">{m.notes || '-'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="mt-6">
                            <Pagination links={movements.links} />
                        </div>
                    </>
                ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-12 text-center">
                        <IconDatabaseOff className="mx-auto mb-4 text-slate-400 dark:text-slate-500" size={48} />
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Stock Movements Found</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Stock movements will appear here when transactions occur</p>
                    </div>
                )}
        </>
    );
}
