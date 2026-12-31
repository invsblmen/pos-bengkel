import { Head, Link, usePage } from "@inertiajs/react";
import { useState } from "react";
import {
    IconAlertTriangle,
    IconArrowRight,
    IconCalendarEvent,
    IconClock,
    IconCoin,
    IconPackage,
    IconTool,
    IconUser,
} from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { formatPlate } from "@/Utils/plate";
import EmptyState from "@/Components/Dashboard/EmptyState";
import { StatTileChip, StatTileNumber } from "@/Components/Dashboard/PageHeader";
import { toDisplayDateLong, toDisplayDateTime, toDisplayTime } from "@/Utils/datetime";

// Strip KPI hari ini: padat, titik status hanya bila ada isi,
// nilai nol meredup agar yang mendesak yang menonjol. Angka selalu diam.
function QueueTile({ title, value, display, subtitle, detail, tone = "slate", href }) {
    const count = Number(value) || 0;
    const content = (
        <>
            {/* Sama seperti StatTile: chip rata atas, area judul dua baris
                dicadangkan (sm ke atas) dan subjudul dua baris, agar kartu
                sebaris sama tinggi dan angkanya sejajar. */}
            <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-start gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                    <StatTileChip tone={tone} count={count} dimDot={false} />
                    <span className="line-clamp-2 pt-[7px] leading-tight sm:min-h-[calc(2.5em+7px)]">
                        {title}
                    </span>
                </span>
                {href && (
                    <IconArrowRight
                        size={16}
                        aria-hidden="true"
                        className="mt-2 flex-none text-slate-400"
                    />
                )}
            </span>
            <StatTileNumber count={count} display={display ?? formatNumber(count)} truncate={false} />
            <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-300">
                {subtitle}
                {detail ? ` · ${detail}` : ""}
            </span>
        </>
    );
    const className =
        "block h-full rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900";
    if (!href) return <div className={className}>{content}</div>;
    return (
        <Link
            href={href}
            className={`${className} transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:hover:bg-slate-800/60`}
            aria-label={`${title}: ${display ?? formatNumber(count)}. ${subtitle}`}
        >
            {content}
        </Link>
    );
}

function ListCard({ title, subtitle, icon: Icon, action, children }) {
    return (
        <section className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {title}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{subtitle}</p>
                    </div>
                </div>
                {action}
            </div>
            <div className="p-4">{children}</div>
        </section>
    );
}

// Satu kartu keuangan berkelompok: label kiri, nilai tabular kanan,
// baris tetap tautan bila pengguna berhak membuka tujuannya.
function FinanceRow({ label, hint, value, format = "currency", href, strong = false }) {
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
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {hint}
                    </span>
                )}
            </span>
            <span
                className={`flex flex-none items-center gap-1 tabular-nums ${
                    strong
                        ? "text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                        : count === 0
                          ? "text-sm font-medium text-slate-500 dark:text-slate-400"
                          : "text-sm font-medium text-slate-900 dark:text-slate-50"
                }`}
            >
                {format === "currency" ? formatCurrency(value) : formatNumber(value)}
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
            className={`${className} rounded-lg transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60`}
        >
            {content}
        </Link>
    );
}

function FinanceGroup({ title, rows }) {
    const visible = rows.filter((row) => row.value !== undefined && row.value !== null);
    if (!visible.length) return null;
    return (
        <div>
            <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {title}
            </h3>
            <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800/70">
                {visible.map((row) => (
                    <FinanceRow key={row.label} {...row} />
                ))}
            </div>
        </div>
    );
}

const statusMeta = {
    pending: {
        label: "Menunggu",
        className:
            "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300",
    },
    in_progress: {
        label: "Dikerjakan",
        className:
            "border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300",
    },
    ready_to_pickup: {
        label: "Siap Diambil",
        className:
            "border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300",
    },
    ready_to_notify: {
        label: "Siap Diberitahu",
        className:
            "border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300",
    },
    waiting_pickup: {
        label: "Menunggu Diambil",
        className:
            "border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300",
    },
    scheduled: {
        label: "Terjadwal",
        className:
            "border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300",
    },
    confirmed: {
        label: "Dikonfirmasi",
        className:
            "border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300",
    },
};

