import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePage } from "@inertiajs/react";
import Sidebar from "@/Components/Dashboard/Sidebar";
import Navbar from "@/Components/Dashboard/Navbar";
import CommandPalette from "@/Components/Dashboard/CommandPalette";
import toast, { Toaster } from "react-hot-toast";
import { IconAlertCircle, IconCircleCheck, IconLoader2 } from "@tabler/icons-react";
import { useTheme } from "@/Context/ThemeSwitcherContext";

// Toast dirender sendiri agar geraknya mengikuti Paket Gerak Halus
// (masuk 220ms, keluar 160ms, hanya transform/opacity), bukan
// animasi bawaan react-hot-toast yang masuk 350ms skala 0.6 dan
// keluar 400ms. Isi, durasi, urutan, dan perilaku klik tidak berubah.
function MotionToast({ toast: item, darkMode }) {
    const icon =
        item.type === "success" ? (
            <IconCircleCheck size={20} strokeWidth={1.8} className="shrink-0 text-success-600 dark:text-success-400" aria-hidden="true" />
        ) : item.type === "error" ? (
            <IconAlertCircle size={20} strokeWidth={1.8} className="shrink-0 text-danger-600 dark:text-danger-400" aria-hidden="true" />
        ) : item.type === "loading" ? (
            <IconLoader2 size={20} strokeWidth={1.8} className="shrink-0 animate-spin text-slate-500 dark:text-slate-400" aria-hidden="true" />
        ) : null;

    return (
        <div
            {...item.ariaProps}
            className={`${item.visible ? "motion-toast-enter" : "motion-toast-exit"} pointer-events-auto flex max-w-[350px] items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-[0_8px_24px_rgba(9,9,11,0.12)] ${
                darkMode
                    ? "border-slate-800 bg-slate-900 text-slate-50"
                    : "border-slate-200 bg-white text-slate-900"
            }`}
        >
            {icon}
            <span className="min-w-0 whitespace-pre-line">
                {typeof item.message === "function" ? item.message(item) : item.message}
            </span>
        </div>
    );
}

const DashboardLayoutContext = createContext(false);

export default function DashboardLayout({ children }) {
    const alreadyInsideDashboardLayout = useContext(DashboardLayoutContext);
    const { darkMode, themeSwitcher } = useTheme();
    const { url, props } = usePage();
    const { flash } = props;
    // Kunci animasi masuk per path: perpindahan halaman beranimasi,
    // reload sebagian dan ganti query/filter di halaman yang sama
    // tidak mengulang animasi atau mengutak-atik isian formulir.
    const pagePath = url.split("?")[0];
    const lastFlashRef = useRef('');
    useEffect(() => {
        const key = `${flash?.success || ''}|${flash?.error || ''}`;
        if (!key.replace('|', '') || key === lastFlashRef.current) return;
        lastFlashRef.current = key;
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash?.success, flash?.error]);

    const [sidebarOpen, setSidebarOpen] = useState(
        localStorage.getItem("sidebarOpen") === "true"
    );
    const [paletteOpen, setPaletteOpen] = useState(false);

    useEffect(() => {
        localStorage.setItem("sidebarOpen", sidebarOpen);
    }, [sidebarOpen]);

    // Cmd+K / Ctrl+K membuka palet pencarian global dari mana saja,
    // termasuk saat mengetik di formulir; Alt+S diarahkan ke palet
    // yang sama lewat event dari useKeyboardShortcuts.
    useEffect(() => {
        const handleKeyDown = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setPaletteOpen((previous) => !previous);
            }
        };
        const openPalette = () => setPaletteOpen(true);
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("open-command-palette", openPalette);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("open-command-palette", openPalette);
        };
    }, []);

    const toggleSidebar = () => setSidebarOpen((previous) => !previous);

    if (alreadyInsideDashboardLayout) {
        return children;
    }

    return (
        <DashboardLayoutContext.Provider value={true}>
            <div className="h-screen overflow-hidden flex bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
                <Sidebar sidebarOpen={sidebarOpen} />
                <div className="flex-1 flex flex-col h-screen overflow-hidden">
                    <Navbar
                        toggleSidebar={toggleSidebar}
                        themeSwitcher={themeSwitcher}
                        darkMode={darkMode}
                        onOpenSearch={() => setPaletteOpen(true)}
                    />
                    <CommandPalette
                        open={paletteOpen}
                        onClose={() => setPaletteOpen(false)}
                    />
                    <main className="relative isolate flex-1 overflow-y-auto">
                        <div
                            aria-hidden="true"
                            className={`velora-shell-aurora absolute inset-x-0 top-0 -z-10 h-[430px] ${pagePath === "/dashboard" ? "velora-shell-aurora-drift" : ""}`}
                        />
                        <div className="relative w-full py-6 px-4 md:px-6 lg:px-8 pb-20 md:pb-6">
                            <div key={pagePath} className="motion-page-enter">
                                {children}
                            </div>
                        </div>
                    </main>
                </div>
                <Toaster
                    position="top-right"
                    toastOptions={{
                        duration: 3000,
                        removeDelay: 200,
                        success: { duration: 3000, ariaProps: { role: "status", "aria-live": "polite" } },
                        error: { duration: 8000, ariaProps: { role: "alert", "aria-live": "assertive" } },
                    }}
                >
                    {(item) => <MotionToast toast={item} darkMode={darkMode} />}
                </Toaster>
            </div>
        </DashboardLayoutContext.Provider>
    );
}
