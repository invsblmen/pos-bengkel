import React, { useMemo } from 'react'
import { Link, usePage } from '@inertiajs/react'
import { IconChevronDown, IconChevronUp, IconCornerDownRight, IconHeart, IconHeartFilled } from '@tabler/icons-react'
import { useSidebar } from '@/Context/SidebarContext'
import Menu from '@/Utils/Menu'
import { getActiveSidebarHref, getComparableSidebarHref, getSidebarShortcutMap, isExternalSidebarHref } from '@/Utils/sidebarShortcuts'

export default function LinkItemDropdown({ icon, title, data, access, sidebarOpen, sidebarKey, forceOpen = false, ...props }) {

    // destruct url from usepage
    const { url } = usePage();

    // destruct auth from usepage props
    const { auth } = usePage().props;
    const { isFavorite, toggleFavorite, getDropdownState, toggleDropdownState } = useSidebar();
    const menuItems = Menu();
    const currentPath = url.split('?')[0];
    const activeHref = getActiveSidebarHref(menuItems, currentPath);

    const hasActiveChild = useMemo(() => {
        return data.some((item) => item.permissions === true
            && getComparableSidebarHref(item.href).split(/[?#]/)[0] === activeHref);
    }, [data, activeHref]);

    const isOpen = forceOpen || getDropdownState(sidebarKey || title, hasActiveChild);

    // Get keyboard shortcut indices
    const shortcutIndices = useMemo(() => {
        return getSidebarShortcutMap(menuItems);
    }, [menuItems]);

    const handleFavoriteToggle = (e, href) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(href);
    };

    if (!(auth.super === true || access === true)) return null;

    const renderExpandedItem = (dataItem, i) => {
        if (dataItem.permissions !== true) return null;

        const isFav = isFavorite(dataItem.href);
        const shortcutKey = shortcutIndices[dataItem.href];
        const comparableHref = getComparableSidebarHref(dataItem.href);
        const isItemActive = comparableHref.split(/[?#]/)[0] === activeHref;
        const isStaticOrExternal = isExternalSidebarHref(dataItem.href);
        const linkHref = isStaticOrExternal ? dataItem.href : comparableHref;
        const target = dataItem.target;
        const rel = dataItem.rel;

        const LinkComponent = isStaticOrExternal || target === '_blank' ? 'a' : Link;

        if (sidebarOpen) {
            // Tombol favorit saudara tautan, bukan bersarang di dalam <a>.
            // Label membungkus dua baris (tanpa elipsis), hati sejajar
            // tengah vertikal di kanan tanpa menimpa teks.
            return (
                <div
                    key={i}
                    className={`${isItemActive ? 'velora-active-pill font-semibold text-slate-900 dark:text-slate-50' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-50'} relative mx-2 flex items-center rounded-lg font-medium capitalize transition-colors duration-150 group`}
                >
                    {isItemActive && <span aria-hidden="true" className="velora-accent-bar absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full" />}
                    <LinkComponent
                        href={linkHref}
                        {...(LinkComponent === Link ? { prefetch: "hover" } : {})}
                        target={target}
                        rel={rel}
                        aria-current={isItemActive ? 'page' : undefined}
                        className="flex min-w-0 flex-1 items-center gap-x-3.5 rounded-lg py-2.5 pl-4 pr-1 text-sm hover:cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40"
                        title={shortcutKey ? `${dataItem.title} (Alt+${shortcutKey})` : dataItem.title}
                        {...props}>
                        <IconCornerDownRight size={18} strokeWidth={1.5} className="shrink-0" />
                        <span className="min-w-0 flex-1 leading-snug">{dataItem.title}</span>
                    </LinkComponent>
                    <button
                        type="button"
                        onClick={(e) => handleFavoriteToggle(e, dataItem.href)}
                        className="mr-2 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40"
                        aria-label={isFav ? `Hapus ${dataItem.title} dari favorit` : `Tambah ${dataItem.title} ke favorit`}
                        aria-pressed={isFav}
                        title={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                    >
                        {isFav ? (
                            <IconHeartFilled size={14} className="text-danger-500" />
                        ) : (
                            <IconHeart size={14} className="text-slate-400" />
                        )}
                    </button>
                </div>
            );
        } else {
            return (
                <LinkComponent
                    href={linkHref}
                    {...(LinkComponent === Link ? { prefetch: "hover" } : {})}
                    target={target}
                    rel={rel}
                    className={`${isItemActive ? 'velora-active-pill text-slate-900 dark:text-slate-50' : ''} mx-2 flex justify-center rounded-xl py-3 hover:cursor-pointer text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-50 relative group transition-colors duration-150`}
                    key={i}
                    title={shortcutKey ? `${dataItem.title} (Alt+${shortcutKey})` : dataItem.title}
                    aria-label={dataItem.title}
                    aria-current={isItemActive ? 'page' : undefined}
                    {...props}>
                    {isItemActive && <span aria-hidden="true" className="velora-accent-bar absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full" />}
                    {dataItem.icon}
                    {isFav && (
                        <IconHeartFilled size={12} className="absolute top-1 right-1 text-danger-500" />
                    )}
                </LinkComponent>
            );
        }
    };

    if (sidebarOpen) {
        return (
            <>
                <button
                    type="button"
                    aria-label={title}
                    aria-expanded={isOpen}
                    className="min-w-full flex items-center font-medium gap-x-3.5 px-4 py-2.5 capitalize hover:cursor-pointer text-sm justify-between text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-50 transition-colors duration-150 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40"
                    onClick={() => toggleDropdownState(sidebarKey || title, hasActiveChild)}>
                    <span className='flex items-center gap-x-3.5'>{icon}{title}</span>
                    {isOpen ? (
                        <IconChevronUp size={18} strokeWidth={1.5} />
                    ) : (
                        <IconChevronDown size={18} strokeWidth={1.5} />
                    )}
                </button>
                {isOpen &&
                    data.map((dataItem, i) => renderExpandedItem(dataItem, i))
                }
            </>
        );
    }

    return (
        <>
            <button
                type="button"
                aria-label={title}
                aria-expanded={isOpen}
                title={title}
                className='min-w-full flex justify-center py-3 item-navigation hover:cursor-pointer text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-50 transition-colors duration-150 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40'
                onClick={() => toggleDropdownState(sidebarKey || title, hasActiveChild)}>
                {!isOpen ? icon : <IconChevronDown size={20} strokeWidth={1.5} />}
            </button>
            {isOpen &&
                data.map((dataItem, i) => renderExpandedItem(dataItem, i))
            }
        </>
    )
}
