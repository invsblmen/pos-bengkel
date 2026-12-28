import React, { useMemo, useState } from 'react';
import { Head, Link, router, useHttp, usePage } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconClipboardCheck, IconDownload, IconSend } from '@tabler/icons-react';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { tableBodyClass, tableCellClass, tableHeadClass, tableHeadRowClass, tableRowClass } from '@/Components/Dashboard/Table';
import { PKB_STATUS_META } from '@/Components/Dashboard/ServiceOrderStatus';
import { confirmAction } from '@/Utils/confirm';
import { formatPlate } from '@/Utils/plate';
import { toDisplayTime } from '@/Utils/datetime';

// Kontrak pratinjau Mek 28 Desember 2026: preview_status
// ready|skipped|already_active dengan preview_reason bahasa manusia.
// Eksekusi per baris berurutan ke route usulan
// service-orders.sdms-pkb-send hanya jalan bila server menyatakan
// execution.available; sebelum backend Mek mengonfirmasi route itu,
// halaman ini pratinjau lokal saja dan tombol kirim nonaktif beralasan.
const PREVIEW_META = {
    ready: { label: 'Siap', className: 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300' },
    skipped: { label: 'Dilewati', className: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300' },
    already_active: { label: 'Sudah Aktif', className: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200' },
};

const RESULT_META = {
    issued: 'PKB Terbit',
    already_active: 'Sudah Aktif',
    skipped: 'Dilewati',
    failed: 'Gagal',
};

export default function SDMSBatch({ batch }) {
    const { auth } = usePage().props;
    const canExecute = Boolean(auth?.super || auth?.permissions?.['sdms-pkb-manage']);
    const rows = batch?.rows || [];
    const summary = batch?.summary || { ready: 0, skipped: 0, already_active: 0, total: 0 };
    const execution = batch?.execution || { available: false, reason: '' };

    const [filter, setFilter] = useState('all');
    const [selected, setSelected] = useState(() => new Set(rows.filter((row) => row.preview_status === 'ready').map((row) => row.service_order_id)));
    const [sending, setSending] = useState(false);
    const [progress, setProgress] = useState(null);
    const [resultRows, setResultRows] = useState(batch?.result?.rows || []);
    const sendHttp = useHttp({ service_order_id: null });

    const visibleRows = useMemo(
        () => (filter === 'all' ? rows : rows.filter((row) => row.preview_status === filter)),
        [rows, filter],
    );
    const readyRows = rows.filter((row) => row.preview_status === 'ready');
    const selectedReady = readyRows.filter((row) => selected.has(row.service_order_id));
    const recap = useMemo(() => {
        const counts = { total: resultRows.length, issued: 0, already_active: 0, skipped: 0, failed: 0 };
        resultRows.forEach((row) => {
            if (counts[row.status] !== undefined) counts[row.status] += 1;
        });
        return counts;
    }, [resultRows]);

    const toggleRow = (id) => setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
    });

    const handleDate = (date) => {
        if (date) router.get(route('sdms.pkb-batch'), { date }, { preserveScroll: true });
    };

    const handleSend = async () => {
        if (!execution.available || !canExecute || sending || selectedReady.length === 0) return;

        const ok = await confirmAction(
            `Kirim ${selectedReady.length} PKB ke SDMS satu per satu? Baris dilewati dan sudah aktif tidak dikirim. Aksi ini menulis ke SDMS produksi.`,
            { title: 'Kirim Batch PKB ke SDMS', confirmText: `Ya, Kirim ${selectedReady.length} PKB`, focusCancel: true },
        );
        if (!ok) return;

        setSending(true);
        setResultRows([]);
        const results = [];
        for (const [index, row] of selectedReady.entries()) {
            setProgress({ done: index, total: selectedReady.length, current: row.order_number });
            try {
                sendHttp.setData({ service_order_id: row.service_order_id });
                const data = await sendHttp.post(route(execution.route_name, row.service_order_id)) || {};
                const payload = data.data || data;
                results.push({
                    service_order_id: row.service_order_id,
                    order_number: row.order_number,
                    plate_number: row.plate_number,
                    status: payload.sdms_pkb_status === 'issued' ? 'issued' : (payload.status || 'failed'),
                    reason: payload.sdms_pkb_last_error || payload.message || data.message || '',
                    sdms_pkb_number: payload.sdms_pkb_number || null,
                });
            } catch (error) {
                results.push({
                    service_order_id: row.service_order_id,
                    order_number: row.order_number,
                    plate_number: row.plate_number,
                    status: 'failed',
                    reason: error?.message || 'Pengiriman gagal, periksa koneksi SDMS.',
                    sdms_pkb_number: null,
                });
            }
            setResultRows([...results]);
        }
        setProgress({ done: selectedReady.length, total: selectedReady.length, current: null });
        setSending(false);
        toast.success('Batch PKB selesai diproses. Lihat rekap di bawah.');
    };

    const downloadRecap = () => {
        const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
        const source = resultRows.length > 0 ? resultRows : rows.map((row) => ({
            ...row,
            status: PREVIEW_META[row.preview_status]?.label || row.preview_status,
            reason: row.preview_reason,
        }));
        const lines = [
            ['order_number', 'created_at', 'customer_name', 'plate_number', 'vehicle_label', 'status', 'sdms_pkb_number', 'reason'].join(','),
            ...source.map((row) => [row.order_number, row.created_at, row.customer_name, row.plate_number, row.vehicle_label, RESULT_META[row.status] || row.status, row.sdms_pkb_number, row.reason].map(escape).join(',')),
        ];
        const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `rekap-batch-pkb-sdms-${batch.date}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <Head title="Batch PKB SDMS" />
            <div className="space-y-4">
                <PageHeader
                    title="Batch PKB SDMS"
                    description="Pratinjau PKB massal order hari berjalan: siap dikirim, dilewati beserta alasannya, atau sudah aktif."
                >
                    <div>
                        <label htmlFor="batch-date" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal order</label>
                        <input
                            id="batch-date"
                            type="date"
                            lang="id"
                            value={batch.date}
                            onChange={(event) => handleDate(event.target.value)}
                            className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>
                </PageHeader>

                <StatStrip items={[
                    { title: 'Siap Dikirim', value: summary.ready, subtitle: 'pending atau gagal sebelumnya', tone: 'success' },
                    { title: 'Dilewati', value: summary.skipped, subtitle: 'alasan tampil per baris', tone: 'warning' },
                    { title: 'Sudah Aktif', value: summary.already_active, subtitle: 'PKB sudah terbit', tone: 'slate' },
                    { title: 'Total Pratinjau', value: summary.total, subtitle: batch.truncated ? 'dibatasi 500 baris pertama' : 'order hari berjalan', tone: 'primary' },
                ]} />

                {!execution.available && (
                    <p role="status" className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                        {execution.reason}
                    </p>
                )}
                {execution.available && !canExecute && (
                    <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        Anda bisa melihat pratinjau. Pengiriman batch butuh izin kelola PKB SDMS.
                    </p>
                )}

                <section aria-labelledby="batch-preview-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                        <h2 id="batch-preview-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pratinjau Batch</h2>
                        <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={downloadRecap}
                            disabled={rows.length === 0}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDownload size={16} aria-hidden="true" />
                            Unduh Rekap CSV
                        </button>
                        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Saring pratinjau">
                            {[['all', 'Semua'], ['ready', 'Siap'], ['skipped', 'Dilewati'], ['already_active', 'Sudah Aktif']].map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => setFilter(value)}
                                    aria-pressed={filter === value}
                                    className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${filter === value ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        </div>
                    </div>

                    {visibleRows.length === 0 ? (
                        <EmptyState
                            icon={IconClipboardCheck}
                            title="Tidak ada order pada pratinjau ini"
                            description="Order hari berjalan yang belum PKB, gagal, atau sudah terbit akan tampil di sini. Coba tanggal lain bila perlu."
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full">
                                <thead>
                                    <tr className={tableHeadRowClass}>
                                        <th scope="col" className={tableHeadClass()}>
                                            <span className="sr-only">Pilih baris siap</span>
                                            <input
                                                type="checkbox"
                                                aria-label="Pilih semua baris siap"
                                                checked={readyRows.length > 0 && selectedReady.length === readyRows.length}
                                                onChange={(event) => setSelected(event.target.checked ? new Set(readyRows.map((row) => row.service_order_id)) : new Set())}
                                                className="h-4 w-4 rounded border-slate-300"
                                            />
                                        </th>
                                        <th scope="col" className={tableHeadClass()}>Order (tertua dulu)</th>
                                        <th scope="col" className={tableHeadClass()}>Pelanggan</th>
                                        <th scope="col" className={tableHeadClass()}>Kendaraan (Plat / Model)</th>
                                        <th scope="col" className={tableHeadClass()}>Status PKB</th>
                                        <th scope="col" className={tableHeadClass()}>Pratinjau</th>
                                        <th scope="col" className={tableHeadClass()}>Alasan</th>
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {visibleRows.map((row) => {
                                        const meta = PREVIEW_META[row.preview_status] || PREVIEW_META.skipped;
                                        return (
                                            <tr key={row.service_order_id} className={tableRowClass}>
                                                <td className={tableCellClass()}>
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Pilih order ${row.order_number}`}
                                                        checked={selected.has(row.service_order_id)}
                                                        disabled={row.preview_status !== 'ready' || sending}
                                                        onChange={() => toggleRow(row.service_order_id)}
                                                        className="h-4 w-4 rounded border-slate-300 disabled:opacity-40"
                                                    />
                                                </td>
                                                <td className={tableCellClass()}>
                                                    <Link href={route('service-orders.show', row.service_order_id)} className="font-medium tabular-nums text-slate-900 underline-offset-2 hover:underline dark:text-slate-50">
                                                        {row.order_number}
                                                    </Link>
                                                    {row.created_at && <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{toDisplayTime(row.created_at)}</span>}
                                                </td>
                                                <td className={tableCellClass()}>{row.customer_name || '-'}</td>
                                                <td className={tableCellClass()}>
                                                    <span className="font-medium tabular-nums">Plat {row.plate_number ? formatPlate(row.plate_number) : '-'}</span>
                                                    <span className="block text-xs text-slate-500 dark:text-slate-400">Model {row.vehicle_label || '-'}</span>
                                                </td>
                                                <td className={tableCellClass()}>
                                                    {PKB_STATUS_META[row.sdms_pkb_status]?.label || row.sdms_pkb_status}
                                                    {row.sdms_pkb_number && <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{row.sdms_pkb_number}</span>}
                                                </td>
                                                <td className={tableCellClass()}>
                                                    <span className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold ${meta.className}`}>{meta.label}</span>
                                                </td>
                                                <td className={tableCellClass()}>{row.preview_reason}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                        <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
                            {selectedReady.length} dari {readyRows.length} baris siap terpilih.
                        </p>
                        <button
                            type="button"
                            onClick={handleSend}
                            disabled={!execution.available || !canExecute || sending || selectedReady.length === 0}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconSend size={16} aria-hidden="true" />
                            {sending ? 'Mengirim...' : `Kirim ${selectedReady.length} PKB ke SDMS`}
                        </button>
                    </div>
                </section>

                {(progress || resultRows.length > 0) && (
                    <section aria-labelledby="batch-result-title" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 id="batch-result-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Progres dan Rekap</h2>
                            {resultRows.length > 0 && !sending && (
                                <button
                                    type="button"
                                    onClick={downloadRecap}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconDownload size={16} aria-hidden="true" />
                                    Unduh Rekap CSV
                                </button>
                            )}
                        </div>
                        {progress && (
                            <div className="mt-3">
                                <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
                                    {sending ? `Mengirim ${progress.current || ''} (${progress.done + 1} dari ${progress.total})` : `Selesai ${progress.done} dari ${progress.total} baris.`}
                                </p>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label="Progres pengiriman batch">
                                    <div className="h-full rounded-full bg-primary-600 transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                                </div>
                            </div>
                        )}
                        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                            {[['Total', recap.total], ['PKB Terbit', recap.issued], ['Sudah Aktif', recap.already_active], ['Dilewati', recap.skipped], ['Gagal', recap.failed]].map(([label, value]) => (
                                <div key={label} className="rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
                                    <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
                                    <dd className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">{value}</dd>
                                </div>
                            ))}
                        </dl>
                        {resultRows.length > 0 && (
                            <ul className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                {resultRows.map((row) => (
                                    <li key={row.service_order_id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                                        <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">
                                            {row.order_number} · {row.plate_number ? formatPlate(row.plate_number) : '-'}
                                        </span>
                                        <span className="text-slate-600 dark:text-slate-300">
                                            {RESULT_META[row.status] || row.status}
                                            {row.sdms_pkb_number ? ` · ${row.sdms_pkb_number}` : ''}
                                            {row.reason ? ` · ${row.reason}` : ''}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
            </div>
        </>
    );
}
