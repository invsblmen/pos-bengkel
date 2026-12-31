import { usePage } from "@inertiajs/react";
import {
    IconBooks,
    IconCar,
    IconChartInfographic,
    IconCirclePlus,
    IconCreditCard,
    IconFileCertificate,
    IconFileDescription,
    IconHistory,
    IconLayout2,
    IconTable,
    IconUserBolt,
    IconUserShield,
    IconUserSquare,
    IconUsers,
    IconUsersPlus,
    IconArrowUp,
    IconArrowDown,
    IconTrendingUp,
    IconCalendar,
    IconClipboardCheck,
    IconPackage,
    IconAlertCircle,
    IconBuildingStore,
    IconCash,
    IconShieldCheck,
    IconTicket,
    IconFileImport,
    IconFlask,
    IconBrandWhatsapp,
    IconExternalLink,
    IconSettings,
    IconSend,
    IconDeviceMobile,
    IconLayoutDashboard,
    IconMotorbike,
    IconListDetails,
} from "@tabler/icons-react";
import hasAnyPermission from "./Permission";
import React from "react";

export default function Menu() {
    // define use page
    const { url } = usePage();

    // define menu navigations
    const menuNavigation = [
        {
            title: "Overview",
            details: [
                {
                    title: "Dashboard",
                    href: route("dashboard"),
                    active: url === "/dashboard",
                    icon: <IconLayout2 size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["dashboard-access"]),
                },
            ],
        },
        {
            title: "Data Master",
            details: [
                {
                    title: "Sparepart",
                    href: route("parts.index"),
                    active: (url.startsWith("/dashboard/parts") && !url.includes("/parts/stock") && !url.includes("/parts/sales")) || url.startsWith("/dashboard/part-categories"),
                    icon: <IconPackage size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["parts-access"]),
                },
                {
                    title: "Layanan",
                    href: route("services.index"),
                    active: url === "/dashboard/services" || url.startsWith("/dashboard/services"),
                    icon: <IconBooks size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["services-access"]),
                },
                {
                    title: "Mekanik",
                    href: route("mechanics.index"),
                    active: url === "/dashboard/mechanics" || (url.startsWith("/dashboard/mechanics") && !url.includes("/performance")),
                    icon: <IconUserSquare size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["mechanics-access"]),
                },
                {
                    title: "Pelanggan",
                    href: route("customers.index"),
                    active: url === "/dashboard/customers" || url.startsWith("/dashboard/customers"),
                    icon: <IconUsersPlus size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["customers-access"]),
                },
                {
                    title: "Kendaraan",
                    href: route("vehicles.index"),
                    active: url === "/dashboard/vehicles" || url.startsWith("/dashboard/vehicles"),
                    icon: <IconCar size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["vehicles-access"]),
                },
                {
                    title: "Tipe Motor",
                    href: route("vehicle-types.index"),
                    active: url === "/dashboard/vehicle-types" || url.startsWith("/dashboard/vehicle-types"),
                    icon: <IconMotorbike size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["vehicle-types-access"]),
                },
                {
                    title: "Supplier",
                    href: route("suppliers.index"),
                    active: url === "/dashboard/suppliers" || url.startsWith("/dashboard/suppliers"),
                    icon: <IconFileCertificate size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["suppliers-access"]),
                },
                {
                    title: "Voucher",
                    href: route("vouchers.index"),
                    active: url === "/dashboard/vouchers" || url.startsWith("/dashboard/vouchers"),
                    icon: <IconTicket size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["vouchers-access"]),
                },
                {
                    title: "Import Data",
                    href: route("imports.index"),
                    active: url === "/dashboard/imports" || url.startsWith("/dashboard/imports"),
                    icon: <IconFileImport size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["imports-access"]),
                },
            ],
        },
        {
            title: "Transaksi",
            details: [
                {
                    title: "Order Service",
                    href: route("service-orders.index"),
                    active: url === "/dashboard/service-orders" || url.startsWith("/dashboard/service-orders"),
                    icon: <IconFileDescription size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["service-orders-access"]),
                },
                {
                    title: "Penerimaan Cepat",
                    href: route("service-orders.quick-intake.create"),
                    active: url === "/dashboard/service-orders/quick-intake",
                    icon: <IconCirclePlus size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["service-orders-create"]),
                },
                {
                    title: "Penjualan Sparepart",
                    href: route("part-sales.index"),
                    // Garansi bersarang di bawah part-sales; tanpa pengecualian
                    // ini keduanya aktif dan judul topbar salah ambil Penjualan.
                    active: url.includes("/dashboard/part-sales") && !url.startsWith("/dashboard/part-sales/warranties"),
                    icon: <IconArrowUp size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["part-sales-access"]),
                },
                {
                    title: "Manajemen Garansi",
                    href: route("part-sales.warranties.index"),
                    active: url.startsWith("/dashboard/part-sales/warranties"),
                    icon: <IconShieldCheck size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["part-sales-access"]),
                },
                {
                    title: "Pembelian Sparepart",
                    href: route("part-purchases.index"),
                    active: url.includes("/dashboard/part-purchases"),
                    icon: <IconArrowDown size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["part-purchases-access"]),
                },
                {
                    title: "Booking",
                    href: route("appointments.calendar"),
                    active: url.startsWith("/dashboard/appointments"),
                    icon: <IconCalendar size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["appointments-access"]),
                    disableWhenActive: true,
                },
            ],
        },
        {
            title: "Operasional Bengkel",
            details: [
                {
                    title: "Mutasi Stok",
                    href: hasAnyPermission(["part-stock-history-access", "parts-stock-access"])
                        ? route("part-stock-history.index")
                        : hasAnyPermission(["parts-stock-in"])
                          ? route("parts.stock.in.create")
                          : hasAnyPermission(["parts-stock-out"])
                            ? route("parts.stock.out.create")
                            : route("part-stock-opname.index"),
                    active: url.includes("/dashboard/part-stock-history") || url.includes("/dashboard/parts/stock") || url.includes("/dashboard/part-stock-opname"),
                    icon: <IconHistory size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["part-stock-history-access", "parts-stock-access", "parts-stock-in", "parts-stock-out", "parts-stock-opname"]),
                },
                {
                    title: "Performa Mekanik",
                    href: route("mechanics.performance.dashboard"),
                    active: url.startsWith("/dashboard/mechanics/performance"),
                    icon: <IconTrendingUp size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["mechanics-access"]),
                },
                {
                    title: "Akuntansi Kas",
                    href: route("cash-management.index"),
                    active: url.startsWith("/dashboard/cash-management"),
                    icon: <IconCash size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["cash-management-access"]),
                },
            ],
        },
        {
            title: "Laporan Bengkel",
            details: [
                {
                    title: "Laporan Keseluruhan",
                    href: route("reports.overall.index"),
                    active: url.startsWith("/dashboard/reports/overall"),
                    icon: <IconChartInfographic size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Monitoring Keuangan Harian",
                    href: route("reports.daily-finance.index"),
                    active: url.startsWith("/dashboard/reports/daily-finance"),
                    icon: <IconCash size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laporan Pendapatan Servis",
                    href: route("reports.service-revenue.index"),
                    active: url.startsWith("/dashboard/reports/service-revenue"),
                    icon: <IconTrendingUp size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laporan Produktivitas Mekanik",
                    href: route("reports.mechanic-productivity.index"),
                    active: url.startsWith("/dashboard/reports/mechanic-productivity"),
                    icon: <IconUserSquare size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laporan Gaji Mekanik",
                    href: route("reports.mechanic-payroll.index"),
                    active: url.startsWith("/dashboard/reports/mechanic-payroll"),
                    icon: <IconUserSquare size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laba Sparepart",
                    href: route("reports.part-sales-profit.index"),
                    active: url.startsWith("/dashboard/reports/part-sales-profit"),
                    icon: <IconTrendingUp size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laporan Inventaris Sparepart",
                    href: route("reports.parts-inventory.index"),
                    active: url.startsWith("/dashboard/reports/parts-inventory"),
                    icon: <IconPackage size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
                {
                    title: "Laporan Tertunggak",
                    href: route("reports.outstanding-payments.index"),
                    active: url.startsWith("/dashboard/reports/outstanding-payments"),
                    icon: <IconAlertCircle size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["reports-access"]),
                },
            ],
        },
        {
            title: "WhatsApp",
            details: [
                {
                    title: "Integrasi WhatsApp",
                    icon: <IconBrandWhatsapp size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["whatsapp-access", "whatsapp-settings-access"]),
                    subdetails: [
                        {
                            title: "Ringkasan",
                            href: route("whatsapp.overview"),
                            active: url.startsWith("/dashboard/whatsapp/overview"),
                            icon: <IconLayoutDashboard size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-access"]),
                        },
                        {
                            title: "Kirim Pesan",
                            href: route("whatsapp.messages.index"),
                            active: url.startsWith("/dashboard/whatsapp/messages"),
                            icon: <IconSend size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-access"]),
                        },
                        {
                            title: "Log Pesan",
                            href: route("whatsapp.logs.index"),
                            active: url.startsWith("/dashboard/whatsapp/logs"),
                            icon: <IconHistory size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-access"]),
                        },
                        {
                            title: "Antrean & Worker",
                            href: route("whatsapp.queue-monitor.index"),
                            active: url.startsWith("/dashboard/whatsapp/queue-monitor"),
                            icon: <IconChartInfographic size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-access"]),
                        },
                        {
                            title: "Perangkat GOWA",
                            href: route("whatsapp.device"),
                            active: url.startsWith("/dashboard/whatsapp/device"),
                            icon: <IconDeviceMobile size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-access"]),
                        },
                        {
                            title: "Konfigurasi WhatsApp",
                            href: route("whatsapp.settings.edit"),
                            active: url === "/dashboard/whatsapp/settings",
                            icon: <IconSettings size={20} strokeWidth={1.5} />,
                            permissions: hasAnyPermission(["whatsapp-settings-access"]),
                        },
                    ],
                },
            ],
        },
        {
            title: "Integrations",
            details: [
                {
                    title: "Autentikasi SDMS",
                    href: route("sdms.dashboard"),
                    active: url === "/dashboard/sdms" || url === "/dashboard/sdms-auth",
                    icon: <IconExternalLink size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["sdms-access"]),
                },
                {
                    title: "List PKB",
                    href: route("sdms.pkb.index"),
                    active: url.startsWith("/dashboard/sdms/pkb"),
                    icon: <IconFileDescription size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["sdms-pkb-manage"]),
                },
                {
                    title: "Batch PKB SDMS",
                    href: route("sdms.batch-pkb.index"),
                    active: url.startsWith("/dashboard/sdms/batch-pkb"),
                    icon: <IconClipboardCheck size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission([
                        "sdms.batch.view",
                        "sdms.batch.create",
                    ]),
                },
                {
                    title: "List Pemesanan",
                    href: route("sdms.delivery.index"),
                    active: url.startsWith("/dashboard/sdms/delivery-orders"),
                    icon: <IconFileDescription size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["sdms-access"]),
                },
                {
                    title: "API Docs",
                    href: "/api-docs/index.html",
                    active: url.startsWith("/api-docs"),
                    icon: <IconExternalLink size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["sdms-access"]),
                },
                {
                    title: "Proxy Lab SDMS",
                    href: route("sdms.proxy-lab"),
                    active: url.startsWith("/dashboard/sdms/proxy-lab"),
                    icon: <IconFlask size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["sdms-pkb-manage"]),
                },
            ],
        },
        {
            title: "Administrasi",
            details: [
                {
                    title: "Hak Akses",
                    href: route("permissions.index"),
                    active: url === "/dashboard/permissions" || url.startsWith("/dashboard/permissions"),
                    icon: <IconUserBolt size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["permissions-access"]),
                },
                {
                    title: "Akses Group",
                    href: route("roles.index"),
                    active: url === "/dashboard/roles" || url.startsWith("/dashboard/roles"),
                    icon: <IconUserShield size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["roles-access"]),
                },
                {
                    title: "Pengguna",
                    icon: <IconUsers size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["users-access"]),
                    subdetails: [
                        {
                            title: "Data Pengguna",
                            href: route("users.index"),
                            icon: <IconTable size={20} strokeWidth={1.5} />,
                            active: url === "/dashboard/users",
                            permissions: hasAnyPermission(["users-access"]),
                        },
                        {
                            title: "Tambah Pengguna",
                            href: route("users.create"),
                            icon: <IconCirclePlus size={20} strokeWidth={1.5} />,
                            active: url === "/dashboard/users/create",
                            permissions: hasAnyPermission(["users-create"]),
                        },
                    ],
                },
                {
                    title: "Audit Log",
                    href: route("audit-logs.index"),
                    active: url.startsWith("/dashboard/audit-logs"),
                    icon: <IconListDetails size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["audit-logs-access"]),
                },
                {
                    title: "Payment Gateway",
                    href: route("settings.payments.edit"),
                    active: url === "/dashboard/settings/payments",
                    icon: <IconCreditCard size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["payment-settings-access"]),
                },
                {
                    title: "Profil Bisnis",
                    href: route("settings.business-profile.edit"),
                    active: url === "/dashboard/settings/business-profile",
                    icon: <IconBuildingStore size={20} strokeWidth={1.5} />,
                    permissions: hasAnyPermission(["payment-settings-access"]),
                },
            ],
        },
    ];

    return menuNavigation;
}
