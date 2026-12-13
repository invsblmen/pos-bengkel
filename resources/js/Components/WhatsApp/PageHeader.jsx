import React from "react";

/**
 * Kepala halaman bersama untuk seluruh area WhatsApp.
 * Kiri: judul + deskripsi. Kanan: aksi (children), aksi utama netral
 * diletakkan paling kanan oleh halaman pemanggil.
 */
export default function PageHeader({ title, description, icon, children }) {
    return (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
                <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">
                    {icon ? (
                        <span aria-hidden="true" className="flex shrink-0 items-center">
                            {icon}
                        </span>
                    ) : null}
                    {title}
                </h1>
                {description ? (
                    <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{description}</p>
                ) : null}
            </div>
            {children ? (
                <div className="flex flex-wrap items-center gap-2">{children}</div>
            ) : null}
        </div>
    );
}
