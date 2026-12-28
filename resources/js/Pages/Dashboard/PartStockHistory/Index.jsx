import React, { useEffect, useState } from 'react';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, Link, router, useForm } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconArrowDown, IconArrowUp, IconMinus, IconClipboardCheck, IconDownload, IconFilter } from '@tabler/icons-react';
import Pagination from '@/Components/Dashboard/Pagination';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import { SearchInput, PerPageSelect, ToolbarOverflow, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import Modal from '@/Components/Dashboard/Modal';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatCurrency, formatNumber } from '@/Utils/format';

const defaults = { q: '', part_id: '', source: '', direction: '', rack: '', date_from: '', date_to: '', per_page: 25 };
const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const btnPrimary = 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';
const btnOutline = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

export default function Index({ movements, summary, sources, selectedPart = null, filters, can }) {
    const [filterPart, setFilterPart] = useState(selectedPart);
    const [data, setData] = useState({ ...defaults, ...filters });
    const [showFilters, setShowFilters] = useState(false);
    const [reverseTarget, setReverseTarget] = useState(null);
    const reverseForm = useForm({ reason: '' });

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
            <Head title="Riwayat Mutasi" />
            <div className="space-y-4">
                <PageHeader title="Riwayat Mutasi" description="Semua stok masuk dan keluar tercatat di sini, dari pembelian, penjualan, servis, catat manual, sampai opname.">
                    {can.stock_in && <Link href={route('parts.stock.in.create')} className={btnPrimary}><IconArrowUp size={16} />Stok Masuk</Link>}
                    {can.stock_out && <Link href={route('parts.stock.out.create')} className={btnOutline}><IconArrowDown size={16} />Stok Keluar</Link>}
                    {can.opname && <Link href={route('part-stock-opname.index')} className={btnOutline}><IconClipboardCheck size={16} />Opname Stok</Link>}
                    <ToolbarOverflow items={[
                        { label: 'Ekspor CSV', icon: <IconDownload size={16} />, onClick: () => { window.location.href = route('part-stock-history.export', filters); } },
                        { label: showFilters ? 'Sembunyikan Filter' : 'Filter Lanjutan', icon: <IconFilter size={16} />, onClick: () => setShowFilters(!showFilters) },
                    ]} />
                </PageHeader>

                <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    Hasil filter: <strong className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatNumber(summary.total)} mutasi</strong>
                    {' · '}masuk <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatNumber(summary.qty_in)}</span>
                    {' · '}keluar <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatNumber(summary.qty_out)}</span>
                    {' · '}bersih <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{summary.net > 0 ? '+' : ''}{formatNumber(summary.net)}</span>
                    {summary.qty_unknown > 0 && <> {' · '}arah tidak diketahui <span className="font-medium tabular-nums text-warning-700 dark:text-warning-300">{formatNumber(summary.qty_unknown)}</span></>}
                    {' '}({summary.net >= 0 ? 'lebih banyak masuk' : 'lebih banyak keluar'})
                </p>

                <div className="flex flex-wrap items-center gap-2">
                    <SearchInput id="stock-history-search" className="min-w-64 flex-1" value={data.q}
                        onChange={(q) => setData((d) => ({ ...d, q }))}
                        placeholder="Cari part, kode, barcode, alias, rak, referensi, pengguna..."
                        ariaLabel="Cari mutasi stok" />
                    <PerPageSelect value={Number(data.per_page) || 25} options={[10, 25, 50, 100]} onChange={(per_page) => apply({ per_page })} />
                </div>

                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Arah mutasi">
                    {[
                        { value: '', label: 'Semua', icon: null },
                        { value: 'in', label: 'Masuk', icon: <IconArrowUp size={15} aria-hidden="true" /> },
                        { value: 'out', label: 'Keluar', icon: <IconArrowDown size={15} aria-hidden="true" /> },
                    ].map((chip) => (
                        <button key={chip.value || 'semua'} type="button" aria-pressed={data.direction === chip.value}
                            onClick={() => apply({ direction: chip.value })}
                            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${data.direction === chip.value
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                            {chip.icon}{chip.label}
                        </button>
                    ))}
                </div>

                {showFilters && (
                    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:grid-cols-4">
                        <PartSearchPicker label="Sparepart" selectedPart={filterPart} placeholder="Semua sparepart..."
                            onSelect={(part) => { setFilterPart(part); apply({ part_id: part?.id || '' }); }} />
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Sumber
                            <select className={`${inputClass} mt-2`} value={data.source} onChange={(e) => apply({ source: e.target.value })}>
                                <option value="">Semua sumber</option>
                                {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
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
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead><tr>
                                <Table.Th>Tanggal</Table.Th><Table.Th>Sparepart</Table.Th><Table.Th>Sumber</Table.Th>
                                <Table.Th align="right">Jumlah</Table.Th>
                                <Table.Th>Referensi</Table.Th>
                                {can.view_cost && <Table.Th align="right">Modal</Table.Th>}
                                <Table.Th align="right">Aksi</Table.Th>
                            </tr></Table.Thead>
                            <Table.Tbody>
                                {movements.data.map((m) => (
                                    <TableRow key={m.id} m={m} can={can} onReverse={() => setReverseTarget(m)} />
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                ) : (
                    <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <EmptyState
                            title="Belum ada mutasi yang cocok"
                            description="Mutasi dari pembelian, penjualan, order service, manual, dan opname tampil di sini."
                            className="py-10"
                            action={hasFilters ? <button type="button" onClick={reset} className={btnOutline}>Reset Filter</button> : null}
                        />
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
    // Catatan lama sering mengulang nomor referensi; tampilkan sisa konteksnya
    // saja, tanpa tanda baca menggantung bekas nomor itu (mis. "Penjualan #:"
    // atau label berakhir titik dua). Catatan tanpa pengulangan tidak disentuh,
    // dan tanda yang melekat pada nomor yang ditampilkan tidak dikupas.
    const noteContext = m.notes && m.reference_label && m.notes.includes(m.reference_label)
        ? m.notes
            .split(m.reference_label).join('')
            .replace(/\s#(?=[\s·:,-]|$)/g, '')
            .replace(/([·:,-])\s*(?=[·:,-])/g, '')
            .replace(/^[\s·:,-]+/, '')
            .replace(/[\s·:,-]+$/, '')
            .replace(/\s{2,}/g, ' ')
            .trim()
        : m.notes;
    // Catatan lama berbentuk "Service Order: <nomor> (stok legacy ...)"
    // menyisakan titik dua menggantung sebelum kurung sesudah nomor dibuang.
    const cleanNoteContext = noteContext?.replace(/:\s*(?=\()/g, ' ');
    const referenceContext = m.supplier_name || (cleanNoteContext && cleanNoteContext !== m.reference_label ? cleanNoteContext : null);
    return (
        <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
            <Table.Td>
                {toDisplayDateTime(m.created_at) || '-'}
                {m.user_name && <span className="block text-xs text-slate-500 dark:text-slate-400">{m.user_name}</span>}
            </Table.Td>
            <Table.Td>
                <span className="font-medium text-slate-900 dark:text-slate-50">{m.part?.name || '-'}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{[m.part?.code, m.rack_location ? `Rak ${m.rack_location}` : null].filter(Boolean).join(' · ')}</span>
            </Table.Td>
            <Table.Td>
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {m.direction === 'in' ? <IconArrowUp size={15} aria-hidden="true" /> : m.direction === 'out' ? <IconArrowDown size={15} aria-hidden="true" /> : <IconMinus size={15} aria-hidden="true" />}
                    {m.source_label}
                </span>
                {!m.direction && <span className="block text-xs font-medium text-warning-700 dark:text-warning-300">Arah tidak diketahui</span>}
                {m.reason_label && <span className="block text-xs text-slate-500 dark:text-slate-400">{m.reason_label}</span>}
                {m.reversal_of_id && <span className="block text-xs text-slate-500 dark:text-slate-400">Pembalik #{m.reversal_of_id}</span>}
                {m.reversed && <span className="block text-xs font-medium text-warning-700 dark:text-warning-300">Sudah dibalik</span>}
            </Table.Td>
            <td className={`${tableNumericCellClass} font-semibold text-slate-900 dark:text-slate-50`}>
                {m.direction === 'in' ? '+' : m.direction === 'out' ? '-' : ''}{formatNumber(m.qty)}
                <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                    {m.before_stock == null && m.after_stock == null
                        ? 'stok sebelum/sesudah tidak dicatat'
                        : <>{m.before_stock == null ? '—' : formatNumber(m.before_stock)} → <span className={m.after_stock === 0 ? 'text-slate-400 dark:text-slate-500' : lowStock ? 'font-semibold text-warning-700 dark:text-warning-300' : 'font-medium text-slate-700 dark:text-slate-200'}>{m.after_stock == null ? '—' : formatNumber(m.after_stock)}</span></>}
                </span>
            </td>
            <Table.Td>
                {m.reference_url
                    ? <Link href={m.reference_url} className="font-medium text-primary-700 hover:underline dark:text-primary-300">{m.reference_label}</Link>
                    : (m.reference_label || '-')}
                {referenceContext && <span className="block max-w-56 wrap-break-word text-xs text-slate-500 dark:text-slate-400" title={m.notes || referenceContext}>{referenceContext}</span>}
            </Table.Td>
            {can.view_cost && (
                <td className={tableNumericCellClass}>
                    {m.cost_known && m.cost_price !== null ? formatCurrency(m.cost_price) : <span className="whitespace-nowrap text-xs font-medium text-warning-700 dark:text-warning-300">Tidak diketahui</span>}
                </td>
            )}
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
