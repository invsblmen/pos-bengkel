import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { IconFilter, IconSearch, IconX, IconCirclePlus, IconEye, IconDatabaseOff } from '@tabler/icons-react';
import { toDisplayDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const defaultFilters = { q: '', supplier_id: '', status: '', date_from: '', date_to: '' };

const statusColors = {
    pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    approved: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const statusLabels = {
    pending: 'Menunggu',
    approved: 'Disetujui',
    received: 'Diterima',
    cancelled: 'Dibatalkan',
};

export default function Index({ orders, suppliers, filters }) {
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
        router.get(route('part-purchase-orders.index'), filterData, {
            preserveScroll: true,
            preserveState: true
        });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('part-purchase-orders.index'), defaultFilters, {
            preserveScroll: true,
            preserveState: true,
            replace: true
        });
    };


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');

    const hasActiveFilters = filterData.q || filterData.supplier_id || filterData.status || filterData.date_from || filterData.date_to;

    return (
        <>
            <Head title="Purchase Order Sparepart" />
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Purchase Order Sparepart (PO)</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{liveItem.length} purchase order</p>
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
                            href={route('part-purchase-orders.create')}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white transition-colors text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={18} />
                            <span>Buat PO</span>
                        </Link>
                    </div>
                </div>

                {showFilters && (
                    <form onSubmit={applyFilters} className="mb-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                            <div>
                                <label htmlFor="field-index-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Cari</label>
                                <input id="field-index-1"
                                    type="text"
                                    placeholder="Nomor PO atau catatan..."
                                    value={filterData.q}
                                    onChange={(e) => handleChange('q', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                />
                            </div>

                            <div>
                                <label htmlFor="field-index-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Supplier</label>
                                <select id="field-index-2"
                                    value={filterData.supplier_id}
                                    onChange={(e) => handleChange('supplier_id', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                >
                                    <option value="">Semua Supplier</option>
                                    {suppliers.map((s) => (
                                        <option key={s.id} value={s.id}>{s.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="field-index-3" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Status</label>
                                <select id="field-index-3"
                                    value={filterData.status}
                                    onChange={(e) => handleChange('status', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                >
                                    <option value="">Semua Status</option>
                                    <option value="pending">Menunggu</option>
                                    <option value="approved">Disetujui</option>
                                    <option value="received">Diterima</option>
                                    <option value="cancelled">Dibatalkan</option>
                                </select>
                            </div>

                            <div>
                                <label htmlFor="field-index-4" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Rentang Tanggal</label>
                                <div className="flex gap-2">
                                    <input id="field-index-4"
                                        type="date"
                                        value={filterData.date_from}
                                        onChange={(e) => handleChange('date_from', e.target.value)}
                                        className="w-full h-11 px-3 rounded-lg border border-slate-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    />
                                    <input
                                        type="date"
                                        value={filterData.date_to}
                                        onChange={(e) => handleChange('date_to', e.target.value)}
                                        className="w-full h-11 px-3 rounded-lg border border-slate-200 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 transition-colors"
                                    />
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

                {liveItem?.length > 0 ? (
                    <>
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                        <tr>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">No</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Nomor PO</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Supplier</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Tanggal PO</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Item</th>
                                            <th scope="col" className="text-right py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Total</th>
                                            <th scope="col" className="text-left py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                                            <th scope="col" className="text-center py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {liveItem.map((o, idx) => (
                                            <tr key={o.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800">
                                                <td className="py-4 px-6 text-sm text-slate-700 dark:text-slate-300">{orders.from + idx}</td>
                                                <td className="py-4 px-6 text-sm font-medium text-slate-900 dark:text-slate-50">{o.po_number}</td>
                                                <td className="py-4 px-6 text-sm text-slate-700 dark:text-slate-300">{o.supplier?.name}</td>
                                                <td className="py-4 px-6 text-sm text-slate-700 dark:text-slate-300">{formatDate(o.po_date)}</td>
                                                <td className="py-4 px-6 text-sm text-slate-700 dark:text-slate-300">{o.details_count || 0} item</td>
                                                <td className="py-4 px-6 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(o.total_amount)}</td>
                                                <td className="py-4 px-6">
                                                    <span className={`inline-flex items-center px-3 py-1 rounded-md text-xs font-medium border ${statusColors[o.status]}`}>
                                                        {statusLabels[o.status]}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-6 text-center">
                                                    <Link
                                                        href={route('part-purchase-orders.show', o.id)}
                                                        className="inline-flex min-h-10 items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors text-sm font-medium"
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

                        <div className="mt-6">
                            <Pagination links={orders.links} />
                        </div>
                    </>
                ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-12 text-center">
                        <IconDatabaseOff className="mx-auto mb-4 text-slate-300" size={64} />
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-2">{hasActiveFilters ? 'Tidak Ada Hasil untuk Filter Ini' : 'Belum Ada Purchase Order'}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{hasActiveFilters ? 'Atur ulang filter untuk melihat semua purchase order.' : 'Mulai dengan membuat purchase order pertama.'}</p>
                        {hasActiveFilters ? (
                            <button type="button" onClick={resetFilters} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang Filter</button>
                        ) : (
                        <Link
                            href={route('part-purchase-orders.create')}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white transition-colors text-sm font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={18} />
                            <span>Buat Purchase Order</span>
                        </Link>
                        )}
                    </div>
                )}
        </>
    );
}
