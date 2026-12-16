import React from "react";
import { Head } from "@inertiajs/react";
import {
    IconUsers,
    IconFileDescription,
    IconTrendingUp,
    IconAward,
} from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";

export default function MechanicDashboard({ mechanics, summary, can_view_managerial = false }) {
    return (
        <>
            <Head title="Dashboard Performa Mekanik" />

            <div className="space-y-6">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Performa Mekanik</h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{can_view_managerial ? 'Bandingkan beban order, penyelesaian, dan penghasilan tiap mekanik.' : 'Bandingkan beban order dan penyelesaian tiap mekanik. Penghasilan hanya untuk manajerial.'}</p>
                </div>
                {/* Ringkasan */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Total Mekanik
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    {summary.total_mechanics}
                                </p>
                            </div>
                            <IconUsers
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>

                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Total Order Layanan
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    {summary.total_service_orders}
                                </p>
                            </div>
                            <IconFileDescription
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>

                    {can_view_managerial && (
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Total Penghasilan
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    Rp {summary.total_earnings.toLocaleString('id-ID')}
                                </p>
                            </div>
                            <IconTrendingUp
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>
                    )}

                    {can_view_managerial && (
                    <Card>
                        <CardBody className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Rata-rata per Mekanik
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                    Rp {summary.average_earnings_per_mechanic.toLocaleString('id-ID')}
                                </p>
                            </div>
                            <IconAward
                                size={32}
                                strokeWidth={1.5}
                                className="text-slate-500 dark:text-slate-400" aria-hidden="true"
                            />
                        </CardBody>
                    </Card>
                    )}
                </div>

                {/* Mechanics Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>Performa Mekanik</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Nama
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Spesialisasi
                                        </th>
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Total Order
                                        </th>
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Selesai
                                        </th>
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Menunggu
                                        </th>
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Dikerjakan
                                        </th>
                                        {can_view_managerial && (
                                        <th scope="col" className="text-right px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Penghasilan
                                        </th>
                                        )}
                                        <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Tingkat Selesai
                                        </th>
                                        <th scope="col" className="text-right px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {mechanics.length > 0 ? (
                                        mechanics.map((mechanic) => (
                                            <tr
                                                key={mechanic.id}
                                                className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-50">
                                                    {mechanic.name}
                                                </td>
                                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                                    {mechanic.specialty || "-"}
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    {mechanic.total_service_orders}
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    <span className="inline-block px-3 py-1 bg-success-100 border border-success-200 text-success-700 rounded-md text-xs font-medium dark:bg-success-900/30 dark:text-success-300 dark:border-success-800">
                                                        {mechanic.completed_orders}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    <span className="inline-block px-3 py-1 bg-warning-100 border border-warning-200 text-warning-700 rounded-md text-xs font-medium dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800">
                                                        {mechanic.pending_orders}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    <span className="inline-block px-3 py-1 bg-primary-100 border border-primary-200 text-primary-700 rounded-md text-xs font-medium dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800">
                                                        {mechanic.in_progress_orders}
                                                    </span>
                                                </td>
                                                {can_view_managerial && (
                                                <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-900 dark:text-slate-50">
                                                    Rp{" "}
                                                    {mechanic.total_earnings.toLocaleString(
                                                        "id-ID"
                                                    )}
                                                </td>
                                                )}
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    <div className="flex items-center justify-center">
                                                        <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
                                                            <span className="text-sm font-semibold">
                                                                {mechanic.completion_rate}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300">
                                                    <a
                                                        href={route(
                                                            "mechanics.performance.show",
                                                            mechanic.id
                                                        )}
                                                        className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        Detail
                                                    </a>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="9" className="px-4 py-10 text-center">
                                                <IconUsers size={28} className="mx-auto mb-3 text-slate-400" aria-hidden="true" />
                                                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Belum ada data mekanik</p>
                                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Performa akan tampil setelah mekanik dan order layanan tercatat.</p>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
