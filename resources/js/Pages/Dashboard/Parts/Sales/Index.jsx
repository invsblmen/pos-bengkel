import React, { useState, useEffect } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { IconFilter, IconSearch, IconX, IconCirclePlus, IconDatabaseOff, IconLayoutGrid, IconList, IconPencil, IconShoppingCart, IconReceipt, IconCheck, IconAlertCircle, IconPackage, IconBookmark, IconTarget, IconFileText, IconCircleFilled } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';

const defaultFilters = { search: '', status: '', payment_status: '', customer_id: '' };

const statusColors = {
    confirmed: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-900/40 dark:text-success-100',
    draft: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-900/40 dark:text-warning-100',
    waiting_stock: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-900/40 dark:text-warning-100',
    ready_to_notify: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900/40 dark:text-primary-100',
    waiting_pickup: 'bg-accent-100 text-accent-700 border-accent-200 dark:bg-accent-900/40 dark:text-accent-100',
    completed: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900/40 dark:text-primary-100',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-900/40 dark:text-danger-100',
};

const paymentColors = {
    paid: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-900/40 dark:text-success-100',
    partial: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900/40 dark:text-primary-100',
    unpaid: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-100',
};

const statusLabel = {
    draft: 'Draft',
    confirmed: 'Dikonfirmasi',
    waiting_stock: 'Pemesanan',
    ready_to_notify: 'Siap Diberitahu',
    waiting_pickup: 'Menunggu Diambil',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
};

// Status badge component with icons
const StatusBadge = ({ status }) => {
    const iconProps = { size: 14, strokeWidth: 2 };
    const statusIcons = {
        draft: <IconFileText {...iconProps} />,
        confirmed: <IconCheck {...iconProps} />,
        waiting_stock: <IconPackage {...iconProps} />,
        ready_to_notify: <IconBookmark {...iconProps} />,
        waiting_pickup: <IconAlertCircle {...iconProps} />,
        completed: <IconCheck {...iconProps} />,
        cancelled: <IconX {...iconProps} />,
    };

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
            statusColors[status] || 'bg-slate-100 text-slate-700 border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
        }`}>
            {statusIcons[status]}
            {statusLabel[status] || status}
        </span>
    );
};

// Payment status badge component with icons
const PaymentBadge = ({ status }) => {
    const iconProps = { size: 14, strokeWidth: 2 };
    const paymentIcons = {
        paid: <IconCheck {...iconProps} />,
        partial: <IconCircleFilled {...iconProps} />,
        unpaid: <IconAlertCircle {...iconProps} />,
    };

    const paymentLabels = {
        paid: 'Lunas',
        partial: 'Sebagian',
        unpaid: 'Belum Bayar',
    };

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
            paymentColors[status] || paymentColors.unpaid
        }`}>
            {paymentIcons[status]}
            {paymentLabels[status] || status}
        </span>
    );
};

