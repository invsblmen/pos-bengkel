import React, { useState } from 'react';
import { Link, router, useHttp, usePage } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconSend } from '@tabler/icons-react';
import { PkbStatusBadge } from '@/Components/Dashboard/ServiceOrderStatus';
import { confirmAction } from '@/Utils/confirm';
import { toDisplayDateTime } from '@/Utils/datetime';

// Panel status SDMS di detail order, kontrak Mek 28 Desember 2026.
// Field yang sudah ada: sdms_pkb_status, sdms_pkb_number,
// sdms_pkb_synced_at, aksi manual ubah status dari pemanggil.
// sdms_pkb_last_error dan route kirim service-orders.sdms-pkb-send
// masih usulan backend Mek: panel menampilkan alasan gagal hanya
// bila field itu dikirim server, dan tombol Kirim/Coba Lagi hanya
// hidup bila route-nya benar-benar terdaftar.
const NEXT_STEP = {
    pending: 'PKB belum dikirim ke SDMS. Kirim dari halaman Batch PKB SDMS atau catat manual bila sudah dibuat di SDMS.',
    issued: 'PKB sudah terbit di SDMS, tidak perlu dikirim lagi.',
    failed: 'Pengiriman PKB terakhir gagal. Periksa alasannya, perbaiki data, lalu coba lagi.',
    not_needed: 'Order ini ditandai tidak perlu PKB SDMS.',
};

export default function SdmsStatusPanel({ order, sdmsSync = null, canUpdate, onEditStatus, editRouteAvailable }) {
    const { auth } = usePage().props;
    const canManagePkb = Boolean(auth?.super || auth?.permissions?.['sdms-pkb-manage']);
    const canRetry = Boolean(sdmsSync?.can_retry && route().has('service-orders.sdms-sync.retry'));
    const [sending, setSending] = useState(false);
    const retryHttp = useHttp({});
    const status = order?.sdms_pkb_status || 'pending';
    const sendRouteAvailable = route().has('service-orders.sdms-sync.retry');
    const cancelled = order?.status === 'cancelled';
    const canSend = !cancelled && canRetry;

    const handleSend = async () => {
        if (!canSend || sending) return;
        const ok = await confirmAction(
            `Antrekan PKB order ${order.order_number} untuk sinkron SDMS sekarang?`,
            { title: status === 'failed' ? 'Coba Lagi Kirim PKB' : 'Kirim PKB ke SDMS', confirmText: 'Ya, Kirim PKB', focusCancel: true },
        );
        if (!ok) return;

        setSending(true);
        try {
            await retryHttp.post(route('service-orders.sdms-sync.retry', order.id));
            toast.success('Order masuk antrean sinkron SDMS.');
            router.reload({ only: ['sdms_sync', 'order'] });
        } catch (error) {
            toast.error(error?.message || 'Gagal mengantrekan sinkron SDMS.');
        } finally {
            setSending(false);
        }
    };

    return (
        <section aria-labelledby="order-pkb-title" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 id="order-pkb-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">PKB SDMS</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2"><PkbStatusBadge order={order} />{sdmsSync?.label && <span className="text-sm text-slate-600 dark:text-slate-300">Sinkron: {sdmsSync.label}{sdmsSync.attempts > 0 ? ` (percobaan ${sdmsSync.attempts})` : ''}</span>}</div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{cancelled ? 'Order ini batal, PKB tidak dikirim ke SDMS dan tidak masuk Batch PKB.' : NEXT_STEP[status] || NEXT_STEP.pending}</p>
            <dl className="mt-3 space-y-2 text-sm">
                <div>
                    <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Nomor PKB</dt>
                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{order.sdms_pkb_number || '-'}</dd>
                </div>
                <div>
                    <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Terakhir Disinkronkan</dt>
                    <dd className="tabular-nums text-slate-700 dark:text-slate-200">{order.sdms_pkb_synced_at ? toDisplayDateTime(order.sdms_pkb_synced_at) : '-'}</dd>
                </div>
                {(sdmsSync?.last_error || order.sdms_pkb_last_error) && (
                    <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Alasan Gagal Terakhir</dt>
                        <dd className="font-medium text-danger-700 dark:text-danger-300">{sdmsSync?.last_error || order.sdms_pkb_last_error}</dd>
                    </div>
                )}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
                {canSend && (
                    <button
                        type="button"
                        onClick={handleSend}
                        disabled={sending}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconSend size={16} aria-hidden="true" />
                        {sending ? 'Mengirim...' : status === 'failed' ? 'Coba Lagi Kirim PKB' : 'Kirim PKB ke SDMS'}
                    </button>
                )}
                {canUpdate && (
                    <button
                        type="button"
                        onClick={onEditStatus}
                        disabled={!editRouteAvailable}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Ubah Status PKB
                    </button>
                )}
                {!cancelled && canManagePkb && route().has('sdms.pkb-batch') && (
                    <Link
                        href={route('sdms.pkb-batch')}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Batch PKB SDMS
                    </Link>
                )}
            </div>
            {!cancelled && sdmsSync && sdmsSync.sender_enabled === false && (status === 'pending' || status === 'failed') && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Pengirim SDMS belum diaktifkan, tombol kirim nonaktif sampai pengirim diaktifkan.</p>
            )}
            {canUpdate && !editRouteAvailable && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Aksi status PKB belum tersedia dari server.</p>
            )}
            {!cancelled && canManagePkb && !sendRouteAvailable && (status === 'pending' || status === 'failed') && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Antrean sinkron SDMS belum tersedia untuk akun ini.</p>
            )}
        </section>
    );
}
