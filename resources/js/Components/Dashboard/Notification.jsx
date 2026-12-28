import React, { useState, useEffect, useRef } from 'react'
import { Menu, Transition } from '@headlessui/react'
import { Link, router, usePage } from '@inertiajs/react'
import { IconBell, IconCheck, IconCircleCheck, IconCircleCheckFilled, IconAlertCircle, IconShoppingCart, IconX } from '@tabler/icons-react'
import toast from 'react-hot-toast'
import { toDisplayDateTime } from '@/Utils/datetime'
import { optimisticMarkAllRead, optimisticMarkRead } from '@/Utils/optimisticNotifications'

export default function Notification() {
    const { lowStockAlerts, notifications } = usePage().props;
    const alerts = lowStockAlerts?.items || [];
    const purchaseNotifications = notifications?.items || [];
    const unreadCount = (lowStockAlerts?.count || 0) + (notifications?.count || 0);
    const [pending, setPending] = useState(false);

    const getAction = (notification) => {
        if (notification.purchase_id) {
            return {
                label: 'Lihat Pembelian',
                href: route('part-purchases.show', notification.purchase_id),
                className: 'bg-warning-100 text-warning-700 dark:bg-warning-900/30 dark:text-warning-300',
            };
        }

        if (notification.sale_id) {
            return {
                label: 'Lihat Part Sale',
                href: route('part-sales.show', notification.sale_id),
                className: 'bg-success-100 text-success-700 dark:bg-success-900/30 dark:text-success-300',
            };
        }

        if (notification.service_order_id) {
            return {
                label: 'Lihat Service Order',
                href: route('service-orders.show', notification.service_order_id),
                className: 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300',
            };
        }

        return null;
    };

    // Klik baris menandai dibaca secara optimistic (badge turun seketika,
    // rollback + toast bila gagal, pola PR #59), baru navigasi sesudah
    // permintaan selesai agar POST tidak terpotong kunjungan Inertia.
    const markReadThenGo = (id, source, href) => {
        if (pending) return;
        setPending(true);
        router
            .optimistic((props) => optimisticMarkRead(props, id, source))
            .post(route('notifications.read'), { id, source }, {
                preserveScroll: true,
                preserveState: true,
                onError: () => toast.error('Gagal menandai notifikasi dibaca. Coba lagi.'),
                onHttpException: () => toast.error('Gagal menandai notifikasi dibaca. Coba lagi.'),
                onNetworkError: () => toast.error('Gagal menandai notifikasi dibaca. Coba lagi.'),
                onFinish: () => {
                    setPending(false);
                    if (href) router.visit(href);
                },
            });
    };

    const markAllRead = () => {
        if (pending || unreadCount === 0) return;
        setPending(true);
        router
            .optimistic((props) => optimisticMarkAllRead(props, 'all'))
            .post(route('notifications.read-all'), { source: 'all' }, {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => router.reload({ only: ['notifications', 'lowStockAlerts'] }),
                onError: () => toast.error('Gagal menandai semua notifikasi dibaca. Coba lagi.'),
                onHttpException: () => toast.error('Gagal menandai semua notifikasi dibaca. Coba lagi.'),
                onNetworkError: () => toast.error('Gagal menandai semua notifikasi dibaca. Coba lagi.'),
                onFinish: () => setPending(false),
            });
    };

    // define state isMobile
    const [isMobile, setIsMobile] = useState(false);
    // define state isOpen
    const [isOpen, setIsOpen] = useState(false);
    // define ref notification
    const notificationRef = useRef(null);
    const triggerRef = useRef(null);
    const closeRef = useRef(null);

    const closeDrawer = () => {
        setIsOpen(false);
        triggerRef.current?.focus();
    };

    // Drawer mobile: Esc menutup, fokus masuk ke tombol tutup saat terbuka.
    useEffect(() => {
        if (!isOpen) return undefined;
        closeRef.current?.focus();
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') closeDrawer();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // define useEffect
    useEffect(() => {
        // define handle resize window
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        // define event listener
        window.addEventListener('resize', handleResize);

        // call handle resize window
        handleResize();

        // remove event listener
        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, [])

    const unreadBadge = unreadCount > 0 && (
        <span aria-hidden='true' className='absolute min-w-5 text-center text-[10px] font-semibold border border-danger-500/40 bg-danger-500/10 text-danger-600 dark:text-danger-400 top-0 -right-2 rounded-md px-1.5 py-0.5 transition-transform duration-150 ease-out group-hover:scale-110'>
            {unreadCount > 99 ? '99+' : unreadCount}
        </span>
    );

    // Satu pola baris untuk desktop dan mobile: ikon kiri, isi tengah,
    // timestamp Indonesia rata kanan sejajar antarbaris di atas ikon baca.
    // Belum dibaca: latar halus, titik penanda, dan teks sr-only agar tidak
    // bergantung warna saja.
    const renderRow = ({ key, index, icon, title, message, reference, action, createdAt, isRead, href, onActivate }) => {
        const className = `velora-notify-in flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:hover:bg-slate-800 ${isRead ? '' : 'bg-primary-50/70 dark:bg-primary-950/30'}`;
        const style = { animationDelay: `${Math.min(index, 6) * 60}ms` };
        const content = (
            <>
                <span className='mt-0.5 shrink-0'>{icon}</span>
                <span className='min-w-0 flex-1'>
                    <span className={`block text-sm leading-snug text-slate-700 dark:text-slate-200 ${isRead ? 'font-medium' : 'font-semibold'}`}>
                        {title}
                        {!isRead && <span className='sr-only'> (belum dibaca)</span>}
                    </span>
                    <span className='block text-sm leading-snug text-slate-500 dark:text-slate-400'>
                        {message}
                        {reference && (
                            <span className='text-slate-400 dark:text-slate-500'> · Ref: {reference}</span>
                        )}
                    </span>
                    {action && (
                        <span className={`mt-1.5 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${action.className}`}>
                            {action.label}
                        </span>
                    )}
                </span>
                <span className='flex shrink-0 flex-col items-end gap-1.5'>
                    {createdAt && (
                        <time dateTime={createdAt} className='whitespace-nowrap text-xs tabular-nums text-slate-500 dark:text-slate-400'>
                            {toDisplayDateTime(createdAt)}
                        </time>
                    )}
                    {isRead ? (
                        <IconCircleCheckFilled size={20} strokeWidth={1.5} className='text-slate-500 dark:text-slate-400' />
                    ) : (
                        <span className='flex items-center gap-1.5'>
                            <span aria-hidden='true' className='h-2 w-2 rounded-full bg-primary-500' />
                            <IconCircleCheck size={20} strokeWidth={1.5} className='text-slate-500 dark:text-slate-400' />
                        </span>
                    )}
                </span>
            </>
        );

        if (href && isRead) {
            return (
                <Link key={key} href={href} style={style} className={className}>
                    {content}
                </Link>
            );
        }

        if (isRead) {
            return (
                <div key={key} style={style} className={className}>
                    {content}
                </div>
            );
        }

        return (
            <button
                key={key}
                type='button'
                style={style}
                className={className}
                disabled={pending}
                onClick={() => onActivate?.()}
            >
                {content}
            </button>
        );
    };

    // Gabungan dua sumber: belum dibaca didahulukan, lalu kronologis
    // terbaru, agar yang terbaca tidak menggeser yang belum dibaca.
    const rows = [
        ...purchaseNotifications.map((notification) => {
            const action = getAction(notification);
            return {
                key: `system-${notification.id}`,
                icon: <IconShoppingCart size={20} className='text-warning-500' />,
                title: notification.title,
                message: notification.message,
                reference: notification.reference,
                action,
                createdAt: notification.created_at,
                isRead: Boolean(notification.read_at),
                href: action?.href,
                onActivate: () => markReadThenGo(notification.id, 'system', action?.href),
            };
        }),
        ...alerts.map((alert) => ({
            key: `low-stock-${alert.id}`,
            icon: <IconAlertCircle size={20} className='text-danger-500' />,
            title: 'Stok Minim',
            message: `${alert.part?.name || 'Part'} (${alert.current_stock}/${alert.minimal_stock})`,
            createdAt: alert.created_at,
            isRead: Boolean(alert.is_read),
            href: route('parts.low-stock'),
            onActivate: () => markReadThenGo(alert.id, 'low_stock', route('parts.low-stock')),
        })),
    ].sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

    const renderList = () => (
        <>
            {rows.length === 0 && (
                <div className='w-full py-8 text-center text-sm text-slate-500 dark:text-slate-400'>Tidak ada notifikasi</div>
            )}
            {rows.map((row, index) => renderRow({ ...row, index }))}
        </>
    );

    const renderHeader = (withClose = false) => (
        <div className='flex items-center gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800'>
            <div className='text-base font-bold text-slate-700 dark:text-slate-200'>Notifikasi</div>
            <div className='ml-auto flex items-center gap-1'>
                {unreadCount > 0 && (
                    <button
                        type='button'
                        onClick={markAllRead}
                        disabled={pending}
                        className='inline-flex min-h-9 items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-primary-600 hover:bg-primary-50 hover:text-primary-700 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-60 dark:text-primary-400 dark:hover:bg-primary-950/40'
                    >
                        <IconCheck size={16} /> Tandai semua dibaca
                    </button>
                )}
                {withClose && (
                    <button
                        ref={closeRef}
                        type='button'
                        onClick={closeDrawer}
                        aria-label='Tutup notifikasi'
                        className='inline-flex min-h-9 min-w-9 items-center justify-center rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    >
                        <IconX size={18} />
                    </button>
                )}
            </div>
        </div>
    );

    const renderFooter = () => (
        <div className='flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800'>
            <Link className='text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400' href={route('parts.low-stock')}>Stok minimal ({lowStockAlerts?.total_count || lowStockAlerts?.count || 0})</Link>
            <Link className='text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400' href={route('notifications.index')}>Kelola notifikasi</Link>
        </div>
    );

    const bellLabel = unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi';

    return (
        <>
            {isMobile === false ?
                <Menu className='relative z-50' as="div">
                    <Menu.Button className='flex items-center rounded-md group p-2 relative focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40' aria-label={bellLabel} title="Notifikasi">
                        {unreadBadge}
                        <IconBell strokeWidth={1.5} size={18} className='text-slate-700 dark:text-slate-400' />
                    </Menu.Button>
                    <Transition
                        enter="transition duration-100 ease-out"
                        enterFrom="transform scale-95 opacity-0"
                        enterTo="transform scale-100 opacity-100"
                        leave="transition duration-75 ease-out"
                        leaveFrom="transform scale-100 opacity-100"
                        leaveTo="transform scale-95 opacity-0"
                    >
                        <Menu.Items className='absolute rounded-xl w-[500px] max-w-[calc(100vw-2rem)] border border-slate-200 shadow-lg md:right-0 z-100 bg-white dark:bg-slate-900 dark:border-slate-800'>
                            {renderHeader()}
                            {/* Tinggi mengikuti isi; batas atas saja agar
                                panel tidak menyisakan celah kosong besar. */}
                            <div className='flex max-h-96 flex-col gap-1 overflow-y-auto p-2'>
                                {renderList()}
                            </div>
                            {renderFooter()}
                        </Menu.Items>
                    </Transition>
                </Menu>
                :
                <div ref={notificationRef}>
                    <button ref={triggerRef} className='flex items-center rounded-md group p-2 relative focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40' onClick={() => setIsOpen(true)} aria-label={bellLabel} aria-expanded={isOpen} aria-controls='panel-notifikasi-mobile' title="Notifikasi">
                        {unreadBadge}
                        <IconBell strokeWidth={1.5} size={18} className='text-slate-500 dark:text-slate-400' />
                    </button>
                    {isOpen && (
                        <button
                            type='button'
                            aria-label='Tutup notifikasi'
                            onClick={closeDrawer}
                            className='fixed inset-0 z-40 bg-slate-900/40'
                        />
                    )}
                    {/* Tertutup: invisible + inert agar isi tidak bisa
                        di-Tab dan tidak terbaca screen reader. */}
                    <div
                        id='panel-notifikasi-mobile'
                        role='dialog'
                        aria-modal='true'
                        aria-label='Notifikasi'
                        aria-hidden={!isOpen}
                        inert={!isOpen}
                        className={`${isOpen ? 'translate-x-0 opacity-100' : 'invisible translate-x-full'} fixed top-0 right-0 z-50 w-[300px] max-w-[calc(100vw-2rem)] h-full border-l border-slate-200 bg-white shadow-xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out dark:bg-slate-900 dark:border-slate-800`}
                    >
                        <div className='mt-2'>{renderHeader(true)}</div>
                        <div className='flex max-h-[calc(100vh-8rem)] flex-col gap-1 overflow-y-auto p-2'>
                            {renderList()}
                        </div>
                        {renderFooter()}
                    </div>
                </div>
            }
        </>
    )
}
