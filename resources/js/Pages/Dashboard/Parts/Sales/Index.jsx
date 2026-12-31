import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import Pagination from '@/Components/Dashboard/Pagination';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import { EmptyList, FilterSelect, PaymentBadge, QueueCards, RowActions, SearchField, StatusBadge, ViewToggle, useDirectFilters, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import { IconCirclePlus } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateShort } from '@/Utils/datetime';
import { confirmAction, confirmWithReason } from '@/Utils/confirm';
import { tableBodyClass, tableHeadClass, tableHeadRowClass, tableRowClass } from '@/Components/Dashboard/Table';

const defaults = { search: '', status: '', payment_status: '', customer_id: '', date_from: '', date_to: '', per_page: '15' };
const statusMap = {
    draft: ['Draf', 'slate'],
    confirmed: ['Dikonfirmasi', 'success'],
    waiting_stock: ['Menunggu Stok', 'warning'],
    ready_to_notify: ['Siap Diberitahu', 'primary'],
    waiting_pickup: ['Menunggu Diambil', 'accent'],
    completed: ['Selesai', 'success'],
    cancelled: ['Dibatalkan', 'danger'],
};

export default function Index({ sales, queue = {}, can = {}, filters }) {
    const [viewMode, setViewMode] = useStoredView('pos-bengkel:part-sales-view');
    const { values, change, reset, searching, visit } = useDirectFilters('part-sales.index', filters, defaults);
    const [busyId, setBusyId] = useState(null);
    const rows = sales?.data || [];
    const filtered = Boolean(values.search || values.status || values.payment_status || values.customer_id || values.date_from || values.date_to);

    const post = async (sale, url, data, confirmText, confirmLabel) => {
        if (data?.status === 'cancelled') {
            const auditReason = await confirmWithReason(confirmText, { confirmText: confirmLabel, danger: true });
            if (!auditReason) return;
            data = { ...data, audit_reason: auditReason };
        } else if (confirmText && !(await confirmAction(confirmText, { confirmText: confirmLabel }))) return;
        setBusyId(sale.id);
        router.post(url, data, {
            preserveScroll: true,
            onError: () => toast.error('Tindakan gagal. Periksa status penjualan lalu coba lagi.'),
            onFinish: () => setBusyId(null),
        });
    };
    const setStatus = (sale, status, label, confirmText) => post(sale, route('part-sales.update-status', sale.id), { status }, confirmText, label);
    const notify = (sale) => post(sale, route('part-sales.whatsapp.notify-ready', sale.id), {}, `Kirim WhatsApp pesanan siap ke pelanggan ${sale.sale_number}?`, 'Kirim WhatsApp');
    const remove = async (sale) => {
        const auditReason = await confirmWithReason(`Hapus draf penjualan ${sale.sale_number}? Reservasi dan pembayaran draf akan dibalik.`, { danger: true, confirmText: 'Hapus Draf' });
        if (!auditReason) return;
        setBusyId(sale.id);
        router.delete(route('part-sales.destroy', sale.id), {
            data: { audit_reason: auditReason },
            preserveScroll: true,
            onError: () => toast.error('Draf gagal dihapus.'),
            onFinish: () => setBusyId(null),
        });
    };

    const actionsFor = (sale) => {
        const busy = busyId === sale.id;
        let primary = can.show ? { label: 'Lihat Detail', href: route('part-sales.show', sale.id) } : null;
        if (can.edit && sale.status === 'draft') primary = { label: 'Kurangi Stok', disabled: busy, onClick: () => setStatus(sale, 'confirmed', 'Kurangi Stok', `Konfirmasi penjualan ${sale.sale_number} dan kurangi stok sekarang?`) };
        if (can.edit && sale.status === 'ready_to_notify') primary = { label: 'Kabari', disabled: busy, onClick: () => notify(sale) };
        if (can.edit && ['confirmed', 'waiting_pickup'].includes(sale.status)) primary = { label: 'Selesaikan', disabled: busy, onClick: () => setStatus(sale, 'completed', 'Selesaikan', `Selesaikan penjualan ${sale.sale_number}? Barang sudah diserahkan, boleh belum lunas; sisa menjadi piutang dan garansi mulai serah terima.`) };

        const actions = [];
        if (can.show && primary?.label !== 'Lihat Detail') actions.push({ label: 'Lihat Detail', href: route('part-sales.show', sale.id) });
        if (can.edit && sale.status === 'draft') actions.push({ label: 'Edit Draf', href: route('part-sales.edit', sale.id) });
        if (can.edit && sale.status === 'ready_to_notify') {
            actions.push({ label: 'Tandai Menunggu Diambil', disabled: busy, onClick: () => setStatus(sale, 'waiting_pickup', 'Tandai', `Tandai penjualan ${sale.sale_number} menunggu diambil?`) });
            actions.push({ label: 'Selesaikan', disabled: busy, onClick: () => setStatus(sale, 'completed', 'Selesaikan', `Selesaikan penjualan ${sale.sale_number}? Barang sudah diserahkan, boleh belum lunas; sisa menjadi piutang dan garansi mulai serah terima.`) });
        }
        if (can.edit && sale.status === 'waiting_pickup') actions.push({ label: 'Kabari Lagi', disabled: busy, onClick: () => notify(sale) });
        if (can.edit && sale.status === 'confirmed') actions.push({ label: 'Tandai Menunggu Diambil', disabled: busy, onClick: () => setStatus(sale, 'waiting_pickup', 'Tandai', `Tandai penjualan ${sale.sale_number} menunggu diambil?`) });
        if (can.show) actions.push({ label: 'Cetak', href: route('part-sales.print', sale.id) });
        if (can.edit && !['draft', 'completed', 'cancelled'].includes(sale.status)) actions.push({ label: 'Kembali ke Draf', disabled: busy, onClick: () => setStatus(sale, 'draft', 'Kembali ke Draf', `Kembalikan penjualan ${sale.sale_number} ke draf? Reservasi stok akan dilepas.`) });
        if (can.edit && !['completed', 'cancelled'].includes(sale.status)) actions.push({ label: 'Batalkan Penjualan', danger: true, disabled: busy, onClick: () => setStatus(sale, 'cancelled', 'Batalkan', `Batalkan penjualan ${sale.sale_number}? Reservasi dilepas dan pembayaran dibalik.`) });
        if (can.delete && sale.status === 'draft') actions.push({ label: 'Hapus Draf', danger: true, disabled: busy, onClick: () => remove(sale) });
        return { primary, actions };
    };

    const queueItems = [
        { key: 'waiting_stock', label: 'Menunggu Stok', hint: 'Pemesanan tertua didahulukan', count: queue.waiting_stock || 0, tone: 'warning' },
        { key: 'ready_to_notify', label: 'Siap Diberitahu', hint: 'Barang siap, pelanggan belum dikabari', count: queue.ready_to_notify || 0, tone: 'primary' },
        { key: 'waiting_pickup', label: 'Menunggu Diambil', hint: 'Sudah dikabari, belum diserahkan', count: queue.waiting_pickup || 0, tone: 'accent' },
    ];
    const selectQueue = (item) => {
        const next = { ...values, status: values.status === item.key ? '' : item.key };
        visit(next);
    };

    return (
        <>
            <Head title="Penjualan Sparepart" />
            <div className="space-y-5">
                <PageHeader title="Penjualan Sparepart" description={`${sales.total || 0} transaksi, antrean tindakan tertua tampil dulu.`}>
                    {can.create && (
                        <Link href={route('part-sales.create')} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            <IconCirclePlus size={18} aria-hidden="true" /> Penjualan Baru
                        </Link>
                    )}
                </PageHeader>

                <QueueCards items={queueItems} activeKey={values.status} onSelect={selectQueue} />

                <section className="velora-layered rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900" aria-label="Saringan penjualan">
                    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-[minmax(235px,1fr)_150px_190px_138px_138px_160px_auto] xl:items-end">
                        <SearchField id="sale-search" label="Cari" value={values.search} onChange={(v) => change('search', v)} placeholder="Nomor, nama, telepon" searching={searching} />
                        <FilterSelect id="sale-status" label="Status" value={values.status} onChange={(v) => change('status', v, true)}>
                            <option value="">Semua Status</option>
                            {Object.entries(statusMap).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
                            <option value="ready_or_waiting_pickup">Siap Diambil / Diingatkan</option>
                        </FilterSelect>
                        <FilterSelect id="sale-payment" label="Pembayaran" value={values.payment_status} onChange={(v) => change('payment_status', v, true)}>
                            <option value="">Semua Pembayaran</option>
                            <option value="unpaid">Belum Bayar</option>
                            <option value="partial">Sebagian</option>
                            <option value="paid">Lunas</option>
                        </FilterSelect>
                        <div>
                            <label htmlFor="sale-from" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Dari tanggal</label>
                            <input id="sale-from" type="date" lang="id-ID" value={values.date_from} onChange={(e) => change('date_from', e.target.value, true)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>
                        <div>
                            <label htmlFor="sale-to" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Sampai tanggal</label>
                            <input id="sale-to" type="date" lang="id-ID" value={values.date_to} onChange={(e) => change('date_to', e.target.value, true)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>
                        <FilterSelect id="sale-per-page" label="Per halaman" value={values.per_page} onChange={(v) => change('per_page', v, true)}>
                            {[10, 15, 25, 50].map((n) => <option key={n} value={n}>{n} per halaman</option>)}
                        </FilterSelect>
                        <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-3 xl:col-span-1">
                            <a href={route('part-sales.export', values)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Ekspor CSV</a>
                            {filtered && <button type="button" onClick={reset} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang</button>}
                            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                        </div>
                    </div>
                </section>

                {rows.length === 0 ? (
                    <EmptyList filtered={filtered} title="Belum ada penjualan" filteredText="Tidak ada penjualan yang cocok dengan saringan ini." emptyText="Buat penjualan sparepart pertama untuk memulai." onReset={reset} createHref={can.create ? route('part-sales.create') : null} createLabel="Buat Penjualan Baru" />
                ) : viewMode === 'table' ? (
                    <div className="velora-layered overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1280px] table-fixed">
                                <colgroup>
                                    <col className="w-[15%]" /><col className="w-[7%]" /><col className="w-[10%]" /><col className="w-[10%]" />
                                    <col className="w-[7%]" /><col className="w-[7%]" /><col className="w-[7.5%]" /><col className="w-[12%]" />
                                    <col className="w-[9.5%]" /><col className="w-[15%]" />
                                </colgroup>
                                <thead>
                                    <tr className={tableHeadRowClass}>
                                        {['Nomor', 'Tanggal', 'Pelanggan', 'Item', 'Total', 'Dibayar', 'Sisa', 'Status', 'Pembayaran', 'Aksi Berikutnya'].map((label, i) => (
                                            <th key={label} scope="col" className={tableHeadClass(i >= 4 && i <= 6 ? 'right' : i === 9 ? 'right' : 'left')}>{label}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {rows.map((sale) => {
                                        const [statusLabel, tone] = statusMap[sale.status] || [sale.status, 'slate'];
                                        const { primary, actions } = actionsFor(sale);
                                        return (
                                            <tr key={sale.id} className={tableRowClass}>
                                                <td className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-slate-50">{can.show ? <Link className="block truncate hover:underline" title={sale.sale_number} href={route('part-sales.show', sale.id)}>{sale.sale_number}</Link> : <span className="block truncate" title={sale.sale_number}>{sale.sale_number}</span>}</td>
                                                <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{toDisplayDateShort(sale.sale_date)}</td>
                                                <td className="max-w-40 px-4 py-3"><span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50" title={sale.customer?.name || ''}>{sale.customer?.name || 'Pembeli Umum'}</span>{sale.customer?.phone && <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">{sale.customer.phone}</span>}</td>
                                                <td className="max-w-48 px-4 py-3"><span className="block truncate text-sm text-slate-700 dark:text-slate-200" title={sale.items_summary || ''}>{sale.items_summary || '-'}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{sale.items_count || 0} item{sale.status === 'waiting_stock' ? ` · tereservasi ${sale.reserved_quantity || 0}/${sale.ordered_quantity || 0} · menunggu ${sale.waiting_age_days || 0} hari` : ''}</span></td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sale.grand_total)}</td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatCurrency(sale.paid_amount || 0)}</td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sale.remaining_amount || 0)}</td>
                                                <td className="px-2 py-3"><StatusBadge label={statusLabel} tone={tone} /></td>
                                                <td className="px-2 py-3"><PaymentBadge status={sale.payment_status} /></td>
                                                <td className="whitespace-nowrap px-2 py-3"><RowActions primary={primary} actions={actions} label={sale.sale_number} /></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {rows.map((sale) => {
                            const [statusLabel, tone] = statusMap[sale.status] || [sale.status, 'slate'];
                            const { primary, actions } = actionsFor(sale);
                            return (
                                <article key={sale.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{sale.sale_number}</h3>
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{toDisplayDateShort(sale.sale_date)} · {sale.customer?.name || 'Pembeli Umum'}</p>
                                        </div>
                                        <StatusBadge label={statusLabel} tone={tone} />
                                    </div>
                                    <p className="mt-3 truncate text-sm text-slate-700 dark:text-slate-200" title={sale.items_summary || ''}>{sale.items_summary || '-'}</p>
                                    {sale.status === 'waiting_stock' && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tereservasi {sale.reserved_quantity || 0}/{sale.ordered_quantity || 0} · menunggu {sale.waiting_age_days || 0} hari</p>}
                                    <dl className="mt-3 grid grid-cols-3 gap-2 text-right">
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Total</dt><dd className="truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sale.grand_total)}</dd></div>
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Dibayar</dt><dd className="truncate text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatCurrency(sale.paid_amount || 0)}</dd></div>
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Sisa</dt><dd className="truncate text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sale.remaining_amount || 0)}</dd></div>
                                    </dl>
                                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                        <PaymentBadge status={sale.payment_status} />
                                        <RowActions primary={primary} actions={actions} label={sale.sale_number} />
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {rows.length > 0 && <Pagination links={sales.links} />}
            </div>
        </>
    );
}
