import React, { useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconArrowLeft, IconCheck, IconSend, IconX } from '@tabler/icons-react';
import Pagination from '@/Components/Dashboard/Pagination';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import Table from '@/Components/Dashboard/Table';
import { confirmAction, confirmWithReason } from '@/Utils/confirm';
import { formatNumber } from '@/Utils/format';

const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const btnPrimary = 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';
const btnOutline = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const statusLabel = { counting: 'Sedang Dihitung', pending_approval: 'Menunggu Persetujuan', approved: 'Disetujui', cancelled: 'Dibatalkan' };

export default function Show({ session, items, totals, reasons, canApprove }) {
    const [selectedPart, setSelectedPart] = useState(null);
    const form = useForm({ part_id: '', counted_stock: '', reason_code: 'koreksi_hitung', notes: '' });
    const counting = session.status === 'counting';

    const submitCount = (e) => {
        e.preventDefault();
        form.post(route('part-stock-opname.count', session.id), {
            preserveScroll: true,
            onSuccess: () => { toast.success('Hitungan tersimpan'); form.reset('counted_stock', 'notes'); setSelectedPart(null); form.setData('part_id', ''); },
            onError: (errs) => toast.error(Object.values(errs)[0] || 'Gagal menyimpan hitungan'),
        });
    };
    const act = async (name, text) => {
        let auditReason = null;
        if (['approve', 'cancel'].includes(name) || (name === 'submit' && totals.discrepant > 0)) {
            auditReason = await confirmWithReason(text, { confirmText: 'Ya, lanjutkan', danger: name === 'cancel' });
            if (!auditReason) return;
        } else if (text && !(await confirmAction(text, { confirmText: 'Ya, lanjutkan' }))) return;
        router.post(route(`part-stock-opname.${name}`, session.id), auditReason ? { audit_reason: auditReason } : {}, {
            preserveScroll: true,
            onSuccess: () => toast.success('Sesi opname diperbarui'),
            onError: (errs) => toast.error(Object.values(errs)[0] || 'Gagal'),
        });
    };
    const countRow = (item) => {
        setSelectedPart(item.part);
        form.setData({ part_id: item.part_id, counted_stock: item.counted_stock ?? '', reason_code: item.reason_code || 'koreksi_hitung', notes: item.notes || '' });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <>
            <Head title={`Opname ${session.opname_number}`} />
            <div className="space-y-4">
                <Link href={route('part-stock-opname.index')} className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                    <IconArrowLeft size={16} />Kembali ke Opname
                </Link>
                <PageHeader title={session.opname_number}
                    description={`${session.rack_location ? `Rak ${session.rack_location}` : 'Hitung bebas'} · ${statusLabel[session.status] || session.status}${session.notes ? ` · ${session.notes}` : ''}`}>
                    {counting && <button type="button" className={btnPrimary} onClick={() => act('submit', 'Ajukan selisih untuk persetujuan manajerial?')}><IconSend size={16} />Ajukan Persetujuan</button>}
                    {session.status === 'pending_approval' && canApprove && (
                        <button type="button" className={btnPrimary} onClick={() => act('approve', 'Setujui selisih? Stok akan disesuaikan ke hasil hitung dan dicatat sebagai mutasi.')}><IconCheck size={16} />Setujui Selisih</button>
                    )}
                    {['counting', 'pending_approval'].includes(session.status) && (
                        <button type="button" className={btnOutline} onClick={() => act('cancel', 'Batalkan sesi ini? Stok tidak berubah.')}><IconX size={16} />Batalkan</button>
                    )}
                </PageHeader>
                <OpnameProgress session={session} totals={totals} />

                {counting && (
                    <form onSubmit={submitCount} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:grid-cols-5">
                        <PartSearchPicker label="Sparepart" autoFocus selectedPart={selectedPart} errors={form.errors.part_id}
                            placeholder="Scan / cari part..."
                            onSelect={(part) => { setSelectedPart(part); form.setData('part_id', part?.id || ''); }} />
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Hitung fisik
                            <input type="number" min="0" required className={`${inputClass} mt-2`} value={form.data.counted_stock}
                                onChange={(e) => form.setData('counted_stock', e.target.value)} />
                            {form.errors.counted_stock && <span className="mt-1 block text-sm text-danger-700 dark:text-danger-300">{form.errors.counted_stock}</span>}
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Alasan selisih
                            <select className={`${inputClass} mt-2`} value={form.data.reason_code} onChange={(e) => form.setData('reason_code', e.target.value)}>
                                {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Catatan
                            <input className={`${inputClass} mt-2`} value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} placeholder="Opsional" />
                        </label>
                        <button type="submit" disabled={form.processing} className={`${btnPrimary} self-end justify-center`}>Simpan Hitungan</button>
                    </form>
                )}
                {session.status === 'pending_approval' && !canApprove && (
                    <p className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                        Menunggu persetujuan manajerial. Stok belum berubah.
                    </p>
                )}

                {items.data.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead><tr><Table.Th>Sparepart</Table.Th><Table.Th align="right">Stok Sistem</Table.Th><Table.Th align="right">Hitung Fisik</Table.Th><Table.Th align="right">Selisih</Table.Th><Table.Th>Alasan</Table.Th>{counting && <Table.Th align="right">Aksi</Table.Th>}</tr></Table.Thead>
                            <Table.Tbody>
                                {items.data.map((item) => (
                                    <tr key={item.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <Table.Td><span className="font-medium text-slate-900 dark:text-slate-50">{item.part?.name}</span>
                                            <span className="block text-xs text-slate-500 dark:text-slate-400">{[item.part?.part_number || item.part?.local_code, item.part?.rack_location ? `Rak ${item.part.rack_location}` : null].filter(Boolean).join(' · ')}</span></Table.Td>
                                        <Table.Td align="right">{formatNumber(item.system_stock)}</Table.Td>
                                        <Table.Td align="right">{item.counted_stock === null ? <span className="text-slate-400">Belum dihitung</span> : formatNumber(item.counted_stock)}</Table.Td>
                                        <Table.Td align="right">
                                            {item.difference === null || item.difference === 0
                                                ? <span className="text-slate-400 dark:text-slate-500">0</span>
                                                : <span className="font-semibold text-warning-700 dark:text-warning-300">{item.difference > 0 ? '+' : ''}{formatNumber(item.difference)}</span>}
                                        </Table.Td>
                                        <Table.Td>{reasons[item.reason_code] || '-'}{item.notes ? <span className="block text-xs text-slate-500 dark:text-slate-400">{item.notes}</span> : null}</Table.Td>
                                        {counting && <Table.Td align="right"><button type="button" onClick={() => countRow(item)} className="inline-flex min-h-10 items-center rounded-lg px-3 font-medium text-primary-700 hover:underline dark:text-primary-300">Hitung</button></Table.Td>}
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">Belum ada part di sesi ini</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Scan barcode atau cari part untuk mulai menghitung.</p>
                    </div>
                )}
                <Pagination links={items.links} />
            </div>
        </>
    );
}

function OpnameProgress({ session, totals }) {
    const total = totals.total || 0;
    const counted = totals.counted || 0;
    const percent = total > 0 ? Math.round((counted / total) * 100) : 0;
    const remaining = Math.max(0, total - counted);
    const steps = ['Hitung fisik', 'Ajukan persetujuan', 'Selisih disetujui'];
    const current = session.status === 'counting' ? 0 : session.status === 'pending_approval' ? 1 : session.status === 'approved' ? 2 : -1;
    return (
        <section aria-label="Progres opname" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {session.status === 'cancelled'
                        ? 'Sesi dibatalkan, stok tidak berubah.'
                        : total === 0
                            ? 'Belum ada part dalam sesi ini.'
                            : `${formatNumber(counted)} dari ${formatNumber(total)} part sudah dihitung${remaining > 0 ? `, sisa ${formatNumber(remaining)}` : ', semua terhitung'}. ${formatNumber(totals.discrepant ?? 0)} part berselisih.`}
                </p>
                <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Persentase part terhitung">
                <div className="h-full rounded-full bg-primary-600" style={{ width: `${percent}%` }} />
            </div>
            {total > 0 && session.status !== 'cancelled' && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Selisih bersih {totals.net_difference > 0 ? '+' : ''}{formatNumber(totals.net_difference)} unit ({totals.net_difference >= 0 ? 'fisik lebih banyak' : 'fisik lebih sedikit'})
                    {' · '}total selisih absolut {formatNumber(totals.abs_difference)} unit.
                </p>
            )}
            <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {steps.map((label, i) => (
                    <li key={label} aria-current={i === current ? 'step' : undefined}
                        className={i === current ? 'font-semibold text-primary-700 dark:text-primary-300' : i < current ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}>
                        {i + 1}. {label}{i < current ? ' (selesai)' : i === current ? ' (sekarang)' : ''}
                    </li>
                ))}
            </ol>
        </section>
    );
}
