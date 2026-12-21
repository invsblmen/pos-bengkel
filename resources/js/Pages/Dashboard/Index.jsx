import { Head, Link, usePage } from "@inertiajs/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    IconAlertTriangle,
    IconArrowRight,
    IconCalendarEvent,
    IconChartBar,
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
import { handleSpotlightMove } from "@/Utils/veloraSpotlight";
import { toDisplayDateLong, toDisplayDateTime, toDisplayTime } from "@/Utils/datetime";

// Strip KPI per tab perspektif: padat, titik status hanya bila ada isi,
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
            <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-300 sm:min-h-10">
                {subtitle}
                {detail ? ` · ${detail}` : ""}
            </span>
        </>
    );
    const className =
        "velora-layered block h-full rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
    if (!href) return <div className={className}>{content}</div>;
    return (
        <Link
            href={href}
            onPointerMove={handleSpotlightMove}
            className={`${className} velora-card-hover velora-spotlight focus:outline-hidden focus:ring-2 focus:ring-primary-500/40`}
            aria-label={`${title}: ${display ?? formatNumber(count)}. ${subtitle}`}
        >
            {content}
        </Link>
    );
}

function ListCard({ title, subtitle, icon: Icon, action, children }) {
    return (
        <section className="velora-layered overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="velora-icon-chip flex h-9 w-9 flex-none items-center justify-center rounded-lg">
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
            <div className="p-5">{children}</div>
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
                        ? "velora-gradient-text text-lg font-semibold tracking-tight"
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

const dashboardTabs = [
    { id: "hari-ini", label: "Hari Ini" },
    { id: "keuangan", label: "Keuangan" },
    { id: "operasional", label: "Operasional" },
    { id: "mekanik", label: "Mekanik" },
];

export default function Dashboard({ revenueTrend, workshop = {}, finance: financeProp }) {
    const [activeTab, setActiveTab] = useState("hari-ini");
    const tabRefs = useRef({});
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canSeeManagerial = can("reports-access");

    const chartRef = useRef(null);
    const chartInstance = useRef(null);
    const chartData = useMemo(() => revenueTrend ?? [], [revenueTrend]);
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

    useEffect(() => {
        // Canvas berada di panel Keuangan yang tersembunyi di tab lain;
        // grafik hanya dibuat saat panelnya terlihat agar ukurannya benar.
        if (activeTab !== "keuangan" || !chartRef.current || !chartData.length) return undefined;
        if (chartInstance.current) {
            chartInstance.current.destroy();
            chartInstance.current = null;
        }
        const labels = chartData.map((item) => item.label);
        const totals = chartData.map((item) => item.total);
        const context = chartRef.current.getContext("2d");
        // Warna garis = token primary-500 (#6366f1 di tailwind.config.js).
        const gradient = context.createLinearGradient(0, 0, 0, 200);
        gradient.addColorStop(0, "rgba(99, 102, 241, 0.3)");
        gradient.addColorStop(1, "rgba(99, 102, 241, 0.01)");
        let cancelled = false;
        import("chart.js/auto").then(({ default: Chart }) => {
            if (cancelled || !chartRef.current) return;
            chartInstance.current = new Chart(chartRef.current, {
                type: "line",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "Pendapatan service + sparepart",
                            data: totals,
                            borderColor: "#6366f1",
                            backgroundColor: gradient,
                            borderWidth: 3,
                            fill: true,
                            tension: 0.4,
                            pointRadius: 0,
                            pointHoverRadius: 6,
                            pointHoverBackgroundColor: "#6366f1",
                            pointHoverBorderColor: "#fff",
                            pointHoverBorderWidth: 2,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { intersect: false, mode: "index" },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: "#18181b",
                            titleColor: "#fafafa",
                            bodyColor: "#fafafa",
                            padding: 12,
                            borderRadius: 8,
                            displayColors: false,
                            callbacks: {
                                label: (item) => {
                                    const row = chartData[item.dataIndex];
                                    return [
                                        `Total: ${formatCurrency(row.total)}`,
                                        `Service: ${formatCurrency(row.service_total)}`,
                                        `Sparepart: ${formatCurrency(row.part_total)}`,
                                    ];
                                },
                            },
                        },
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            suggestedMax: Math.max(...totals, 100000),
                            ticks: {
                                precision: 0,
                                callback: (value) => formatCurrency(value),
                                color: "#71717a",
                                font: { size: 11 },
                            },
                            grid: { color: "rgba(113, 113, 122, 0.14)", drawBorder: false },
                            border: { display: false },
                        },
                        x: {
                            ticks: {
                                color: "#71717a",
                                font: { size: 11 },
                                maxRotation: 0,
                                autoSkipPadding: 12,
                            },
                            grid: { display: false },
                            border: { display: false },
                        },
                    },
                },
            });
        });
        return () => {
            cancelled = true;
            chartInstance.current?.destroy();
            chartInstance.current = null;
        };
    }, [chartData, activeTab]);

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
                    label: "Pendapatan Hari Ini",
                    hint: "Service siap diambil + part diserahkan, bukan uang diterima",
                    value: workshop.todayRevenue,
                    strong: true,
                    href:
                        canSeeManagerial && today
                            ? route("reports.overall.index", { start_date: today, end_date: today })
                            : undefined,
                },
                { label: "Service", value: workshop.todayServiceRevenue },
                { label: "Sparepart", value: workshop.todayPartRevenue },
                {
                    label: "Order Selesai Hari Ini",
                    value: workshop.completedOrdersToday,
                    format: "number",
                    href: can("service-orders-access")
                        ? route("service-orders.index", { status: "completed" })
                        : undefined,
                },
                {
                    label: "Laba Hari Ini",
                    hint: "Laba FIFO transaksi selesai/diserahkan",
                    value: financeValue("profitToday", "profit_today", "todayProfit"),
                },
            ],
        }] : [{
            title: "Operasional Hari Ini",
            rows: [
                {
                    label: "Order Selesai Hari Ini",
                    value: workshop.completedOrdersToday,
                    format: "number",
                    href: can("service-orders-access")
                        ? route("service-orders.index", { status: "completed" })
                        : undefined,
                },
            ],
        }]),
        {
            title: "Penerimaan",
            rows: [
                {
                    label: "Tunai",
                    hint: "Cash masuk laci hari ini, termasuk DP",
                    value:
                        financeValue("penerimaanTunaiHariIni", "cashReceivedToday", "cash_received_today") ??
                        workshop.cashInToday,
                    href: can("cash-management-access") ? route("cash-management.index") : undefined,
                },
                {
                    label: "Non-Tunai",
                    hint: "QRIS, transfer, EDC termasuk DP",
                    value: financeValue("penerimaanNonTunaiHariIni", "nonCashReceivedToday", "non_cash_received_today"),
                },
                {
                    label: "Kembalian",
                    hint: "Tercatat terpisah dari penerimaan",
                    value: financeValue("kembalianHariIni"),
                },
            ],
        },
        {
            title: "Laci & Kewajiban",
            rows: [
                ...(canSeeManagerial ? [{
                    label: "Saldo Laci Fisik",
                    hint: "Uang tunai di laci dari jumlah tiap pecahan",
                    value: financeValue("saldoLaciFisik", "drawerBalance", "cashDrawerBalance"),
                    href: can("cash-management-access") ? route("cash-management.index") : undefined,
                }] : []),
                {
                    label: "Tertunggak",
                    hint: `${formatNumber(workshop.outstandingCount)} order siap/selesai belum lunas, di luar uang muka`,
                    value: workshop.outstandingAmount,
                    href: canSeeManagerial ? route("reports.outstanding-payments.index") : undefined,
                },
                {
                    label: "Uang Muka",
                    hint: "DP tercatat terpisah dari pendapatan",
                    value: financeValue("uangMukaAmount", "downPayments", "down_payment"),
                },
                ...(canSeeManagerial ? [{
                    label: "Utang Supplier",
                    hint: "Barang diterima yang belum lunas ke supplier",
                    value: financeValue("utangSupplierAmount", "supplierDebt", "supplier_debt"),
                }] : []),
            ],
        },
    ];

    // Lima KPI per perspektif, semuanya dari props yang sudah dikirim
    // server. Urutan mengikuti penilaian lapangan Mek: di Keuangan
    // kasir Kembalian terakhir, di Mekanik aktif/total satu tile.
    const activeMechanics = Number(workshop.activeMechanics) || 0;
    const totalMechanics = Number(workshop.totalMechanics) || 0;
    const activeOrders = (Number(workshop.pendingOrders) || 0) + (Number(workshop.inProgressOrders) || 0);
    const ordersPerActiveMechanic = activeMechanics > 0 ? activeOrders / activeMechanics : 0;
    const currencyTile = (title, value, subtitle, tone, href) => ({
        title,
        value: value ?? 0,
        display: value === undefined || value === null ? "Belum tercatat" : formatCurrency(value),
        subtitle,
        tone,
        href,
    });
    const kpiByTab = {
        "hari-ini": [
            {
                title: "Order Menunggu",
                value: workshop.pendingOrders,
                subtitle: "Belum mulai dikerjakan",
                tone: "warning",
                href: can("service-orders-access") ? route("service-orders.index", { status: "pending" }) : undefined,
            },
            {
                title: "Sedang Dikerjakan",
                value: workshop.inProgressOrders,
                subtitle: "Order Service sedang dikerjakan",
                tone: "primary",
                href: can("service-orders-access") ? route("service-orders.index", { status: "in_progress" }) : undefined,
            },
            {
                title: "Siap Diambil / Diingatkan",
                value: workshop.readyPickupTotal ?? workshop.readyPickupSales,
                subtitle: "Menunggu diambil pelanggan",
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
                title: "Booking Hari Ini",
                value: workshop.appointmentsToday,
                subtitle: "Booking terjadwal atau terkonfirmasi",
                tone: "slate",
                href: can("appointments-access") && today ? route("appointments.calendar", { date: today }) : undefined,
            },
            {
                title: "Order Selesai Hari Ini",
                value: workshop.completedOrdersToday,
                subtitle: "Selesai pada hari ini",
                tone: "success",
                href: can("service-orders-access") ? route("service-orders.index", { status: "completed" }) : undefined,
            },
        ],
        keuangan: canSeeManagerial
            ? [
                  currencyTile(
                      "Pendapatan Hari Ini",
                      workshop.todayRevenue,
                      "Service siap diambil + part diserahkan",
                      "primary",
                      today ? route("reports.overall.index", { start_date: today, end_date: today }) : undefined,
                  ),
                  currencyTile(
                      "Penerimaan Hari Ini",
                      financeValue("penerimaanHariIni"),
                      "Uang diterima hari ini, termasuk DP",
                      "success",
                      can("cash-management-access") ? route("cash-management.index") : undefined,
                  ),
                  currencyTile(
                      "Saldo Laci Fisik",
                      financeValue("saldoLaciFisik", "drawerBalance", "cashDrawerBalance"),
                      "Tunai di laci dari jumlah tiap pecahan",
                      "slate",
                      can("cash-management-access") ? route("cash-management.index") : undefined,
                  ),
                  currencyTile(
                      "Tertunggak",
                      workshop.outstandingAmount,
                      `${formatNumber(workshop.outstandingCount)} order belum lunas, di luar uang muka`,
                      "warning",
                      route("reports.outstanding-payments.index"),
                  ),
                  currencyTile(
                      "Utang Supplier",
                      financeValue("utangSupplierAmount", "supplierDebt", "supplier_debt"),
                      "Barang diterima yang belum lunas",
                      "danger",
                  ),
              ]
            : [
                  currencyTile(
                      "Penerimaan Tunai",
                      financeValue("penerimaanTunaiHariIni", "cashReceivedToday", "cash_received_today") ?? workshop.cashInToday,
                      "Cash masuk laci hari ini, termasuk DP",
                      "success",
                      can("cash-management-access") ? route("cash-management.index") : undefined,
                  ),
                  currencyTile(
                      "Penerimaan Non-Tunai",
                      financeValue("penerimaanNonTunaiHariIni", "nonCashReceivedToday", "non_cash_received_today"),
                      "QRIS, transfer, EDC termasuk DP",
                      "primary",
                  ),
                  currencyTile(
                      "Tertunggak",
                      workshop.outstandingAmount,
                      `${formatNumber(workshop.outstandingCount)} order belum lunas, di luar uang muka`,
                      "warning",
                  ),
                  currencyTile(
                      "Uang Muka",
                      financeValue("uangMukaAmount", "downPayments", "down_payment"),
                      "DP tercatat terpisah dari pendapatan",
                      "accent",
                  ),
                  currencyTile("Kembalian", financeValue("kembalianHariIni"), "Tercatat terpisah dari penerimaan", "slate"),
              ],
        operasional: [
            {
                title: "Order Menunggu",
                value: workshop.pendingOrders,
                subtitle: "Belum mulai dikerjakan",
                tone: "warning",
                href: can("service-orders-access") ? route("service-orders.index", { status: "pending" }) : undefined,
            },
            {
                title: "Sedang Dikerjakan",
                value: workshop.inProgressOrders,
                subtitle: "Order Service sedang dikerjakan",
                tone: "primary",
                href: can("service-orders-access") ? route("service-orders.index", { status: "in_progress" }) : undefined,
            },
            {
                title: "Booking Hari Ini",
                value: workshop.appointmentsToday,
                subtitle: "Booking terjadwal atau terkonfirmasi",
                tone: "slate",
                href: can("appointments-access") && today ? route("appointments.calendar", { date: today }) : undefined,
            },
            {
                title: "Penjualan Menunggu Stok",
                value: workshop.waitingStockSales,
                subtitle: "Penjualan part menunggu stok tersedia",
                tone: "danger",
                href: can("part-sales-access") ? route("part-sales.index", { status: "waiting_stock" }) : undefined,
            },
            {
                title: "Stok Mendesak",
                value: urgentLowStockParts.length,
                subtitle: "Dari daftar lima stok paling mendesak",
                tone: "warning",
                href: can("parts-access") ? route("parts.index", { filter: "low_stock" }) : undefined,
            },
        ],
        mekanik: [
            {
                title: "Aktif dari Total",
                value: activeMechanics,
                display: `${formatNumber(activeMechanics)} dari ${formatNumber(totalMechanics)}`,
                subtitle: "Mekanik berstatus aktif dari seluruh tercatat",
                tone: "success",
                href: can("mechanics-access") ? route("mechanics.index") : undefined,
            },
            {
                title: "Order Aktif per Mekanik",
                value: ordersPerActiveMechanic,
                display:
                    activeMechanics > 0
                        ? ordersPerActiveMechanic.toLocaleString("id-ID", { maximumFractionDigits: 1 })
                        : "-",
                subtitle:
                    activeMechanics > 0
                        ? "Rata-rata order menunggu + dikerjakan per mekanik aktif"
                        : "Belum ada mekanik aktif",
                tone: "slate",
                href: can("service-orders-access") ? route("service-orders.index") : undefined,
            },
            {
                title: "Sedang Dikerjakan",
                value: workshop.inProgressOrders,
                subtitle: "Order yang sedang dikerjakan bengkel",
                tone: "primary",
                href: can("service-orders-access") ? route("service-orders.index", { status: "in_progress" }) : undefined,
            },
            {
                title: "Order Menunggu",
                value: workshop.pendingOrders,
                subtitle: "Belum mulai dikerjakan",
                tone: "warning",
                href: can("service-orders-access") ? route("service-orders.index", { status: "pending" }) : undefined,
            },
            {
                title: "Order Selesai Hari Ini",
                value: workshop.completedOrdersToday,
                subtitle: "Selesai pada hari ini",
                tone: "accent",
                href: can("service-orders-access") ? route("service-orders.index", { status: "completed" }) : undefined,
            },
        ],
    };

    const onTabKeyDown = (event) => {
        const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const index = dashboardTabs.findIndex((tab) => tab.id === activeTab);
        const next =
            event.key === "Home"
                ? 0
                : event.key === "End"
                  ? dashboardTabs.length - 1
                  : (index + (event.key === "ArrowRight" ? 1 : -1) + dashboardTabs.length) % dashboardTabs.length;
        setActiveTab(dashboardTabs[next].id);
        tabRefs.current[dashboardTabs[next].id]?.focus();
    };

    // Panel lama disusun ulang per tab perspektif; isinya tidak berubah.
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
                <EmptyState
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
                <EmptyState
                    title="Tidak ada booking hari ini"
                    description="Belum ada booking terjadwal atau terkonfirmasi untuk hari ini."
                />
            )}
        </ListCard>
    );

    const financePanel = (
        <ListCard
            title="Keuangan Hari Ini"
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

    const trendPanel = (
        <ListCard
            title="Tren Pendapatan 14 Hari"
            subtitle="Service selesai + penjualan part selesai, termasuk hari kosong"
            icon={IconChartBar}
        >
            <div className="h-48">
                <canvas
                    ref={chartRef}
                    role="img"
                    aria-label="Grafik tren pendapatan service dan sparepart selama 14 hari kalender terakhir"
                />
            </div>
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
                <EmptyState
                    title="Stok sparepart aman"
                    description="Tidak ada sparepart aktif yang mencapai batas restock."
                />
            )}
        </ListCard>
    );

    const monitoringPanel = (
            <ListCard
                title="Monitoring Laporan Bengkel"
                subtitle="Akses cepat laporan yang relevan"
                icon={IconChartBar}
            >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                        ["reports.service-revenue.index", "Pendapatan Service", "Analisis pendapatan layanan"],
                        ["reports.mechanic-productivity.index", "Produktivitas Mekanik", "Order dan performa mekanik"],
                        ["reports.mechanic-payroll.index", "Gaji Mekanik", "Estimasi gaji yang dibawa pulang"],
                        ["reports.outstanding-payments.index", "Tertunggak", "Pantau tagihan service belum lunas"],
                    ].map(([routeName, title, description]) => (
                        <Link
                            key={routeName}
                            href={route(routeName)}
                            className="velora-card-hover min-h-20 rounded-lg border border-slate-200 p-4 transition-colors duration-150 hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-800 dark:hover:bg-slate-800/60"
                        >
                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">
                                {title}
                            </span>
                            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                                {description}
                            </span>
                        </Link>
                    ))}
                </div>
            </ListCard>
    );


    return (
        <>
            <Head title="Dashboard" />
            <div className="relative isolate flex flex-col gap-6">
                <header className="velora-header-panel flex flex-col gap-4 rounded-xl px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative">
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            Dashboard Bengkel
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                            {today
                                ? `Antrean kerja dan keuangan ${toDisplayDateLong(`${today} 00:00:00`)}.`
                                : "Antrean kerja dan keuangan hari ini."}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                {formatNumber(workshop.readyPickupTotal ?? workshop.readyPickupSales)}
                            </span>{" "}
                            siap diambil/diingatkan,{" "}
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                {formatNumber(workshop.pendingOrders)}
                            </span>{" "}
                            order menunggu,{" "}
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                {formatNumber(workshop.appointmentsToday)}
                            </span>{" "}
                            booking hari ini.
                        </p>
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            <IconUser size={14} aria-hidden="true" />
                            Mekanik aktif {formatNumber(workshop.activeMechanics)} dari{" "}
                            {formatNumber(workshop.totalMechanics)}
                            {workshop.waitingStockSales > 0 &&
                                ` · ${formatNumber(workshop.waitingStockSales)} penjualan menunggu stok`}
                        </p>
                    </div>
                    <div className="relative flex flex-wrap items-center gap-2">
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
                </header>

                <div>
                    <div
                        role="tablist"
                        aria-label="Perspektif dashboard"
                        onKeyDown={onTabKeyDown}
                        className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
                    >
                        {dashboardTabs.map((tab) => (
                            <button
                                key={tab.id}
                                ref={(node) => {
                                    tabRefs.current[tab.id] = node;
                                }}
                                type="button"
                                role="tab"
                                id={`dashboard-tab-${tab.id}`}
                                aria-selected={activeTab === tab.id}
                                aria-controls={`dashboard-panel-${tab.id}`}
                                tabIndex={activeTab === tab.id ? 0 : -1}
                                onClick={() => setActiveTab(tab.id)}
                                className={`min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 sm:px-4 sm:text-sm ${
                                    activeTab === tab.id
                                        ? "velora-active-pill text-slate-900 dark:text-slate-50"
                                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-slate-50"
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <section
                        aria-label={`KPI ${dashboardTabs.find((tab) => tab.id === activeTab)?.label}`}
                        className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
                    >
                        {kpiByTab[activeTab].map((tile) => (
                            <QueueTile key={tile.title} {...tile} />
                        ))}
                    </section>
                </div>

                <section
                    role="tabpanel"
                    id="dashboard-panel-hari-ini"
                    aria-labelledby="dashboard-tab-hari-ini"
                    hidden={activeTab !== "hari-ini"}
                >
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        {priorityPanel}
                        {bookingPanel}
                    </div>
                </section>

                <section
                    role="tabpanel"
                    id="dashboard-panel-keuangan"
                    aria-labelledby="dashboard-tab-keuangan"
                    hidden={activeTab !== "keuangan"}
                >
                    <div className="flex flex-col gap-6">
                        <div className={`grid grid-cols-1 gap-6 ${canSeeManagerial ? "lg:grid-cols-2" : ""}`}>
                            {financePanel}
                            {canSeeManagerial && trendPanel}
                        </div>
                        {canSeeManagerial && monitoringPanel}
                    </div>
                </section>

                <section
                    role="tabpanel"
                    id="dashboard-panel-operasional"
                    aria-labelledby="dashboard-tab-operasional"
                    hidden={activeTab !== "operasional"}
                >
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        {priorityPanel}
                        {restockPanel}
                    </div>
                </section>

                <section
                    role="tabpanel"
                    id="dashboard-panel-mekanik"
                    aria-labelledby="dashboard-tab-mekanik"
                    hidden={activeTab !== "mekanik"}
                >
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <ListCard
                            title="Mekanik Hari Ini"
                            subtitle="Mekanik aktif dan beban order bengkel saat ini"
                            icon={IconUser}
                        >
                            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                <FinanceRow
                                    label="Mekanik Aktif"
                                    hint="Berstatus aktif dari seluruh mekanik tercatat"
                                    value={workshop.activeMechanics}
                                    format="number"
                                    href={can("mechanics-access") ? route("mechanics.index") : undefined}
                                />
                                <FinanceRow
                                    label="Total Mekanik"
                                    value={workshop.totalMechanics}
                                    format="number"
                                    href={can("mechanics-access") ? route("mechanics.index") : undefined}
                                />
                                <FinanceRow
                                    label="Sedang Dikerjakan"
                                    hint="Order Service yang sedang dikerjakan bengkel"
                                    value={workshop.inProgressOrders}
                                    format="number"
                                    href={can("service-orders-access") ? route("service-orders.index", { status: "in_progress" }) : undefined}
                                />
                                <FinanceRow
                                    label="Order Selesai Hari Ini"
                                    value={workshop.completedOrdersToday}
                                    format="number"
                                    href={can("service-orders-access") ? route("service-orders.index", { status: "completed" }) : undefined}
                                />
                            </div>
                            {can("mechanics-access") && (
                                <Link
                                    href={route("mechanics.performance.dashboard")}
                                    className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                >
                                    Papan Performa Mekanik
                                    <IconArrowRight size={16} aria-hidden="true" />
                                </Link>
                            )}
                            <p className="mt-2 px-2 text-xs text-slate-500 dark:text-slate-400">
                                Beban per mekanik dilihat di papan Performa Mekanik; dashboard ini
                                hanya menampilkan jumlah aktif dan total dari data yang sudah ada.
                            </p>
                        </ListCard>
                        {priorityPanel}
                    </div>
                </section>
            </div>
        </>
    );
}
