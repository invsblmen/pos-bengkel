import React, { useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconAlertTriangle, IconClipboardCheck, IconPlus } from '@tabler/icons-react';
import Pagination from '@/Components/Dashboard/Pagination';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import Modal from '@/Components/Dashboard/Modal';
import { SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import Table from '@/Components/Dashboard/Table';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatNumber } from '@/Utils/format';

const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const statusLabel = { counting: 'Sedang Dihitung', pending_approval: 'Menunggu Persetujuan', approved: 'Disetujui', cancelled: 'Dibatalkan' };
const statusClass = {
    counting: 'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    pending_approval: 'border-warning-200 bg-warning-50 text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200',
    approved: 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    cancelled: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
};

export default function Index({ sessions, racks, summary, filters }) {
    const [q, setQ] = useState(filters?.q || '');
    const [showStart, setShowStart] = useState(false);
    const form = useForm({ rack_location: '', notes: '' });
    useDebouncedSearch(q, filters?.q || '', (value) => router.get(route('part-stock-opname.index'), { q: value }, { preserveState: true, replace: true }));

    const submit = (e) => {
        e.preventDefault();
        form.post(route('part-stock-opname.store'), { onError: () => toast.error('Gagal membuat sesi opname') });
    };

    return (
        <>
            <Head title="Opname Stok" />
            <div className="space-y-4">
                <PageHeader title="Opname Stok" description="Hitung fisik per rak, selisih disetujui manajerial menjadi mutasi penyesuaian.">
                    <button type="button" onClick={() => setShowStart(true)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                        <IconPlus size={16} />Mulai Opname
                    </button>
                </PageHeader>
                {summary.pending > 0 && (
                    <p className="flex items-start gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200" role="status">
                        <IconAlertTriangle size={18} className="mt-0.5 flex-none" aria-hidden="true" />
                        Ada {formatNumber(summary.pending)} sesi menunggu persetujuan manajerial. Stok sesi itu belum berubah sampai disetujui.
                    </p>
                )}
                <SearchInput id="opname-search" value={q} onChange={setQ} placeholder="Cari nomor sesi atau rak..." ariaLabel="Cari sesi opname" />
                {sessions.data.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead><tr><Table.Th>Sesi</Table.Th><Table.Th>Rak</Table.Th><Table.Th>Status</Table.Th><Table.Th align="right">Part</Table.Th><Table.Th>Dibuat</Table.Th><Table.Th align="right">Aksi</Table.Th></tr></Table.Thead>
                            <Table.Tbody>
                                {sessions.data.map((s) => (
                                    <tr key={s.id} className={s.status === 'pending_approval'
                                        ? 'bg-warning-50/70 transition-colors hover:bg-warning-50 dark:bg-warning-950/30 dark:hover:bg-warning-950/40'
                                        : 'transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40'}>
                                        <Table.Td><span className="font-medium text-slate-900 dark:text-slate-50">{s.opname_number}</span>
                                            <span className="block text-xs text-slate-500 dark:text-slate-400">{s.creator?.name || '-'}</span></Table.Td>
                                        <Table.Td>{s.rack_location || 'Tanpa rak (sesi lama)'}</Table.Td>
                                        <Table.Td><span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${statusClass[s.status] || statusClass.cancelled}`}>{statusLabel[s.status] || s.status}</span></Table.Td>
                                        <Table.Td align="right">{formatNumber(s.items_count)}</Table.Td>
                                        <Table.Td>{toDisplayDateTime(s.created_at) || '-'}</Table.Td>
                                        <Table.Td align="right"><Link href={route('part-stock-opname.show', s.id)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-primary-700 hover:underline dark:text-primary-300"><IconClipboardCheck size={16} />Buka</Link></Table.Td>
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">Belum ada sesi opname</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Mulai dari satu rak agar hitungan fisik tidak tercampur.</p>
                    </div>
                )}
                <Pagination links={sessions.links} />
            </div>

            <Modal show={showStart} onClose={() => setShowStart(false)} title="Mulai Opname">
                <form onSubmit={submit} className="space-y-4 p-6">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Rak (wajib)
                        <input list="opname-racks" autoFocus className={`${inputClass} mt-2`} placeholder="Pilih atau ketik rak, contoh C1" required
                            value={form.data.rack_location} onChange={(e) => form.setData('rack_location', e.target.value)} />
                        <datalist id="opname-racks">{racks.map((rack) => <option key={rack} value={rack} />)}</datalist>
                        {form.errors.rack_location && <span className="mt-1 block text-sm text-danger-700 dark:text-danger-300">{form.errors.rack_location}</span>}
                    </label>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Catatan
                        <input className={`${inputClass} mt-2`} placeholder="Contoh: opname akhir bulan"
                            value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                        {form.errors.notes && <span className="mt-1 block text-sm text-danger-700 dark:text-danger-300">{form.errors.notes}</span>}
                    </label>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowStart(false)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                        <button type="submit" disabled={form.processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            <IconPlus size={16} />{form.processing ? 'Membuat...' : 'Mulai Opname'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
