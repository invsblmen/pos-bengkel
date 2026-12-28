import React, { useState } from 'react';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, Link, router } from '@inertiajs/react';
import { IconBell, IconCheck, IconTrash, IconInbox } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Pagination from '@/Components/Dashboard/Pagination';
import { optimisticDelete, optimisticMarkAllRead, optimisticMarkRead } from '@/Utils/optimisticNotifications';
import { getNotificationAction } from '@/Utils/notificationAction';
import { confirmAction } from '@/Utils/confirm';

const actionButtonClass = {
    warning: 'border border-warning-200 bg-warning-100 text-warning-700 hover:bg-warning-200 dark:border-warning-900/50 dark:bg-warning-950/40 dark:text-warning-300 dark:hover:bg-warning-900/40',
    success: 'border border-success-200 bg-success-100 text-success-700 hover:bg-success-200 dark:border-success-900/50 dark:bg-success-950/40 dark:text-success-300 dark:hover:bg-success-900/40',
    primary: 'border border-primary-200 bg-primary-100 text-primary-700 hover:bg-primary-200 dark:border-primary-900/50 dark:bg-primary-950/40 dark:text-primary-300 dark:hover:bg-primary-900/40',
};

export default function NotificationsIndex({ notificationList, summary, filters }) {
    const list = notificationList?.data || [];
    const activeStatus = filters?.status || 'all';
    const activeSource = filters?.source || 'all';
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });

    // Filter status dan kategori saling mempertahankan: mengubah satu
    // tidak membuang yang lain.
    const applyFilter = (status) => {
        router.get(route('notifications.index'), { ...filters, status }, {
            preserveScroll: true,
            preserveState: true,
        });
    };

    // Optimistic: daftar, ringkasan, dan badge berubah seketika; Inertia
    // mengembalikan props semula bila permintaan gagal, lalu toast di sini
    // memberi tahu pengguna. Sukses tetap reload agar pagination dan
    // hitungan server menjadi penentu akhir.
    const optimisticPost = (url, data, transform, key, errorMessage) => {
        addPending(key);
        router
            .optimistic((props) => transform(props))
            .post(url, data, {
                preserveScroll: true,
                onSuccess: () => router.reload(),
                onError: () => toast.error(errorMessage),
                onHttpException: () => toast.error(errorMessage),
                onNetworkError: () => toast.error(errorMessage),
                onFinish: () => clearPending(key),
            });
    };

    const markRead = (id, source) => {
        const key = `${source}:${id}:read`;
        if (pendingActions.has('all:read-all') || [...pendingActions].some((k) => k.startsWith(`${source}:${id}:`))) return;
        optimisticPost(
            route('notifications.read'),
            { id, source },
            (props) => optimisticMarkRead(props, id, source),
            key,
            'Gagal menandai notifikasi dibaca. Coba lagi.'
        );
    };

    const markAllRead = () => {
        const key = 'all:read-all';
        if (pendingActions.size || (summary?.unread || 0) === 0) return;
        optimisticPost(
            route('notifications.read-all'),
            { source: activeSource },
            (props) => optimisticMarkAllRead(props, activeSource),
            key,
            'Gagal menandai semua notifikasi dibaca. Coba lagi.'
        );
    };

    const deleteNotification = async (item) => {
        const { id, source } = item;
        const key = `${source}:${id}:delete`;
        if (pendingActions.has('all:read-all') || [...pendingActions].some((k) => k.startsWith(`${source}:${id}:`))) return;
        const ok = await confirmAction(
            `Notifikasi "${item.title}" akan dihapus permanen dan tidak bisa dikembalikan.`,
            { title: 'Hapus notifikasi?', confirmText: 'Ya, hapus', danger: true, focusCancel: true }
        );
        if (!ok) return;
        optimisticPost(
            route('notifications.destroy'),
            { id, source },
            (props) => optimisticDelete(props, id, source),
            key,
            'Gagal menghapus notifikasi. Coba lagi.'
        );
    };

    const applySource = (source) => {
        router.get(route('notifications.index'), { ...filters, source }, {
            preserveScroll: true,
            preserveState: true,
        });
    };

    return (
        <>
            <Head title="Manajemen Notifikasi" />

            <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Manajemen Notifikasi</h1>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Kelola notifikasi pembelian, stok minimal, dan sistem.</p>
                        </div>
                        <button
                            type="button"
                            onClick={markAllRead}
                            disabled={pendingActions.size > 0 || (summary?.unread || 0) === 0}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCheck size={16} /> {pendingActions.has('all:read-all') ? 'Memproses...' : 'Tandai Semua Dibaca'}
                        </button>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3 text-sm">
                        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-medium tabular-nums text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            Total: {summary?.total || 0}
                        </div>
                        <div className="rounded-md border border-warning-200 bg-warning-100 px-3 py-2 font-medium tabular-nums text-warning-700 dark:border-warning-900/50 dark:bg-warning-950/40 dark:text-warning-300">
                            Belum dibaca: {summary?.unread || 0}
                        </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Kategori:</span>
                        <button
                            type="button"
                            aria-pressed={activeSource === 'all'}
                            onClick={() => applySource('all')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeSource === 'all'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Semua kategori
                        </button>
                        <button
                            type="button"
                            aria-pressed={activeSource === 'system'}
                            onClick={() => applySource('system')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeSource === 'system'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Sistem
                        </button>
                        <button
                            type="button"
                            aria-pressed={activeSource === 'low_stock'}
                            onClick={() => applySource('low_stock')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeSource === 'low_stock'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Stok minimal
                        </button>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Status:</span>
                        <button
                            type="button"
                            aria-pressed={activeStatus === 'all'}
                            onClick={() => applyFilter('all')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeStatus === 'all'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Semua
                        </button>
                        <button
                            type="button"
                            aria-pressed={activeStatus === 'unread'}
                            onClick={() => applyFilter('unread')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeStatus === 'unread'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Belum dibaca
                        </button>
                        <button
                            type="button"
                            aria-pressed={activeStatus === 'read'}
                            onClick={() => applyFilter('read')}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${activeStatus === 'read'
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            Sudah dibaca
                        </button>
                    </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    {list.length === 0 ? (
                        <EmptyState icon={IconInbox} title="Tidak ada notifikasi" description="Tidak ada notifikasi untuk kategori dan status yang dipilih. Coba filter lain." className="py-10" />
                    ) : (
                        <div className="divide-y divide-slate-200 dark:divide-slate-800">
                            {list.map((item) => (
                                (() => {
                                    const action = getNotificationAction(item);

                                    return (
                                <div key={item.id} className={`p-4 ${item.read_at ? "" : "bg-slate-50 dark:bg-slate-800/40"}`}>
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                                        <div className="min-w-0 flex-1">
                                            <div className="mb-1 flex items-center gap-2">
                                                <IconBell size={16} className={item.read_at ? 'text-slate-500 dark:text-slate-400' : 'text-primary-600 dark:text-primary-300'} />
                                                <h3 className="truncate font-semibold text-slate-900 dark:text-slate-50">{item.title}</h3>
                                                <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                                    {item.source === 'low_stock' ? 'stok minimal' : 'sistem'}
                                                </span>
                                                {!item.read_at && (
                                                    <span className="rounded-md border border-primary-200 bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700 dark:border-primary-900/50 dark:bg-primary-950/40 dark:text-primary-300">
                                                        Baru
                                                    </span>
                                                )}
                                            </div>

                                            <p className="text-sm text-slate-600 dark:text-slate-400">{item.message}</p>

                                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                                <span>{item.created_at_human || '-'}</span>
                                                {item.reference && <span>Referensi: {item.reference}</span>}
                                            </div>

                                            {item.source === 'low_stock' && (
                                                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Alert ini hilang sendiri begitu stok kembali di atas minimum, jadi tidak perlu dihapus.</p>
                                            )}

                                            {action && (
                                                <div className="mt-2">
                                                    <Link
                                                        href={action.href}
                                                        className={`inline-flex min-h-10 items-center rounded-lg px-3 py-1 text-xs font-semibold transition ${actionButtonClass[action.tone]}`}
                                                    >
                                                        {action.label}
                                                    </Link>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            {!item.read_at && (
                                                <button
                                                    type="button"
                                                    onClick={() => markRead(item.id, item.source)}
                                                    disabled={pendingActions.has('all:read-all') || [...pendingActions].some((k) => k.startsWith(`${item.source}:${item.id}:`))}
                                                    className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    {pendingActions.has(`${item.source}:${item.id}:read`) ? 'Memproses...' : 'Tandai dibaca'}
                                                </button>
                                            )}
                                            {/* Alert stok tidak bisa dihapus manual: selama stok
                                                di bawah minimum alert dibuat lagi, dan hilang
                                                sendiri begitu stok kembali di atas minimum. */}
                                            {item.source !== 'low_stock' && (
                                                <button
                                                    type="button"
                                                    onClick={() => deleteNotification(item)}
                                                    disabled={pendingActions.has('all:read-all') || [...pendingActions].some((k) => k.startsWith(`${item.source}:${item.id}:`))}
                                                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-danger-200 bg-white px-3 py-1.5 text-xs font-medium text-danger-700 shadow-xs transition hover:bg-danger-50 dark:border-danger-900/50 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/30 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    <IconTrash size={14} /> {pendingActions.has(`${item.source}:${item.id}:delete`) ? 'Menghapus...' : 'Hapus'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                    );
                                })()
                            ))}
                        </div>
                    )}
                </div>

                {notificationList?.links?.length > 3 && (
                    <Pagination links={notificationList.links} />
                )}
            </div>
        </>
    );
}
