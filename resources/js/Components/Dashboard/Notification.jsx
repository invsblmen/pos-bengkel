import React, { useState, useEffect, useRef } from 'react'
import { Menu, Transition } from '@headlessui/react'
import { Link, usePage } from '@inertiajs/react'
import { IconBell, IconCircleCheck, IconCircleCheckFilled, IconAlertCircle, IconShoppingCart } from '@tabler/icons-react'
import { toDisplayDateTime } from '@/Utils/datetime'

export default function Notification() {
    const { lowStockAlerts, notifications } = usePage().props;
    const alerts = lowStockAlerts?.items || [];
    const purchaseNotifications = notifications?.items || [];
    const unreadCount = (lowStockAlerts?.count || 0) + (notifications?.count || 0);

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

    // define state isMobile
    const [isMobile, setIsMobile] = useState(false);
    // define state isOpen
    const [isOpen, setIsOpen] = useState(false);
    // define ref notification
    const notificationRef = useRef(null);

    // define method handleClickOutside
    const handleClickOutside = (event) => {
        if (notificationRef.current && !notificationRef.current.contains(event.target)) {
            setIsOpen(false);
        }
    };

    // define useEffect
    useEffect(() => {
        // define handle resize window
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };

        // define event listener
        window.addEventListener('resize', handleResize);

        // add event listener
        window.addEventListener("mousedown", handleClickOutside);

        // call handle resize window
        handleResize();

        // remove event listener
        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('mousedown', handleClickOutside);
        };
    }, [])

    const unreadBadge = unreadCount > 0 && (
        <div className='absolute min-w-5 text-center text-[10px] font-semibold border border-danger-500/40 bg-danger-500/10 text-danger-600 dark:text-danger-400 top-0 -right-2 rounded-md px-1.5 py-0.5 transition-transform duration-150 ease-out group-hover:scale-110'>
            {unreadCount}
        </div>
    );

    // Satu pola baris untuk desktop dan mobile: ikon kiri, isi tengah,
    // timestamp Indonesia rata kanan sejajar antarbaris di atas ikon baca.
    const renderRow = ({ key, index, icon, title, message, reference, action, createdAt, isRead, href }) => {
        const Wrapper = href ? Link : 'div';
        const wrapperProps = href ? { href } : {};

        return (
            <Wrapper
                key={key}
                {...wrapperProps}
                style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}
                className='velora-notify-in flex w-full items-start gap-3 rounded-lg p-3 hover:bg-slate-100 dark:hover:bg-slate-800'
            >
                <span className='mt-0.5 shrink-0'>{icon}</span>
                <span className='min-w-0 flex-1'>
                    <span className='block text-sm font-semibold leading-snug text-slate-700 dark:text-slate-200'>
                        {title}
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
                        <IconCircleCheck size={20} strokeWidth={1.5} className='text-slate-500 dark:text-slate-400' />
                    )}
                </span>
            </Wrapper>
        );
    };

    const renderList = () => (
        <>
            {purchaseNotifications.length === 0 && alerts.length === 0 && (
                <div className='w-full py-8 text-center text-sm text-slate-500 dark:text-slate-400'>Tidak ada notifikasi</div>
            )}
            {purchaseNotifications.map((notification, index) => {
                const action = getAction(notification);
                return renderRow({
                    key: notification.id,
                    index,
                    icon: <IconShoppingCart size={20} className='text-warning-500' />,
                    title: notification.title,
                    message: notification.message,
                    reference: notification.reference,
                    action,
                    createdAt: notification.created_at,
                    isRead: Boolean(notification.read_at),
                    href: action?.href,
                });
            })}
            {alerts.map((alert, index) => renderRow({
                key: alert.id,
                index,
                icon: <IconAlertCircle size={20} className='text-danger-500' />,
                title: 'Stok Minim',
                message: `${alert.part?.name || 'Part'} (${alert.current_stock}/${alert.minimal_stock})`,
                createdAt: alert.created_at,
                isRead: Boolean(alert.is_read),
            }))}
        </>
    );

    const renderFooter = () => (
        <div className='flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800'>
            <Link className='text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400' href={route('parts.low-stock')}>Stok minimal ({lowStockAlerts?.total_count || lowStockAlerts?.count || 0})</Link>
            <Link className='text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400' href={route('notifications.index')}>Kelola notifikasi</Link>
        </div>
    );

    return (
        <>
            {isMobile === false ?
                <Menu className='relative z-50' as="div">
                    <Menu.Button className='flex items-center rounded-md group p-2 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40' aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi'} title="Notifikasi">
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
                            <div className='flex items-center gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800'>
                                <div className='text-base font-bold text-slate-700 dark:text-slate-200'>Notifikasi</div>
                            </div>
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
                    <button className='flex items-center rounded-md group p-2 relative focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40' onClick={() => setIsOpen(!isOpen)} aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi'} aria-expanded={isOpen} title="Notifikasi">
                        {unreadBadge}
                        <IconBell strokeWidth={1.5} size={18} className='text-slate-500 dark:text-slate-400' />
                    </button>
                    <div className={`${isOpen ? 'translate-x-0 opacity-100' : 'translate-x-full'} fixed top-0 right-0 z-50 w-[300px] h-full transition-transform duration-300 ease-out border-l border-slate-200 bg-white shadow-xl dark:bg-slate-900 dark:border-slate-800`}>
                        <div className='flex items-center gap-2 px-4 py-3 border-b mt-2 border-slate-100 dark:border-slate-800'>
                            <div className='text-base font-bold text-slate-700 dark:text-slate-200'>Notifikasi</div>
                        </div>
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
