import { Fragment, useEffect, useState } from 'react';
import Modal from '@/Components/Dashboard/Modal';
import { Link } from '@inertiajs/react';
import { Menu, Transition } from '@headlessui/react';
import { formatPrice } from '@/Utils/format';
import {
    IconArrowBackUp,
    IconBan,
    IconBrandWhatsapp,
    IconCash,
    IconCheck,
    IconClipboardList,
    IconDotsVertical,
    IconEye,
    IconPencil,
    IconPlayerPlay,
    IconPrinter,
} from '@tabler/icons-react';

// Kontrak status kerja Order Service. Transisi yang sah:
// pending -> in_progress/cancelled, in_progress -> ready_to_pickup/completed,
// ready_to_pickup -> completed/in_progress.
export const WORK_STATUS_META = {
    pending: {
        label: 'Menunggu',
        className:
            'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    },
    in_progress: {
        label: 'Dikerjakan',
        className:
            'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    },
    ready_to_pickup: {
        label: 'Siap Diambil',
        className:
            'border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300',
    },
    completed: {
        label: 'Selesai',
        className:
            'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
    cancelled: {
        label: 'Batal',
        className:
            'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    },
};

export const PAYMENT_STATUS_META = {
    paid: {
        label: 'Lunas',
        className:
            'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
    partial: {
        label: 'Sebagian',
        className:
            'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    },
    unpaid: {
        label: 'Belum Bayar',
        className:
            'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
    },
};

// Status PKB SDMS terpisah dari status kerja dan pembayaran.
// Field server: sdms_pkb_status, sdms_pkb_number, sdms_pkb_synced_at.
export const PKB_STATUS_META = {
    pending: {
        label: 'Belum PKB',
        className:
            'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
    },
    issued: {
        label: 'PKB Terbit',
        className:
            'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
    failed: {
        label: 'PKB Gagal',
        className:
            'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    },
    not_needed: {
        label: 'PKB Tidak Perlu',
        className:
            'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400',
    },
};

// Satu tindakan berikutnya per status kerja. ready_to_pickup ditangani
// pemanggil karena tombol utamanya mengabari pelanggan lewat WhatsApp.
export const NEXT_WORK_ACTION = {
    pending: { status: 'in_progress', label: 'Mulai Kerjakan', icon: IconPlayerPlay },
    in_progress: { status: 'ready_to_pickup', label: 'Tandai Siap Diambil', icon: IconCheck },
    ready_to_pickup: { status: 'completed', label: 'Selesaikan', icon: IconCheck },
};

function Badge({ meta }) {
    return (
        <span
            className={`motion-status inline-flex items-center whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold ${meta.className}`}
        >
            {meta.label}
        </span>
    );
}

export function WorkStatusBadge({ status }) {
    return <Badge meta={WORK_STATUS_META[status] || WORK_STATUS_META.pending} />;
}

export function PaymentStatusBadge({ status }) {
    return <Badge meta={PAYMENT_STATUS_META[status] || PAYMENT_STATUS_META.unpaid} />;
}

export function PkbStatusBadge({ order }) {
    const status = order?.sdms_pkb_status || 'pending';
    const meta = PKB_STATUS_META[status] || PKB_STATUS_META.pending;
    const label =
        status === 'issued' && order?.sdms_pkb_number
            ? `${meta.label} · ${order.sdms_pkb_number}`
            : meta.label;

    return (
        <span
            className={`motion-status inline-flex max-w-full items-center truncate whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold ${meta.className}`}
            title={label}
        >
            {label}
        </span>
    );
}

// Frasa lama order di status sekarang dari waktu akuratnya. Data lama
// tanpa waktu akurat tidak diklaim akurat: patokannya disebut apa adanya.
export function waitingLabel(order) {
    if (order.status === 'ready_to_pickup' && !order.ready_to_pickup_at) {
        return 'Siap diambil, waktu belum tercatat';
    }

    const since =
        order.status === 'pending'
            ? order.created_at
            : order.status === 'in_progress'
              ? order.actual_start_at || order.created_at
              : order.status === 'ready_to_pickup'
                ? order.ready_to_pickup_at
                : null;
    if (!since) return null;

    const minutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60000));
    if (!Number.isFinite(minutes)) return null;
    const duration =
        minutes < 60
            ? `${minutes} mnt`
            : Math.floor(minutes / 60) < 24
              ? `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`
              : `${Math.floor(minutes / 1440)} hari ${Math.floor((minutes % 1440) / 60)} j`;

    if (order.status === 'pending') return `Menunggu ${duration}`;
    if (order.status === 'ready_to_pickup') return `Siap diambil ${duration} lalu`;
    return order.actual_start_at
        ? `Dikerjakan ${duration}`
        : `Berjalan ${duration} sejak order dibuat`;
}

// Anchor panel pembayaran di halaman detail order. Tautan "Catat Bayar"
// mengarah ke sana; panelnya sendiri tidak berubah.
export const PAYMENT_PANEL_ID = 'panel-pembayaran';

// Order selesai yang sisanya masih ada: tindakan berikutnya mencatat
// pembayaran, bukan sekadar melihat detail. Sisa dibaca dari
// remaining_amount yang sudah dikirim props daftar dan papan.
export function needsRecordPayment(order) {
    return order?.status === 'completed' && Number(order.remaining_amount || 0) > 0;
}

const primaryButtonClass =
    'inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-xs transition-[background-color,transform] duration-150 hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';
const outlineButtonClass =
    'inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-[background-color,transform] duration-150 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

// Tautan tindakan berikutnya order selesai belum lunas menuju panel
// pembayaran di detail. Hanya dirender pemanggil berizin update, sama
// dengan izin mencatat pembayaran di server.
export function RecordPaymentLink({ order }) {
    return (
        <Link
            href={`${route('service-orders.show', order.id)}#${PAYMENT_PANEL_ID}`}
            aria-label={`Catat bayar order ${order.order_number}, sisa ${formatPrice(order.remaining_amount)}`}
            className={primaryButtonClass}
        >
            <IconCash size={16} aria-hidden="true" />
            Catat Bayar
        </Link>
    );
}

// Tombol tindakan berikutnya untuk satu order. Pemanggil menyediakan
// onStatusChange(order, statusBaru) dan onNotify(order) untuk WhatsApp.
export function NextActionButtons({ order, canUpdate, busy, busyKind, onStatusChange, onNotify }) {
    if (!canUpdate || order.status === 'cancelled') {
        return null;
    }

    if (order.status === 'completed') {
        return needsRecordPayment(order) ? <RecordPaymentLink order={order} /> : null;
    }

    if (order.status === 'ready_to_pickup') {
        const hasPhone = Boolean(order.customer?.phone);
        return (
            <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                <button
                    type="button"
                    onClick={() => onNotify(order)}
                    disabled={busy || !hasPhone}
                    title={hasPhone ? undefined : 'Pelanggan belum memiliki nomor WhatsApp'}
                    aria-label={`Kabari pelanggan order ${order.order_number} lewat WhatsApp`}
                    className={primaryButtonClass}
                >
                    <IconBrandWhatsapp size={16} aria-hidden="true" />
                    {busyKind === 'whatsapp' ? 'Mengirim...' : 'Kabari Pelanggan'}
                </button>
                <button
                    type="button"
                    onClick={() => onStatusChange(order, 'completed')}
                    disabled={busy}
                    aria-label={`Selesaikan order ${order.order_number}`}
                    className={outlineButtonClass}
                >
                    <IconCheck size={16} aria-hidden="true" />
                    {busyKind === 'status' ? 'Memproses...' : 'Selesaikan'}
                </button>
            </span>
        );
    }

    const next = NEXT_WORK_ACTION[order.status];
    if (!next) return null;
    const Icon = next.icon;

    return (
        <button
            type="button"
            onClick={() => onStatusChange(order, next.status)}
            disabled={busy}
            aria-label={`${next.label} order ${order.order_number}`}
            className={primaryButtonClass}
        >
            <Icon size={16} aria-hidden="true" />
            {busy ? 'Memproses...' : next.label}
        </button>
    );
}

const menuItemClass =
    'flex min-h-10 w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 focus:bg-slate-100 focus:outline-hidden dark:text-slate-200 dark:hover:bg-slate-800 dark:focus:bg-slate-800';

// Menu aksi sekunder satu order: detail, edit, cetak, transisi cadangan,
// dan batal (hanya dari Menunggu, sesuai transisi yang sah).
export function SecondaryActionsMenu({
    order,
    canUpdate,
    busy,
    showDetail = true,
    onStatusChange,
    onCancel,
}) {
    return (
        <Menu as="div" className="relative inline-block text-left">
            <Menu.Button
                disabled={busy}
                aria-label={`Aksi lain untuk order ${order.order_number}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
                <IconDotsVertical size={18} aria-hidden="true" />
            </Menu.Button>
            <Transition
                as={Fragment}
                enter="motion-menu-enter"
                enterFrom="transform scale-[0.97] opacity-0"
                enterTo="transform scale-100 opacity-100"
                leave="motion-menu-leave"
                leaveFrom="transform scale-100 opacity-100"
                leaveTo="transform scale-[0.99] opacity-0"
            >
                <Menu.Items
                    anchor="bottom end"
                    className="z-30 w-56 origin-top-right rounded-xl border border-slate-200 bg-white py-1 shadow-lg focus:outline-hidden dark:border-slate-700 dark:bg-slate-900"
                >
                    {showDetail && (
                        <Menu.Item>
                            <Link href={route('service-orders.show', order.id)} className={menuItemClass}>
                                <IconEye size={16} aria-hidden="true" /> Detail
                            </Link>
                        </Menu.Item>
                    )}
                    {canUpdate && (
                        <Menu.Item>
                            <Link href={route('service-orders.edit', order.id)} className={menuItemClass}>
                                <IconPencil size={16} aria-hidden="true" /> Edit
                            </Link>
                        </Menu.Item>
                    )}
                    <Menu.Item>
                        <Link
                            href={route('service-orders.print', { id: order.id, mode: 'invoice' })}
                            className={menuItemClass}
                        >
                            <IconPrinter size={16} aria-hidden="true" /> Cetak Invoice
                        </Link>
                    </Menu.Item>
                    <Menu.Item>
                        <Link
                            href={route('service-orders.print', { id: order.id, mode: 'work_order' })}
                            className={menuItemClass}
                        >
                            <IconClipboardList size={16} aria-hidden="true" /> Cetak Work Order
                        </Link>
                    </Menu.Item>
                    {canUpdate && order.status === 'in_progress' && (
                        <Menu.Item>
                            <button
                                type="button"
                                onClick={() => onStatusChange(order, 'completed')}
                                disabled={busy}
                                className={menuItemClass}
                            >
                                <IconCheck size={16} aria-hidden="true" /> Selesaikan Langsung
                            </button>
                        </Menu.Item>
                    )}
                    {canUpdate && order.status === 'ready_to_pickup' && (
                        <Menu.Item>
                            <button
                                type="button"
                                onClick={() => onStatusChange(order, 'in_progress')}
                                disabled={busy}
                                className={menuItemClass}
                            >
                                <IconArrowBackUp size={16} aria-hidden="true" /> Kembalikan ke Dikerjakan
                            </button>
                        </Menu.Item>
                    )}
                    {canUpdate && order.status === 'pending' && (
                        <Menu.Item>
                            <button
                                type="button"
                                onClick={() => onCancel(order)}
                                disabled={busy}
                                className={`${menuItemClass} text-danger-700 hover:bg-danger-50 focus:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/40 dark:focus:bg-danger-950/40`}
                            >
                                <IconBan size={16} aria-hidden="true" /> Batalkan Order
                            </button>
                        </Menu.Item>
                    )}
                </Menu.Items>
            </Transition>
        </Menu>
    );
}

// Mekanik ditentukan saat mulai dikerjakan. Bila order belum punya
// mekanik, pemanggil membuka modal ini dulu, lalu mengirim mechanic_id
// bersama transisi in_progress dalam satu permintaan.
export function MechanicPickerModal({ order, mechanics = [], busy = false, onClose, onConfirm }) {
    const [mechanicId, setMechanicId] = useState('');

    useEffect(() => {
        if (order) setMechanicId('');
    }, [order]);

    return (
        <Modal show={Boolean(order)} onClose={onClose} title="Pilih Mekanik" maxWidth="sm">
            <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                    Order {order?.order_number} belum punya mekanik. Pilih mekanik yang mengerjakan, lalu order langsung berstatus Dikerjakan.
                </p>
                <div>
                    <label htmlFor="mechanic-picker" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                        Mekanik
                    </label>
                    <select
                        id="mechanic-picker"
                        value={mechanicId}
                        onChange={(e) => setMechanicId(e.target.value)}
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                    >
                        <option value="">Pilih mekanik...</option>
                        {mechanics.map((mechanic) => (
                            <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>
                        ))}
                    </select>
                    {mechanics.length === 0 && (
                        <p className="mt-1.5 text-xs text-warning-700 dark:text-warning-300">
                            Belum ada data mekanik. Tambahkan dulu dari menu Mekanik.
                        </p>
                    )}
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className={outlineButtonClass + ' flex-1'}
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={busy || !mechanicId}
                        onClick={() => onConfirm(order, Number(mechanicId))}
                        className={primaryButtonClass + ' flex-1 disabled:cursor-not-allowed disabled:opacity-60'}
                    >
                        <IconPlayerPlay size={16} aria-hidden="true" />
                        {busy ? 'Memproses...' : 'Mulai Kerjakan'}
                    </button>
                </div>
            </div>
        </Modal>
    );
}
