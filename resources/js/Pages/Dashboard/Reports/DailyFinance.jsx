import React, { useState } from "react";
import { Head, router } from "@inertiajs/react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import {
    IconArrowDownRight,
    IconArrowUpRight,
    IconCalendar,
    IconDownload,
    IconExternalLink,
    IconFilter,
    IconReportMoney,
    IconWallet,
} from "@tabler/icons-react";
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateTime } from '@/Utils/datetime';


const sourceBadgeClass = {
    service_order: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
    part_sale: "bg-accent-100 text-accent-700 border-accent-200 dark:bg-accent-950/40 dark:text-accent-300 dark:border-accent-900/50",
    part_purchase: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
    payment_record: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    cash_transaction: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
};

const flowBadgeClass = {
    in: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    out: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50",
    neutral: "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

const flowLabel = {
    in: "Masuk",
    out: "Keluar",
    neutral: "Netral",
};

const statusBadgeClass = {
    unpaid: "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    partial: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
    paid: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    income: "bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50",
    expense: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-900/50",
    change_given: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-900/50",
    adjustment: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-900/50",
};

const toDateInput = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

export default function DailyFinanceReport({ filters = {}, summary = {}, sourceSummary = [], transactions }) {
    // Tahan props lama/baru: kartu keuangan terperinci hanya tampil bila
    // backend mengirimnya, tidak dikarang dari saldo buku.
    const totalOf = (value) => (value && typeof value === "object" ? value.total : value);
    const financeCards = [
        ["Pendapatan", summary.pendapatan ?? summary.revenue, "Service siap diambil dan part diserahkan pada hari ini, dibayar atau belum."],
        ["Total Penerimaan", summary.penerimaan_total, "Tunai + non-tunai diterima hari ini, termasuk DP."],
        ["Penerimaan Tunai", summary.penerimaan_tunai ?? summary.cash_received, "Porsi tunai diterima per tanggal terima, termasuk DP, neto sesudah kembalian."],
        ["Penerimaan Non-Tunai", summary.penerimaan_non_tunai ?? summary.non_cash_received, "QRIS, transfer, dan EDC per tanggal terima, termasuk DP."],
        ["Kembalian", summary.kembalian, "Kembalian cash tercatat terpisah dari penerimaan."],
        ["Pembayaran Supplier", summary.pembayaran_supplier, "Keluar untuk pembelian part hari ini."],
        ["Pembayaran Lain", summary.pembayaran_lain, "Keluar pembayaran selain supplier hari ini."],
        ["Kas Manual Masuk", summary.kas_manual_masuk, "Kas manual masuk hari ini; ikut persamaan neto buku."],
        ["Kas Manual Keluar", summary.kas_manual_keluar, "Kas manual keluar hari ini; ikut persamaan neto buku."],
        ["Potongan Pembulatan", summary.pembulatan_manual, "Potongan pembulatan pembayaran, bukan arus kas; tidak menambah penerimaan dan tidak masuk persamaan neto buku."],
        ["Saldo Laci Fisik per saat ini", summary.saldo_laci_fisik ?? summary.drawer_balance, "Uang tunai di laci saat ini dari jumlah tiap pecahan."],
        ["Tertunggak per saat ini", totalOf(summary.tertunggak ?? summary.outstanding), "Sisa order siap/selesai dan penjualan part siap diserahkan/selesai."],
        ["Uang Muka per saat ini", totalOf(summary.uang_muka ?? summary.down_payment), "Pembayaran pekerjaan/barang belum diserahkan, terpisah dari pendapatan."],
        ["Utang Supplier per saat ini", totalOf(summary.utang_supplier ?? summary.supplier_debt), "Sisa pembelian part diterima yang belum lunas."],
        ["Penerimaan Lama Tak Terperinci per saat ini", totalOf(summary.penerimaan_lama_tak_terperinci), "Data lama tanpa rincian metode/tanggal; tidak masuk penerimaan hari ini."],
    ].filter(([, value]) => value !== undefined && value !== null);

    const [formData, setFormData] = useState({
        date: filters.date,
        per_page: Number(filters.per_page || 50),
    });

    const transactionData = Array.isArray(transactions)
        ? transactions
        : transactions?.data || [];

    const submitFilter = (event) => {
        event.preventDefault();
        router.get(route("reports.daily-finance.index"), formData);
    };

    const applyDate = (date) => {
        const next = { ...formData, date };
        setFormData(next);
        router.get(route("reports.daily-finance.index"), next);
    };

    const handleExport = () => {
        router.get(route("reports.export"), { type: "daily_finance", date: filters.date });
    };

    const handlePaginate = (page) => {
        router.get(route("reports.daily-finance.index"), {
            ...filters,
            page,
        });
    };

    const today = toDateInput(new Date());
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = toDateInput(yesterdayDate);

    return (
        <>
            <Head title="Monitoring Keuangan Harian" />

            <div className="space-y-6">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                    <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                        <div className="max-w-3xl space-y-3">
                            <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                Monitoring Harian
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight">Monitoring Keuangan Harian</h1>
                                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                                    Saldo di halaman ini adalah saldo buku (catatan transaksi), bukan saldo laci fisik. Pendapatan service dihitung saat siap diambil dan part saat diserahkan; penerimaan dihitung per metode dan tanggal terima, termasuk DP, dengan kembalian tercatat terpisah. Data lama tanpa rincian metode ditandai tidak terperinci.
                                </p>
                            </div>
                        </div>

                        <button type="button" onClick={handleExport} className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <IconDownload size={16} aria-hidden="true" /> Ekspor CSV
                        </button>
                        <form onSubmit={submitFilter} className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                                <div>
                                    <label htmlFor="daily-finance-date" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal</label>
                                    <input
                                        id="daily-finance-date"
                                        type="date"
                                        value={formData.date}
                                        onChange={(event) => setFormData((prev) => ({ ...prev, date: event.target.value }))}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
                                    />
                                </div>
                                <div className="flex items-end">
                                    <button
                                        type="submit"
                                        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconFilter size={16} />
                                        Tampilkan
                                    </button>
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => applyDate(today)}
                                    className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Hari Ini
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyDate(yesterday)}
                                    className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Kemarin
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconWallet size={22} />
                                </div>
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Saldo Awal Buku</p>
                                    <p className="text-xl font-bold">{formatCurrency(summary.opening_balance)}</p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconArrowUpRight size={22} />
                                </div>
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Uang Masuk (Buku)</p>
                                    <p className="text-xl font-bold text-success-700 dark:text-success-300">{formatCurrency(summary.money_in)}</p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconArrowDownRight size={22} />
                                </div>
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Uang Keluar (Buku)</p>
                                    <p className="text-xl font-bold text-danger-600 dark:text-danger-300">{formatCurrency(summary.money_out)}</p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconReportMoney size={22} />
                                </div>
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Neto Buku Hari Ini</p>
                                    <p className={`text-xl font-bold ${summary.net_movement >= 0 ? "text-primary-600 dark:text-primary-300" : "text-danger-600 dark:text-danger-300"}`}>
                                        {formatCurrency(summary.net_movement)}
                                    </p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>
                    <Card>
                        <CardBody>
                            <div className="flex items-center gap-3">
                                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconCalendar size={22} />
                                </div>
                                <div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Saldo Akhir Buku</p>
                                    <p className="text-xl font-bold">{formatCurrency(summary.closing_balance)}</p>
                                </div>
                            </div>
                        </CardBody>
                    </Card>
                </div>

                {financeCards.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                        {financeCards.map(([label, value, hint]) => (
                            <Card key={label}>
                                <CardBody>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
                                    <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(value)}</p>
                                    <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                )}

                <Card>
                    <CardHeader>
                        <CardTitle>Dari sumber apa uang masuk dan keluar?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
                            {sourceSummary.length === 0 ? (
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-500 dark:text-slate-400 lg:col-span-4">
                                    Belum ada arus uang pada tanggal {filters.date}. Coba pilih tanggal lain.
                                </div>
                            ) : (
                                sourceSummary.map((item) => (
                                    <div key={item.source} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                        <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${sourceBadgeClass[item.source] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}>
                                            {item.source_label}
                                        </span>
                                        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{item.transaction_count} transaksi</p>
                                        <div className="mt-3 space-y-1 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-slate-500 dark:text-slate-400">Masuk</span>
                                                <span className="font-semibold text-success-700 dark:text-success-300">{formatCurrency(item.money_in)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500 dark:text-slate-400">Keluar</span>
                                                <span className="font-semibold text-danger-600 dark:text-danger-300">{formatCurrency(item.money_out)}</span>
                                            </div>
                                            <div className="flex justify-between border-t pt-2">
                                                <span className="text-slate-500 dark:text-slate-400">Neto</span>
                                                <span className={`font-bold ${item.net_amount >= 0 ? "text-slate-900 dark:text-slate-50" : "text-danger-600 dark:text-danger-300"}`}>
                                                    {formatCurrency(item.net_amount)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </CardBody>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Transaksi apa saja yang menggerakkan saldo buku?</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <tr>
                                        <th scope="col" className="px-3 py-3 text-left font-semibold">Waktu</th>
                                        <th scope="col" className="px-3 py-3 text-left font-semibold">Sumber</th>
                                        <th scope="col" className="px-3 py-3 text-left font-semibold">Referensi</th>
                                        <th scope="col" className="px-3 py-3 text-left font-semibold">Keterangan</th>
                                        <th scope="col" className="px-3 py-3 text-center font-semibold">Arus</th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">Nominal</th>
                                        <th scope="col" className="px-3 py-3 text-left font-semibold">Status</th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">Saldo Buku Berjalan</th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                    {transactionData.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} className="py-8 text-center text-slate-500 dark:text-slate-400">
                                                Tidak ada transaksi pada tanggal {filters.date}.
                                            </td>
                                        </tr>
                                    ) : (
                                        transactionData.map((item) => (
                                            <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="whitespace-nowrap px-3 py-3">{item.date ? toDisplayDateTime(item.date) : "-"}</td>
                                                <td className="px-3 py-3">
                                                    <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${sourceBadgeClass[item.source] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}>
                                                        {item.source_label}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 font-medium">
                                                    {item.reference || "-"}
                                                    {(item.is_legacy || item.detailed === false || item.payment_detail_missing) && (
                                                        <span className="ml-2 inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                            Data lama, tidak terperinci
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">{item.description || "-"}</td>
                                                <td className="px-3 py-3 text-center">
                                                    <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${flowBadgeClass[item.flow] || flowBadgeClass.neutral}`}>
                                                        {flowLabel[item.flow] || item.flow}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(item.amount)}</td>
                                                <td className="px-3 py-3">
                                                    <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${statusBadgeClass[item.status] || "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}>
                                                        {item.status_label || item.status || "-"}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(item.running_balance)}</td>
                                                <td className="px-3 py-3 text-right">
                                                    {item.detail_url ? (
                                                        <a
                                                            href={item.detail_url}
                                                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            <IconExternalLink size={14} />
                                                            Buka
                                                        </a>
                                                    ) : (
                                                        <span className="text-xs text-slate-500 dark:text-slate-400">Tidak tersedia</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {!Array.isArray(transactions) && transactions?.last_page > 1 && (
                            <div className="mt-4 flex items-center justify-between">
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Halaman {transactions.current_page} dari {transactions.last_page}
                                </p>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handlePaginate(transactions.current_page - 1)}
                                        disabled={transactions.current_page <= 1}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Sebelumnya
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handlePaginate(transactions.current_page + 1)}
                                        disabled={transactions.current_page >= transactions.last_page}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Berikutnya
                                    </button>
                                </div>
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
