import React, { useEffect, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconArrowDown, IconArrowUp, IconClipboardCheck, IconDatabaseOff, IconDownload, IconFilter } from '@tabler/icons-react';
import Pagination from '@/Components/Dashboard/Pagination';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import { SearchInput, PerPageSelect, ToolbarOverflow, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import Modal from '@/Components/Dashboard/Modal';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatCurrency, formatNumber } from '@/Utils/format';
import { useRealtimeReportHistoryReload } from '@/Hooks/useRealtimeReportHistoryReload';

const defaults = { q: '', part_id: '', source: '', direction: '', rack: '', date_from: '', date_to: '', per_page: 25 };
const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const btnPrimary = 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';
const btnOutline = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

export default function Index({ movements, summary, sources, selectedPart = null, filters, can }) {
    const [filterPart, setFilterPart] = useState(selectedPart);
    const [data, setData] = useState({ ...defaults, ...filters });
    const [showFilters, setShowFilters] = useState(false);
    const [reverseTarget, setReverseTarget] = useState(null);
    const reverseForm = useForm({ reason: '' });
    useRealtimeReportHistoryReload();

    useEffect(() => { setData({ ...defaults, ...filters }); }, [filters]);

    const visit = (next) => router.get(route('part-stock-history.index'), next, { preserveScroll: true, preserveState: true, replace: true });
    useDebouncedSearch(data.q, filters?.q || '', (q) => visit({ ...data, q }));
    const apply = (patch) => { const next = { ...data, ...patch }; setData(next); visit(next); };
    const reset = () => { setFilterPart(null); setData(defaults); visit(defaults); };
    const hasFilters = data.q || data.part_id || data.source || data.direction || data.rack || data.date_from || data.date_to;

    const submitReverse = (e) => {
        e.preventDefault();
        reverseForm.post(route('part-stock-history.reverse', reverseTarget.id), {
            preserveScroll: true,
            onSuccess: () => { toast.success('Mutasi pembalik dicatat'); setReverseTarget(null); reverseForm.reset(); },
            onError: () => toast.error('Koreksi gagal, periksa alasannya'),
        });
    };

    return (
        <>
            <Head title="Riwayat Mutasi Stok" />
            <div className="space-y-4">
                <PageHeader title="Riwayat Mutasi Stok" description="Buku besar stok: semua sumber, satu query dengan ekspor.">
                    {can.stock_in && <Link href={route('parts.stock.in.create')} className={btnPrimary}><IconArrowUp size={16} />Sparepart Masuk</Link>}
                    {can.stock_out && <Link href={route('parts.stock.out.create')} className={btnOutline}><IconArrowDown size={16} />Sparepart Keluar</Link>}
                    {can.opname && <Link href={route('part-stock-opname.index')} className={btnOutline}><IconClipboardCheck size={16} />Opname</Link>}
                    <ToolbarOverflow items={[
                        { label: 'Ekspor CSV', icon: <IconDownload size={16} />, onClick: () => { window.location.href = route('part-stock-history.export', data); } },
                        { label: showFilters ? 'Sembunyikan Filter' : 'Filter Lanjutan', icon: <IconFilter size={16} />, onClick: () => setShowFilters(!showFilters) },
                    ]} />
                </PageHeader>

                <StatStrip items={[
                    { title: 'Total Mutasi', value: summary.total },
                    { title: 'Stok Masuk', value: summary.qty_in, tone: 'success' },
                    { title: 'Stok Keluar', value: summary.qty_out, tone: 'danger' },
                    { title: 'Bersih', value: Math.abs(summary.net), subtitle: summary.net >= 0 ? 'lebih banyak masuk' : 'lebih banyak keluar' },
                ]} />

                <div className="flex flex-wrap items-center gap-2">
                    <SearchInput id="stock-history-search" className="min-w-64 flex-1" value={data.q}
                        onChange={(q) => setData((d) => ({ ...d, q }))}
                        placeholder="Cari part, kode, barcode, alias, rak, referensi, pengguna..."
                        ariaLabel="Cari mutasi stok" />
                    <PerPageSelect value={Number(data.per_page) || 25} options={[10, 25, 50, 100]} onChange={(per_page) => apply({ per_page })} />
                </div>

                {showFilters && (
                    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:grid-cols-3 xl:grid-cols-6">
                        <PartSearchPicker label="Sparepart" selectedPart={filterPart} placeholder="Semua sparepart..."
                            onSelect={(part) => { setFilterPart(part); apply({ part_id: part?.id || '' }); }} />
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Sumber
                            <select className={`${inputClass} mt-2`} value={data.source} onChange={(e) => apply({ source: e.target.value })}>
                                <option value="">Semua sumber</option>
                                {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Arah
                            <select className={`${inputClass} mt-2`} value={data.direction} onChange={(e) => apply({ direction: e.target.value })}>
                                <option value="">Masuk dan keluar</option><option value="in">Masuk</option><option value="out">Keluar</option>
                            </select>
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Rak
                            <input className={`${inputClass} mt-2`} value={data.rack} placeholder="Contoh A1"
                                onChange={(e) => setData((d) => ({ ...d, rack: e.target.value }))}
                                onBlur={() => visit(data)} />
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Dari tanggal
                            <input type="date" lang="id-ID" className={`${inputClass} mt-2`} value={data.date_from} onChange={(e) => apply({ date_from: e.target.value })} />
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Sampai tanggal
                            <input type="date" lang="id-ID" className={`${inputClass} mt-2`} value={data.date_to} onChange={(e) => apply({ date_to: e.target.value })} />
                        </label>
                        {hasFilters && <button type="button" onClick={reset} className={`${btnOutline} self-end`}>Reset Filter</button>}
                    </div>
                )}

                {movements.data.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead><tr>
                                <Table.Th>Tanggal</Table.Th><Table.Th>Sparepart</Table.Th><Table.Th>Sumber</Table.Th>
                                <Table.Th align="right">Jumlah</Table.Th><Table.Th align="right">Sebelum</Table.Th><Table.Th align="right">Sesudah</Table.Th>
                                <Table.Th>Referensi</Table.Th><Table.Th>Pengguna</Table.Th>
                                {can.view_cost && <Table.Th align="right">Modal</Table.Th>}
                                <Table.Th>Catatan</Table.Th><Table.Th align="right">Aksi</Table.Th>
                            </tr></Table.Thead>
                            <Table.Tbody>
                                {movements.data.map((m) => (
                                    <TableRow key={m.id} m={m} can={can} onReverse={() => setReverseTarget(m)} />
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <IconDatabaseOff className="mx-auto mb-3 text-slate-400" size={40} />
                        <p className="font-semibold text-slate-700 dark:text-slate-200">Belum ada mutasi yang cocok</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Mutasi dari pembelian, penjualan, order service, manual, dan opname tampil di sini.</p>
                        {hasFilters && <button type="button" onClick={reset} className={`${btnOutline} mt-4`}>Reset Filter</button>}
                    </div>
                )}
                <Pagination links={movements.links} />
            </div>

            <Modal show={Boolean(reverseTarget)} onClose={() => setReverseTarget(null)} title="Koreksi Mutasi Pembalik">
                {reverseTarget && (
                    <form onSubmit={submitReverse} className="space-y-4 p-6">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                            Mutasi asal tetap tersimpan. Pembalik akan {reverseTarget.direction === 'in' ? 'mengurangkan' : 'menambah'} stok {reverseTarget.part?.name} sebanyak {formatNumber(reverseTarget.qty)} unit.
                        </p>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Alasan koreksi
                            <textarea required rows={3} className={`${inputClass} mt-2 h-auto py-2`} value={reverseForm.data.reason}
                                onChange={(e) => reverseForm.setData('reason', e.target.value)} placeholder="Contoh: salah jumlah saat catat" />
                            {reverseForm.errors.reason && <span className="mt-1 block text-sm text-danger-700 dark:text-danger-300">{reverseForm.errors.reason}</span>}
                            {reverseForm.errors.movement && <span className="mt-1 block text-sm text-danger-700 dark:text-danger-300">{reverseForm.errors.movement}</span>}
                        </label>
                        <div className="flex justify-end gap-2">
                            <button type="button" className={btnOutline} onClick={() => setReverseTarget(null)}>Batal</button>
                            <button type="submit" disabled={reverseForm.processing} className={btnPrimary}>Catat Pembalik</button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}

function TableRow({ m, can, onReverse }) {
    const lowStock = m.after_stock > 0 && m.part?.minimal_stock > 0 && m.after_stock <= m.part.minimal_stock;
    return (
        <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
            <Table.Td>{toDisplayDateTime(m.created_at) || '-'}</Table.Td>
            <Table.Td>
                <span className="font-medium text-slate-900 dark:text-slate-50">{m.part?.name || '-'}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{[m.part?.code, m.rack_location ? `Rak ${m.rack_location}` : null].filter(Boolean).join(' · ')}</span>
            </Table.Td>
            <Table.Td>
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {m.direction === 'in' ? <IconArrowUp size={15} aria-hidden="true" /> : <IconArrowDown size={15} aria-hidden="true" />}
                    {m.source_label}
                </span>
                {m.reason_label && <span className="block text-xs text-slate-500 dark:text-slate-400">{m.reason_label}</span>}
                {m.reversal_of_id && <span className="block text-xs text-slate-500 dark:text-slate-400">Pembalik #{m.reversal_of_id}</span>}
                {m.reversed && <span className="block text-xs font-medium text-warning-700 dark:text-warning-300">Sudah dibalik</span>}
            </Table.Td>
            <td className={`${tableNumericCellClass} font-semibold ${m.direction === 'in' ? 'text-slate-900 dark:text-slate-50' : 'text-slate-900 dark:text-slate-50'}`}>
                {m.direction === 'in' ? '+' : '-'}{formatNumber(m.qty)}
            </td>
            <td className={tableNumericCellClass}>{formatNumber(m.before_stock ?? 0)}</td>
            <td className={`${tableNumericCellClass} ${m.after_stock === 0 ? 'text-slate-400 dark:text-slate-500' : lowStock ? 'font-semibold text-warning-700 dark:text-warning-300' : 'font-medium text-slate-900 dark:text-slate-50'}`}>
                {formatNumber(m.after_stock ?? 0)}
            </td>
            <Table.Td>
                {m.reference_url
                    ? <Link href={m.reference_url} className="font-medium text-primary-700 hover:underline dark:text-primary-300">{m.reference_label}</Link>
                    : (m.reference_label || '-')}
                {m.supplier_name && <span className="block text-xs text-slate-500 dark:text-slate-400">{m.supplier_name}</span>}
            </Table.Td>
            <Table.Td>{m.user_name || '-'}</Table.Td>
            {can.view_cost && (
                <td className={tableNumericCellClass}>
                    {m.cost_known && m.cost_price !== null ? formatCurrency(m.cost_price) : <span className="text-warning-700 dark:text-warning-300">Tidak diketahui</span>}
                </td>
            )}
            <Table.Td><span className="line-clamp-2 max-w-56">{m.notes || '-'}</span></Table.Td>
            <Table.Td align="right">
                {m.can_reverse && (
                    <button type="button" onClick={onReverse} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                        Koreksi
                    </button>
                )}
            </Table.Td>
        </tr>
    );
}
