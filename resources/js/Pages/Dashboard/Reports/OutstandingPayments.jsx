import React, { useState } from "react";
import { Head, Link, router } from "@inertiajs/react";
import { IconClock, IconAlertCircle, IconDownload, IconSearch } from "@tabler/icons-react";
import { toDisplayDate } from "@/Utils/datetime";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { formatCurrency } from "@/Utils/format";
import Pagination from "@/Components/Dashboard/Pagination";

const paymentBadge = (status) =>
    status === "partial"
        ? "bg-primary-100 text-primary-700 border border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50"
        : "bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50";

function MoneyCells({ row }) {
    return (
        <>
            <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(row.grand_total)}</td>
            <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(row.paid_amount)}</td>
            <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCurrency(row.remaining_amount)}</td>
            <td className="px-4 py-3 text-center">
                <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${paymentBadge(row.payment_status)}`}>
                    {row.payment_status_label}
                </span>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{row.status_label}</span>
            </td>
            <td className="px-4 py-3 text-center">
                <span className="font-semibold tabular-nums">{row.days_outstanding} hari</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{row.age_group_label}</span>
            </td>
            <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{toDisplayDate(row.outstanding_since)}</td>
        </>
    );
}

const headCell = "px-4 py-3 font-semibold";
const headRow = "border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400";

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
    const chip = (active) =>
        `min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition ${active
            ? "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
            : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"}`;

    return (
        <>
            <Head title="Laporan Tertunggak" />
            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Laporan Tertunggak</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Sisa tagihan siap diambil/selesai per saat ini, tertua dulu. Umur dihitung dari tanggal siap diambil atau selesai, bukan tanggal dibuat.
                        </p>
                    </div>
                    <a href={exportUrl} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconDownload size={18} /> Ekspor CSV
                    </a>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Card><CardBody className="flex items-center justify-between">
                        <div>
                            <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Total Tertunggak per saat ini (sesuai saringan)</p>
                            <p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.total_outstanding)}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Order servis {formatCurrency(summary.tertunggak?.service)} · Penjualan part {formatCurrency(summary.tertunggak?.part)}
                            </p>
                        </div>
                        <IconAlertCircle size={32} strokeWidth={1.5} className="text-danger-600 dark:text-danger-300" />
                    </CardBody></Card>
                    <Card><CardBody className="flex items-center justify-between">
                        <div>
                            <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Jumlah Tagihan Tertunggak (sesuai saringan)</p>
                            <p className="text-2xl font-bold tabular-nums">{summary.count_outstanding}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {summary.tertunggak?.service_count ?? 0} order servis · {summary.tertunggak?.part_count ?? 0} penjualan part
                            </p>
                        </div>
                        <IconClock size={32} strokeWidth={1.5} className="text-warning-700 dark:text-warning-300" />
                    </CardBody></Card>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Card><CardBody>
                        <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Uang Muka per saat ini (terpisah)</p>
                        <p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.uang_muka?.total)}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {summary.uang_muka?.count ?? 0} transaksi · pembayaran pekerjaan/barang belum diserahkan, bukan tertunggak.
                        </p>
                    </CardBody></Card>
                    <Card><CardBody>
                        <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Utang Supplier per saat ini (terpisah)</p>
                        <p className="text-2xl font-bold tabular-nums">{formatCurrency(summary.utang_supplier?.total)}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {summary.utang_supplier?.count ?? 0} transaksi · sisa pembelian part diterima yang belum lunas.
                        </p>
                    </CardBody></Card>
                </div>

                <Card><CardBody>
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
                                <button onClick={() => apply({ q: filters.q, age_group: "all" })} className={chip(filters.age_group === "all")}>Semua</button>
                                {(summary.age_groups || []).map((group) => (
                                    <button key={group.value} onClick={() => apply({ q: filters.q, age_group: group.value })} className={chip(filters.age_group === group.value)}>
                                        {group.label} · {group.count} · {formatCurrency(group.total)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </CardBody></Card>

                <Card>
                    <CardHeader><CardTitle>Order servis mana yang belum lunas?</CardTitle></CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={headRow}><tr>
                                    <th scope="col" className={`${headCell} text-left`}>No. SO</th>
                                    <th scope="col" className={`${headCell} text-left`}>Pelanggan / Kontak</th>
                                    <th scope="col" className={`${headCell} text-left`}>Plat</th>
                                    <th scope="col" className={`${headCell} text-right`}>Total</th>
                                    <th scope="col" className={`${headCell} text-right`}>Sudah Dibayar</th>
                                    <th scope="col" className={`${headCell} text-right`}>Sisa</th>
                                    <th scope="col" className={`${headCell} text-center`}>Status</th>
                                    <th scope="col" className={`${headCell} text-center`}>Umur</th>
                                    <th scope="col" className={`${headCell} text-left`}>Siap Diambil</th>
                                </tr></thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {orders.data.length > 0 ? orders.data.map((order) => (
                                        <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3 font-medium">
                                                <Link href={route("service-orders.show", order.id)} className="text-primary-600 hover:underline dark:text-primary-300">{order.order_number}</Link>
                                            </td>
                                            <td className="px-4 py-3">
                                                {order.customer_name || "-"}
                                                <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                    Kontak: {order.contact_name || "-"}{order.contact_phone ? ` · ${order.contact_phone}` : ""}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{order.vehicle_plate || "-"}</td>
                                            <MoneyCells row={order} />
                                        </tr>
                                    )) : (
                                        <tr><td colSpan="9" className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Tidak ada order servis tertunggak yang cocok dengan saringan ini.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination links={orders.links || []} />
                    </CardBody>
                </Card>

                <Card>
                    <CardHeader><CardTitle>Penjualan part mana yang belum lunas?</CardTitle></CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={headRow}><tr>
                                    <th scope="col" className={`${headCell} text-left`}>No. Penjualan</th>
                                    <th scope="col" className={`${headCell} text-left`}>Pelanggan / Kontak</th>
                                    <th scope="col" className={`${headCell} text-right`}>Total</th>
                                    <th scope="col" className={`${headCell} text-right`}>Sudah Dibayar</th>
                                    <th scope="col" className={`${headCell} text-right`}>Sisa</th>
                                    <th scope="col" className={`${headCell} text-center`}>Status</th>
                                    <th scope="col" className={`${headCell} text-center`}>Umur</th>
                                    <th scope="col" className={`${headCell} text-left`}>Siap/Selesai</th>
                                </tr></thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {partSales.data.length > 0 ? partSales.data.map((sale) => (
                                        <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3 font-medium">
                                                <Link href={route("part-sales.show", sale.id)} className="text-primary-600 hover:underline dark:text-primary-300">{sale.sale_number}</Link>
                                            </td>
                                            <td className="px-4 py-3">
                                                {sale.customer_name || "-"}
                                                <span className="block text-xs text-slate-500 dark:text-slate-400">{sale.contact_phone || "Tanpa telepon"}</span>
                                            </td>
                                            <MoneyCells row={sale} />
                                        </tr>
                                    )) : (
                                        <tr><td colSpan="8" className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Tidak ada penjualan part tertunggak yang cocok dengan saringan ini.</td></tr>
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
