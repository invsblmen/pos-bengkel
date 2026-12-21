import React, { useEffect, useMemo, useState } from "react";
import { Head, useForm, usePage } from "@inertiajs/react";
import { IconDownload, IconFileImport, IconUpload } from "@tabler/icons-react";
import toast from "react-hot-toast";

function SummaryCard({ title, value, className = "" }) {
    return (
        <div className={`rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${className}`}>
            <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
        </div>
    );
}

export default function Index({ datasets = [], selectedType = "", lastResult = null, importError = null, dryRun = false }) {
    const { errors } = usePage().props;
    const [expandedSheets, setExpandedSheets] = useState({});

    const { data, setData, post, processing, progress } = useForm({
        type: selectedType || (datasets[0]?.type ?? ""),
        file: null,
        dry_run: dryRun,
    });

    const selectedDataset = useMemo(() => {
        return datasets.find((item) => item.type === data.type) || null;
    }, [datasets, data.type]);

    const requiredHeaders = useMemo(() => {
        return selectedDataset?.required_headers ?? [];
    }, [selectedDataset]);

    const recommendedHeaders = useMemo(() => {
        return selectedDataset?.recommended_headers ?? [];
    }, [selectedDataset]);

    const groupedDetailFailures = useMemo(() => {
        const failures = Array.isArray(lastResult?.detail_failures) ? lastResult.detail_failures : [];
        if (failures.length === 0) {
            return [];
        }

        const grouped = failures.reduce((acc, item) => {
            const sheet = item.sheet || "Detail";
            if (!acc[sheet]) {
                acc[sheet] = [];
            }

            acc[sheet].push(item);
            return acc;
        }, {});

        return Object.entries(grouped).map(([sheet, items]) => ({
            sheet,
            items,
        }));
    }, [lastResult]);

    const warnings = Array.isArray(lastResult?.warnings) ? lastResult.warnings : [];

    useEffect(() => {
        if (groupedDetailFailures.length === 0) {
            setExpandedSheets({});
            return;
        }

        setExpandedSheets((prev) => {
            const next = {};
            groupedDetailFailures.forEach((group) => {
                next[group.sheet] = prev[group.sheet] ?? true;
            });
            return next;
        });
    }, [groupedDetailFailures]);

    const isTransactionDataset = ["service_orders", "part_purchases", "part_sales"].includes(data.type);

    const onSubmit = (e) => {
        e.preventDefault();

        if (!data.file) {
            toast.error("Pilih file Excel/CSV terlebih dulu.");
            return;
        }

        post(route("imports.store"), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                toast.success(data.dry_run ? "Pratinjau selesai diproses." : "Impor selesai diproses.");
            },
            onError: () => {
                toast.error("Impor gagal. Periksa format file dan data.");
            },
        });
    };

    return (
        <>
            <Head title="Manajemen Impor" />

            <div className="mb-6">
                <div className="flex items-center gap-3 mb-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        <IconFileImport size={20} />
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Manajemen Impor Data Bengkel</h1>
                </div>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Impor data dari sistem lama memakai file Excel/CSV, dan unduh contoh templat sesuai jenis data.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Unggah File Impor</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Gunakan urutan impor: pelanggan, kendaraan, mekanik, supplier, kategori, lalu data transaksi/master lainnya.
                    </p>
                    {isTransactionDataset && (
                        <div className="mt-3 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-xs text-warning-800 dark:border-warning-900/50 dark:bg-warning-950/30 dark:text-warning-200">
                            Jenis data transaksi memakai workbook Excel dengan beberapa sheet. CSV tidak didukung untuk pilihan ini.
                        </div>
                    )}

                    <form onSubmit={onSubmit} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="import-type" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Jenis Data</label>
                            <select
                                id="import-type"
                                value={data.type}
                                onChange={(e) => setData("type", e.target.value)}
                                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                {datasets.map((item) => (
                                    <option key={item.type} value={item.type}>
                                        {item.import_order}. {item.label}
                                    </option>
                                ))}
                            </select>
                            {errors.type && <p className="mt-1 text-xs text-danger-600 dark:text-danger-300">{errors.type}</p>}
                        </div>

                        <div>
                            <span id="import-file-label" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">File Excel / CSV</span>
                            <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 shadow-xs dark:border-slate-700 dark:bg-slate-950">
                                <input
                                    id="import-file"
                                    type="file"
                                    accept=".xlsx,.xls,.csv"
                                    aria-labelledby="import-file-label"
                                    onChange={(e) => setData("file", e.target.files?.[0] || null)}
                                    className="peer sr-only"
                                />
                                <label
                                    htmlFor="import-file"
                                    className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconUpload size={16} aria-hidden="true" />
                                    Pilih file
                                </label>
                                <span
                                    className={`min-w-0 truncate text-sm ${data.file ? "text-slate-900 dark:text-slate-50" : "text-slate-500 dark:text-slate-400"}`}
                                    title={data.file?.name || undefined}
                                >
                                    {data.file ? data.file.name : "Belum ada file dipilih"}
                                </span>
                            </div>
                            {errors.file && <p className="mt-1 text-xs text-danger-600 dark:text-danger-300">{errors.file}</p>}
                        </div>

                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                            <input
                                type="checkbox"
                                checked={data.dry_run}
                                onChange={(e) => setData("dry_run", e.target.checked)}
                                className="mt-1 h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-950"
                            />
                            <span>
                                <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">Pratinjau saja (dry run)</span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    Periksa validasi dan kecocokan data tanpa menyimpan ke basis data.
                                </span>
                            </span>
                        </label>

                        {progress && (
                            <div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Progres unggahan: {progress.percentage}%</p>
                                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={progress.percentage} aria-valuemin={0} aria-valuemax={100} aria-label="Progres unggahan">
                                    <div className="h-full rounded-full bg-slate-900 transition-[width] duration-300 ease-out dark:bg-slate-50" style={{ width: `${progress.percentage}%` }} />
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconUpload size={16} />
                            {processing ? "Memproses..." : data.dry_run ? "Pratinjau Impor" : "Mulai Impor"}
                        </button>
                    </form>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Contoh Templat</h3>
                    <p className="mb-3 mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Unduh templat per jenis data sebelum mengekspor dari sistem lama.
                    </p>
                    <div className="mb-4 rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-xs text-success-800 dark:border-success-900/60 dark:bg-success-950/40 dark:text-success-200">
                        Kolom bertanda * wajib diisi. Kolom berwarna primary adalah kolom rekomendasi.
                    </div>

                    <div className="max-h-96 overflow-y-auto pr-1 space-y-2">
                        {datasets.map((item) => (
                            <a
                                key={item.type}
                                href={route("imports.template", item.type)}
                                aria-label={`Unduh templat ${item.label}`}
                                title={`Unduh templat ${item.label}`}
                                className="flex min-h-10 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                            >
                                <span className="text-sm text-slate-700 dark:text-slate-200">{item.label}</span>
                                <IconDownload size={16} className="text-slate-500 dark:text-slate-400" />
                            </a>
                        ))}
                    </div>
                </div>
            </div>

            {selectedDataset?.notes && (
                <div className="mt-5 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-900/50 dark:bg-warning-950/30 dark:text-warning-200">
                    Catatan: {selectedDataset.notes}
                </div>
            )}

            {selectedDataset && (requiredHeaders.length > 0 || recommendedHeaders.length > 0) && (
                <div className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kolom Penting Jenis Data Terpilih</h3>

                    {requiredHeaders.length > 0 && (
                        <div className="mt-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-danger-700 dark:text-danger-300">Wajib diisi</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {requiredHeaders.map((header) => (
                                    <span
                                        key={`required-${header}`}
                                        className="rounded-md border border-danger-200 bg-danger-50 px-2 py-1 text-xs font-medium text-danger-700 dark:border-danger-900/60 dark:bg-danger-950/40 dark:text-danger-300"
                                    >
                                        {header}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {recommendedHeaders.length > 0 && (
                        <div className="mt-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-primary-700 dark:text-primary-300">Direkomendasikan</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {recommendedHeaders.map((header) => (
                                    <span
                                        key={`recommended-${header}`}
                                        className="rounded-md border border-primary-200 bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700 dark:border-primary-900/60 dark:bg-primary-950/40 dark:text-primary-300"
                                    >
                                        {header}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {importError && (
                <div role="alert" className="mt-5 rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-800 dark:border-danger-900/50 dark:bg-danger-950/30 dark:text-danger-200">
                    {importError}
                </div>
            )}

            {lastResult && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                        {lastResult.dry_run ? "Hasil Pratinjau" : "Hasil Impor"}: {lastResult.dataset}
                    </h2>
                    <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-3">
                        <SummaryCard title="Diproses" value={lastResult.processed_rows} />
                        <SummaryCard title="Berhasil" value={lastResult.successful_rows} className="border-success-200 dark:border-success-800" />
                        <SummaryCard title="Baru" value={lastResult.created_rows} />
                        <SummaryCard title="Diperbarui" value={lastResult.updated_rows} />
                        <SummaryCard title="Gagal" value={lastResult.failed_rows} className="border-danger-200 dark:border-danger-800" />
                    </div>

                    {warnings.length > 0 && (
                        <div className="mt-4 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-900/50 dark:bg-warning-950/30 dark:text-warning-200">
                            <p className="font-semibold">Peringatan Impor</p>
                            <ul className="mt-2 list-disc space-y-1 pl-5">
                                {warnings.map((warning, idx) => (
                                    <li key={`${warning.message || warning}-${idx}`}>
                                        {warning.line ? `Baris ${warning.line}: ` : ""}
                                        {warning.message || warning}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {lastResult.dry_run && (
                        <div className="mt-4 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-800 dark:border-primary-900/50 dark:bg-primary-950/30 dark:text-primary-200">
                            Mode pratinjau aktif. Data belum disimpan ke basis data.
                        </div>
                    )}

                    {lastResult.dry_run && (lastResult.would_create_rows > 0 || lastResult.would_update_rows > 0) && (
                        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-2">
                            <SummaryCard title="Akan Dibuat" value={lastResult.would_create_rows} />
                            <SummaryCard title="Akan Diperbarui" value={lastResult.would_update_rows} />
                        </div>
                    )}

                    {(lastResult.detail_rows_processed !== undefined || lastResult.detail_rows_failed !== undefined) && (
                        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                            <SummaryCard title="Rincian Diproses" value={lastResult.detail_rows_processed ?? 0} />
                            <SummaryCard title="Rincian Gagal" value={lastResult.detail_rows_failed ?? 0} className="border-danger-200 dark:border-danger-800" />
                            <SummaryCard title="Rincian Dilewati" value={lastResult.detail_rows_skipped ?? 0} />
                        </div>
                    )}

                    {lastResult.failed_rows > 0 && (
                        <div className="mt-5">
                            <h3 className="mb-2 font-semibold text-slate-900 dark:text-slate-50">Rincian Baris Gagal</h3>
                            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                                <table className="min-w-full text-sm">
                                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                        <tr>
                                            <th scope="col" className="px-3 py-2 text-left font-semibold">Baris</th>
                                            <th scope="col" className="px-3 py-2 text-left font-semibold">Pesan Kesalahan</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {lastResult.failures.map((item, idx) => (
                                            <tr key={`${item.line}-${idx}`} className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                                <td className="px-3 py-2">{item.line}</td>
                                                <td className="px-3 py-2 text-danger-600 dark:text-danger-300">{item.message}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {groupedDetailFailures.length > 0 && (
                        <div className="mt-5">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-semibold text-slate-900 dark:text-slate-50">Rincian Baris Gagal (Sheet Rincian)</h3>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = {};
                                            groupedDetailFailures.forEach((group) => {
                                                next[group.sheet] = true;
                                            });
                                            setExpandedSheets(next);
                                        }}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Buka Semua
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = {};
                                            groupedDetailFailures.forEach((group) => {
                                                next[group.sheet] = false;
                                            });
                                            setExpandedSheets(next);
                                        }}
                                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-1 text-xs font-medium border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Tutup Semua
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-3">
                                {groupedDetailFailures.map((group) => (
                                    <div key={`detail-group-${group.sheet}`} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setExpandedSheets((prev) => ({
                                                    ...prev,
                                                    [group.sheet]: !prev[group.sheet],
                                                }));
                                            }}
                                            aria-expanded={!!expandedSheets[group.sheet]}
                                            className="min-h-10 w-full cursor-pointer select-none bg-slate-50 px-3 py-2 text-left text-sm font-semibold text-slate-900 transition hover:bg-slate-100 dark:bg-slate-800/50 dark:text-slate-50 dark:hover:bg-slate-800"
                                        >
                                            {group.sheet} ({group.items.length} kesalahan)
                                        </button>
                                        {expandedSheets[group.sheet] && (
                                            <div className="overflow-x-auto">
                                                <table className="min-w-full text-sm">
                                                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                                        <tr>
                                                            <th scope="col" className="px-3 py-2 text-left font-semibold">Baris</th>
                                                            <th scope="col" className="px-3 py-2 text-left font-semibold">Pesan Kesalahan</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {group.items.map((item, idx) => (
                                                            <tr key={`detail-${group.sheet}-${item.line}-${idx}`} className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                                                                <td className="px-3 py-2">{item.line}</td>
                                                                <td className="px-3 py-2 text-danger-600 dark:text-danger-300">{item.message}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
