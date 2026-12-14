import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import { useRealtimeReportHistoryReload } from "@/Hooks/useRealtimeReportHistoryReload";
import { formatCurrency } from "@/Utils/format";
import PartSearchPicker from "@/Components/Dashboard/PartSearchPicker";
import Pagination from "@/Components/Dashboard/Pagination";

export default function PartsInventoryReport({ parts = {}, selectedPart = null, filters = {}, summary = {} }) {
    useRealtimeReportHistoryReload();
    const [selectedStatus, setSelectedStatus] = useState(filters.status);

    const handleStatusChange = (status) => {
        setSelectedStatus(status);
        router.get(route("reports.parts-inventory.index"), {
            status: status === "all" ? "" : status,
            part_id: filters.part_id || "",
        }, { preserveScroll: true });
    };
    const handlePartChange = (part) => {
        router.get(route("reports.parts-inventory.index"), {
            status: selectedStatus === "all" ? "" : selectedStatus,
            part_id: part?.id || "",
        }, { preserveScroll: true });
    };
    const rows = parts.data || [];

    return (
        <>
            <Head title="Laporan Inventori Sparepart" />

            <div className="space-y-6">
                {/* Header */}
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                        Laporan Inventori Sparepart
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Nilai stok memakai harga jual saat ini. Angka ini bukan saldo kas, bukan pendapatan, dan bukan laba.
                    </p>
                </div>

                {/* Summary */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Total Sparepart
                            </p>
                            <p className="text-2xl font-bold">
                                {summary.total_parts}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                Nilai Stok (Harga Jual)
                            </p>
                            <p className="text-2xl font-bold">
                                {formatCurrency(summary.total_stock_value)}
                            </p>
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
                                    Stok Rendah
                                </p>
                                <p className="text-2xl font-bold">
                                    {summary.low_stock_items}
                                </p>
                            </div>
                            <IconAlertTriangle
                                size={32}
                                strokeWidth={1.5}
                                className="text-danger-600 dark:text-danger-300"
                            />
                        </CardBody>
                    </Card>
                </div>

                {/* Filters */}
                <Card>
                    <CardBody>
                        <div className="flex flex-col gap-4 md:flex-row md:items-end"><div className="min-w-64 flex-1"><PartSearchPicker label="Saring Sparepart" selectedPart={selectedPart} onSelect={handlePartChange} placeholder="Semua sparepart, ketik untuk menyaring..." /></div><div className="flex gap-2">
                            <button
                                onClick={() => handleStatusChange("all")}
                                className={`min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition ${
                                    selectedStatus === "all"
                                        ? "bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900"
                                        : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                }`}
                            >
                                Semua
                            </button>
                            <button
                                onClick={() => handleStatusChange("low")}
                                className={`min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition ${
                                    selectedStatus === "low"
                                        ? "bg-danger-600 text-white"
                                        : "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                }`}
                            >
                                Stok Rendah
                            </button>
                        </div></div>
                    </CardBody>
                </Card>

                {/* Parts Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>Sparepart mana yang stoknya perlu diperhatikan?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            Nama Sparepart
                                        </th>
                                        <th scope="col" className="text-left py-3 px-4 font-semibold">
                                            Kategori
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Stok
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Batas Pesan Ulang
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Harga Satuan
                                        </th>
                                        <th scope="col" className="text-right py-3 px-4 font-semibold">
                                            Nilai Stok
                                        </th>
                                        <th scope="col" className="text-center py-3 px-4 font-semibold">
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {rows.length > 0 ? (
                                        rows.map((part) => (
                                            <tr
                                                key={part.id}
                                                className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                                    part.status === "low"
                                                        ? "bg-danger-50 dark:bg-danger-900/20"
                                                        : ""
                                                }`}
                                            >
                                                <td className="py-3 px-4 font-medium">
                                                    {part.name}
                                                </td>
                                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                                    {part.category || "-"}
                                                </td>
                                                <td className="py-3 px-4 text-center font-semibold">
                                                    {part.stock}
                                                </td>
                                                <td className="py-3 px-4 text-center text-slate-600 dark:text-slate-300">
                                                    {part.reorder_level}
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    Rp{" "}
                                                    {formatCurrency(part.price)}
                                                </td>
                                                <td className="py-3 px-4 text-right font-semibold">
                                                    Rp{" "}
                                                    {formatCurrency(part.stock_value)}
                                                </td>
                                                <td className="py-3 px-4 text-center">
                                                    {part.status === "low" ? (
                                                        <span className="inline-block rounded-md border border-danger-200 bg-danger-100 px-2.5 py-1 text-xs font-medium text-danger-700 dark:border-danger-900/50 dark:bg-danger-950/40 dark:text-danger-300">
                                                            Rendah
                                                        </span>
                                                    ) : (
                                                        <span className="inline-block px-2.5 py-1 bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50 rounded-md text-xs font-medium">
                                                            Normal
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan="7"
                                                className="py-6 text-center text-slate-500 dark:text-slate-400"
                                            >
                                                {filters.part_id ? "Sparepart terpilih tidak cocok dengan saringan status ini." : selectedStatus === "low" ? "Tidak ada sparepart dengan stok rendah." : "Belum ada data sparepart."}
                                            </td>
                                        </tr>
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

