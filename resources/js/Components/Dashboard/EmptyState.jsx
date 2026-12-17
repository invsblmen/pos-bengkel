import { IconDatabaseOff } from "@tabler/icons-react";

// Keadaan kosong satu pola untuk daftar dan kartu: ikon dalam lingkaran
// netral beraksen sangat tipis, penjelasan bahasa lapangan, dan paling
// banyak satu aksi berikutnya dari pemanggil. Perilaku aksi (reset
// saringan, buat data) tetap milik halaman.
export default function EmptyState({
    icon: Icon = IconDatabaseOff,
    title,
    description,
    action,
    className = "py-10",
}) {
    return (
        <div
            className={`flex flex-col items-center justify-center px-4 text-center ${className}`}
        >
            <span
                aria-hidden="true"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-gradient-to-br from-primary-50 to-accent-50 text-slate-500 dark:border-slate-800 dark:from-primary-950/40 dark:to-accent-950/30 dark:text-slate-400"
            >
                <Icon size={24} strokeWidth={1.5} />
            </span>
            <h3 className="mt-4 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {title}
            </h3>
            {description && (
                <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    {description}
                </p>
            )}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}
