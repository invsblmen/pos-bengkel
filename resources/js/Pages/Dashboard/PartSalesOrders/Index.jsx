import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { IconFilter, IconSearch, IconX, IconCirclePlus, IconEye, IconDatabaseOff } from '@tabler/icons-react';
import { toDisplayDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const defaultFilters = { q: '', customer_id: '', status: '', date_from: '', date_to: '' };

const statusColors = {
    pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    confirmed: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    fulfilled: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const statusLabels = {
    pending: 'Menunggu',
    confirmed: 'Dikonfirmasi',
    fulfilled: 'Terpenuhi',
    cancelled: 'Dibatalkan',
};

export default function Index({ orders, customers, filters }) {
    const [filterData, setFilterData] = useState({
        ...defaultFilters,
        ...(typeof filters !== 'undefined' ? filters : {}),
    });
    const [showFilters, setShowFilters] = useState(false);
    const [liveItem, setLiveItem] = useState(orders.data || []);

    useEffect(() => {
        setFilterData({
            ...defaultFilters,
            ...(typeof filters !== 'undefined' ? filters : {}),
        });
    }, [filters]);

    useEffect(() => {
        setLiveItem(orders.data || []);
    }, [orders.data]);


    const handleChange = (field, value) => {
        setFilterData((prev) => ({ ...prev, [field]: value }));
    };

    const applyFilters = (event) => {
        event.preventDefault();
        router.get(route('part-sales-orders.index'), filterData, {
            preserveScroll: true,
            preserveState: true
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('part-sales-orders.index'), defaultFilters, {
            preserveScroll: true,
            preserveState: true,
            replace: true
        });
    };


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');

    const hasActiveFilters = filterData.q || filterData.customer_id || filterData.status || filterData.date_from || filterData.date_to;

    return (
        <>
            <Head title="Sales Order Sparepart" />
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Sales Order Sparepart</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{liveItem.length} sales order</p>
                    </div>
                    <div className="flex items-center gap-2">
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
                        <Link
                            href={route('part-sales-orders.create')}
                            className="px-4 py-2 rounded-lg text-white inline-flex items-center gap-2 transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={16} />
                            <span>Pesanan Baru</span>
                        </Link>
                    </div>
                </div>

                {/* Panel filter */}
                {showFilters && (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 mb-4 motion-safe:animate-slide-up">
                        <form onSubmit={applyFilters}>
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <label htmlFor="field-index-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Cari</label>
                                    <input id="field-index-1"
                                        type="text"
                                        placeholder="Nomor pesanan, catatan..."
                                        value={filterData.q}
                                        onChange={(e) => handleChange('q', e.target.value)}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="field-index-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Pelanggan</label>
                                    <select id="field-index-2"
                                        value={filterData.customer_id}
                                        onChange={(e) => handleChange('customer_id', e.target.value)}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="">Semua Pelanggan</option>
                                        {customers.map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="field-index-3" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Status</label>
                                    <select id="field-index-3"
                                        value={filterData.status}
                                        onChange={(e) => handleChange('status', e.target.value)}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="">Semua Status</option>
                                        <option value="pending">Menunggu</option>
                                        <option value="confirmed">Dikonfirmasi</option>
                                        <option value="fulfilled">Terpenuhi</option>
                                        <option value="cancelled">Dibatalkan</option>
                                    </select>
                                </div>
                                <div className="flex items-end gap-2">
                                    <button
                                        type="submit"
                                        className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-lg text-white bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-medium transition-colors"
                                    >
                                        <IconSearch size={18} />
                                        <span>Cari</span>
                                    </button>
                                    {hasActiveFilters && (
                                        <button aria-label="Reset filter"
                                            type="button"
                                            onClick={resetFilters}
                                            title="Atur ulang filter" className="h-11 w-11 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <IconX size={18} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                )}

                {/* Daftar pesanan */}
                {liveItem && liveItem.length > 0 ? (
                    <>
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800">
                                            <th scope="col" className="px-4 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 ">No</th>
                                            <th scope="col" className="px-4 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 ">Nomor Pesanan</th>
                                            <th scope="col" className="px-4 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 ">Pelanggan</th>
                                            <th scope="col" className="px-4 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 ">Tanggal</th>
                                            <th scope="col" className="px-4 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 ">Item</th>
                                            <th scope="col" className="px-4 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 ">Total</th>
                                            <th scope="col" className="px-4 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 ">Status</th>
                                            <th scope="col" className="px-4 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 ">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {liveItem.map((o, idx) => (
                                            <tr key={o.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                    {idx + 1 + ((orders.current_page || 1) - 1) * (orders.per_page || orders.data.length)}
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{o.order_number}</div>
                                                    {o.notes && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{o.notes}</div>}
                                                </td>
                                                <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                    {o.customer?.name || '-'}
                                                </td>
                                                <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                    {formatDate(o.order_date)}
                                                </td>
                                                <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                    {o.details?.length || 0} item
                                                </td>
                                                <td className="px-4 py-4 text-sm text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                    {formatCurrency(o.total_amount)}
                                                </td>
                                                <td className="px-4 py-4 text-center">
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${statusColors[o.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                                        {statusLabels[o.status] || o.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4 text-center">
                                                    <Link
                                                        href={route('part-sales-orders.show', o.id)}
                                                        className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        <IconEye size={16} />
                                                        <span>Lihat</span>
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <Pagination links={orders.links} />
                    </>
                ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
                        <IconDatabaseOff size={48} className="mx-auto text-slate-400 dark:text-slate-500 mb-4" />
                        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300 mb-2">Sales order tidak ditemukan</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                            {hasActiveFilters ? 'Tidak ada sales order yang cocok dengan filter ini. Atur ulang filter untuk melihat semua data.' : 'Belum ada sales order. Buat sales order pertama untuk memulai.'}
                        </p>
                        {hasActiveFilters ? (
                            <button type="button" onClick={resetFilters} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang Filter</button>
                        ) : (
                            <Link
                                href={route('part-sales-orders.create')}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconCirclePlus size={16} />
                                <span>Sales Order Baru</span>
                            </Link>
                        )}
                    </div>
                )}
        </>
    );
}