export default function Index({ sales, filters, customers = [] }) {
    const [filterData, setFilterData] = useState({
        ...defaultFilters,
        ...(typeof filters !== 'undefined' ? filters : {}),
    });
    const [showFilters, setShowFilters] = useState(false);
    const [viewMode, setViewMode] = useState('card');
    const [liveSales, setLiveSales] = useState(sales?.data || []);

    useEffect(() => {
        setLiveSales(sales?.data || []);
    }, [sales?.data]);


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
        event?.preventDefault?.();
        router.get(route('part-sales.index'), filterData, {
            preserveScroll: true,
            preserveState: true,
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('part-sales.index'), defaultFilters, {
            preserveScroll: true,
            preserveState: true,
            replace: true,
        });
    };


    const hasActiveFilters = filterData.search || filterData.status || filterData.payment_status || filterData.customer_id;

    const totalSalesValue = liveSales.reduce((sum, sale) => sum + (sale.grand_total || 0), 0);

    return (
        <>
            <Head title="Penjualan Sparepart" />

            <div className="min-h-screen -m-6 p-6">
                {/* Header halaman */}
                <div className="rounded-xl shadow-sm mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                    <div className="px-6 py-6">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                            <div className="flex items-center gap-4">
                                <div className="flex items-center justify-center w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    <IconShoppingCart size={28} className="text-slate-600 dark:text-slate-300" />
                                </div>
                                <div>
                                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-3">
                                        Penjualan Sparepart
                                    </h1>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{liveSales.length} transaksi penjualan</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 lg:flex lg:gap-6">
                                <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg px-4 py-3">
                                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">Total Transaksi</p>
                                    <p className="text-xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{liveSales.length}</p>
                                </div>
                                <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg px-4 py-3">
                                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">Nilai Penjualan</p>
                                    <p className="text-xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(totalSalesValue)}</p>
                                </div>
                            </div>
                        </div>

                        {/* Aksi header */}
                        <div className="flex flex-wrap items-center gap-3 mt-6">
                            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('card')}
                                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                                        viewMode === 'card'
                                            ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                            : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'
                                    }`}
                                    title="Tampilan kartu" aria-label="Tampilan kartu" aria-pressed={viewMode === 'card'}
                                >
                                    <IconLayoutGrid size={18} />
                                    <span>Kartu</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                                        viewMode === 'table'
                                            ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                            : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'
                                    }`}
                                    title="Tampilan tabel" aria-label="Tampilan tabel" aria-pressed={viewMode === 'table'}
                                >
                                    <IconList size={18} />
                                    <span>Tabel</span>
                                </button>
                            </div>
                            <button
                                onClick={() => setShowFilters((v) => !v)}
                                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                                    showFilters || hasActiveFilters
                                        ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                }`}
                            >
                                <IconFilter size={18} />
                                <span>Filter</span>
                                {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-warning-400 motion-safe:animate-pulse" />}
                            </button>
                            <Link href={route('part-sales.create')}>
                                <button className="inline-flex min-h-10 items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white text-sm font-semibold shadow-sm transition-colors duration-150">
                                    <IconCirclePlus size={20} /> Penjualan Baru
                                </button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Panel filter */}
                {showFilters && (
                    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                    <IconFilter size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Filter Penjualan</h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Saring penjualan menurut pelanggan, status, dan pembayaran.</p>
                                </div>
                            </div>
                        </div>
                        <form onSubmit={applyFilters}>
                            <div className="p-6 space-y-4">
                                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                                    <div>
                                        <label htmlFor="sales-filter-1" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Cari</label>
                                        <div className="relative">
                                            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                            <input id="sales-filter-1"
                                                type="text"
                                                value={filterData.search}
                                                onChange={(e) => handleChange('search', e.target.value)}
                                                placeholder="Nomor penjualan, catatan..."
                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label htmlFor="sales-filter-2" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Pelanggan</label>
                                        <select id="sales-filter-2"
                                            value={filterData.customer_id}
                                            onChange={(e) => handleChange('customer_id', e.target.value)}
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="">Semua Pelanggan</option>
                                            {customers.map((customer) => (
                                                <option key={customer.id} value={customer.id}>
                                                    {customer.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="sales-filter-3" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Status</label>
                                        <select id="sales-filter-3"
                                            value={filterData.status}
                                            onChange={(e) => handleChange('status', e.target.value)}
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="">Semua Status</option>
                                            <option value="draft">Draf</option>
                                            <option value="confirmed">… Dikonfirmasi</option>
                                            <option value="waiting_stock">Pemesanan</option>
                                            <option value="ready_to_notify">Siap Diberitahu</option>
                                            <option value="waiting_pickup">Menunggu Diambil</option>
                                            <option value="ready_or_waiting_pickup">Siap Diambil / Diingatkan</option>
                                            <option value="completed">Selesai</option>
                                            <option value="cancelled">Dibatalkan</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="sales-filter-4" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Status Pembayaran</label>
                                        <select id="sales-filter-4"
                                            value={filterData.payment_status}
                                            onChange={(e) => handleChange('payment_status', e.target.value)}
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="">Semua Pembayaran</option>
                                            <option value="unpaid">Belum Bayar</option>
                                            <option value="partial">Sebagian</option>
                                            <option value="paid">Lunas</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="flex items-end justify-end gap-3 pt-2">
                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            onClick={resetFilters}
                                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            <IconX size={18} /> Atur Ulang
                                        </button>
                                    )}
                                    <button
                                        type="submit"
                                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-6 py-2.5 font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconSearch size={18} /> Terapkan Filter
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                )}

                {/* Daftar penjualan */}
                {liveSales.length > 0 ? (
                    viewMode === 'card' ? (
                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                                {liveSales.map((sale) => (
                                    <div key={sale.id} className="group rounded-xl border shadow-sm hover:shadow-sm transition-colors duration-150 overflow-hidden border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900">
                                        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800">
                                            <div className="flex items-center justify-between">
                                                <Link href={route('part-sales.show', sale.id)} className="text-lg font-semibold tracking-tight text-slate-900 transition-colors hover:text-primary-700 dark:text-slate-50 dark:hover:text-primary-300">
                                                    {sale.sale_number}
                                                </Link>
                                                <StatusBadge status={sale.status} />
                                            </div>
                                            <div className="mt-3 space-y-2 text-sm">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-600 dark:text-slate-400 font-medium">Pelanggan</span>
                                                    <span className="font-semibold text-slate-900 dark:text-slate-50">{sale.customer?.name || '-'}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-600 dark:text-slate-400 font-medium">Tanggal</span>
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{sale.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '-'}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="p-5 space-y-4">
                                            <div className="space-y-3">
                                                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                                                    <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Total Penjualan</span>
                                                    <span className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sale.grand_total)}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Status Bayar</span>
                                                    <PaymentBadge status={sale.payment_status} />
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 pt-2">
                                                <Link
                                                    href={route('part-sales.show', sale.id)}
                                                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                                >
                                                    <IconReceipt size={16} /> Lihat Detail
                                                </Link>
                                                {sale.status === 'draft' && (
                                                    <Link
                                                        href={route('part-sales.edit', sale.id)}
                                                        className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-50 transition-colors"
                                                        aria-label={`Edit penjualan ${sale.sale_number}`} title="Edit penjualan"
                                                    >
                                                        <IconPencil size={18} />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                    ) : (
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Nomor Penjualan</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Pelanggan</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Tanggal</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Total</th>
                                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Pembayaran</th>
                                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {liveSales.map((sale) => (
                                            <tr key={sale.id} className="transition-colors hover:bg-success-50 dark:hover:bg-slate-800/50">
                                                <td className="px-6 py-4 text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                    <Link href={route('part-sales.show', sale.id)} className="hover:underline">
                                                        {sale.sale_number}
                                                    </Link>
                                                </td>
                                                <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-slate-50">{sale.customer?.name || '-'}</td>
                                                <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300 font-medium">
                                                    {sale.sale_date ? new Date(sale.sale_date).toLocaleDateString('id-ID') : '-'}
                                                </td>
                                                <td className="px-6 py-4 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                    {formatCurrency(sale.grand_total)}
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <StatusBadge status={sale.status} />
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <PaymentBadge status={sale.payment_status} />
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <div className="inline-flex items-center gap-2">
                                                        <Link
                                                            href={route('part-sales.show', sale.id)}
                                                            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            Lihat
                                                        </Link>
                                                        {sale.status === 'draft' && (
                                                            <Link
                                                                href={route('part-sales.edit', sale.id)}
                                                                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                                                            >
                                                                <IconPencil size={14} /> Edit
                                                            </Link>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )
                ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                        <div className="p-12 text-center">
                            <div className="inline-flex items-center justify-center mb-4 h-16 w-16 rounded-full bg-slate-100 dark:bg-slate-800">
                                <IconDatabaseOff size={32} className="text-slate-500 dark:text-slate-400" />
                            </div>
                            <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">Tidak ada penjualan</h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 max-w-sm mx-auto">
                                {hasActiveFilters ? 'Tidak ada penjualan yang sesuai dengan filter. Atur ulang filter untuk melihat semua penjualan.' : 'Belum ada transaksi penjualan. Buat penjualan pertama untuk memulai.'}
                            </p>
                            {hasActiveFilters ? (
                                <button type="button" onClick={resetFilters} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang Filter</button>
                            ) : (
                                <Link
                                    href={route('part-sales.create')}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-6 py-2.5 font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconCirclePlus size={20} /> Buat Penjualan Baru
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                {/* Halaman */}
                {liveSales.length > 0 && (
                    <div className="pt-4">
                        <Pagination links={sales.links} />
                    </div>
                )}
            </div>
        </>
    );
}
