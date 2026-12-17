import React from "react";
import { Head, router } from "@inertiajs/react";
import { IconAlertTriangle, IconDownload } from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { formatCurrency } from "@/Utils/format";
import PartSearchPicker from "@/Components/Dashboard/PartSearchPicker";
import Pagination from "@/Components/Dashboard/Pagination";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableNumericCellClass, tableRowClass } from "@/Components/Dashboard/Table";

const filterButton = (active, danger = false) =>
    `min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition ${
        active
            ? danger
                ? "bg-danger-600 text-white"
                : "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
            : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    }`;

export default function PartsInventoryReport({ parts = {}, selectedPart = null, filters = {}, summary = {} }) {
    const apply = (next) => {
        router.get(route("reports.parts-inventory.index"), {
            status: next.status === "all" ? "" : next.status,
            part_status: next.part_status,
            part_id: next.part_id || "",
        }, { preserveScroll: true });
    };
    const rows = parts.data || [];
    const exportUrl = route("reports.export", {
        type: "parts_inventory",
        status: filters.status === "all" ? "" : filters.status,
        part_status: filters.part_status,
        part_id: filters.part_id || "",
    });

    return (
        <>
            <Head title="Laporan Inventaris Sparepart" />
            <div className="space-y-4">
                <PageHeader
                    title="Laporan Inventaris Sparepart"
                    description="Nilai harga jual dan modal FIFO tercatat ditampilkan terpisah. Unit tanpa modal tercatat dihitung sebagai modal tidak diketahui, bukan dikarang. Kartu ringkasan mengikuti saringan aktif."
                >
                    <a href={exportUrl} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconDownload size={18} aria-hidden="true" /> Ekspor CSV
                    </a>
                </PageHeader>

                <StatStrip
                    items={[
                        { title: "Total Sparepart", value: summary.total_parts, subtitle: "Sesuai saringan", tone: "slate" },
                        { title: "Nilai Stok Harga Jual", value: summary.total_stock_value, tone: "primary", format: "currency" },
                        { title: "Nilai Modal FIFO Tercatat", value: summary.total_fifo_cost_value, subtitle: "Unit fisik dengan batch bermodal tercatat", tone: "accent", format: "currency" },
                        { title: "Modal Tidak Diketahui", value: summary.unknown_cost_qty ?? 0, subtitle: `unit · ${summary.unknown_cost_parts ?? 0} part · harga jual ${formatCurrency(summary.unknown_cost_sell_value)}`, tone: "warning" },
                        { title: "Stok Rendah", value: summary.low_stock_items, tone: "danger", icon: IconAlertTriangle },
                    ]}
                />

                <Card className="velora-layered"><CardBody>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
                        <div className="min-w-64 flex-1">
                            <PartSearchPicker label="Saring Sparepart" selectedPart={selectedPart}
                                onSelect={(part) => apply({ ...filters, part_id: part?.id || "" })}
                                placeholder="Semua sparepart, ketik untuk menyaring..." />
                        </div>
                        <div>
                            <p className="mb-2 text-sm font-medium">Status stok</p>
                            <div className="flex gap-2">
                                <button onClick={() => apply({ ...filters, status: "all" })} className={filterButton(filters.status === "all")}>Semua</button>
                                <button onClick={() => apply({ ...filters, status: "low" })} className={filterButton(filters.status === "low", true)}>Stok Rendah</button>
                            </div>
                        </div>
                        <div>
                            <p className="mb-2 text-sm font-medium">Status part</p>
                            <div className="flex flex-wrap gap-2">
                                <button onClick={() => apply({ ...filters, part_status: "active" })} className={filterButton(filters.part_status === "active")}>Aktif</button>
                                <button onClick={() => apply({ ...filters, part_status: "inactive" })} className={filterButton(filters.part_status === "inactive")}>Nonaktif</button>
                                <button onClick={() => apply({ ...filters, part_status: "all" })} className={filterButton(filters.part_status === "all")}>Semua Status</button>
                            </div>
                        </div>
                    </div>
                </CardBody></Card>

                <Card className="velora-layered">
                    <CardHeader><CardTitle>Sparepart mana yang stoknya perlu diperhatikan?</CardTitle></CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className={tableHeadRowClass}>
                                    <tr>
                                        <th scope="col" className={tableHeadClass()}>Sparepart</th>
                                        <th scope="col" className={tableHeadClass()}>Rak</th>
                                        <th scope="col" className={tableHeadClass()}>Supplier</th>
                                        <th scope="col" className={tableHeadClass("center")}>Stok</th>
                                        <th scope="col" className={tableHeadClass("right")}>Nilai Harga Jual</th>
                                        <th scope="col" className={tableHeadClass("right")}>Modal FIFO Tercatat</th>
                                        <th scope="col" className={tableHeadClass("right")}>Modal Tidak Diketahui</th>
                                        <th scope="col" className={tableHeadClass("center")}>Status</th>
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {rows.length > 0 ? rows.map((part) => (
                                        <tr key={part.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${part.stock_status === "low" ? "bg-danger-50 dark:bg-danger-900/20" : ""}`}>
                                            <td className={tableCellClass()}>
                                                <p className="font-medium">{part.name}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{part.code || "Tanpa kode"}{part.category ? ` · ${part.category}` : ""}</p>
                                            </td>
                                            <td className={tableCellClass()}>{part.rack_location || "-"}</td>
                                            <td className={`${tableCellClass()} text-slate-600 dark:text-slate-400`}>{part.supplier_names?.join(", ") || "-"}</td>
                                            <td className={tableCellClass("center")}>
                                                <span className="font-semibold tabular-nums">{part.stock}</span>
                                                <span className="block text-xs text-slate-500 dark:text-slate-400">minimal {part.minimal_stock > 0 ? part.minimal_stock : "-"}</span>
                                            </td>
                                            <td className={tableNumericCellClass}>
                                                {formatCurrency(part.stock_value)}
                                                <span className="block text-xs text-slate-500 dark:text-slate-400">{formatCurrency(part.price)} / unit</span>
                                            </td>
                                            <td className={`${tableNumericCellClass} font-semibold`}>{formatCurrency(part.fifo_cost_value)}</td>
                                            <td className={tableNumericCellClass}>
                                                {part.unknown_cost_qty > 0 ? (
                                                    <>{part.unknown_cost_qty} unit<span className="block text-xs text-slate-500 dark:text-slate-400">harga jual {formatCurrency(part.unknown_cost_sell_value)}</span></>
                                                ) : "-"}
                                            </td>
                                            <td className={tableCellClass("center")}>
                                                <span className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium ${part.stock_status === "low" ? "border-danger-200 bg-danger-100 text-danger-700 dark:border-danger-900/50 dark:bg-danger-950/40 dark:text-danger-300" : "border-success-200 bg-success-100 text-success-700 dark:border-success-900/50 dark:bg-success-950/40 dark:text-success-300"}`}>
                                                    {part.stock_status === "low" ? "Rendah" : "Normal"}
                                                </span>
                                                {part.part_status === "inactive" && (
                                                    <span className="mt-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Nonaktif</span>
                                                )}
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr><td colSpan="8" className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">
                                            Tidak ada sparepart yang cocok dengan saringan ini.
                                        </td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination links={parts.links || []} />
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
