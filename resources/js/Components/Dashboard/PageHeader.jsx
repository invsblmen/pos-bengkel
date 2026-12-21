import { Link } from "@inertiajs/react";
import { IconArrowRight } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { handleSpotlightMove } from "@/Utils/veloraSpotlight";

// Header halaman modul (Paket 1B): panel ringkas beraurora dengan
// garis beam gradien di tepi atas, judul solid dan satu kalimat
// konteks di kiri, aksi halaman di kanan. Padding rapat agar tinggi
// panel tidak membengkak dibanding header tanpa kotak sebelumnya.
export function PageHeader({ title, description, wrapDescription = false, children }) {
    return (
        <div className="velora-header-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 sm:px-5">
            <div className="relative min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {title}
                </h1>
                {description && (
                    <p title={description} className={`mt-0.5 max-w-3xl text-[13px] leading-5 text-slate-600 dark:text-slate-300 ${wrapDescription ? "wrap-break-word" : "line-clamp-2"}`}>
                        {description}
                    </p>
                )}
            </div>
            {children && (
                <div className="relative flex flex-wrap items-center gap-2">{children}</div>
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

// Chip gradien per tone; stop cukup gelap untuk titik putih.
const chipTones = {
    // Warning digelapkan satu tingkat: titik putih di atas warning-500
    // hanya 2,15:1; 700 ke 600 memberi minimal 3,19:1 di kedua ujung.
    warning: "from-warning-700 to-warning-600",
    primary: "from-primary-600 to-accent-700 dark:from-primary-500 dark:to-accent-600",
    accent: "from-accent-700 to-primary-600 dark:from-accent-600 dark:to-primary-500",
    success: "from-success-700 to-accent-700 dark:from-success-600 dark:to-accent-600",
    danger: "from-danger-600 to-warning-600 dark:from-danger-500 dark:to-warning-500",
    slate: "from-slate-600 to-slate-500 dark:from-slate-500 dark:to-slate-600",
};

// Bagian bersama StatTile dan tile antrean Dashboard utama:
// chip titik status gradien per tone (pola resmi tile KPI, tanpa
// glyph ikon) dan angka gradien di atas nol; hanya nol yang
// meredup, nilai negatif tampil penuh sebagai keadaan yang perlu dilihat.
export function StatTileChip({ tone = "slate", count = 0, dimDot = true }) {
    return (
        <span
            aria-hidden="true"
            className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-linear-to-br text-white shadow-[0_6px_16px_-6px_rgba(79,70,229,0.55)] ${chipTones[tone] || chipTones.slate} ${count === 0 ? "opacity-60" : ""}`}
        >
            <span className={`h-2 w-2 rounded-full bg-white ${dimDot && count === 0 ? "opacity-70" : ""}`} />
        </span>
    );
}

export function StatTileNumber({ count = 0, display, truncate = true }) {
    // Angka uang panjang solid gelap agar tetap terbaca; gradien
    // hanya angka pendek di atas nol. Nol slate-600/slate-300 (AA).
    const longValue = String(display).length >= 13;
    return (
        <span
            title={display}
            className={`mt-2 block ${truncate ? "truncate " : ""}${longValue ? "text-xl" : "text-2xl"} font-semibold tracking-tight tabular-nums ${
                count === 0
                    ? "text-slate-600 dark:text-slate-300"
                    : longValue || count < 0
                      ? "text-slate-900 dark:text-slate-50"
                      : "velora-gradient-text"
            }`}
        >
            {display}
        </span>
    );
}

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
    reserveTitle = false,
    reserveSubtitle = false,
}) {
    const count = Number(value) || 0;
    const display =
        format === "currency" ? formatCurrency(count) : formatNumber(count);
    const interactive = Boolean(href || onClick);
    const content = (
        <>
            {/* Chip selalu rata atas; area judul/subjudul dicadangkan dua
                baris (sm ke atas) hanya bila strip yang sama memang punya
                judul/subjudul panjang, agar chip dan angka sejajar antar
                kartu sebaris tanpa membuat strip pendek membengkak.
                Judul membungkus, tidak dielipsis. */}
            <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-start gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                    <StatTileChip tone={tone} count={count} />
                    <span title={title} className={`line-clamp-2 pt-[7px] leading-tight ${reserveTitle ? "sm:min-h-[calc(2.5em+7px)]" : ""}`}>
                        {title}
                    </span>
                </span>
                {interactive && (
                    <IconArrowRight
                        size={16}
                        aria-hidden="true"
                        className="mt-2 flex-none text-slate-400"
                    />
                )}
            </span>
            <StatTileNumber count={count} display={display} />
            {subtitle && (
                <span className={`mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-300 ${reserveSubtitle ? "sm:min-h-10" : ""}`}>
                    {subtitle}
                    {detail ? ` · ${detail}` : ""}
                </span>
            )}
        </>
    );
    const className = `velora-layered block h-full w-full rounded-xl border bg-white p-4 text-left dark:bg-slate-900 ${
        active
            ? "velora-active-pill border-primary-300 ring-1 ring-primary-500/40 dark:border-primary-700"
            : "border-slate-200 dark:border-slate-800"
    }`;
    if (href) {
        return (
            <Link
                href={href}
                onPointerMove={handleSpotlightMove}
                className={`${className} velora-card-hover velora-spotlight focus:outline-hidden focus:ring-2 focus:ring-primary-500/40`}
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
                onPointerMove={handleSpotlightMove}
                aria-pressed={active}
                className={`${className} velora-card-hover velora-spotlight focus:outline-hidden focus:ring-2 focus:ring-primary-500/40`}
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
              ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            : items.length === 3
              ? "sm:grid-cols-3"
              : "sm:grid-cols-2 xl:grid-cols-4";
    // Perkiraan karakter per baris pada lebar tile xl menurut jumlah
    // kolom; reserve hanya bila ada judul/subjudul yang akan membungkus.
    const titleChars = items.length >= 6 ? 14 : items.length === 5 ? 18 : items.length === 3 ? 34 : 22;
    const subtitleChars = items.length >= 6 ? 20 : items.length === 5 ? 26 : items.length === 3 ? 48 : 32;
    const reserveTitle = items.some((item) => String(item.title || "").length > titleChars);
    const reserveSubtitle = items.some(
        (item) => `${item.subtitle || ""}${item.detail ? ` · ${item.detail}` : ""}`.length > subtitleChars,
    );
    return (
        <div className={`grid gap-3 ${columns}`}>
            {items.map((item) => (
                <StatTile
                    key={item.title}
                    {...item}
                    reserveTitle={reserveTitle}
                    reserveSubtitle={reserveSubtitle}
                />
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
                    <span className="block max-w-md text-xs leading-4 text-slate-500 dark:text-slate-400">
                        {hint}
                    </span>
                )}
            </span>
            <span
                className={`flex max-w-[55%] flex-none items-center gap-1 whitespace-nowrap tabular-nums ${
                    count === 0
                        ? "text-sm font-medium text-slate-600 dark:text-slate-300"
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
            className={`${className} rounded-lg transition-colors duration-150 hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60`}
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
