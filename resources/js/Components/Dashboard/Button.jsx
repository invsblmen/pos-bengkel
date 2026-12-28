import { Link, useForm, router } from "@inertiajs/react";
import React from "react";
import Swal from "sweetalert2";

export default function Button({
    className,
    icon,
    label,
    type,
    href,
    added,
    url,
    id,
    loading,
    variant,
    pressFeedback = false,
    confirmText,
    ...props
}) {
    const { delete: destroy } = useForm();

    const deleteData = async (url) => {
        const result = await Swal.fire({
            title: "Hapus Data?",
            text: confirmText || "Data yang dihapus tidak dapat dikembalikan!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#71717a",
            confirmButtonText: "Ya, Hapus!",
            cancelButtonText: "Batal",
        });

        if (!result.isConfirmed) return;

        destroy(url, {
            onSuccess: (page) => {
                Swal.fire({
                    title: "Berhasil!",
                    text: page.props?.flash?.success || "Data berhasil dihapus!",
                    icon: "success",
                    showConfirmButton: false,
                    timer: 1500,
                });
                router.reload();
            },
            onError: (errors) => {
                Swal.fire({
                    title: "Tidak Bisa Dihapus",
                    text: Object.values(errors || {}).flat()[0] || "Gagal menghapus data",
                    icon: "error",
                });
                router.reload();
            },
            // Kegagalan non-validasi (403/500/jaringan) juga harus
            // bereaksi, bukan tombol yang terlihat mati.
            onHttpException: () => {
                Swal.fire({
                    title: "Tidak Bisa Dihapus",
                    text: "Server menolak atau gagal memproses hapus. Coba lagi, atau periksa izin akun.",
                    icon: "error",
                });
            },
            onNetworkError: () => {
                Swal.fire({
                    title: "Tidak Bisa Dihapus",
                    text: "Jaringan gagal saat menghapus. Coba lagi.",
                    icon: "error",
                });
            },
        });
    };

    // Paket Gerak Halus: feedback tekan hanya tombol utama yang
    // menyatakannya eksplisit lewat pressFeedback, scale 0.98
    // selama 150ms, target klik tidak berubah. Tombol kecil
    // berulang (edit/hapus/modal) dan kontrol kasir tetap diam
    // karena tidak memasang prop ini.
    const baseStyles = `inline-flex items-center justify-center gap-2 font-medium shadow-xs transition-[color,background-color,border-color,transform] duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 ${
        pressFeedback ? "motion-safe:active:scale-[0.98]" : ""
    }`;
    const sizeStyles = "min-h-10 px-4 py-2.5 text-sm rounded-lg";
    const smallStyles = "min-h-10 min-w-10 px-3 py-2 text-sm rounded-lg";
    // Varian netral rasa shadcn. Pemanggil lama yang sudah memberi warna
    // lewat className tidak ditimpa; tombol tanpa className menjadi
    // tombol utama netral, bukan transparan seperti sebelumnya.
    const variantStyles = {
        primary:
            "bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white",
        outline:
            "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
        ghost:
            "text-slate-700 shadow-none hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800",
        danger:
            "bg-danger-600 text-white hover:bg-danger-700 dark:bg-danger-600 dark:hover:bg-danger-500",
    };
    const colorStyles = variant
        ? variantStyles[variant] || variantStyles.primary
        : className
          ? ""
          : variantStyles.primary;
    const buttonClassName = (size) =>
        `${baseStyles} ${size} ${colorStyles} ${className || ""}`;

    return (
        <>
            {type === "link" && (
                <Link
                    href={href}
                    className={buttonClassName(sizeStyles)}
                >
                    {icon}{" "}
                    <span
                        className={`${added === true ? "hidden lg:block" : ""}`}
                    >
                        {label}
                    </span>
                </Link>
            )}
            {type === "button" && (
                <button
                    className={buttonClassName(sizeStyles)}
                    disabled={loading}
                    {...props}
                >
                    {loading ? (
                        <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                    ) : icon}
                    {" "}
                    <span
                        className={`${added === true ? "hidden md:block" : ""}`}
                    >
                        {label}
                    </span>
                </button>
            )}
            {type === "submit" && (
                <button
                    type="submit"
                    className={buttonClassName(sizeStyles)}
                    disabled={loading}
                    {...props}
                >
                    {loading ? (
                        <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                    ) : icon}
                    {" "}
                    <span
                        className={`${added === true ? "hidden lg:block" : ""}`}
                    >
                        {label}
                    </span>
                </button>
            )}
            {type === "delete" && (
                <button
                    onClick={() => deleteData(url)}
                    className={buttonClassName(smallStyles)}
                    {...props}
                >
                    {icon} {label && <span>{label}</span>}
                </button>
            )}
            {type === "modal" && (
                <button
                    className={buttonClassName(smallStyles)}
                    {...props}
                >
                    {icon}
                </button>
            )}
            {type === "edit" && (
                <Link
                    href={href}
                    className={buttonClassName(smallStyles)}
                    {...props}
                >
                    {icon}
                </Link>
            )}
            {type === "bulk" && (
                <button
                    {...props}
                    className={buttonClassName(sizeStyles)}
                >
                    {icon}{" "}
                    <span
                        className={`${added === true ? "hidden lg:block" : ""}`}
                    >
                        {label}
                    </span>
                </button>
            )}
        </>
    );
}
