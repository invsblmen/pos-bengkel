import { Toaster } from "react-hot-toast";
import { IconAlertCircle, IconCircleCheck, IconLoader2 } from "@tabler/icons-react";
import { useTheme } from "@/Context/ThemeSwitcherContext";

// Toast dirender sendiri agar geraknya mengikuti Paket Gerak Halus
// (masuk 220ms, keluar 160ms, hanya transform/opacity), bukan
// animasi bawaan react-hot-toast yang masuk 350ms skala 0.6 dan
// keluar 400ms. Isi, durasi, urutan, dan perilaku klik tidak berubah.
// Dipakai bersama DashboardLayout dan ServiceOrderLayout.
// Peran live region diturunkan dari tipe toast di sini: ariaProps
// bawaan react-hot-toast selalu status/polite dan menimpa opsi
// per tipe di Toaster, jadi error tidak pernah menjadi alert
// bila hanya mengandalkan toastOptions.
function MotionToast({ toast: item, darkMode }) {
    const ariaProps =
        item.type === "error"
            ? { role: "alert", "aria-live": "assertive" }
            : item.type === "success" || item.type === "loading"
              ? { role: "status", "aria-live": "polite" }
              : item.ariaProps;
    const icon =
        item.type === "success" ? (
            <IconCircleCheck size={20} strokeWidth={1.8} className="shrink-0 text-success-600 dark:text-success-400" aria-hidden="true" />
        ) : item.type === "error" ? (
            <IconAlertCircle size={20} strokeWidth={1.8} className="shrink-0 text-danger-600 dark:text-danger-400" aria-hidden="true" />
        ) : item.type === "loading" ? (
            <IconLoader2 size={20} strokeWidth={1.8} className="shrink-0 animate-spin motion-reduce:animate-none text-slate-500 dark:text-slate-400" aria-hidden="true" />
        ) : null;

    return (
        <div
            {...ariaProps}
            className={`${item.visible ? "motion-toast-enter" : "motion-toast-exit"} pointer-events-auto flex max-w-[min(350px,calc(100vw-2rem))] items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-[0_8px_24px_rgba(9,9,11,0.12)] ${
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

export default function MotionToaster() {
    const { darkMode } = useTheme();

    return (
        <Toaster
            position="top-right"
            toastOptions={{
                duration: 3000,
                removeDelay: 200,
                success: { duration: 3000 },
                error: { duration: 8000 },
            }}
        >
            {(item) => <MotionToast toast={item} darkMode={darkMode} />}
        </Toaster>
    );
}
