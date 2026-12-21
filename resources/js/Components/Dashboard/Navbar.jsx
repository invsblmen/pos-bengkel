import React, { useEffect, useState } from "react";
import { usePage } from "@inertiajs/react";
import { IconMenu2, IconMoon, IconSun, IconSearch } from "@tabler/icons-react";
import AppLogo from "@/Components/AppLogo";
import AuthDropdown from "@/Components/Dashboard/AuthDropdown";
import Menu from "@/Utils/Menu";
import { getPageTitle } from "@/Utils/sidebarShortcuts";
import Notification from "@/Components/Dashboard/Notification";

export default function Navbar({ toggleSidebar, themeSwitcher, darkMode, onOpenSearch }) {
    const { auth } = usePage().props;
    const { url } = usePage();
    // PC bengkel Windows: label Ctrl+K, bukan simbol Command macOS.
    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
    const shortcutLabel = isMac ? "⌘K" : "Ctrl+K";
    const menuNavigation = Menu();

    // Get current page title
    const links = menuNavigation.flatMap((item) => item.details);
    const sublinks = links
        .filter((item) => item.hasOwnProperty("subdetails"))
        .flatMap((item) => item.subdetails);

    const getCurrentTitle = () => {
        // Judul eksplisit per route/href menu terpanjang lebih dulu;
        // urutan menu tidak lagi menentukan judul subhalaman SDMS.
        const pageTitle = getPageTitle(menuNavigation, url);
        if (pageTitle) return pageTitle;

        for (const link of links) {
            if (link.hasOwnProperty("subdetails")) {
                const activeSublink = sublinks.find((s) => s.active);
                if (activeSublink) return activeSublink.title;
            } else if (link.active) {
                return link.title;
            }
        }
        return "Dashboard";
    };

    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 768);
        window.addEventListener("resize", handleResize);
        handleResize();
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    return (
        <header
            className="velora-glass-bar sticky top-0 z-30 h-16 flex items-center justify-between px-4 md:px-6
            border-b border-slate-200/80 dark:border-slate-800/80
            print:hidden
            transition-colors duration-200"
        >
            {/* Left Section */}
            <div className="flex items-center gap-4">
                {/* Sidebar Toggle */}
                <button
                    data-toggle-sidebar
                    onClick={toggleSidebar}
                    className="hidden md:flex p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                    title="Toggle Sidebar (Alt+T)"
                >
                    <IconMenu2 size={20} strokeWidth={1.5} />
                </button>

                {/* Mobile Logo */}
                <div className="md:hidden">
                    <AppLogo boxClass="h-7 w-7 rounded-lg" iconSize={16} textClass="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50" />
                </div>

                {/* Current Page Title */}
                <div className="hidden md:flex items-center">
                    <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mr-4" />
                    <h1 className="text-base font-medium tracking-tight text-slate-900 dark:text-slate-50">
                        {getCurrentTitle()}
                    </h1>
                </div>
            </div>

            {/* Right Section */}
            <div className="flex items-center gap-2">
                {/* Pencarian global Cmd+K */}
                <button
                    onClick={onOpenSearch}
                    className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-primary-200/70 bg-white/70 px-3 text-sm text-slate-600 shadow-xs backdrop-blur-sm transition-[background-color,border-color,box-shadow] duration-200 hover:border-primary-300 hover:bg-primary-50/80 hover:text-slate-900 hover:shadow-[0_8px_20px_-10px_rgba(79,70,229,0.45)] focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-primary-800/60 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-primary-700 dark:hover:bg-primary-950/50 dark:hover:text-slate-50"
                    title={`Cari nopol, nama, nomor order, kode part, atau menu (${shortcutLabel})`}
                    aria-label="Buka pencarian global"
                >
                    <IconSearch size={18} strokeWidth={1.5} />
                    <span className="hidden lg:inline">Cari</span>
                    <kbd className="hidden rounded-sm border border-slate-200 bg-white/70 px-1.5 py-0.5 text-xs text-slate-600 sm:inline dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                        {shortcutLabel}
                    </kbd>
                </button>

                {/* Theme Toggle */}
                <button
                    onClick={themeSwitcher}
                    className="p-2.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                    title={darkMode ? "Light Mode" : "Dark Mode"}
                >
                    {darkMode ? (
                        <IconSun
                            size={20}
                            strokeWidth={1.5}
                            className="text-warning-500"
                        />
                    ) : (
                        <IconMoon size={20} strokeWidth={1.5} />
                    )}
                </button>

                {/* Notifications */}
                <Notification />

                {/* Divider */}
                <div className="w-px h-8 bg-slate-200 dark:bg-slate-700 mx-1" />

                {/* User Dropdown */}
                <AuthDropdown auth={auth} isMobile={isMobile} />
            </div>
        </header>
    );
}
