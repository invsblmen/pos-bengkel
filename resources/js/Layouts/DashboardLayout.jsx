import React, { createContext, useContext, useEffect, useState } from "react";
import Sidebar from "@/Components/Dashboard/Sidebar";
import Navbar from "@/Components/Dashboard/Navbar";
import { Toaster } from "react-hot-toast";
import { useTheme } from "@/Context/ThemeSwitcherContext";

const DashboardLayoutContext = createContext(false);

export default function DashboardLayout({ children }) {
    const alreadyInsideDashboardLayout = useContext(DashboardLayoutContext);
    const { darkMode, themeSwitcher } = useTheme();

    const [sidebarOpen, setSidebarOpen] = useState(
        localStorage.getItem("sidebarOpen") === "true"
    );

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
                    />
                    <main className="flex-1 overflow-y-auto">
                        <div className="w-full py-6 px-4 md:px-6 lg:px-8 pb-20 md:pb-6">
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
