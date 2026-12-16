import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import Pagination from '@/Components/Dashboard/Pagination';
import { EmptyList, FilterSelect, PaymentBadge, QueueCards, RowActions, SearchField, StatusBadge, ViewToggle, useDirectFilters, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import { IconCirclePlus } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateShort } from '@/Utils/datetime';
import { confirmAction } from '@/Utils/confirm';
import { tableBodyClass, tableHeadClass, tableHeadRowClass, tableRowClass } from '@/Components/Dashboard/Table';

const defaults = { q: '', supplier_id: '', status: '', queue: '', date_from: '', date_to: '' };
const statusMap = {
    pending: ['Menunggu', 'warning'],
    ordered: ['Dipesan', 'primary'],
    received: ['Diterima', 'success'],
    cancelled: ['Dibatalkan', 'danger'],
};

export default function Index({ purchases, queue = {}, can = {}, filters }) {
    const [viewMode, setViewMode] = useStoredView('pos-bengkel:part-purchases-view');
    const { values, change, reset, searching, visit } = useDirectFilters('part-purchases.index', filters, defaults);
    const [busyId, setBusyId] = useState(null);
    const rows = purchases?.data || [];
    const filtered = Boolean(values.q || values.supplier_id || values.status || values.queue || values.date_from || values.date_to);

    const setStatus = async (purchase, status, label, confirmText) => {
        if (!(await confirmAction(confirmText, { confirmText: label, danger: status === 'cancelled' }))) return;
        setBusyId(purchase.id);
        router.post(route('part-purchases.update-status', purchase.id), { status }, {
            preserveScroll: true,
            onError: () => toast.error('Status pembelian gagal diubah. Periksa status terakhir lalu coba lagi.'),
            onFinish: () => setBusyId(null),
        });
    };

    const actionsFor = (purchase) => {
        const busy = busyId === purchase.id;
        let primary = { label: 'Lihat Detail', href: route('part-purchases.show', purchase.id) };
        if (can.update && purchase.status === 'pending') primary = { label: 'Tandai Dipesan', disabled: busy, onClick: () => setStatus(purchase, 'ordered', 'Tandai Dipesan', `Tandai pembelian ${purchase.purchase_number} sudah dipesan ke supplier?`) };
        if (can.update && purchase.status === 'ordered') primary = { label: 'Terima Barang', disabled: busy, onClick: () => setStatus(purchase, 'received', 'Terima Barang', `Terima seluruh barang pembelian ${purchase.purchase_number}? Stok dan batch akan masuk sekarang.`) };
        if (can.update && purchase.status === 'received' && (purchase.remaining_amount || 0) > 0) primary = { label: 'Catat Pembayaran', href: route('part-purchases.show', purchase.id) };

        const actions = [];
        if (primary.label !== 'Lihat Detail') actions.push({ label: 'Lihat Detail', href: route('part-purchases.show', purchase.id) });
        if (can.update && ['pending', 'ordered'].includes(purchase.status)) actions.push({ label: 'Edit Pembelian', href: route('part-purchases.edit', purchase.id) });
        if (can.update && purchase.status === 'pending') actions.push({ label: 'Terima Barang', disabled: busy, onClick: () => setStatus(purchase, 'received', 'Terima Barang', `Terima seluruh barang pembelian ${purchase.purchase_number}? Stok dan batch akan masuk sekarang.`) });
        actions.push({ label: 'Cetak', href: route('part-purchases.print', purchase.id) });
        if (can.update && ['pending', 'ordered'].includes(purchase.status)) actions.push({ label: 'Batalkan Pembelian', danger: true, disabled: busy, onClick: () => setStatus(purchase, 'cancelled', 'Batalkan', `Batalkan pembelian ${purchase.purchase_number}? Pembayaran yang sudah tercatat akan dibalik.`) });
        return { primary, actions };
    };

    const queueItems = [
        { key: 'ordered', label: 'Dipesan, Belum Diterima', hint: 'Menunggu barang datang dari supplier', count: queue.ordered || 0, tone: 'primary' },
        { key: 'pending', label: 'Menunggu Dipesan', hint: 'Pesanan belum diteruskan ke supplier', count: queue.pending || 0, tone: 'warning' },
        { key: 'unpaid', label: 'Utang Belum Lunas', hint: 'Sisa pembayaran ke supplier', count: queue.unpaid || 0, amount: queue.unpaid_amount || 0, tone: 'danger' },
    ];
    const activeQueue = values.queue === 'unpaid' ? 'unpaid' : values.status;
    const selectQueue = (item) => {
        const next = { ...values, status: '', queue: '' };
        if (activeQueue !== item.key) {
            if (item.key === 'unpaid') next.queue = 'unpaid';
            else next.status = item.key;
        }
        visit(next);
    };

    return (
        <>
            <Head title="Pembelian Sparepart" />
            <div className="space-y-5">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pembelian Sparepart</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{purchases.total || 0} transaksi, antrean tindakan tertua tampil dulu.</p>
                    </div>
                    {can.create && (
                        <Link href={route('part-purchases.create')} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            <IconCirclePlus size={18} aria-hidden="true" /> Buat Pembelian
                        </Link>
                    )}
                </header>

                <QueueCards items={queueItems} activeKey={activeQueue} onSelect={selectQueue} />

                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Saringan pembelian">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_200px_170px_170px_auto] xl:items-end">
                        <SearchField id="purchase-search" label="Cari" value={values.q} onChange={(v) => change('q', v)} placeholder="Nomor, supplier, catatan" searching={searching} />
                        <FilterSelect id="purchase-status" label="Status" value={values.status} onChange={(v) => { const next = { ...values, status: v, queue: '' }; visit(next); }}>
                            <option value="">Semua Status</option>
                            {Object.entries(statusMap).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
                        </FilterSelect>
                        <div>
                            <label htmlFor="purchase-from" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Dari Tanggal</label>
                            <input id="purchase-from" type="date" lang="id-ID" value={values.date_from} onChange={(e) => change('date_from', e.target.value, true)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>
                        <div>
                            <label htmlFor="purchase-to" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Sampai Tanggal</label>
                            <input id="purchase-to" type="date" lang="id-ID" value={values.date_to} onChange={(e) => change('date_to', e.target.value, true)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>
                        <div className="flex items-center gap-2">
                            {filtered && <button type="button" onClick={reset} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang</button>}
                            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                        </div>
                    </div>
                </section>

                {rows.length === 0 ? (
                    <EmptyList filtered={filtered} title="Belum ada pembelian" filteredText="Tidak ada pembelian yang cocok dengan saringan ini." emptyText="Buat pembelian sparepart pertama dari supplier." onReset={reset} createHref={can.create ? route('part-purchases.create') : null} createLabel="Buat Pembelian Baru" />
                ) : viewMode === 'table' ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1020px] table-fixed">
                                <colgroup>
                                    <col className="w-[11%]" /><col className="w-[9%]" /><col className="w-[12%]" /><col className="w-[12%]" />
                                    <col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[7%]" />
                                    <col className="w-[8%]" /><col className="w-[17%]" />
                                </colgroup>
                                <thead>
                                    <tr className={tableHeadRowClass}>
                                        {['Nomor', 'Tanggal', 'Supplier', 'Item', 'Total', 'Dibayar', 'Sisa Utang', 'Status', 'Pembayaran', 'Aksi Berikutnya'].map((label, i) => (
                                            <th key={label} scope="col" className={tableHeadClass(i >= 4 && i <= 6 ? 'right' : i === 9 ? 'right' : 'left')}>{label}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className={tableBodyClass}>
                                    {rows.map((purchase) => {
                                        const [statusLabel, tone] = statusMap[purchase.status] || [purchase.status, 'slate'];
                                        const { primary, actions } = actionsFor(purchase);
                                        return (
                                            <tr key={purchase.id} className={tableRowClass}>
                                                <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-slate-900 dark:text-slate-50"><Link className="hover:underline" href={route('part-purchases.show', purchase.id)}>{purchase.purchase_number}</Link></td>
                                                <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{toDisplayDateShort(purchase.purchase_date)}</td>
                                                <td className="max-w-40 px-4 py-3"><span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50" title={purchase.supplier?.name || ''}>{purchase.supplier?.name || '-'}</span>{purchase.expected_delivery_date && purchase.status !== 'received' && <span className="block text-xs text-slate-500 dark:text-slate-400">Perkiraan tiba {toDisplayDateShort(purchase.expected_delivery_date)}</span>}</td>
                                                <td className="max-w-48 px-4 py-3"><span className="block truncate text-sm text-slate-700 dark:text-slate-200" title={purchase.items_summary || ''}>{purchase.items_summary || '-'}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{purchase.items_count || 0} item</span></td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.grand_total ?? purchase.total_amount)}</td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatCurrency(purchase.paid_amount || 0)}</td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.remaining_amount || 0)}</td>
                                                <td className="px-4 py-3"><StatusBadge label={statusLabel} tone={tone} /></td>
                                                <td className="px-4 py-3"><PaymentBadge status={purchase.payment_status} /></td>
                                                <td className="w-[1%] whitespace-nowrap px-4 py-3"><RowActions primary={primary} actions={actions} label={purchase.purchase_number} /></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {rows.map((purchase) => {
                            const [statusLabel, tone] = statusMap[purchase.status] || [purchase.status, 'slate'];
                            const { primary, actions } = actionsFor(purchase);
                            return (
                                <article key={purchase.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{purchase.purchase_number}</h3>
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{toDisplayDateShort(purchase.purchase_date)} · {purchase.supplier?.name || '-'}</p>
                                        </div>
                                        <StatusBadge label={statusLabel} tone={tone} />
                                    </div>
                                    <p className="mt-3 truncate text-sm text-slate-700 dark:text-slate-200" title={purchase.items_summary || ''}>{purchase.items_summary || '-'}</p>
                                    <dl className="mt-3 grid grid-cols-3 gap-2 text-right">
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Total</dt><dd className="truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.grand_total ?? purchase.total_amount)}</dd></div>
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Dibayar</dt><dd className="truncate text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatCurrency(purchase.paid_amount || 0)}</dd></div>
                                        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Sisa Utang</dt><dd className="truncate text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.remaining_amount || 0)}</dd></div>
                                    </dl>
                                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                        <PaymentBadge status={purchase.payment_status} />
                                        <RowActions primary={primary} actions={actions} label={purchase.purchase_number} />
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {rows.length > 0 && <Pagination links={purchases.links} />}
            </div>
        </>
    );
}
