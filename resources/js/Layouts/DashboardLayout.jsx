import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePage } from "@inertiajs/react";
import Sidebar from "@/Components/Dashboard/Sidebar";
import Navbar from "@/Components/Dashboard/Navbar";
const CommandPalette = React.lazy(() => import("@/Components/Dashboard/CommandPalette"));
import toast from "react-hot-toast";
import MotionToaster from "@/Components/Dashboard/MotionToaster";
import useCommandPalette from "@/Hooks/useCommandPalette";
import { useTheme } from "@/Context/ThemeSwitcherContext";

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
    const mainRef = useRef(null);
    // Kontainer gulir shell persisten antarhalaman; Inertia hanya
    // me-reset gulir jendela. Reset hanya saat path berubah agar
    // ganti filter/query di halaman yang sama tidak melompat.
    useEffect(() => {
        mainRef.current?.scrollTo({ top: 0 });
    }, [pagePath]);
    const lastFlashRef = useRef('');
    useEffect(() => {
        const key = `${flash?.success || ''}|${flash?.error || ''}|${flash?.warning || ''}`;
        if (!key.replaceAll('|', '') || key === lastFlashRef.current) return;
        lastFlashRef.current = key;
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
        if (flash?.warning) toast(flash.warning);
    }, [flash?.success, flash?.error, flash?.warning]);

    const [sidebarOpen, setSidebarOpen] = useState(
        localStorage.getItem("sidebarOpen") === "true"
    );
    const { paletteOpen, openPalette, closePalette } = useCommandPalette();

    useEffect(() => {
        localStorage.setItem("sidebarOpen", sidebarOpen);
    }, [sidebarOpen]);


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
                        onOpenSearch={openPalette}
                    />
                    {paletteOpen && (
                        <React.Suspense fallback={null}>
                            <CommandPalette open={paletteOpen} onClose={closePalette} />
                        </React.Suspense>
                    )}
                    {/* overflow-x-clip: drift aurora dashboard (scale/translate)
                        tidak boleh membuat scrollbar horizontal; clip tidak
                        membuat kontainer gulir baru sehingga sticky tetap jalan. */}
                    <main ref={mainRef} className="relative isolate flex-1 overflow-x-clip overflow-y-auto">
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
                <MotionToaster />
            </div>
        </DashboardLayoutContext.Provider>
    );
}
