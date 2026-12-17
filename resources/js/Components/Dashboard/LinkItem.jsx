import React, { useMemo } from "react";
import { Link, usePage } from "@inertiajs/react";
import { useSidebar } from "@/Context/SidebarContext";
import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import Menu from "@/Utils/Menu";
import {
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
    const isActive = comparableHref
        ? comparableHref === '/dashboard'
            ? currentPath === '/dashboard'
            : currentPath === comparableHref ||
              currentPath.startsWith(`${comparableHref}/`)
        : false;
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
    const menuItems = Menu();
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
        if (isStaticOrExternal) {
            return (
                <a
                    href={href}
                    target={target}
                    rel={rel}
                    className={`${baseClasses} ${activeClasses} mx-2 rounded-lg px-3 py-2.5 text-sm font-medium`}
                    onClick={handleClick}
                    title={shortcutIndex ? `${title} (Alt+${shortcutIndex})` : title}
                    {...props}
                >
                    <span
                        className={
                            isActive ? "text-primary-600 dark:text-primary-400" : ""
                        }
                    >
                        {icon}
                    </span>
                    {activeBar}
                    <span className="flex-1 leading-snug">{title}</span>
                    <button
                        onClick={handleFavoriteToggle}
                        className="-my-1 inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                        aria-label={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                        title={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                    >
                        {isFav ? (
                            <IconHeartFilled size={16} className="text-danger-500" />
                        ) : (
                            <IconHeart size={16} className="text-slate-400" />
                        )}
                    </button>
                </a>
            );
        }

        return (
            <Link
                href={linkHref}
                prefetch="hover"
                target={target}
                rel={rel}
                className={`${baseClasses} ${activeClasses} mx-2 rounded-lg px-3 py-2.5 text-sm font-medium`}
                onClick={handleClick}
                title={shortcutIndex ? `${title} (Alt+${shortcutIndex})` : title}
                {...props}
            >
                <span
                    className={
                        isActive ? "text-primary-600 dark:text-primary-400" : ""
                    }
                >
                    {icon}
                </span>
                {activeBar}
                    <span className="flex-1 leading-snug">{title}</span>
                <button
                    onClick={handleFavoriteToggle}
                    className="-my-1 inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                    aria-label={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                        title={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                >
                    {isFav ? (
                        <IconHeartFilled size={16} className="text-danger-500" />
                    ) : (
                        <IconHeart size={16} className="text-slate-400" />
                    )}
                </button>
            </Link>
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
