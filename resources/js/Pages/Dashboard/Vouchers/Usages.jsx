import React, { useState } from 'react';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { IconChevronLeft, IconSearch } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';

const sourceLabel = (sourceType) => ({
    'App\\Models\\PartSale': 'Penjualan Sparepart',
    'App\\Models\\ServiceOrder': 'Order Servis',
}[sourceType] || (sourceType ? sourceType.split('\\').pop() : '-'));

export default function Usages() {
    const { props } = usePage();
    const { voucher = {}, usages = { data: [] }, filters = {} } = props;

        const [q, setQ] = useState(filters.q || '');
        const [customerId, setCustomerId] = useState(filters.customer_id || '');
        const [sourceType, setSourceType] = useState(filters.source_type || '');
        const [from, setFrom] = useState(filters.from || '');
        const [to, setTo] = useState(filters.to || '');

    const applyFilter = (next) => {
        router.get(route('vouchers.usages.index', voucher.id), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        applyFilter({ q, customer_id: customerId, source_type: sourceType });
    };

    return (
        <>
            <Head title={`Pemakaian Voucher: ${voucher.code || ''}`} />

            <div className="space-y-6">
                <div>
                    <Link href={route('vouchers.index')} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                        <IconChevronLeft size={18} /> Kembali ke Voucher
                    </Link>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Riwayat Pemakaian: {voucher.code}</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Transaksi yang memakai voucher ini, beserta nilai diskonnya.</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                            <label htmlFor="usage-q" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Cari</label>
                            <div className="relative">
                                <input id="usage-q" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" placeholder="Cari data tambahan atau jumlah" />
                                <IconSearch className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={16} />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="usage-customer" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">ID Pelanggan</label>
                            <input id="usage-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" placeholder="ID pelanggan" />
                        </div>

                        <div>
                            <label htmlFor="usage-source" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Sumber</label>
                            <select id="usage-source" value={sourceType} onChange={(e) => setSourceType(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                <option value="">Semua Sumber</option>
                                <option value="App\Models\PartSale">Penjualan Sparepart</option>
                                <option value="App\Models\ServiceOrder">Order Servis</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="usage-from" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Dari</label>
                            <input id="usage-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>

                        <div>
                            <label htmlFor="usage-to" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Sampai</label>
                            <input id="usage-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>

                        <div className="flex items-end gap-2">
                            <button type="submit" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold bg-slate-900 text-white shadow-xs transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">Terapkan</button>
                            <button type="button" onClick={() => applyFilter({ q: '', customer_id: '', source_type: '', from: '', to: '' })} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Reset</button>
                            <a href={route('vouchers.usages.export', { voucher: voucher.id, q, customer_id: customerId, source_type: sourceType, from, to })} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Ekspor CSV</a>
                        </div>
                    </form>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                <tr>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Waktu</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Pelanggan</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Sumber</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">ID Sumber</th>
                                    <th scope="col" className="px-4 py-3 text-right font-semibold">Diskon</th>
                                    <th scope="col" className="px-4 py-3 text-left font-semibold">Data Tambahan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                {usages.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={6}><EmptyState title="Belum ada pemakaian voucher" description="Belum ada pemakaian untuk voucher ini pada filter yang dipilih." className="py-10" /></td>
                                    </tr>
                                ) : (
                                    usages.data.map((u) => (
                                        <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3">{u.used_at}</td>
                                            <td className="px-4 py-3">{u.customer ? u.customer.name : '-'}</td>
                                            <td className="px-4 py-3">{sourceLabel(u.source_type)}</td>
                                            <td className="px-4 py-3">{u.source_id}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCurrency(u.discount_amount)}</td>
                                            <td className="px-4 py-3"><pre className="text-xs whitespace-pre-wrap">{JSON.stringify(u.metadata || {}, null, 2)}</pre></td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 dark:border-slate-800">
                        <div className="text-sm text-slate-500 dark:text-slate-400">Menampilkan {usages.from || 0} - {usages.to || 0} dari {usages.total || 0}</div>
                        <div>
                            {usages.links && usages.links.map((l, idx) => (
                                <Link key={idx} href={l.url || '#'} dangerouslySetInnerHTML={{ __html: l.label }} className={`ml-1 inline-flex min-h-10 items-center rounded-lg px-3 py-1 text-sm font-medium ${l.active ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
