import React, { useState } from "react";
import { Head, Link, router } from "@inertiajs/react";
import { IconDownload, IconSearch } from "@tabler/icons-react";
import { toDisplayDate } from "@/Utils/datetime";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { formatCurrency } from "@/Utils/format";
import Pagination from "@/Components/Dashboard/Pagination";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import EmptyState from "@/Components/Dashboard/EmptyState";
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableNumericCellClass, tableRowClass } from "@/Components/Dashboard/Table";

const paymentBadge = (status) =>
    status === "partial"
        ? "bg-primary-100 text-primary-700 border border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50"
        : "bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50";

function MoneyCells({ row }) {
    return (
        <>
            <td className={tableNumericCellClass}>{formatCurrency(row.grand_total)}</td>
            <td className={tableNumericCellClass}>{formatCurrency(row.paid_amount)}</td>
            <td className={`${tableNumericCellClass} font-semibold`}>{formatCurrency(row.remaining_amount)}</td>
            <td className={tableCellClass("center")}>
                <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${paymentBadge(row.payment_status)}`}>
                    {row.payment_status_label}
                </span>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{row.status_label}</span>
            </td>
            <td className={tableCellClass("center")}>
                <span className="font-semibold tabular-nums">{row.days_outstanding} hari</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{row.age_group_label}</span>
            </td>
            <td className={`${tableCellClass()} text-sm text-slate-500 dark:text-slate-400`}>{toDisplayDate(row.outstanding_since)}</td>
        </>
    );
}


export default function OutstandingPaymentsReport({ orders, partSales = { data: [] }, filters = {}, summary = {} }) {
    const [search, setSearch] = useState(filters.q || "");
    const apply = (next) => router.get(route("reports.outstanding-payments.index"), {
        q: next.q || "",
        age_group: next.age_group === "all" ? "" : next.age_group,
    }, { preserveScroll: true });
    const exportUrl = route("reports.export", {
        type: "outstanding_payments",
        q: filters.q || "",
        age_group: filters.age_group === "all" ? "" : filters.age_group,
    });
    const ageLabel = { all: "Semua kelompok umur", "0_7": "0-7 hari", "8_30": "8-30 hari", over_30: ">30 hari" }[filters.age_group] || "Semua kelompok umur";
    const chip = (active) =>
        `min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition ${active
            ? "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
            : "border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"}`;

    return (
        <>
            <Head title="Laporan Tertunggak" />
            <div className="space-y-4">
                <PageHeader
                    title="Laporan Tertunggak"
                    description="Sisa tagihan order servis siap diambil dan penjualan part diserahkan yang belum lunas per saat ini, tertua dulu."
                >
                    <a href={exportUrl} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconDownload size={18} aria-hidden="true" /> Ekspor CSV
                    </a>
                </PageHeader>

                <StatStrip
                    items={[
                        { title: "Total Tertunggak per saat ini", value: summary.total_outstanding, subtitle: `Sesuai saringan ${ageLabel} · Order servis ${formatCurrency(summary.tertunggak?.service)} · Penjualan part ${formatCurrency(summary.tertunggak?.part)}`, tone: "danger", format: "currency" },
                        { title: "Jumlah Tagihan Tertunggak", value: summary.count_outstanding, subtitle: `Sesuai saringan ${ageLabel} · ${summary.tertunggak?.service_count ?? 0} order servis · ${summary.tertunggak?.part_count ?? 0} penjualan part`, tone: "warning" },
                        { title: "Uang Muka per saat ini (Semua)", value: summary.uang_muka?.total, subtitle: `Semua, tidak mengikuti saringan umur · ${summary.uang_muka?.count ?? 0} transaksi, bukan tertunggak`, tone: "accent", format: "currency" },
                        { title: "Utang Supplier per saat ini (Semua)", value: summary.utang_supplier?.total, subtitle: `Semua, tidak mengikuti saringan umur · ${summary.utang_supplier?.count ?? 0} transaksi pembelian belum lunas`, tone: "primary", format: "currency" },
                    ]}
                />

                <Card className="velora-layered"><CardBody>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
                        <div className="flex-1">
                            <label htmlFor="outstanding-search" className="mb-2 block text-sm font-medium">Cari nama, plat, nomor, atau telepon</label>
                            <div className="flex gap-2">
                                <input id="outstanding-search" value={search} onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") apply({ q: search, age_group: filters.age_group }); }}
                                    placeholder="Contoh: nama pelanggan, AG1234, nomor order..."
                                    className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                                <button onClick={() => apply({ q: search, age_group: filters.age_group })} className={chip(false)}>
                                    <span className="inline-flex items-center gap-2"><IconSearch size={18} /> Cari</span>
                                </button>
                            </div>
                        </div>
                        <div>
                            <p className="mb-2 text-sm font-medium">Kelompok umur</p>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" aria-pressed={filters.age_group === "all"} onClick={() => apply({ q: filters.q, age_group: "all" })} className={chip(filters.age_group === "all")}>Semua</button>
                                {(summary.age_groups || []).map((group) => (
                                    <button type="button" aria-pressed={filters.age_group === group.value} key={group.value} onClick={() => apply({ q: filters.q, age_group: group.value })} className={chip(filters.age_group === group.value)}>
                                        {group.label} · {group.count} · {formatCurrency(group.total)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </CardBody></Card>

                <Card className="velora-layered">
                    <CardHeader><CardTitle>Order Servis Belum Lunas</CardTitle></CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={tableHeadRowClass}><tr>
                                    <th scope="col" className={tableHeadClass()}>No. SO</th>
                                    <th scope="col" className={tableHeadClass()}>Pelanggan / Kontak</th>
                                    <th scope="col" className={tableHeadClass()}>Plat</th>
                                    <th scope="col" className={tableHeadClass("right")}>Total</th>
                                    <th scope="col" className={tableHeadClass("right")}>Sudah Dibayar</th>
                                    <th scope="col" className={tableHeadClass("right")}>Sisa</th>
                                    <th scope="col" className={tableHeadClass("center")}>Status</th>
                                    <th scope="col" className={tableHeadClass("center")}>Umur</th>
                                    <th scope="col" className={tableHeadClass()}>Siap Diambil</th>
                                </tr></thead>
                                <tbody className={tableBodyClass}>
                                    {orders.data.length > 0 ? orders.data.map((order) => (
                                        <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className={`${tableCellClass()} font-medium`}>
                                                <Link href={route("service-orders.show", order.id)} className="text-primary-600 hover:underline dark:text-primary-300">{order.order_number}</Link>
                                            </td>
                                            <td className={tableCellClass()}>
                                                {order.customer_name || "-"}
                                                {(order.contact_phone || (order.contact_name && order.contact_name !== order.customer_name)) && (
                                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                        {order.contact_name && order.contact_name !== order.customer_name
                                                            ? `Kontak: ${order.contact_name}${order.contact_phone ? ` · ${order.contact_phone}` : ""}`
                                                            : order.contact_phone}
                                                    </span>
                                                )}
                                            </td>
                                            <td className={`${tableCellClass()} text-slate-600 dark:text-slate-400`}>{order.vehicle_plate || "-"}</td>
                                            <MoneyCells row={order} />
                                        </tr>
                                    )) : (
                                        <tr><td colSpan="9"><EmptyState title="Tidak ada order servis tertunggak" description="Tidak ada yang cocok dengan saringan ini. Coba ubah saringan." className="py-10" /></td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination links={orders.links || []} />
                    </CardBody>
                </Card>

                <Card className="velora-layered">
                    <CardHeader><CardTitle>Penjualan Part Belum Lunas</CardTitle></CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={tableHeadRowClass}><tr>
                                    <th scope="col" className={tableHeadClass()}>No. Penjualan</th>
                                    <th scope="col" className={tableHeadClass()}>Pelanggan / Kontak</th>
                                    <th scope="col" className={tableHeadClass("right")}>Total</th>
                                    <th scope="col" className={tableHeadClass("right")}>Sudah Dibayar</th>
                                    <th scope="col" className={tableHeadClass("right")}>Sisa</th>
                                    <th scope="col" className={tableHeadClass("center")}>Status</th>
                                    <th scope="col" className={tableHeadClass("center")}>Umur</th>
                                    <th scope="col" className={tableHeadClass()}>Siap/Selesai</th>
                                </tr></thead>
                                <tbody className={tableBodyClass}>
                                    {partSales.data.length > 0 ? partSales.data.map((sale) => (
                                        <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className={`${tableCellClass()} font-medium`}>
                                                <Link href={route("part-sales.show", sale.id)} className="text-primary-600 hover:underline dark:text-primary-300">{sale.sale_number}</Link>
                                            </td>
                                            <td className={tableCellClass()}>
                                                {sale.customer_name || "-"}
                                                <span className="block text-xs text-slate-500 dark:text-slate-400">{sale.contact_phone || "Tanpa telepon"}</span>
                                            </td>
                                            <MoneyCells row={sale} />
                                        </tr>
                                    )) : (
                                        <tr><td colSpan="8"><EmptyState title="Tidak ada penjualan part tertunggak" description="Tidak ada yang cocok dengan saringan ini. Coba ubah saringan." className="py-10" /></td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination links={partSales.links || []} />
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
