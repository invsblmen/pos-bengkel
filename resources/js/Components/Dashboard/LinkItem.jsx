import React, { useMemo } from "react";
import { Link, usePage } from "@inertiajs/react";
import { useSidebar } from "@/Context/SidebarContext";
import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import Menu from "@/Utils/Menu";
import {
    getActiveSidebarHref,
    getComparableSidebarHref,
    getSidebarShortcutMap,
    isExternalSidebarHref,
} from "@/Utils/sidebarShortcuts";

export default function LinkItem({
    href,
    icon,
    access,
    title,
    disableWhenActive = false,
    sidebarOpen,
    target,
    rel,
    ...props
}) {
    const { url } = usePage();
    const { auth } = usePage().props;
    const { isFavorite, toggleFavorite } = useSidebar();

    const comparableHref = getComparableSidebarHref(href);
    const currentPath = url.split('?')[0];
    // Aktif hanya bila href ini yang terpanjang cocok; menu bersarang
    // (mis. Garansi di bawah Penjualan) tidak menyalakan induknya.
    const menuItems = Menu();
    const isActive =
        comparableHref.split(/[?#]/)[0] ===
        getActiveSidebarHref(menuItems, currentPath);
    const canAccess = auth.super === true || access === true;
    const isFav = isFavorite(href);

    const handleClick = (event) => {
        if (disableWhenActive && isActive) {
            event.preventDefault();
        }
    };

    const handleFavoriteToggle = (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(href);
    };

    // Get keyboard shortcut index
    const shortcutIndex = useMemo(() => {
        return getSidebarShortcutMap(menuItems)[href] || null;
    }, [menuItems]);

    const isStaticOrExternal = isExternalSidebarHref(href);
    const linkHref = isStaticOrExternal ? href : comparableHref;

    if (!canAccess) return null;

    const baseClasses = `
        flex items-center gap-3
        transition-colors duration-200
        text-slate-600 dark:text-slate-400
        relative group
    `;

    const activeClasses = isActive
        ? "velora-active-pill font-semibold text-slate-900 dark:text-slate-50"
        : "hover:bg-white/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-50";
    const activeBar = isActive ? (
        <span
            aria-hidden="true"
            className="velora-accent-bar absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full"
        />
    ) : null;

    if (sidebarOpen) {
        const LinkComponent = isStaticOrExternal ? "a" : Link;
        // Tombol favorit saudara tautan, bukan bersarang di dalam <a>
        // (nesting interaktif tidak valid). Label membungkus dua baris,
        // hati sejajar tengah vertikal di kanan tanpa menimpa teks.
        return (
            <div
                className={`${baseClasses} ${activeClasses} mx-2 rounded-lg`}
            >
                {activeBar}
                <LinkComponent
                    href={linkHref}
                    {...(LinkComponent === Link ? { prefetch: "hover" } : {})}
                    target={target}
                    rel={rel}
                    aria-current={isActive ? "page" : undefined}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 pl-3 pr-1 text-sm font-medium focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40"
                    onClick={handleClick}
                    title={shortcutIndex ? `${title} (Alt+${shortcutIndex})` : title}
                    {...props}
                >
                    <span
                        className={`shrink-0 ${
                            isActive ? "text-primary-600 dark:text-primary-400" : ""
                        }`}
                    >
                        {icon}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">{title}</span>
                </LinkComponent>
                <button
                    type="button"
                    onClick={handleFavoriteToggle}
                    className="mr-2 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40"
                    aria-label={isFav ? `Hapus ${title} dari favorit` : `Tambah ${title} ke favorit`}
                    aria-pressed={isFav}
                    title={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                >
                    {isFav ? (
                        <IconHeartFilled size={16} className="text-danger-500" />
                    ) : (
                        <IconHeart size={16} className="text-slate-400" />
                    )}
                </button>
            </div>
        );
    }

    // Collapsed sidebar
    if (isStaticOrExternal) {
        return (
            <a
                href={href}
                target={target}
                rel={rel}
                className={`
                mx-2 flex justify-center rounded-xl py-3
                transition-colors duration-200
                ${
                    isActive
                        ? "velora-active-pill text-slate-900 dark:text-slate-50"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70"
                }
                relative group
            `}
                title={shortcutIndex ? `${title} (Alt+${shortcutIndex})` : title}
                aria-label={title}
                aria-current={isActive ? "page" : undefined}
                onClick={handleClick}
                {...props}
            >
                {activeBar}
                {icon}
                {isFav && (
                    <IconHeartFilled size={12} className="absolute top-1 right-1 text-danger-500" />
                )}
            </a>
        );
    }

    return (
        <Link
            href={linkHref}
            prefetch="hover"
            target={target}
            rel={rel}
            className={`
                mx-2 flex justify-center rounded-xl py-3
                transition-colors duration-200
                ${
                    isActive
                        ? "velora-active-pill text-slate-900 dark:text-slate-50"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70"
                }
                relative group
            `}
            title={shortcutIndex ? `${title} (Alt+${shortcutIndex})` : title}
            aria-label={title}
            aria-current={isActive ? "page" : undefined}
            onClick={handleClick}
            {...props}
        >
            {activeBar}
            {icon}
            {isFav && (
                <IconHeartFilled size={12} className="absolute top-1 right-1 text-danger-500" />
            )}
        </Link>
    );
}
