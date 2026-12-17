import { Link } from "@inertiajs/react";
import { IconArrowRight } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";

// Header halaman modul: judul dan satu kalimat konteks di kiri,
// aksi halaman di kanan, tanpa kotak kartu besar.
export function PageHeader({ title, description, children }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <span aria-hidden="true" className="velora-accent-bar mb-2 block h-0.5 w-10 rounded-full" />
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {title}
                </h1>
                {description && (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {description}
                    </p>
                )}
            </div>
            {children && (
                <div className="flex flex-wrap items-center gap-2">{children}</div>
            )}
        </div>
    );
}

// Strip statistik padat pola dashboard utama: titik status hanya
// bila nilai di atas nol, nilai nol meredup, tile tetap tautan atau
// tombol filter persis perilaku lamanya.
const tones = {
    warning: "bg-warning-500",
    primary: "bg-primary-500",
    accent: "bg-accent-500",
    success: "bg-success-500",
    danger: "bg-danger-500",
    slate: "bg-slate-400 dark:bg-slate-500",
};

export function StatTile({
    title,
    value,
    subtitle,
    detail,
    tone = "slate",
    format = "number",
    href,
    onClick,
    active = false,
}) {
    const count = Number(value) || 0;
    const display =
        format === "currency" ? formatCurrency(count) : formatNumber(count);
    const interactive = Boolean(href || onClick);
    const content = (
        <>
            <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                    {count > 0 && (
                        <span
                            aria-hidden="true"
                            className={`h-2 w-2 flex-none rounded-full ${tones[tone] || tones.slate}`}
                        />
                    )}
                    <span className="truncate">{title}</span>
                </span>
                {interactive && (
                    <IconArrowRight
                        size={16}
                        aria-hidden="true"
                        className="flex-none text-slate-400"
                    />
                )}
            </span>
            <span
                className={`mt-2 block truncate text-2xl font-semibold tracking-tight tabular-nums ${
                    count > 0
                        ? "text-slate-900 dark:text-slate-50"
                        : "text-slate-500 dark:text-slate-400"
                }`}
            >
                {display}
            </span>
            {subtitle && (
                <span className="mt-1 block truncate text-xs text-slate-500 dark:text-slate-400">
                    {subtitle}
                    {detail ? ` · ${detail}` : ""}
                </span>
            )}
        </>
    );
    const className = `block w-full rounded-xl border bg-white p-4 text-left shadow-sm dark:bg-slate-900 ${
        active
            ? "border-slate-900 ring-1 ring-slate-900 dark:border-slate-50 dark:ring-slate-50"
            : "border-slate-200 dark:border-slate-800"
    }`;
    if (href) {
        return (
            <Link
                href={href}
                className={`${className} velora-card-hover velora-spotlight focus:outline-none focus:ring-2 focus:ring-primary-500/25`}
                aria-label={`${title}: ${display}${subtitle ? `. ${subtitle}` : ""}`}
            >
                {content}
            </Link>
        );
    }
    if (onClick) {
        return (
            <button
                type="button"
                onClick={onClick}
                aria-pressed={active}
                className={`${className} velora-card-hover velora-spotlight focus:outline-none focus:ring-2 focus:ring-primary-500/25`}
            >
                {content}
            </button>
        );
    }
    return <div className={className}>{content}</div>;
}

export function StatStrip({ items }) {
    const columns =
        items.length >= 6
            ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            : items.length === 5
              ? "sm:grid-cols-2 xl:grid-cols-5"
            : items.length === 3
              ? "sm:grid-cols-3"
              : "sm:grid-cols-2 xl:grid-cols-4";
    return (
        <div className={`grid gap-3 ${columns}`}>
            {items.map((item) => (
                <StatTile key={item.title} {...item} />
            ))}
        </div>
    );
}

// Satu kartu ringkasan berkelompok: label kiri, nilai tabular kanan,
// nol meredup tanpa warna. Untuk keuangan laporan dan kas.
export function SummaryRow({ label, hint, value, format = "currency", href, strong = false }) {
    const count = Number(value) || 0;
    const content = (
        <>
            <span className="min-w-0">
                <span
                    className={`block truncate text-sm ${
                        strong
                            ? "font-semibold text-slate-900 dark:text-slate-50"
                            : "text-slate-700 dark:text-slate-200"
                    }`}
                >
                    {label}
                </span>
                {hint && (
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {hint}
                    </span>
                )}
            </span>
            <span
                className={`flex flex-none items-center gap-1 tabular-nums ${
                    count === 0
                        ? "text-sm font-medium text-slate-500 dark:text-slate-400"
                        : strong
                          ? "text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                          : "text-sm font-medium text-slate-900 dark:text-slate-50"
                }`}
            >
                {format === "currency" ? formatCurrency(count) : formatNumber(count)}
                {href && (
                    <IconArrowRight size={14} aria-hidden="true" className="text-slate-400" />
                )}
            </span>
        </>
    );
    const className = "flex min-h-11 items-center justify-between gap-4 px-2 py-2";
    if (!href) return <div className={className}>{content}</div>;
    return (
        <Link
            href={href}
            className={`${className} rounded-lg transition-colors duration-150 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60`}
        >
            {content}
        </Link>
    );
}

export function SummaryGroup({ title, rows }) {
    const visible = rows.filter((row) => row.value !== undefined && row.value !== null);
    if (!visible.length) return null;
    return (
        <div>
            <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {title}
            </h3>
            <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800/70">
                {visible.map((row) => (
                    <SummaryRow key={row.label} {...row} />
                ))}
            </div>
        </div>
    );
}