function StatusBadge({ status }) {
    const meta = statusMeta[status] ?? {
        label: status,
        className:
            "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
    };
    return (
        <span
            className={`inline-flex flex-none items-center rounded-md border px-2 py-1 text-xs font-semibold ${meta.className}`}
        >
            {meta.label}
        </span>
    );
}

// Umur tunggu relatif agar kasir tidak menghitung tanggal sendiri.
// Mendesak: menunggu lebih dari 2 jam, atau status apa pun lewat sehari.
function waitingAge(since, status) {
    const started = new Date(since).getTime();
    if (Number.isNaN(started)) return { label: null, urgent: false };
    const minutes = Math.max(0, Math.floor((Date.now() - started) / 60000));
    const urgent = minutes >= 24 * 60 || (status === "pending" && minutes >= 120);
    if (minutes < 1) return { label: "baru saja", urgent };
    if (minutes < 60) return { label: `${minutes} mnt`, urgent };
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        const rest = minutes % 60;
        return { label: rest ? `${hours} jam ${rest} mnt` : `${hours} jam`, urgent };
    }
    const days = Math.floor(hours / 24);
    return { label: days === 1 ? "sejak kemarin" : `${days} hari`, urgent };
}

// Pemilih periode mengganti preset KPI yang berdimensi waktu; angka
// keadaan saat ini (antrean, saldo, tertunggak) tidak ikut berubah.
const dashboardPeriods = [
    { id: "hari-ini", label: "Hari Ini" },
    { id: "bulan-ini", label: "Bulan Ini" },
];

// Label rentang tegas per periode dari props start/end server, agar KPI
// periode tidak tertukar dengan angka keadaan saat ini.
const monthShort = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function formatRangeDate(iso, withMonth = true) {
    const [year, month, day] = String(iso ?? "").split("-").map(Number);
    if (!year || !month || !day) return "";
    return withMonth ? `${day} ${monthShort[month - 1]} ${year}` : `${day}`;
}
function periodRangeLabel(periodKey, start, end) {
    if (!start || !end) return "";
    if (start === end) return formatRangeDate(end);
    const sameMonth = start.slice(0, 7) === end.slice(0, 7);
    const range = sameMonth
        ? `${formatRangeDate(start, false)}–${formatRangeDate(end)}`
        : `${formatRangeDate(start).replace(/ \d{4}$/, "")}–${formatRangeDate(end)}`;
    return periodKey === "bulan-ini" ? `${range} · sampai hari ini` : range;
}

const PERIOD_STORAGE_KEY = "pos-bengkel-dashboard-period-v1";

function readStored(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function storeValue(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Penyimpanan lokal penuh/diblokir: pilihan tetap berlaku sesi ini.
    }
}

