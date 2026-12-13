import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { IconFilter, IconSearch, IconX, IconCirclePlus, IconEye, IconDatabaseOff, IconEdit, IconReceipt, IconTruck, IconCalendar, IconPackage, IconLayoutGrid, IconList, IconCreditCard } from '@tabler/icons-react';
import { toDisplayDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const defaultFilters = { q: '', supplier_id: '', status: '', date_from: '', date_to: '' };

const normalizeFilters = (incoming = {}) => ({
    q: incoming?.q ?? '',
    supplier_id: incoming?.supplier_id ?? '',
    status: incoming?.status ?? '',
    date_from: incoming?.date_from ?? '',
    date_to: incoming?.date_to ?? '',
});

const statusColors = {
    pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    ordered: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const statusLabels = {
    pending: 'Menunggu',
    ordered: 'Dipesan',
    received: 'Diterima',
    cancelled: 'Dibatalkan',
};

const paymentStatusColors = {
    paid: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    partial: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    unpaid: 'bg-slate-100 text-slate-700 border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const paymentStatusLabels = {
    paid: 'Lunas',
    partial: 'Sebagian',
    unpaid: 'Belum Bayar',
};

export default function Index({ purchases, suppliers, filters }) {
    const [filterData, setFilterData] = useState({
        ...defaultFilters,
        ...normalizeFilters(typeof filters !== 'undefined' ? filters : {}),
    });
    const [showFilters, setShowFilters] = useState(false);
    const [viewMode, setViewMode] = useState('card'); // 'card' or 'table'
    const [liveItems, setLiveItems] = useState(purchases.data || []);

    useEffect(() => {
        setFilterData({
            ...defaultFilters,
            ...normalizeFilters(typeof filters !== 'undefined' ? filters : {}),
        });
    }, [filters]);

    useEffect(() => {
        setLiveItems(purchases.data || []);
    }, [purchases.data]);


    const handleChange = (field, value) => {
        setFilterData((prev) => ({ ...prev, [field]: value }));
    };

    const applyFilters = (event) => {
        event.preventDefault();
        router.get(route('part-purchases.index'), filterData, {
            preserveScroll: true,
            preserveState: true
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('part-purchases.index'), defaultFilters, {
            preserveScroll: true,
            preserveState: true,
            replace: true
        });
    };


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');

    const hasActiveFilters = filterData.q || filterData.supplier_id || filterData.status || filterData.date_from || filterData.date_to;

    return (
        <>
            <Head title="Pembelian Sparepart" />
            <div className="min-h-screen -m-6 p-4 sm:p-5 lg:p-6">
                {/* Header halaman */}
                <div className="rounded-xl shadow-sm mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                    <div className="px-6 py-5">
                        <div className="flex items-center justify-between gap-6">
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-3">
                                    <IconTruck size={24} className="text-slate-500 dark:text-slate-400" />
                                    Pembelian Sparepart
                                </h1>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Kelola transaksi pembelian dari supplier</p>
                            </div>
                            <div className="hidden lg:flex items-center gap-4">
                                <div className="text-right">
                                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Total Pembelian</p>
                                    <p className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{liveItems.length}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="space-y-6">
                    {/* Kontrol tampilan dan filter */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="flex items-center gap-2 flex-wrap">
                            {/* Toggle tampilan */}
                            <div className="inline-flex items-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-1 shadow-sm">
                                <button
                                    aria-pressed={viewMode === 'card'}
                                    onClick={() => setViewMode('card')}
                                    className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                                        viewMode === 'card'
                                            ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-300'
                                    }`}
                                >
                                    <IconLayoutGrid size={16} />
                                    <span className="hidden sm:inline">Kartu</span>
                                </button>
                                <button
                                    aria-pressed={viewMode === 'table'}
                                    onClick={() => setViewMode('table')}
                                    className={`inline-flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                                        viewMode === 'table'
                                            ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-300'
                                    }`}
                                >
                                    <IconList size={16} />
                                    <span className="hidden sm:inline">Tabel</span>
                                </button>
                            </div>

                            <button
                                type="button"
                                aria-expanded={showFilters}
                                onClick={() => setShowFilters(!showFilters)}
                                className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium shadow-sm transition-colors duration-150 ${
                                    showFilters || hasActiveFilters
                                        ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                }`}
                            >
                                <IconFilter size={18} />
                                <span>Filter</span>
                                {hasActiveFilters && <span className="h-2 w-2 rounded-full bg-primary-500"></span>}
                            </button>
                        </div>
                        <Link
                            href={route('part-purchases.create')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 font-medium text-white shadow-sm transition-colors duration-150 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={18} />
                            <span>Buat Pembelian</span>
                        </Link>
                    </div>

                {/* Panel filter */}
                {showFilters && (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm motion-safe:animate-slide-up">
                        <form onSubmit={applyFilters}>
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
                                <div>
                                    <label htmlFor="purchase-filter-q" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Cari</label>
                                    <input
                                        type="text"
                                        placeholder="Nomor pembelian atau catatan"
                                        id="purchase-filter-q"
                                        value={filterData.q}
                                        onChange={(e) => handleChange('q', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 px-3 bg-white text-slate-900 shadow-sm placeholder-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="purchase-filter-supplier" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Supplier</label>
                                    <select
                                        id="purchase-filter-supplier"
                                        value={filterData.supplier_id}
                                        onChange={(e) => handleChange('supplier_id', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 px-3 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    >
                                        <option value="">Semua Supplier</option>
                                        {suppliers.map(s => (
                                            <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="purchase-filter-status" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Status</label>
                                    <select
                                        id="purchase-filter-status"
                                        value={filterData.status}
                                        onChange={(e) => handleChange('status', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 px-3 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    >
                                        <option value="">Semua Status</option>
                                        <option value="pending">Menunggu</option>
                                        <option value="ordered">Dipesan</option>
                                        <option value="received">Diterima</option>
                                        <option value="cancelled">Dibatalkan</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="purchase-filter-from" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Dari Tanggal</label>
                                    <input
                                        type="date"
                                        id="purchase-filter-from"
                                        value={filterData.date_from}
                                        onChange={(e) => handleChange('date_from', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 px-3 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="purchase-filter-to" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Sampai Tanggal</label>
                                    <input
                                        type="date"
                                        id="purchase-filter-to"
                                        value={filterData.date_to}
                                        onChange={(e) => handleChange('date_to', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 px-3 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    />
                                </div>
                                <div className="flex items-end gap-2">
                                    <button
                                        type="submit"
                                        className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-lg font-medium shadow-sm hover:shadow-sm transition-colors duration-150 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50"
                                    >
                                        <IconSearch size={18} />
                                        <span>Cari</span>
                                    </button>
                                    {hasActiveFilters && (
                                        <button aria-label="Atur ulang filter" title="Atur ulang filter"
                                            type="button"
                                            onClick={resetFilters}
                                            className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <IconX size={18} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                )}

                {/* Daftar pembelian */}
                {liveItems && liveItems.length > 0 ? (
                    <>
                        {/* Tampilan kartu */}
                        {viewMode === 'card' && (
                            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                                {liveItems.map((p, idx) => (
                                <div key={p.id} className="rounded-xl border hover:shadow-sm transition-colors duration-150 overflow-hidden shadow-sm bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-warning-300 dark:hover:border-warning-700">
                                    {/* Kepala kartu */}
                                    <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 flex items-center justify-center">
                                                    <IconReceipt size={20} className="text-slate-600 dark:text-slate-300" />
                                                </div>
                                                <div>
                                                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pembelian #{idx + 1 + ((purchases.current_page || 1) - 1) * (purchases.per_page || purchases.data.length)}</div>
                                                    <div className="text-lg font-semibold text-slate-900 dark:text-slate-50">{p.purchase_number}</div>
                                                </div>
                                            </div>
                                            <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${statusColors[p.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                                {statusLabels[p.status] || p.status}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Isi kartu */}
                                    <div className="p-6 space-y-4">
                                        {/* Supplier */}
                                        <div className="flex items-start gap-3">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
                                                <IconTruck size={20} className="text-slate-600 dark:text-slate-300" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-0.5">Supplier</div>
                                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                                                    {p.supplier?.name || '-'}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Tanggal dan item */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex items-start gap-2">
                                                <IconCalendar size={18} className="text-slate-500 mt-0.5 flex-shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Tanggal</div>
                                                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                        {formatDate(p.purchase_date)}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-start gap-2">
                                                <IconPackage size={18} className="text-slate-500 mt-0.5 flex-shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Item</div>
                                                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                        {p.details?.length || 0} item
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Catatan */}
                                        {p.notes && (
                                            <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 rounded-lg p-3 line-clamp-2 border border-slate-100 dark:border-slate-700">
                                                {p.notes}
                                            </div>
                                        )}

                                        {/* Total */}
                                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800">
                                            <div className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Total Pembelian</div>
                                            <div className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                                                {formatCurrency(p.total_amount)}
                                            </div>
                                        </div>

                                        {/* Status pembayaran */}
                                        <div className="space-y-2">
                                            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Status Pembayaran</div>
                                            <div className="flex items-center justify-between">
                                                <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${paymentStatusColors[p.payment_status] || paymentStatusColors.unpaid}`}>
                                                    {paymentStatusLabels[p.payment_status] || 'Belum Bayar'}
                                                </span>
                                                {(p.remaining_amount || 0) > 0 && (
                                                    <div className="text-xs font-semibold tabular-nums text-warning-700 dark:text-warning-300">
                                                        Sisa: {formatCurrency(p.remaining_amount || 0)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Kaki kartu */}
                                    <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex gap-2">
                                        <Link
                                            href={route('part-purchases.show', p.id)}
                                            className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            <IconEye size={16} />
                                            <span>Lihat</span>
                                        </Link>
                                        {(p.status === 'pending' || p.status === 'ordered') && (
                                            <Link
                                                href={route('part-purchases.edit', p.id)}
                                                className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                            >
                                                <IconEdit size={16} />
                                                <span>Edit</span>
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            ))}
                            </div>
                        )}

                        {/* Tampilan tabel */}
                        {viewMode === 'table' && (
                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">No</th>
                                                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">No Pembelian</th>
                                                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Supplier</th>
                                                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Tanggal</th>
                                                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Item</th>
                                                <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Total</th>
                                                <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                                                <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Pembayaran</th>
                                                <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                            {liveItems.map((p, idx) => (
                                                <tr key={p.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400 font-medium">
                                                        {idx + 1 + ((purchases.current_page || 1) - 1) * (purchases.per_page || purchases.data.length)}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{p.purchase_number}</div>
                                                        {p.notes && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">{p.notes}</div>}
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                        {p.supplier?.name || '-'}
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                        {formatDate(p.purchase_date)}
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                        {p.details?.length || 0} item
                                                    </td>
                                                    <td className="px-6 py-4 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                        {formatCurrency(p.total_amount)}
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${statusColors[p.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                                            {statusLabels[p.status] || p.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex flex-col items-center gap-2">
                                                            <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${paymentStatusColors[p.payment_status] || paymentStatusColors.unpaid}`}>
                                                                {paymentStatusLabels[p.payment_status] || 'Belum Bayar'}
                                                            </span>
                                                            {(p.remaining_amount || 0) > 0 && (
                                                                <div className="text-xs font-semibold tabular-nums text-warning-700 dark:text-warning-300">
                                                                    Sisa: {formatCurrency(p.remaining_amount || 0)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <Link
                                                                href={route('part-purchases.show', p.id)}
                                                                className="inline-flex min-h-10 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                                            >
                                                                <IconEye size={16} />
                                                                <span>Lihat</span>
                                                            </Link>
                                                            {(p.status === 'pending' || p.status === 'ordered') && (
                                                                <Link
                                                                    href={route('part-purchases.edit', p.id)}
                                                                    className="inline-flex min-h-10 items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                                                >
                                                                    <IconEdit size={16} />
                                                                    <span>Edit</span>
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
                        )}

                        <div className="mt-6">
                            <Pagination links={purchases.links} />
                        </div>
                    </>
                ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-sm">
                        <IconDatabaseOff size={48} className="mx-auto text-slate-300 dark:text-slate-400 mb-4" />
                        <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{hasActiveFilters ? 'Tidak ada pembelian yang cocok' : 'Belum ada pembelian'}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                            {hasActiveFilters ? 'Coba longgarkan atau atur ulang filter.' : 'Buat pembelian sparepart pertama dari supplier.'}
                        </p>
                        {hasActiveFilters ? (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                Atur Ulang Filter
                            </button>
                        ) : (
                            <Link
                                href={route('part-purchases.create')}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 font-medium text-white shadow-sm transition-colors duration-150 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconCirclePlus size={18} />
                                <span>Buat Pembelian Baru</span>
                            </Link>
                        )}
                    </div>
                )}
                </div>
            </div>
        </>
    );
}
