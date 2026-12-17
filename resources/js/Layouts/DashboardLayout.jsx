import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePage } from "@inertiajs/react";
import Sidebar from "@/Components/Dashboard/Sidebar";
import Navbar from "@/Components/Dashboard/Navbar";
import CommandPalette from "@/Components/Dashboard/CommandPalette";
import toast, { Toaster } from "react-hot-toast";
import { useTheme } from "@/Context/ThemeSwitcherContext";

const DashboardLayoutContext = createContext(false);

export default function DashboardLayout({ children }) {
    const alreadyInsideDashboardLayout = useContext(DashboardLayoutContext);
    const { darkMode, themeSwitcher } = useTheme();
    const { flash } = usePage().props;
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
                        <div aria-hidden="true" className="velora-shell-aurora absolute inset-x-0 top-0 -z-10 h-[430px]" />
                        <div className="relative w-full py-6 px-4 md:px-6 lg:px-8 pb-20 md:pb-6">
                            <Toaster
                                position="top-right"
                                toastOptions={{
                                    className: "text-sm",
                                    duration: 3000,
                                    success: { duration: 3000, ariaProps: { role: "status", "aria-live": "polite" } },
                                    error: { duration: 8000, ariaProps: { role: "alert", "aria-live": "assertive" } },
                                    style: {
                                        background: darkMode ? "#18181b" : "#fff",
                                        color: darkMode ? "#fafafa" : "#18181b",
                                        border: `1px solid ${darkMode ? "#27272a" : "#e4e4e7"}`,
                                        borderRadius: "8px",
                                        boxShadow: "0 8px 24px rgba(9, 9, 11, 0.12)",
                                    },
                                }}
                            />
                            {children}
                        </div>
                    </main>
                </div>
            </div>
        </DashboardLayoutContext.Provider>
    );
}