export default function Dashboard({ workshop = {}, finance: financeProp }) {
    const [periodKey, setPeriodKey] = useState(() => {
        const stored = readStored(PERIOD_STORAGE_KEY, "hari-ini");
        return dashboardPeriods.some((period) => period.id === stored) ? stored : "hari-ini";
    });
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canSeeManagerial = can("reports-access");

    // Nilai keuangan hanya tampil bila backend mengirimnya
    // (props lama/baru ditoleransi, angka tidak dikarang).
    const finance = financeProp ?? workshop?.finance ?? {};
    const financeValue = (...keys) => {
        for (const key of keys) {
            if (finance?.[key] !== undefined && finance?.[key] !== null) return finance[key];
            if (workshop?.[key] !== undefined && workshop?.[key] !== null) return workshop[key];
        }
        return undefined;
    };
    const priorityQueue = workshop?.priorityQueue ?? [];
    const todayAppointments = workshop?.todayAppointments ?? [];
    const urgentLowStockParts = workshop?.urgentLowStockParts ?? [];
    const today = workshop?.date;
    // Props periode dari server; bila belum ada, preset hari ini disusun
    // dari angka lama agar dashboard tidak pernah mengarang angka.
    const periodData = workshop?.periods?.[periodKey] ?? {
        label: "Hari Ini",
        start: today,
        completedOrders: workshop.completedOrdersToday,
        appointments: workshop.appointmentsToday,
        revenue: workshop.todayRevenue,
        serviceRevenue: workshop.todayServiceRevenue,
        partRevenue: workshop.todayPartRevenue,
        penerimaan: financeValue("penerimaanHariIni"),
        penerimaanTunai: financeValue("penerimaanTunaiHariIni") ?? workshop.cashInToday,
        penerimaanNonTunai: financeValue("penerimaanNonTunaiHariIni"),
        kembalian: financeValue("kembalianHariIni"),
    };
    const periodLabel = dashboardPeriods.find((period) => period.id === periodKey)?.label ?? "Hari Ini";
    const periodRange = periodRangeLabel(periodKey, periodData.start ?? today, periodData.end ?? today);
    const periodTitle = periodRange ? `${periodLabel} · ${periodRange}` : periodLabel;
    const choosePeriod = (id) => {
        setPeriodKey(id);
        storeValue(PERIOD_STORAGE_KEY, id);
    };

    const primaryButtonClass =
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white";
    const secondaryButtonClass =
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

    // Pendapatan hanya manajerial; server tidak mengirim angkanya ke
    // kasir, jadi grupnya tidak dirender sama sekali untuk kasir.
    const financeGroups = [
        ...(canSeeManagerial ? [{
            title: "Pendapatan",
            rows: [
                {
                    label: `Pendapatan ${periodLabel}`,
                    hint: `${periodRange} · service siap diambil + part diserahkan, bukan uang diterima`,
                    value: periodData.revenue,
                    strong: true,
                    href:
                        canSeeManagerial && today
                            ? route("reports.overall.index", { start_date: periodData.start ?? today, end_date: today })
                            : undefined,
                },
                { label: "Service", value: periodData.serviceRevenue },
                { label: "Sparepart", value: periodData.partRevenue },
                {
                    label: `Order Selesai ${periodLabel}`,
                    hint: periodRange,
                    value: periodData.completedOrders,
                    format: "number",
                    href: can("service-orders-access")
                        ? route("service-orders.index", { status: "completed" })
                        : undefined,
                },
            ],
        }] : [{
            title: "Operasional Hari Ini",
            rows: [
                {
                    label: `Order Selesai ${periodLabel}`,
                    hint: periodRange,
                    value: periodData.completedOrders,
                    format: "number",
                    href: can("service-orders-access")
                        ? route("service-orders.index", { status: "completed" })
                        : undefined,
                },
            ],
        }]),
        {
            title: `Penerimaan · ${periodRange}`,
            rows: [
                {
                    label: "Tunai",
                    hint: `${periodRange} · cash masuk laci, termasuk DP`,
                    value: periodData.penerimaanTunai ?? workshop.cashInToday,
                    href: can("cash-management-access") ? route("cash-management.index") : undefined,
                },
                {
                    label: "Non-Tunai",
                    hint: `${periodRange} · QRIS, transfer, EDC, termasuk DP`,
                    value: periodData.penerimaanNonTunai,
                },
                {
                    label: "Kembalian",
                    hint: `${periodRange} · tercatat terpisah dari penerimaan`,
                    value: periodData.kembalian,
                },
            ],
        },
        {
            title: "Laci & Kewajiban · Saat ini",
            rows: [
                ...(canSeeManagerial ? [{
                    label: "Saldo Laci Fisik",
                    hint: "Saat ini · uang tunai di laci dari jumlah tiap pecahan",
                    value: financeValue("saldoLaciFisik", "drawerBalance", "cashDrawerBalance"),
                    href: can("cash-management-access") ? route("cash-management.index") : undefined,
                }] : []),
                {
                    label: "Tertunggak",
                    hint: `Saat ini · ${formatNumber(workshop.outstandingCount)} order siap/selesai belum lunas, di luar uang muka`,
                    value: workshop.outstandingAmount,
                    href: canSeeManagerial ? route("reports.outstanding-payments.index") : undefined,
                },
                {
                    label: "Uang Muka",
                    hint: "Saat ini · DP tercatat terpisah dari pendapatan",
                    value: financeValue("uangMukaAmount", "downPayments", "down_payment"),
                },
                ...(canSeeManagerial ? [{
                    label: "Utang Supplier",
                    hint: "Saat ini · barang diterima yang belum lunas ke supplier",
                    value: financeValue("utangSupplierAmount", "supplierDebt", "supplier_debt"),
                }] : []),
            ],
        },
    ];

    // Lima KPI hari ini dari props server; angka periode hanya
    // Booking dan Order Selesai, sisanya keadaan saat ini.
    const kpis = [
        {
            title: "Order Menunggu",
            value: workshop.pendingOrders,
            subtitle: "Saat ini · belum mulai dikerjakan",
            tone: "warning",
            href: can("service-orders-access") ? route("service-orders.index", { status: "pending" }) : undefined,
        },
        {
            title: "Sedang Dikerjakan",
            value: workshop.inProgressOrders,
            subtitle: "Saat ini · Order Service sedang dikerjakan",
            tone: "primary",
            href: can("service-orders-access") ? route("service-orders.index", { status: "in_progress" }) : undefined,
        },
        {
            title: "Siap Diambil / Diingatkan",
            value: workshop.readyPickupTotal ?? workshop.readyPickupSales,
            subtitle: "Saat ini · menunggu diambil pelanggan",
            detail:
                workshop.readyPickupOrders !== undefined
                    ? `Order ${formatNumber(workshop.readyPickupOrders)} · Part ${formatNumber(workshop.readyPickupSales)}`
                    : undefined,
            tone: "accent",
            href: can("service-orders-access")
                ? route("service-orders.index", { status: "ready_to_pickup" })
                : can("part-sales-access")
                  ? route("part-sales.index", { status: "ready_or_waiting_pickup" })
                  : undefined,
        },
        {
            title: `Booking ${periodLabel}`,
            value: periodData.appointments,
            subtitle: `${periodRange} · terjadwal atau terkonfirmasi`,
            tone: "slate",
            href: can("appointments-access") && today ? route("appointments.calendar", { date: today }) : undefined,
        },
        {
            title: `Order Selesai ${periodLabel}`,
            value: periodData.completedOrders,
            subtitle: `${periodRange} · selesai pada periode ini`,
            tone: "success",
            href: can("service-orders-access") ? route("service-orders.index", { status: "completed" }) : undefined,
        },
    ];

    const priorityPanel = (
        <ListCard
            title="Antrean Prioritas"
            subtitle="Siap diberitahu, menunggu diambil, lalu order tertua"
            icon={IconClock}
        >
            {priorityQueue.length ? (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {priorityQueue.map((item, index) => {
                        const href =
                            item.kind === "service_order" && can("service-orders-access")
                                ? route("service-orders.show", item.id)
                                : item.kind === "part_sale" && can("part-sales-show")
                                  ? route("part-sales.show", item.id)
                                  : null;
                        const age = waitingAge(item.since, item.status);
                        const row = (
                            <>
                                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-slate-100 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {index + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                            {item.reference}
                                        </span>
                                        <StatusBadge status={item.status} />
                                    </span>
                                    <span className="mt-1 block truncate text-sm text-slate-600 dark:text-slate-300">
                                        {item.customer} · {item.context}
                                    </span>
                                    <span
                                        className={`mt-1 block text-xs ${
                                            age.urgent
                                                ? "font-semibold text-warning-700 dark:text-warning-300"
                                                : "text-slate-500 dark:text-slate-400"
                                        }`}
                                        title={`Sejak ${toDisplayDateTime(item.since)}`}
                                    >
                                        {item.action_label}
                                        {age.label ? ` · ${age.label}` : ""}
                                    </span>
                                </span>
                                {href && (
                                    <IconArrowRight size={18} className="flex-none text-slate-400" aria-hidden="true" />
                                )}
                            </>
                        );
                        return (
                            <li key={item.key}>
                                {href ? (
                                    <Link
                                        href={href}
                                        className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60"
                                    >
                                        {row}
                                    </Link>
                                ) : (
                                    <div className="flex min-h-16 items-center gap-3 px-2 py-3">{row}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <EmptyState className="py-2"
                    title="Antrean prioritas kosong"
                    description="Belum ada penjualan siap diserahkan atau Order Service yang menunggu tindakan."
                />
            )}
        </ListCard>
    );

    const bookingPanel = (
        <ListCard
            title="Booking Hari Ini"
            subtitle="Booking terjadwal dan terkonfirmasi menurut jam"
            icon={IconCalendarEvent}
            action={
                can("appointments-access") && today ? (
                    <Link
                        href={route("appointments.calendar", { date: today })}
                        className="inline-flex min-h-10 flex-none items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300 dark:hover:bg-primary-950/40"
                    >
                        Kalender
                        <IconArrowRight size={16} aria-hidden="true" />
                    </Link>
                ) : null
            }
        >
            {todayAppointments.length ? (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {todayAppointments.map((appointment) => {
                        const href =
                            can("appointments-access") && today
                                ? route("appointments.calendar", { date: today })
                                : null;
                        const row = (
                            <>
                                <span className="w-14 flex-none text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                    {toDisplayTime(appointment.scheduled_at)}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                        {appointment.customer?.name || appointment.customer || appointment.guest_name || "Tanpa nama"}
                                    </span>
                                    <span className="mt-1 block truncate text-sm text-slate-500 dark:text-slate-400">
                                        {[formatPlate(appointment.vehicle?.plate_number || appointment.vehicle || appointment.plate_number || ""), appointment.service?.title].filter(Boolean).join(" · ")}
                                    </span>
                                </span>
                                <StatusBadge status={appointment.status} />
                                {href && (
                                    <IconArrowRight size={18} className="flex-none text-slate-400" aria-hidden="true" />
                                )}
                            </>
                        );
                        return (
                            <li key={appointment.id}>
                                {href ? (
                                    <Link
                                        href={href}
                                        className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60"
                                    >
                                        {row}
                                    </Link>
                                ) : (
                                    <div className="flex min-h-16 items-center gap-3 px-2 py-3">{row}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <EmptyState className="py-2"
                    title="Tidak ada booking hari ini"
                    description="Belum ada booking terjadwal atau terkonfirmasi untuk hari ini."
                />
            )}
        </ListCard>
    );

    const financePanel = (
        <ListCard
            title={`Keuangan ${periodTitle}`}
            subtitle={canSeeManagerial ? "Pendapatan, penerimaan, dan kewajiban dalam satu ringkasan" : "Penerimaan dan kewajiban dalam satu ringkasan"}
            icon={IconCoin}
        >
            <div className="flex flex-col gap-5">
                {financeGroups.map((group) => (
                    <FinanceGroup key={group.title} {...group} />
                ))}
            </div>
            <p className="mt-5 border-t border-slate-100 px-2 pt-3 text-xs text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
                {canSeeManagerial && "Pendapatan memakai transaksi selesai/diserahkan. "}
                Penerimaan memakai tanggal terima per metode, termasuk DP,
                kembalian tercatat terpisah. Saldo laci fisik berbeda dari saldo buku.
            </p>
        </ListCard>
    );

    const restockPanel = (
        <ListCard
            title="Sparepart Perlu Restock"
            subtitle="Lima stok paling mendesak"
            icon={IconAlertTriangle}
        >
            {urgentLowStockParts.length ? (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {urgentLowStockParts.map((part) => {
                        const row = (
                            <>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                        {part.name}
                                    </span>
                                    <span className="mt-0.5 block text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                        Stok {formatNumber(part.stock)} · batas restock{" "}
                                        {formatNumber(part.reorder_level)}
                                    </span>
                                </span>
                                {can("parts-access") && (
                                    <IconArrowRight size={18} className="flex-none text-slate-400" aria-hidden="true" />
                                )}
                            </>
                        );
                        return (
                            <li key={part.id}>
                                {can("parts-access") ? (
                                    <Link
                                        href={route("parts.index", { filter: "low_stock", q: part.name })}
                                        className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60"
                                    >
                                        {row}
                                    </Link>
                                ) : (
                                    <div className="flex min-h-14 items-center gap-3 px-2 py-3">{row}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <EmptyState className="py-2"
                    title="Stok sparepart aman"
                    description="Tidak ada sparepart aktif yang mencapai batas restock."
                />
            )}
        </ListCard>
    );

    return (
        <>
            <Head title="Dashboard" />
            <div className="flex flex-col gap-5">
                <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            Dashboard Bengkel
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                            {today
                                ? `Antrean kerja dan keuangan ${toDisplayDateLong(`${today} 00:00:00`)}.`
                                : "Antrean kerja dan keuangan hari ini."}
                        </p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                                <IconUser size={14} aria-hidden="true" />
                                Mekanik aktif {formatNumber(workshop.activeMechanics)} dari{" "}
                                {formatNumber(workshop.totalMechanics)}
                            </span>
                            {workshop.waitingStockSales > 0 && (
                                <span>
                                    · {formatNumber(workshop.waitingStockSales)} penjualan menunggu stok
                                </span>
                            )}
                            {can("mechanics-access") && (
                                <Link
                                    href={route("mechanics.performance.dashboard")}
                                    className="inline-flex min-h-10 items-center gap-1 rounded-lg px-1 font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                >
                                    Performa Mekanik
                                    <IconArrowRight size={14} aria-hidden="true" />
                                </Link>
                            )}
                        </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-3 lg:items-end">
                        <div className="flex flex-wrap items-center gap-2">
                            <span id="dashboard-period-label" className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Periode</span>
                            <div role="group" aria-labelledby="dashboard-period-label" className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                                {dashboardPeriods.map((period) => (
                                    <button key={period.id} type="button" aria-pressed={periodKey === period.id} onClick={() => choosePeriod(period.id)}
                                        className={`min-h-10 rounded-md px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${periodKey === period.id ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-slate-50"}`}>
                                        {period.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <p className="max-w-full break-words text-xs text-slate-600 dark:text-slate-300 lg:max-w-md lg:text-right" aria-live="polite">
                            Angka periode: <span className="font-semibold text-slate-900 dark:text-slate-50">{periodTitle}</span>.
                            Antrean, saldo, dan tertunggak selalu saat ini.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                            {can("service-orders-create") && (
                                <Link href={route("service-orders.create")} className={primaryButtonClass}>
                                    <IconTool size={18} aria-hidden="true" />
                                    Order Service Baru
                                </Link>
                            )}
                            {can("service-orders-create") && (
                                <Link href={route("service-orders.quick-intake.create")} className={secondaryButtonClass}>
                                    <IconClock size={18} aria-hidden="true" />
                                    Penerimaan Cepat
                                </Link>
                            )}
                            {can("part-sales-create") && (
                                <Link href={route("part-sales.create")} className={secondaryButtonClass}>
                                    <IconPackage size={18} aria-hidden="true" />
                                    Input Penjualan Part
                                </Link>
                            )}
                        </div>
                    </div>
                </header>

                <section
                    aria-label="KPI hari ini"
                    className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
                >
                    {kpis.map((tile) => (
                        <QueueTile key={tile.title} {...tile} />
                    ))}
                </section>

                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                    {priorityPanel}
                    {bookingPanel}
                    {financePanel}
                    {restockPanel}
                </div>
            </div>
        </>
    );
}
