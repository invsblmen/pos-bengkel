import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { tableBodyClass, tableHeadClass, tableHeadRowClass } from '@/Components/Dashboard/Table';
import {
    IconPlus,
    IconSearch,
    IconTool,
    IconFilter,
    IconX,
    IconLayoutKanban,
    IconList,
    IconUser,
    IconGripVertical,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import { toDisplayDateTime } from '@/Utils/datetime';
import OdometerCheckInModal from '@/Components/ServiceOrder/OdometerCheckInModal';
import {
    MechanicPickerModal,
    needsRecordPayment,
    NextActionButtons,
    PaymentStatusBadge,
    PkbStatusBadge,
    SecondaryActionsMenu,
    WORK_STATUS_META,
    WorkStatusBadge,
    waitingLabel,
} from '@/Components/Dashboard/ServiceOrderStatus';
import { confirmAction, confirmWithReason } from '@/Utils/confirm';
import { formatPrice } from '@/Utils/format';
import { formatPlate } from '@/Utils/plate';

const statusChips = ['all', 'pending', 'in_progress', 'ready_to_pickup', 'completed', 'cancelled'];

// Penanda warna kolom mengikuti token status yang sama dengan badge kerja.
const KANBAN_COLUMNS = [
    {
        status: 'pending',
        title: 'Menunggu',
        empty: 'Tidak ada order menunggu.',
        bar: 'bg-warning-400 dark:bg-warning-500',
        dot: 'bg-warning-500',
        pill: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    },
    {
        status: 'in_progress',
        title: 'Dikerjakan',
        empty: 'Tidak ada order yang sedang dikerjakan.',
        bar: 'bg-primary-400 dark:bg-primary-500',
        dot: 'bg-primary-500',
        pill: 'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    },
    {
        status: 'ready_to_pickup',
        title: 'Siap Diambil',
        empty: 'Tidak ada motor siap diambil.',
        bar: 'bg-accent-400 dark:bg-accent-500',
        dot: 'bg-accent-500',
        pill: 'border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300',
    },
    {
        status: 'completed',
        title: 'Selesai Hari Ini',
        empty: 'Belum ada order selesai hari ini.',
        bar: 'bg-success-400 dark:bg-success-500',
        dot: 'bg-success-500',
        pill: 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
];

// Transisi seret yang sah, sama dengan validasi server.
const DRAG_TRANSITIONS = {
    pending: ['in_progress'],
    in_progress: ['ready_to_pickup', 'completed'],
    ready_to_pickup: ['in_progress', 'completed'],
    completed: [],
    cancelled: [],
};

function OrderEmptyState({ hasFilters, canCreate, onReset }) {
    return (
        <EmptyState
            icon={IconTool}
            title={hasFilters ? 'Tidak ada order yang cocok' : 'Belum ada order service'}
            description={hasFilters
                ? 'Tidak ada order service yang sesuai dengan pencarian atau filter ini. Coba longgarkan filter.'
                : 'Order service yang masuk akan tampil di antrean ini.'}
            className="py-10"
            action={hasFilters ? (
                <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors duration-150 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconX size={18} aria-hidden="true" />
                    Reset Filter
                </button>
            ) : canCreate ? (
                <Link
                    href={route('service-orders.create')}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors duration-150 hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                >
                    <IconPlus size={18} aria-hidden="true" />
                    Buat Order Service Pertama
                </Link>
            ) : null}
        />
    );
}

export default function Index({ orders, board = null, stats = {}, mechanics = [], filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('service-orders-create');
    const canUpdate = can('service-orders-update');

    const [search, setSearch] = useState(filters.search || '');
    const [status, setStatus] = useState(filters.status || 'all');
    const [dateFrom, setDateFrom] = useState(filters.date_from || '');
    const [dateTo, setDateTo] = useState(filters.date_to || '');
    const [mechanicId, setMechanicId] = useState(filters.mechanic_id || 'all');
    const [paymentStatus, setPaymentStatus] = useState(filters.payment_status || 'all');
    const [showFilters, setShowFilters] = useState(false);
    const [viewMode, setViewMode] = useState(() => {
        // URL menang atas localStorage: server sudah memutuskan data
        // yang dikirim (orders vs board) dari parameter view, jadi
        // mode awal harus sama agar tidak tampil kosong.
        const urlView = new URLSearchParams(window.location.search).get('view');
        if (urlView === 'kanban' || urlView === 'table') return urlView;
        try {
            return window.localStorage.getItem('pos-bengkel:service-orders-view') === 'kanban' ? 'kanban' : 'table';
        } catch {
            return 'table';
        }
    });
    // Papan kanban dimuat malas: server hanya menghitungnya saat
    // diminta, mode tabel tidak membayar query papan.
    const loadBoard = (completedLimitValue) => {
        let savedLimit = completedLimitValue;
        if (!savedLimit) {
            try {
                savedLimit = window.localStorage.getItem('pos-bengkel:kanban-completed-limit') || '10';
            } catch {
                savedLimit = '10';
            }
        }
        router.reload({
            only: ['board'],
            data: { ...filterParams(undefined, 'kanban'), completed_limit: savedLimit },
            preserveScroll: true,
        });
    };
    const loadOrders = () => {
        router.reload({
            only: ['orders'],
            data: filterParams(undefined, 'table'),
            preserveScroll: true,
        });
    };
    useEffect(() => {
        if (viewMode === 'kanban' && !board) loadBoard();
        if (viewMode === 'table' && !orders) loadOrders();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const changeViewMode = (mode) => {
        setViewMode(mode);
        // Selalu sinkronkan URL ke mode tujuan sambil memuat datanya;
        // tanpa ini URL lama (view=kanban) membuat reload/toggle
        // berikutnya menampilkan mode yang salah.
        if (mode === 'kanban') loadBoard();
        if (mode === 'table') loadOrders();
        try {
            window.localStorage.setItem('pos-bengkel:service-orders-view', mode);
        } catch {
            // Penyimpanan lokal tidak tersedia; pilihan tetap berlaku sesi ini.
        }
    };
    // Jumlah kartu Selesai Hari Ini yang ditampilkan di kanban, bisa
    // diatur pengguna dan tersimpan lokal. Kepala kolom tetap
    // menghitung seluruh order selesai hari ini.
    const [completedLimit, setCompletedLimit] = useState(() => {
        try {
            const saved = window.localStorage.getItem('pos-bengkel:kanban-completed-limit');
            return ['5', '10', '20', 'all'].includes(saved) ? saved : '10';
        } catch {
            return '10';
        }
    });
    const changeCompletedLimit = (value) => {
        setCompletedLimit(value);
        if (viewMode === 'kanban') loadBoard(value);
        try {
            window.localStorage.setItem('pos-bengkel:kanban-completed-limit', value);
        } catch {
            // Penyimpanan lokal tidak tersedia; pilihan tetap berlaku sesi ini.
        }
    };
    const [dragOrder, setDragOrder] = useState(null);
    const [dragOverStatus, setDragOverStatus] = useState(null);
    // Seret sentuh/pena lewat pegangan kartu. dragOrder/dragOverStatus
    // dipakai bersama seret mouse agar sorotan kolomnya satu logika.
    const [touchGhost, setTouchGhost] = useState(null);
    const boardRef = useRef(null);
    const touchDragRef = useRef(null);
    const autoScrollRef = useRef(null);
    const [liveServiceOrders, setLiveServiceOrders] = useState(orders?.data || []);
    const [odometerOrder, setOdometerOrder] = useState(null);
    const [mechanicOrder, setMechanicOrder] = useState(null);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });
    const isBusy = (orderId) => [...pendingActions].some((k) => k.startsWith(`${orderId}:`));
    const busyKind = (orderId) =>
        pendingActions.has(`${orderId}:whatsapp`)
            ? 'whatsapp'
            : [...pendingActions].some((k) => k.startsWith(`${orderId}:status-`))
              ? 'status'
              : null;

    useEffect(() => {
        setLiveServiceOrders(orders?.data || []);
    }, [orders?.data]);

    const normalizeMoney = (value) => Math.max(0, Number(value || 0));

    const filterParams = (statusOverride, modeOverride) => {
        const mode = modeOverride ?? viewMode;
        return {
            search: search || undefined,
            status: (statusOverride ?? status) !== 'all' ? (statusOverride ?? status) : undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            mechanic_id: mechanicId !== 'all' ? mechanicId : undefined,
            payment_status: paymentStatus !== 'all' ? paymentStatus : undefined,
            view: mode,
            completed_limit: mode === 'kanban' ? completedLimit : undefined,
        };
    };

    // Pencarian otomatis memakai filter terapan lain dari server;
    // panel filter lanjutan tetap diterapkan eksplisit.
    useDebouncedSearch(search, filters.search || '', (value) => {
        router.get(route('service-orders.index'), {
            search: value || undefined,
            status: filters.status && filters.status !== 'all' ? filters.status : undefined,
            date_from: filters.date_from || undefined,
            date_to: filters.date_to || undefined,
            mechanic_id: filters.mechanic_id && filters.mechanic_id !== 'all' ? filters.mechanic_id : undefined,
            payment_status: filters.payment_status && filters.payment_status !== 'all' ? filters.payment_status : undefined,
            view: viewMode,
            completed_limit: viewMode === 'kanban' ? completedLimit : undefined,
        }, { preserveState: true, preserveScroll: true, replace: true });
    });

    const handleFilter = (e) => {
        e?.preventDefault();
        router.get(route('service-orders.index'), filterParams(), {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const handleReset = () => {
        setSearch('');
        setStatus('all');
        setDateFrom('');
        setDateTo('');
        setMechanicId('all');
        setPaymentStatus('all');
        router.get(route('service-orders.index'), {
            view: viewMode,
            completed_limit: viewMode === 'kanban' ? completedLimit : undefined,
        }, { preserveState: true, preserveScroll: true });
    };

    const handleQuickStatusFilter = (newStatus) => {
        setStatus(newStatus);
        router.get(route('service-orders.index'), filterParams(newStatus), {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const submitStatusChange = (orderId, newStatus, data = {}) => {
        const key = `${orderId}:status-${newStatus}`;
        if (isBusy(orderId)) return;
        addPending(key);
        router.post(
            route('service-orders.update-status', orderId),
            { status: newStatus, ...data },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Status order service berhasil diperbarui.'),
                onError: (errors) => {
                    const firstError = Object.values(errors || {})
                        .flat()
                        .find((error) => typeof error === 'string' && error.trim());

                    toast.error(firstError || 'Gagal memperbarui status order service.');
                },
                onFinish: () => clearPending(key),
            }
        );
    };

    const handleStatusChange = async (order, newStatus) => {
        // Mekanik ditentukan saat mulai dikerjakan.
        if (newStatus === 'in_progress' && order.status === 'pending' && !order.mechanic_id) {
            setMechanicOrder(order);
            return;
        }
        if (newStatus === 'completed' && (order.odometer_km === null || order.odometer_km === undefined)) {
            setOdometerOrder(order);
            return;
        }
        if (newStatus === 'completed') {
            const ok = await confirmAction(
                `Selesaikan order service ${order.order_number}? Garansi akan dicatat dari penyelesaian ini.`,
                { title: 'Selesaikan Order Service', confirmText: 'Ya, Selesaikan' }
            );
            if (!ok) return;
        }

        submitStatusChange(order.id, newStatus, {
            odometer_km: newStatus === 'completed' ? order.odometer_km : undefined,
        });
    };

    const handleCancel = async (order) => {
        const auditReason = await confirmWithReason(
            `Batalkan order service ${order.order_number} (${order.customer?.name || 'tanpa pelanggan'})? Order yang batal tidak bisa dikerjakan lagi.`,
            { title: 'Batalkan Order Service', confirmText: 'Ya, Batalkan', danger: true }
        );
        if (!auditReason) return;
        submitStatusChange(order.id, 'cancelled', { audit_reason: auditReason });
    };

    const handleNotify = async (order) => {
        if (!order.customer?.phone) {
            toast.error('Pelanggan belum memiliki nomor WhatsApp.');
            return;
        }
        const ok = await confirmAction(
            `Kirim pesan WhatsApp ke ${order.customer.name || 'pelanggan'} untuk order ${order.order_number}?`,
            { title: 'Kabari Pelanggan', confirmText: 'Ya, Kirim' }
        );
        if (!ok) return;
        const key = `${order.id}:whatsapp`;
        if (isBusy(order.id)) return;
        addPending(key);
        router.post(
            route('service-orders.whatsapp.send', order.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Pesan WhatsApp untuk pelanggan berhasil diantrekan.'),
                onError: (errors) => {
                    const firstError = Object.values(errors || {})
                        .flat()
                        .find((error) => typeof error === 'string' && error.trim());
                    toast.error(firstError || 'Gagal mengirim pesan WhatsApp.');
                },
                onFinish: () => clearPending(key),
            }
        );
    };

    const handleOdometerSubmit = ({ odometer_km, notes }) => {
        if (!odometerOrder) {
            return;
        }

        submitStatusChange(odometerOrder.id, 'completed', { odometer_km, notes });
        setOdometerOrder(null);
    };

    // --- Seret sentuh/pena pada pegangan kartu kanban ---
    const stopAutoScroll = () => {
        if (autoScrollRef.current) cancelAnimationFrame(autoScrollRef.current);
        autoScrollRef.current = null;
    };

    const columnStatusAtPoint = (x, y) =>
        document.elementFromPoint(x, y)?.closest?.('[data-kanban-column]')?.dataset.kanbanColumn || null;

    const autoScrollStep = () => {
        const drag = touchDragRef.current;
        if (!drag?.active) {
            autoScrollRef.current = null;
            return;
        }
        const edge = 48;
        const speed = (distance) => Math.max(2, Math.round(14 * (1 - Math.max(0, distance) / edge)));
        const board = boardRef.current;
        if (board && board.scrollWidth > board.clientWidth) {
            const rect = board.getBoundingClientRect();
            if (drag.x < rect.left + edge) board.scrollLeft -= speed(drag.x - rect.left);
            else if (drag.x > rect.right - edge) board.scrollLeft += speed(rect.right - drag.x);
        }
        const columnEl = document
            .elementFromPoint(drag.x, drag.y)
            ?.closest?.('[data-kanban-column]')
            ?.querySelector('[data-kanban-scroll]');
        if (columnEl && columnEl.scrollHeight > columnEl.clientHeight) {
            const rect = columnEl.getBoundingClientRect();
            if (drag.y < rect.top + edge) columnEl.scrollTop -= speed(drag.y - rect.top);
            else if (drag.y > rect.bottom - edge) columnEl.scrollTop += speed(rect.bottom - drag.y);
        }
        setDragOverStatus(columnStatusAtPoint(drag.x, drag.y));
        autoScrollRef.current = requestAnimationFrame(autoScrollStep);
    };

    const endTouchDrag = (commit) => {
        const drag = touchDragRef.current;
        touchDragRef.current = null;
        stopAutoScroll();
        setTouchGhost(null);
        setDragOrder(null);
        setDragOverStatus(null);
        if (!commit || !drag?.active) return;
        const targetStatus = columnStatusAtPoint(drag.x, drag.y);
        if (!targetStatus || targetStatus === drag.order.status) return;
        if (!(DRAG_TRANSITIONS[drag.order.status] || []).includes(targetStatus)) {
            const column = KANBAN_COLUMNS.find((c) => c.status === targetStatus);
            toast.error(
                `Order ${WORK_STATUS_META[drag.order.status]?.label || drag.order.status} tidak bisa langsung pindah ke ${column?.title || targetStatus}.`
            );
            return;
        }
        handleStatusChange(drag.order, targetStatus);
    };

    const onGripPointerDown = (e, order) => {
        if (e.pointerType === 'mouse') return; // Mouse tetap seret HTML5 dari badan kartu.
        if (touchDragRef.current || isBusy(order.id)) return;
        const card = e.currentTarget.closest('article');
        const rect = card?.getBoundingClientRect();
        if (!rect) return;
        e.preventDefault();
        try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
            // Pointer sintetis/tidak dikenal; seret tetap jalan lewat handler pegangan.
        }
        touchDragRef.current = {
            order,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            x: e.clientX,
            y: e.clientY,
            offsetX: e.clientX - rect.left,
            offsetY: e.clientY - rect.top,
            width: rect.width,
            active: false,
        };
    };

    const onGripPointerMove = (e) => {
        const drag = touchDragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (!drag.active) {
            if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
            drag.active = true;
            setDragOrder(drag.order);
            stopAutoScroll();
            autoScrollRef.current = requestAnimationFrame(autoScrollStep);
        }
        e.preventDefault();
        setTouchGhost({
            order: drag.order,
            left: e.clientX - drag.offsetX,
            top: e.clientY - drag.offsetY,
            width: drag.width,
        });
        setDragOverStatus(columnStatusAtPoint(e.clientX, e.clientY));
    };

    useEffect(() => stopAutoScroll, []);

    const formatDate = (dateString) => (dateString ? toDisplayDateTime(dateString) : '-');

    const getMaintenanceAlertStatus = (order) => {
        if (!order.next_service_km && !order.next_service_date) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (order.next_service_date) {
            const nextServiceDate = new Date(order.next_service_date);
            const daysUntilService = Math.ceil((nextServiceDate - today) / (1000 * 60 * 60 * 24));

            if (daysUntilService < 0) {
                return {
                    label: `Terlambat ${Math.abs(daysUntilService)} hari`,
                    color: 'border border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
                };
            }

            if (daysUntilService <= 7) {
                return {
                    label: `${daysUntilService} hari lagi`,
                    color: 'border border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
                };
            }
        }

        return null;
    };

    const activeFiltersCount = [
        search,
        status !== 'all',
        dateFrom,
        dateTo,
        mechanicId !== 'all',
        paymentStatus !== 'all',
    ].filter(Boolean).length;

    const orderTotal = (order) => {
        const subtotalCost = order.details_subtotal !== undefined && order.details_subtotal !== null
            ? normalizeMoney(order.details_subtotal)
            : (order.details || []).reduce(
                (sum, detail) => sum + normalizeMoney(detail.final_amount ?? detail.amount ?? 0),
                0
            );
        const storedGrandTotal = Number(order.grand_total ?? 0);
        return { subtotalCost, totalCost: storedGrandTotal > 0 ? storedGrandTotal : subtotalCost };
    };

    const vehicleLabel = (order) =>
        [order.vehicle?.brand, order.vehicle?.model].filter(Boolean).join(' ') || 'Tanpa kendaraan';

    const inputClass =
        'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
    const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200';

    return (
        <>
            <Head title="Order Service" />

            <div className="space-y-6">
                <PageHeader
                    title="Order Service"
                    description="Antrean pengerjaan bengkel: kerjakan, tandai siap diambil, lalu kabari pelanggan."
                >
                    <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                        <button
                            type="button"
                            onClick={() => changeViewMode('table')}
                            aria-label="Tampilan tabel"
                            title="Tampilan tabel"
                            aria-pressed={viewMode === 'table'}
                            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${viewMode === 'table' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                        >
                            <IconList size={18} aria-hidden="true" /> Tabel
                        </button>
                        <button
                            type="button"
                            onClick={() => changeViewMode('kanban')}
                            aria-label="Tampilan kanban"
                            title="Tampilan kanban"
                            aria-pressed={viewMode === 'kanban'}
                            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${viewMode === 'kanban' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                        >
                            <IconLayoutKanban size={18} aria-hidden="true" /> Kanban
                        </button>
                    </div>
                    {canCreate && (
                        <Link
                            href={route('service-orders.create')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconPlus size={18} aria-hidden="true" />
                            Order Service Baru
                        </Link>
                    )}
                </PageHeader>

                <StatStrip
                    items={[
                        { title: 'Menunggu', value: stats.pending, subtitle: 'Belum dikerjakan', tone: 'warning' },
                        { title: 'Dikerjakan', value: stats.in_progress, subtitle: 'Sedang dalam proses', tone: 'primary' },
                        { title: 'Siap Diambil', value: stats.ready_to_pickup, subtitle: 'Menunggu pelanggan', tone: 'accent' },
                        {
                            title: stats.completed_today === undefined || stats.completed_today === null ? 'Selesai' : 'Selesai Hari Ini',
                            value: stats.completed_today ?? stats.completed,
                            subtitle: stats.completed_today === undefined || stats.completed_today === null ? 'Total order selesai' : 'Selesai hari ini',
                            tone: 'success',
                        },
                    ]}
                />

                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter status kerja">
                        {statusChips.map((key) => {
                            const label = key === 'all' ? 'Semua' : WORK_STATUS_META[key].label;
                            const active = status === key;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => handleQuickStatusFilter(key)}
                                    aria-pressed={active}
                                    className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                                        active
                                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                            : key === 'all'
                                              ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                              : WORK_STATUS_META[key].className
                                    }`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-col gap-3 lg:flex-row">
                        <SearchInput id="service-order-search" className="flex-1" value={search} onChange={setSearch} onEnter={() => handleFilter()} placeholder="Cari nomor order, pelanggan, plat, atau kendaraan" ariaLabel="Cari order service" />

                        <button
                            type="button"
                            onClick={() => setShowFilters((prev) => !prev)}
                            aria-expanded={showFilters}
                            className={`relative inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                                showFilters || activeFiltersCount > 0
                                    ? 'border-primary-300 bg-primary-50 text-primary-700 dark:border-primary-700 dark:bg-primary-950/40 dark:text-primary-300'
                                    : 'border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300'
                            }`}
                        >
                            <IconFilter size={18} aria-hidden="true" /> Filter
                            {activeFiltersCount > 0 && (
                                <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold tabular-nums text-white dark:bg-slate-50 dark:text-slate-900">
                                    {activeFiltersCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {showFilters && (
                        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 dark:border-slate-700 md:grid-cols-2 lg:grid-cols-5">
                            <div>
                                <label htmlFor="filter-status" className={labelClass}>Status Kerja</label>
                                <select id="filter-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
                                    <option value="all">Semua Status</option>
                                    <option value="pending">Menunggu</option>
                                    <option value="in_progress">Dikerjakan</option>
                                    <option value="ready_to_pickup">Siap Diambil</option>
                                    <option value="completed">Selesai</option>
                                    <option value="cancelled">Batal</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="filter-date-from" className={labelClass}>Dari Tanggal</label>
                                <input id="filter-date-from" type="date" lang="id" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={inputClass} />
                            </div>
                            <div>
                                <label htmlFor="filter-date-to" className={labelClass}>Sampai Tanggal</label>
                                <input id="filter-date-to" type="date" lang="id" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={inputClass} />
                            </div>
                            <div>
                                <label htmlFor="filter-mechanic" className={labelClass}>Mekanik</label>
                                <select id="filter-mechanic" value={mechanicId} onChange={(e) => setMechanicId(e.target.value)} className={inputClass}>
                                    <option value="all">Semua Mekanik</option>
                                    {mechanics.map((mechanic) => (
                                        <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="filter-payment" className={labelClass}>Status Pembayaran</label>
                                <select id="filter-payment" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className={inputClass}>
                                    <option value="all">Semua Status</option>
                                    <option value="paid">Lunas</option>
                                    <option value="partial">Sebagian</option>
                                    <option value="unpaid">Belum Bayar</option>
                                </select>
                            </div>

                            <div className="mt-1 flex flex-wrap justify-end gap-2 md:col-span-2 lg:col-span-5">
                                <button
                                    type="button"
                                    onClick={handleReset}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                    <IconX size={16} aria-hidden="true" /> Reset Filter
                                </button>
                                <button
                                    type="button"
                                    onClick={handleFilter}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconFilter size={16} aria-hidden="true" /> Terapkan Filter
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    {viewMode === 'kanban' || (liveServiceOrders && liveServiceOrders.length > 0) ? (
                        <>
                            {viewMode === 'table' ? (
                                <div className="overflow-x-auto">
                                    <table className="min-w-[1240px] w-full divide-y divide-slate-200 dark:divide-slate-700">
                                        <thead className={tableHeadRowClass}>
                                            <tr>
                                                <th scope="col" className={tableHeadClass()}>Order</th>
                                                <th scope="col" className={tableHeadClass()}>Pelanggan &amp; Kendaraan</th>
                                                <th scope="col" className={tableHeadClass()}>Mekanik</th>
                                                <th scope="col" className={tableHeadClass()}>Waktu</th>
                                                <th scope="col" className={tableHeadClass('right')}>Total</th>
                                                <th scope="col" className={tableHeadClass()}>Status</th>
                                                <th scope="col" className={tableHeadClass('right')}>Tindakan Berikutnya</th>
                                            </tr>
                                        </thead>
                                        <tbody className={tableBodyClass}>
                                            {liveServiceOrders.map((order) => {
                                                const alert = getMaintenanceAlertStatus(order);
                                                const { subtotalCost, totalCost } = orderTotal(order);
                                                const waiting = waitingLabel(order);

                                                return (
                                                    <tr key={order.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                        <td className="px-4 py-3 align-top">
                                                            <Link
                                                                href={route('service-orders.show', order.id)}
                                                                className="whitespace-nowrap text-sm font-semibold text-slate-900 hover:text-primary-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-100 dark:hover:text-primary-300"
                                                            >
                                                                {order.order_number}
                                                            </Link>
                                                            <div className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">{formatDate(order.created_at)}</div>
                                                        </td>
                                                        <td className="max-w-[260px] px-4 py-3 align-top">
                                                            <div className="flex items-baseline gap-x-2">
                                                                <span className="whitespace-nowrap text-sm font-semibold tracking-wide text-slate-900 dark:text-slate-50">
                                                                    {order.vehicle?.plate_number ? formatPlate(order.vehicle.plate_number) : 'Tanpa plat'}
                                                                </span>
                                                                <span className="truncate text-xs text-slate-500 dark:text-slate-400" title={vehicleLabel(order)}>{vehicleLabel(order)}</span>
                                                            </div>
                                                            <div className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300" title={order.customer?.name || undefined}>{order.customer?.name || 'Tanpa pelanggan'}</div>
                                                            {alert && <span className={`mt-1 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${alert.color}`}>{alert.label}</span>}
                                                        </td>
                                                        <td className="px-4 py-3 align-top text-sm text-slate-700 dark:text-slate-300">{order.mechanic?.name || 'Belum ditentukan'}</td>
                                                        <td className="px-4 py-3 align-top">
                                                            {waiting ? (
                                                                <div className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">{waiting}</div>
                                                            ) : order.status === 'completed' && order.actual_finish_at ? (
                                                                <div className="text-sm tabular-nums text-slate-700 dark:text-slate-300">Selesai {formatDate(order.actual_finish_at)}</div>
                                                            ) : (
                                                                <div className="text-sm text-slate-500 dark:text-slate-400">-</div>
                                                            )}
                                                            {order.estimated_finish_at && (
                                                                <div className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                                    Estimasi selesai {formatDate(order.estimated_finish_at)}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right align-top">
                                                            <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatPrice(totalCost)}</div>
                                                            <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                                                Subtotal {formatPrice(subtotalCost)} · Jasa {formatPrice(order.labor_cost || 0)}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 align-top">
                                                            <div className="flex flex-nowrap gap-1.5">
                                                                <WorkStatusBadge status={order.status} />
                                                                <PaymentStatusBadge status={order.payment_status} />
                                                                <PkbStatusBadge order={order} />
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 align-top">
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                {canUpdate && (needsRecordPayment(order) || !['completed', 'cancelled'].includes(order.status)) ? (
                                                                    <NextActionButtons
                                                                        order={order}
                                                                        canUpdate={canUpdate}
                                                                        busy={isBusy(order.id)}
                                                                        busyKind={busyKind(order.id)}
                                                                        onStatusChange={handleStatusChange}
                                                                        onNotify={handleNotify}
                                                                    />
                                                                ) : (
                                                                    <Link
                                                                        href={route('service-orders.show', order.id)}
                                                                        className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                    >
                                                                        Lihat Detail
                                                                    </Link>
                                                                )}
                                                                <SecondaryActionsMenu
                                                                    order={order}
                                                                    canUpdate={canUpdate}
                                                                    busy={isBusy(order.id)}
                                                                    onStatusChange={handleStatusChange}
                                                                    onCancel={handleCancel}
                                                                />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="p-4">
                                    {status === 'cancelled' && (
                                        <p className="mb-3 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                            Order batal tidak masuk papan kanban. Lihat order batal di tampilan Tabel.
                                        </p>
                                    )}
                                    {board?.truncated && (
                                        <p className="mb-3 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                            Papan menampilkan {board.limit} order pertama per kolom. Persempit pencarian atau filter untuk melihat sisanya.
                                        </p>
                                    )}
                                    <div ref={boardRef} className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-visible">
                                        {KANBAN_COLUMNS.map((column) => {
                                            const columnOrders = board?.columns?.[column.status] || [];
                                            const visibleOrders =
                                                column.status === 'completed' && completedLimit !== 'all'
                                                    ? columnOrders.slice(0, Number(completedLimit))
                                                    : columnOrders;
                                            const hiddenCompleted = Math.max(0, (board?.counts?.[column.status] ?? columnOrders.length) - visibleOrders.length);
                                            const columnCount = board?.counts?.[column.status] ?? columnOrders.length;
                                            const columnTotal = board?.totals?.[column.status] ?? columnOrders.reduce((sum, order) => sum + orderTotal(order).totalCost, 0);
                                            const isValidTarget = dragOrder && (DRAG_TRANSITIONS[dragOrder.status] || []).includes(column.status);
                                            const isHighlighted = isValidTarget && dragOverStatus === column.status;
                                            return (
                                                <section
                                                    key={column.status}
                                                    data-kanban-column={column.status}
                                                    aria-label={`Kolom ${column.title}`}
                                                    onDragOver={(e) => {
                                                        if (!dragOrder) return;
                                                        e.preventDefault();
                                                        e.dataTransfer.dropEffect = isValidTarget ? 'move' : 'none';
                                                        setDragOverStatus(column.status);
                                                    }}
                                                    onDragLeave={() => setDragOverStatus((prev) => (prev === column.status ? null : prev))}
                                                    onDrop={(e) => {
                                                        e.preventDefault();
                                                        const order = dragOrder;
                                                        setDragOrder(null);
                                                        setDragOverStatus(null);
                                                        if (!order || order.status === column.status) return;
                                                        if (!(DRAG_TRANSITIONS[order.status] || []).includes(column.status)) {
                                                            toast.error(
                                                                `Order ${WORK_STATUS_META[order.status]?.label || order.status} tidak bisa langsung pindah ke ${column.title}.`
                                                            );
                                                            return;
                                                        }
                                                        handleStatusChange(order, column.status);
                                                    }}
                                                    className={`flex w-[85vw] max-w-sm shrink-0 snap-start flex-col rounded-xl border bg-slate-50 transition-[background-color,border-color] duration-150 motion-reduce:transition-none dark:bg-slate-950/60 lg:w-auto lg:max-w-none ${
                                                        isHighlighted
                                                            ? 'border-primary-400 bg-primary-50 dark:border-primary-500 dark:bg-primary-950/40'
                                                            : isValidTarget
                                                              ? 'border-primary-200 dark:border-primary-800'
                                                              : 'border-slate-200 dark:border-slate-800'
                                                    }`}
                                                >
                                                    <div aria-hidden="true" className={`mx-3 mt-3 h-1 rounded-full ${column.bar}`} />
                                                    <header className="flex items-center justify-between gap-2 px-3 pb-2 pt-2.5">
                                                        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${column.dot}`} />
                                                            {column.title}
                                                            <span className={`inline-flex min-w-6 items-center justify-center rounded-full border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${column.pill}`}>
                                                                {columnCount}
                                                            </span>
                                                        </h2>
                                                        <p className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">{formatPrice(columnTotal)}</p>
                                                    </header>
                                                    {column.status === 'completed' && (
                                                        <div className="flex items-center justify-between gap-2 px-3 pb-2">
                                                            <label htmlFor="kanban-completed-limit" className="text-xs text-slate-500 dark:text-slate-400">
                                                                Tampilkan
                                                            </label>
                                                            <select
                                                                id="kanban-completed-limit"
                                                                value={completedLimit}
                                                                onChange={(e) => changeCompletedLimit(e.target.value)}
                                                                className="h-8 rounded-lg border border-slate-300 bg-white pl-2.5 pr-8 text-xs font-medium text-slate-700 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                                            >
                                                                <option value="5">5 terbaru</option>
                                                                <option value="10">10 terbaru</option>
                                                                <option value="20">20 terbaru</option>
                                                                <option value="all">Semua</option>
                                                            </select>
                                                        </div>
                                                    )}
                                                    <div data-kanban-scroll className="flex flex-col gap-2 overflow-y-auto px-2 pb-2 lg:max-h-[70vh]">
                                                        {visibleOrders.length === 0 ? (
                                                            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                                                {column.empty}
                                                            </p>
                                                        ) : (
                                                            visibleOrders.map((order) => {
                                                                const alert = getMaintenanceAlertStatus(order);
                                                                const { totalCost } = orderTotal(order);
                                                                const waiting = waitingLabel(order);
                                                                const draggable = canUpdate && !isBusy(order.id) && order.status !== 'completed';
                                                                return (
                                                                    <article
                                                                        key={order.id}
                                                                        draggable={draggable}
                                                                        onDragStart={(e) => {
                                                                            setDragOrder(order);
                                                                            e.dataTransfer.effectAllowed = 'move';
                                                                            e.dataTransfer.setData('text/plain', String(order.id));
                                                                        }}
                                                                        onDragEnd={() => {
                                                                            setDragOrder(null);
                                                                            setDragOverStatus(null);
                                                                        }}
                                                                        aria-label={`Order ${order.order_number}, ${WORK_STATUS_META[order.status]?.label || order.status}`}
                                                                        className={`rounded-xl border border-slate-200 bg-white p-3 shadow-xs transition-[opacity,transform,box-shadow] duration-150 ease-out motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900 ${
                                                                            draggable ? 'cursor-grab active:cursor-grabbing' : ''
                                                                        } ${dragOrder?.id === order.id ? 'scale-[0.98] opacity-60 shadow-md motion-reduce:scale-100' : ''} ${
                                                                            isBusy(order.id) ? 'opacity-70' : ''
                                                                        }`}
                                                                    >
                                                                        <div className="flex items-start justify-between gap-2">
                                                                            <Link
                                                                                href={route('service-orders.show', order.id)}
                                                                                draggable={false}
                                                                                className="text-xs font-semibold tabular-nums text-slate-500 hover:text-primary-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-primary-300"
                                                                            >
                                                                                {order.order_number}
                                                                            </Link>
                                                                            <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(totalCost)}</p>
                                                                            {draggable && (
                                                                                <button
                                                                                    type="button"
                                                                                    aria-label={`Seret order ${order.order_number} untuk memindahkan status, atau pakai tombol tindakan pada kartu`}
                                                                                    title="Seret untuk memindahkan status"
                                                                                    onPointerDown={(e) => onGripPointerDown(e, order)}
                                                                                    onPointerMove={onGripPointerMove}
                                                                                    onPointerUp={() => endTouchDrag(true)}
                                                                                    onPointerCancel={() => endTouchDrag(false)}
                                                                                    onContextMenu={(e) => e.preventDefault()}
                                                                                    className="-my-2 -mr-2 flex h-10 w-10 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 active:cursor-grabbing dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                                                                                >
                                                                                    <IconGripVertical size={20} aria-hidden="true" />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                        <p className="mt-1.5 flex items-baseline gap-x-2">
                                                                            <span className="whitespace-nowrap text-base font-semibold tracking-wide text-slate-900 dark:text-slate-50">
                                                                                {order.vehicle?.plate_number ? formatPlate(order.vehicle.plate_number) : 'Tanpa plat'}
                                                                            </span>
                                                                            <span className="truncate text-xs text-slate-500 dark:text-slate-400" title={vehicleLabel(order)}>
                                                                                {vehicleLabel(order)}
                                                                            </span>
                                                                        </p>
                                                                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                                                                            <IconUser size={14} aria-hidden="true" /> {order.customer?.name || 'Tanpa pelanggan'}
                                                                        </p>
                                                                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                                            Mekanik: {order.mechanic?.name || 'Belum ditentukan'}
                                                                        </p>
                                                                        {(waiting || (order.status === 'completed' && order.actual_finish_at)) && (
                                                                            <p className="mt-1 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                                                                {waiting || `Selesai ${formatDate(order.actual_finish_at)}`}
                                                                            </p>
                                                                        )}
                                                                        {alert && (
                                                                            <span className={`mt-2 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${alert.color}`}>{alert.label}</span>
                                                                        )}
                                                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                                                            <PaymentStatusBadge status={order.payment_status} />
                                                                            <PkbStatusBadge order={order} />
                                                                        </div>
                                                                        <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 [&>span]:flex-1 [&>button]:flex-1">
                                                                            <NextActionButtons
                                                                                order={order}
                                                                                canUpdate={canUpdate}
                                                                                busy={isBusy(order.id)}
                                                                                busyKind={busyKind(order.id)}
                                                                                onStatusChange={handleStatusChange}
                                                                                onNotify={handleNotify}
                                                                            />
                                                                            <SecondaryActionsMenu
                                                                                order={order}
                                                                                canUpdate={canUpdate}
                                                                                busy={isBusy(order.id)}
                                                                                onStatusChange={handleStatusChange}
                                                                                onCancel={handleCancel}
                                                                            />
                                                                        </div>
                                                                    </article>
                                                                );
                                                            })
                                                        )}
                                                        {hiddenCompleted > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => changeCompletedLimit('all')}
                                                                className="min-h-10 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-white focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
                                                            >
                                                                +{hiddenCompleted} selesai lainnya, tampilkan semua
                                                            </button>
                                                        )}
                                                    </div>
                                                </section>
                                            );
                                        })}
                                    </div>
                                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                        Seret kartu antar kolom untuk mengubah status. Di layar sentuh, seret dari pegangan titik di kanan atas kartu, atau pakai tombol tindakan pada kartu.
                                    </p>
                                </div>
                            )}

                            {viewMode === 'table' && (
                                <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
                                    <Pagination links={orders.links} />
                                </div>
                            )}
                            {touchGhost && (
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none fixed z-50 rounded-xl border border-primary-300 bg-white p-3 opacity-95 shadow-xl dark:border-primary-700 dark:bg-slate-900"
                                    style={{ left: touchGhost.left, top: touchGhost.top, width: touchGhost.width }}
                                >
                                    <p className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{touchGhost.order.order_number}</p>
                                    <p className="mt-1 flex items-baseline gap-x-2">
                                        <span className="whitespace-nowrap text-base font-semibold tracking-wide text-slate-900 dark:text-slate-50">
                                            {touchGhost.order.vehicle?.plate_number ? formatPlate(touchGhost.order.vehicle.plate_number) : 'Tanpa plat'}
                                        </span>
                                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">{vehicleLabel(touchGhost.order)}</span>
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{touchGhost.order.customer?.name || 'Tanpa pelanggan'}</p>
                                </div>
                            )}
                            <MechanicPickerModal
                                order={mechanicOrder}
                                mechanics={mechanics}
                                busy={mechanicOrder ? isBusy(mechanicOrder.id) : false}
                                onClose={() => setMechanicOrder(null)}
                                onConfirm={(targetOrder, mechanicId) => {
                                    submitStatusChange(targetOrder.id, 'in_progress', { mechanic_id: mechanicId });
                                    setMechanicOrder(null);
                                }}
                            />
                            <OdometerCheckInModal
                                isOpen={odometerOrder !== null}
                                onClose={() => setOdometerOrder(null)}
                                onSuccess={handleOdometerSubmit}
                            />
                        </>
                    ) : (
                        <OrderEmptyState hasFilters={activeFiltersCount > 0} canCreate={canCreate} onReset={handleReset} />
                    )}
                </div>
            </div>
        </>
    );
}
