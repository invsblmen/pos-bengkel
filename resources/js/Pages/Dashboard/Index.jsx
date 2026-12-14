import { Head, Link, usePage } from "@inertiajs/react";
import { useEffect, useMemo, useRef } from "react";
import {
    IconAlertTriangle,
    IconArrowRight,
    IconCalendarEvent,
    IconCash,
    IconChartBar,
    IconClock,
    IconCoin,
    IconPackage,
    IconReceipt,
    IconShoppingCart,
    IconTool,
    IconUser,
    IconWallet,
} from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { toDisplayDateLong, toDisplayDateTime, toDisplayTime } from "@/Utils/datetime";

// Number ticker Velora: nilai akhir selalu persis data server dan
// reduced-motion langsung menampilkan nilai final.
function AnimatedNumber({ value, format = "number" }) {
    const target = Number(value) || 0;
    const nodeRef = useRef(null);
    const currentRef = useRef(0);
    const render = (number) =>
        format === "currency" ? formatCurrency(number) : formatNumber(number);

    useEffect(() => {
        const node = nodeRef.current;
        if (!node) return undefined;

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            currentRef.current = target;
            node.textContent = render(target);
            return undefined;
        }

        const from = currentRef.current;
        if (from === target) {
            node.textContent = render(target);
            return undefined;
        }

        let frame;
        const startedAt = performance.now();
        const duration = 600;
        const tick = (now) => {
            const progress = Math.min((now - startedAt) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const next = from + (target - from) * eased;
            currentRef.current = next;
            node.textContent = render(next);
            if (progress < 1) frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
        // render stabil untuk format yang sama.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target, format]);

    return (
        <>
            <span ref={nodeRef} aria-hidden="true">
                {render(0)}
            </span>
            <span className="sr-only">{render(target)}</span>
        </>
    );
}

function MetricCard({
    title,
    value,
    subtitle,
    detail,
    icon: Icon,
    href,
    featured = false,
    format = "number",
    index = 0,
}) {
    const spotFrame = useRef(null);

    const handleSpotlight = (event) => {
        if (!featured) return;
        if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

        const element = event.currentTarget;
        const { clientX, clientY } = event;
        if (spotFrame.current) return;

        spotFrame.current = requestAnimationFrame(() => {
            spotFrame.current = null;
            const rect = element.getBoundingClientRect();
            element.style.setProperty("--velora-spot-x", `${clientX - rect.left}px`);
            element.style.setProperty("--velora-spot-y", `${clientY - rect.top}px`);
        });
    };

    const content = (
        <>
            <div className="relative flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    {title}
                </span>
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                </span>
            </div>
            <p
                className={`relative mt-3 text-3xl font-semibold tracking-tight tabular-nums ${
                    featured ? "velora-gradient-text" : "text-slate-900 dark:text-slate-50"
                }`}
            >
                <AnimatedNumber value={value} format={format} />
            </p>
            <p className="relative mt-2 text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
            </p>
            {detail && (
                <p className="relative mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {detail}
                </p>
            )}
            {href && (
                <span className="relative mt-4 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary-700 dark:text-primary-300">
                    Buka daftar
                    <IconArrowRight size={16} aria-hidden="true" />
                </span>
            )}
        </>
    );

    const className = `velora-rise velora-card-hover relative block min-h-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50 ${
        featured ? "velora-border-beam velora-spotlight" : ""
    } ${href ? "transition-colors hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:hover:border-slate-700" : ""}`;

    if (!href) {
        return (
            <div
                onMouseMove={handleSpotlight}
                style={{ "--velora-delay": `${index * 70}ms` }}
                className={className}
            >
                {content}
            </div>
        );
    }

    return (
        <Link
            href={href}
            onMouseMove={handleSpotlight}
            style={{ "--velora-delay": `${index * 70}ms` }}
            className={className}
            aria-label={`${title}: ${format === "currency" ? formatCurrency(value) : formatNumber(value)}. ${subtitle}`}
        >
            {content}
        </Link>
    );
}

function ListCard({ title, subtitle, icon: Icon, action, children }) {
    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                        <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {title}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                    </div>
                </div>
                {action}
            </div>
            <div className="p-5">{children}</div>
        </section>
    );
}

function EmptyState({ title, description }) {
    return (
        <div className="flex min-h-32 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center dark:border-slate-800">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{title}</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                {description}
            </p>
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

export default function Dashboard({ revenueTrend, workshop = {}, finance: financeProp }) {
    const { auth } = usePage().props;
    const can = (permission) =>
        Boolean(auth?.super || auth?.permissions?.[permission]);
    const canSeeManagerial = can("reports-access");

    const chartRef = useRef(null);
    const chartInstance = useRef(null);
    const chartData = useMemo(() => revenueTrend ?? [], [revenueTrend]);
    // Kartu keuangan terperinci hanya tampil bila backend mengirimnya
    // (props lama/baru ditoleransi, angka tidak dikarang).
    const finance = financeProp ?? workshop?.finance ?? {};
    const financeValue = (...keys) => {
        for (const key of keys) {
            if (finance?.[key] !== undefined && finance?.[key] !== null) return finance[key];
            if (workshop?.[key] !== undefined && workshop?.[key] !== null) return workshop[key];
        }
        return undefined;
    };
    const extraFinanceCards = [
        { title: "Penerimaan Non-Tunai Hari Ini", value: financeValue("penerimaanNonTunaiHariIni", "nonCashReceivedToday", "non_cash_received_today"), subtitle: "QRIS, transfer, EDC termasuk DP", icon: IconWallet },
        { title: "Saldo Laci Fisik", value: financeValue("saldoLaciFisik", "drawerBalance", "cashDrawerBalance"), subtitle: "Uang tunai di laci dari jumlah tiap pecahan", icon: IconCash, href: can("cash-management-access") ? route("cash-management.index") : undefined },
        { title: "Uang Muka", value: financeValue("uangMukaAmount", "downPayments", "down_payment"), subtitle: "DP tercatat terpisah dari pendapatan", icon: IconCoin },
        { title: "Utang Supplier", value: financeValue("utangSupplierAmount", "supplierDebt", "supplier_debt"), subtitle: "Pembelian belum lunas ke supplier", icon: IconPackage },
        { title: "Laba Hari Ini", value: financeValue("profitToday", "profit_today", "todayProfit"), subtitle: "Laba FIFO transaksi selesai/diserahkan", icon: IconChartBar },
    ].filter((card) => card.value !== undefined);
    const priorityQueue = workshop?.priorityQueue ?? [];
    const todayAppointments = workshop?.todayAppointments ?? [];
    const urgentLowStockParts = workshop?.urgentLowStockParts ?? [];
    const today = workshop?.date;

    useEffect(() => {
        if (!chartRef.current || !chartData.length) return undefined;

        if (chartInstance.current) {
            chartInstance.current.destroy();
            chartInstance.current = null;
        }

        const labels = chartData.map((item) => item.label);
        const totals = chartData.map((item) => item.total);
        const context = chartRef.current.getContext("2d");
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
                            grid: {
                                color: "rgba(113, 113, 122, 0.14)",
                                drawBorder: false,
                            },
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
    }, [chartData]);

    const primaryButtonClass =
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white";
    const secondaryButtonClass =
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

    return (
        <>
            <Head title="Dashboard" />

            <div className="relative isolate flex flex-col gap-6">
                <div
                    aria-hidden="true"
                    className="velora-aurora-header absolute -inset-x-4 -top-6 -z-10 h-80 md:-inset-x-6 lg:-inset-x-8"
                />

                <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            Dashboard Bengkel
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {today
                                ? `Antrean kerja dan keuangan ${toDisplayDateLong(`${today} 00:00:00`)}.`
                                : "Antrean kerja dan keuangan hari ini."}
                        </p>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <IconUser size={14} aria-hidden="true" />
                            Mekanik aktif {formatNumber(workshop.activeMechanics)} dari{" "}
                            {formatNumber(workshop.totalMechanics)}
                            {workshop.waitingStockSales > 0 &&
                                ` · ${formatNumber(workshop.waitingStockSales)} penjualan menunggu stok`}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {can("service-orders-create") && (
                            <Link href={route("service-orders.create")} className={primaryButtonClass}>
                                <IconTool size={18} aria-hidden="true" />
                                Order Service Baru
                            </Link>
                        )}
                        {can("service-orders-create") && (
                            <Link
                                href={route("service-orders.quick-intake.create")}
                                className={secondaryButtonClass}
                            >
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

                <section aria-labelledby="dashboard-queue-title">
                    <div className="mb-3">
                        <h2
                            id="dashboard-queue-title"
                            className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                        >
                            Perlu Tindakan
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Klik kartu untuk membuka daftar yang sudah tersaring.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <MetricCard
                            title="Order Menunggu"
                            value={workshop.pendingOrders}
                            subtitle="Belum mulai dikerjakan"
                            icon={IconClock}
                            index={0}
                            href={
                                can("service-orders-access")
                                    ? route("service-orders.index", { status: "pending" })
                                    : undefined
                            }
                        />
                        <MetricCard
                            title="Sedang Dikerjakan"
                            value={workshop.inProgressOrders}
                            subtitle="Order Service sedang dikerjakan"
                            icon={IconTool}
                            index={1}
                            href={
                                can("service-orders-access")
                                    ? route("service-orders.index", { status: "in_progress" })
                                    : undefined
                            }
                        />
                        <MetricCard
                            title="Siap Diambil / Diingatkan"
                            value={workshop.readyPickupTotal ?? workshop.readyPickupSales}
                            subtitle="Order Service dan penjualan part menunggu diambil"
                            detail={
                                workshop.readyPickupOrders !== undefined
                                    ? `Order Service ${formatNumber(workshop.readyPickupOrders)} · Penjualan part ${formatNumber(workshop.readyPickupSales)}`
                                    : undefined
                            }
                            icon={IconShoppingCart}
                            index={2}
                            href={
                                can("service-orders-access")
                                    ? route("service-orders.index", {
                                          status: "ready_to_pickup",
                                      })
                                    : can("part-sales-access")
                                      ? route("part-sales.index", {
                                            status: "ready_or_waiting_pickup",
                                        })
                                      : undefined
                            }
                        />
                        <MetricCard
                            title="Appointment Hari Ini"
                            value={workshop.appointmentsToday}
                            subtitle="Booking terjadwal atau terkonfirmasi"
                            icon={IconCalendarEvent}
                            index={3}
                            href={
                                can("appointments-access") && today
                                    ? route("appointments.calendar", { date: today })
                                    : undefined
                            }
                        />
                    </div>
                </section>

                <section aria-labelledby="dashboard-finance-title">
                    <div className="mb-3">
                        <h2
                            id="dashboard-finance-title"
                            className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                        >
                            Keuangan Hari Ini
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Pendapatan memakai transaksi selesai/diserahkan. Penerimaan
                            memakai tanggal terima per metode, termasuk DP, kembalian
                            tercatat terpisah. Saldo laci fisik berbeda dari saldo buku.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <MetricCard
                            title="Pendapatan Hari Ini"
                            value={workshop.todayRevenue}
                            format="currency"
                            featured
                            index={0}
                            subtitle="Pendapatan service selesai + part diserahkan, bukan uang diterima"
                            detail={`Service ${formatCurrency(workshop.todayServiceRevenue)} · Part ${formatCurrency(workshop.todayPartRevenue)}`}
                            icon={IconCoin}
                            href={
                                canSeeManagerial && today
                                    ? route("reports.overall.index", {
                                          start_date: today,
                                          end_date: today,
                                      })
                                    : undefined
                            }
                        />
                        <MetricCard
                            title="Selesai Hari Ini"
                            value={workshop.completedOrdersToday}
                            subtitle="Order Service selesai hari ini"
                            icon={IconReceipt}
                            index={1}
                            href={
                                can("service-orders-access")
                                    ? route("service-orders.index", { status: "completed" })
                                    : undefined
                            }
                        />
                        <MetricCard
                            title="Penerimaan Tunai Hari Ini"
                            value={financeValue("penerimaanTunaiHariIni", "cashReceivedToday", "cash_received_today") ?? workshop.cashInToday}
                            format="currency"
                            subtitle="Cash masuk laci hari ini, termasuk DP; kembalian terpisah"
                            icon={IconCash}
                            index={2}
                            href={can("cash-management-access") ? route("cash-management.index") : undefined}
                        />
                        <MetricCard
                            title="Tertunggak"
                            value={workshop.outstandingAmount}
                            format="currency"
                            subtitle={`${formatNumber(workshop.outstandingCount)} order siap/selesai belum lunas, di luar uang muka`}
                            icon={IconWallet}
                            index={3}
                            href={
                                canSeeManagerial
                                    ? route("reports.outstanding-payments.index")
                                    : undefined
                            }
                        />
                        {extraFinanceCards.map((card, extraIndex) => (
                            <MetricCard
                                key={card.title}
                                title={card.title}
                                value={card.value}
                                format="currency"
                                subtitle={card.subtitle}
                                icon={card.icon}
                                index={4 + extraIndex}
                                href={card.href}
                            />
                        ))}
                    </div>
                </section>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
                                                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                                                    {item.action_label} · sejak{" "}
                                                    {toDisplayDateTime(item.since)}
                                                </span>
                                            </span>
                                            {href && (
                                                <IconArrowRight
                                                    size={18}
                                                    className="flex-none text-slate-400"
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </>
                                    );

                                    return (
                                        <li key={item.key}>
                                            {href ? (
                                                <Link
                                                    href={href}
                                                    className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800/60"
                                                >
                                                    {row}
                                                </Link>
                                            ) : (
                                                <div className="flex min-h-16 items-center gap-3 px-2 py-3">
                                                    {row}
                                                </div>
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

                    <ListCard
                        title="Appointment Hari Ini"
                        subtitle="Booking terjadwal dan terkonfirmasi menurut jam"
                        icon={IconCalendarEvent}
                        action={
                            can("appointments-access") && today ? (
                                <Link
                                    href={route("appointments.calendar", { date: today })}
                                    className="inline-flex min-h-10 flex-none items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                >
                                    Kalender
                                    <IconArrowRight size={16} aria-hidden="true" />
                                </Link>
                            ) : null
                        }
                    >
                        {todayAppointments.length ? (
                            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                                {todayAppointments.map((appointment) => (
                                    <li
                                        key={appointment.id}
                                        className="flex min-h-16 items-center gap-3 px-2 py-3"
                                    >
                                        <span className="w-14 flex-none text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                            {toDisplayTime(appointment.scheduled_at)}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                {appointment.customer}
                                            </span>
                                            <span className="mt-1 block truncate text-sm text-slate-500 dark:text-slate-400">
                                                {appointment.vehicle} · {appointment.mechanic}
                                            </span>
                                        </span>
                                        <StatusBadge status={appointment.status} />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <EmptyState
                                title="Tidak ada appointment hari ini"
                                description="Belum ada booking terjadwal atau terkonfirmasi untuk hari ini."
                            />
                        )}
                    </ListCard>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <ListCard
                        title="Tren Pendapatan 14 Hari"
                        subtitle="Service selesai + penjualan part selesai, termasuk hari kosong"
                        icon={IconChartBar}
                    >
                        <div className="h-64">
                            <canvas
                                ref={chartRef}
                                role="img"
                                aria-label="Grafik tren pendapatan service dan sparepart selama 14 hari kalender terakhir"
                            />
                        </div>
                    </ListCard>

                    <ListCard
                        title="Sparepart Perlu Restock"
                        subtitle="Lima stok paling mendesak"
                        icon={IconAlertTriangle}
                    >
                        {urgentLowStockParts.length ? (
                            <ul className="space-y-3">
                                {urgentLowStockParts.map((part) => {
                                    const row = (
                                        <>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                    {part.name}
                                                </span>
                                                <span className="mt-0.5 block text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                    Stok {formatNumber(part.stock)} · batas restock{" "}
                                                    {formatNumber(part.reorder_level)}
                                                </span>
                                            </span>
                                            {can("parts-access") && (
                                                <span className="inline-flex min-h-10 flex-none items-center gap-1 text-sm font-medium text-primary-700 dark:text-primary-300">
                                                    Buka
                                                    <IconArrowRight size={16} aria-hidden="true" />
                                                </span>
                                            )}
                                        </>
                                    );

                                    return (
                                        <li key={part.id}>
                                            {can("parts-access") ? (
                                                <Link
                                                    href={route("parts.index", {
                                                        filter: "low_stock",
                                                        q: part.name,
                                                    })}
                                                    className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 transition-colors hover:border-slate-300 hover:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
                                                >
                                                    {row}
                                                </Link>
                                            ) : (
                                                <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                                    {row}
                                                </div>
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
                </div>

                {canSeeManagerial && (
                    <ListCard
                        title="Monitoring Laporan Bengkel"
                        subtitle="Akses cepat laporan yang relevan"
                        icon={IconChartBar}
                    >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                                [
                                    "reports.service-revenue.index",
                                    "Pendapatan Service",
                                    "Analisis pendapatan layanan",
                                ],
                                [
                                    "reports.mechanic-productivity.index",
                                    "Produktivitas Mekanik",
                                    "Order dan performa mekanik",
                                ],
                                [
                                    "reports.mechanic-payroll.index",
                                    "Gaji Mekanik",
                                    "Estimasi gaji yang dibawa pulang",
                                ],
                                [
                                    "reports.outstanding-payments.index",
                                    "Tertunggak",
                                    "Pantau tagihan service belum lunas",
                                ],
                            ].map(([routeName, title, description]) => (
                                <Link
                                    key={routeName}
                                    href={route(routeName)}
                                    className="min-h-20 rounded-lg border border-slate-200 p-4 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-800 dark:hover:bg-slate-800/60"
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
                )}
            </div>
        </>
    );
}
