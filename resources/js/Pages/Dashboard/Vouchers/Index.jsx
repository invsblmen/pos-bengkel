import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconEdit, IconTrash, IconPlus, IconSearch, IconCalendar, IconAlertTriangle, IconCheck, IconTag } from '@tabler/icons-react';
import { confirmAction } from '@/Utils/confirm';

function formatDateTime(value) {
    if (!value) return '-';
    try {
        return new Date(value).toLocaleDateString('id-ID', { month: 'short', day: 'numeric' });
    } catch {
        return value;
    }
}

function ScopeBadge({ scope }) {
    const scopeConfig = {
        transaction: { bg: 'bg-primary-100 border border-primary-200 dark:bg-primary-950/40 dark:border-primary-900/50', text: 'text-primary-700 dark:text-primary-300', label: 'Transaksi' },
        item_part: { bg: 'bg-warning-100 border border-warning-200 dark:bg-warning-950/40 dark:border-warning-900/50', text: 'text-warning-700 dark:text-warning-300', label: 'Sparepart' },
        item_service: { bg: 'bg-accent-100 border border-accent-200 dark:bg-accent-950/40 dark:border-accent-900/50', text: 'text-accent-700 dark:text-accent-300', label: 'Servis' },
    };
    const config = scopeConfig[scope] || { bg: 'bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700', text: 'text-slate-700 dark:text-slate-300', label: scope };
    return <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${config.bg} ${config.text}`}>{config.label}</span>;
}

function StatusBadge({ isActive, isExpired, quotaFull }) {
    if (!isActive) {
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"><IconAlertTriangle size={14} /> Nonaktif</span>;
    }
    if (isExpired) {
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50"><IconAlertTriangle size={14} /> Kedaluwarsa</span>;
    }
    if (quotaFull) {
        return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50"><IconAlertTriangle size={14} /> Kuota Habis</span>;
    }
    return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50"><IconCheck size={14} /> Aktif</span>;
}

export default function Index({ vouchers, filters = {} }) {
    const [showDelete, setShowDelete] = useState(null);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });

    const applyFilter = (next) => {
        router.get(route('vouchers.index'), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const current = {
        q: filters.q || '',
        status: filters.status || 'all',
        scope: filters.scope || 'all',
    };

    const handleDelete = async (voucher) => {
        const key = `${voucher.id}:delete`;
        if (pendingActions.has(key)) return;
        if (await confirmAction(`Hapus voucher ${voucher.code}? Tindakan ini tidak dapat dibatalkan.`, { danger: true, confirmText: 'Ya, Hapus' })) {
            addPending(key);
            router.delete(route('vouchers.destroy', voucher.id), {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Voucher berhasil dihapus');
                    setShowDelete(null);
                },
                onError: () => {
                    toast.error('Gagal menghapus voucher');
                },
                onFinish: () => clearPending(key),
            });
        }
    };

    const isExpired = (v) => v.ends_at && new Date(v.ends_at) < new Date();
    const quotaFull = (v) => v.quota_total && v.quota_used >= v.quota_total;
    const quotaPercent = (v) => v.quota_total ? Math.round((v.quota_used / v.quota_total) * 100) : 0;

    return (
        <>
            <Head title="Voucher" />

            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Voucher</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Kelola diskon dan promosi untuk transaksi sparepart dan order servis.</p>
                    </div>
                    <Link
                        href={route('vouchers.create')}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconPlus size={18} />
                        Tambah Voucher
                    </Link>
                </div>

                {/* Filter Section */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="grid gap-3 md:grid-cols-4">
                        <div className="relative">
                            <label htmlFor="voucher-search" className="sr-only">Cari voucher</label>
                            <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={18} />
                            <input
                                id="voucher-search"
                                type="text"
                                placeholder="Cari kode atau nama..."
                                value={current.q}
                                onChange={(e) => applyFilter({ ...current, q: e.target.value })}
                                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <label htmlFor="voucher-status" className="sr-only">Status voucher</label>
                        <select
                            id="voucher-status"
                            value={current.status}
                            onChange={(e) => applyFilter({ ...current, status: e.target.value })}
                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            <option value="all">Semua Status</option>
                            <option value="active">Aktif</option>
                            <option value="inactive">Nonaktif</option>
                        </select>
                        <label htmlFor="voucher-scope" className="sr-only">Cakupan voucher</label>
                        <select
                            id="voucher-scope"
                            value={current.scope}
                            onChange={(e) => applyFilter({ ...current, scope: e.target.value })}
                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            <option value="all">Semua Cakupan</option>
                            <option value="transaction">Transaksi</option>
                            <option value="item_part">Item Sparepart</option>
                            <option value="item_service">Item Layanan</option>
                        </select>
                        <button
                            type="button"
                            onClick={() => applyFilter({ q: '', status: 'all', scope: 'all' })}
                            className="h-10 rounded-lg px-3 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Reset Filter
                        </button>
                    </div>
                </div>

                {/* Vouchers List */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    {vouchers?.data?.length ? (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Kode</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Nama</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Cakupan</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Diskon</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Periode</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Kuota</th>
                                        <th scope="col" className="px-4 py-3 text-left font-semibold">Status</th>
                                        <th scope="col" className="px-4 py-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {vouchers.data.map((voucher) => (
                                        <tr key={voucher.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-slate-900 dark:text-slate-50">{voucher.code}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-slate-700 dark:text-slate-300">{voucher.name}</div>
                                                {voucher.description && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">{voucher.description}</div>}
                                            </td>
                                            <td className="px-4 py-3">
                                                <ScopeBadge scope={voucher.scope} />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold tabular-nums text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-50">
                                                    {voucher.discount_type === 'percent' ? (
                                                        <>
                                                            <IconTag size={14} />
                                                            {voucher.discount_value}%
                                                        </>
                                                    ) : (
                                                        <>Rp {Number(voucher.discount_value || 0).toLocaleString('id-ID')}</>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                                                <div className="inline-flex items-center gap-1">
                                                    <IconCalendar size={14} />
                                                    {formatDateTime(voucher.starts_at)} → {formatDateTime(voucher.ends_at)}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="space-y-1.5">
                                                    <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full rounded-full transition-[width,background-color] duration-300 ease-out ${quotaPercent(voucher) >= 90 ? 'bg-danger-500' : quotaPercent(voucher) >= 70 ? 'bg-warning-500' : 'bg-success-500'}`}
                                                            style={{ width: `${quotaPercent(voucher)}%` }}
                                                        />
                                                    </div>
                                                    <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">{voucher.quota_used}/{voucher.quota_total || '∞'}</div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <StatusBadge isActive={voucher.is_active} isExpired={isExpired(voucher)} quotaFull={quotaFull(voucher)} />
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <Link
                                                        href={route('vouchers.edit', voucher.id)}
                                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        <IconEdit size={14} />
                                                        Edit
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(voucher)}
                                                        disabled={pendingActions.has(`${voucher.id}:delete`)}
                                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-danger-200 bg-white px-3 py-1.5 text-xs font-semibold text-danger-700 shadow-sm transition hover:bg-danger-50 dark:border-danger-900/50 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/30 disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        <IconTrash size={14} />
                                                        {pendingActions.has(`${voucher.id}:delete`) ? 'Menghapus...' : 'Hapus'}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="px-8 py-12 text-center">
                            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"><IconTag size={22} /></div>
                            <div className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{current.q || current.status !== 'all' || current.scope !== 'all' ? 'Tidak ada voucher untuk filter ini' : 'Belum ada voucher'}</div>
                            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{current.q || current.status !== 'all' || current.scope !== 'all' ? 'Coba ubah pencarian atau reset filter untuk melihat semua voucher.' : 'Buat voucher pertama untuk mulai memberikan diskon kepada pelanggan.'}</p>
                            <Link href={route('vouchers.create')} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                <IconPlus size={18} />
                                Buat Voucher
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
