import React from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import { IconArrowLeft } from '@tabler/icons-react';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import { StatusBadge } from '@/Components/Dashboard/PartTransactionList';
import { formatCurrency } from '@/Utils/format';
import { toDisplayDate } from '@/Utils/datetime';

const cardClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const outlineClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

// Detail supplier ringkas. Utang per pembelian hanya manajerial:
// server tidak mengirim debts/debt_total ke non-manajerial.
export default function Show({ supplier, supplied_parts_count = 0, can_view_managerial = false, debts = [], debt_total = 0 }) {
    const { auth } = usePage().props;
    const canEdit = Boolean(auth?.super || auth?.permissions?.['suppliers-update']);

    return (
        <>
            <Head title={`Supplier ${supplier.name}`} />

            <Link
                href={route('suppliers.index')}
                className="mb-3 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-slate-50"
            >
                <IconArrowLeft size={16} aria-hidden="true" />
                Kembali ke Supplier
            </Link>

            <PageHeader
                title={supplier.name}
                description={supplier.is_active
                    ? 'Supplier aktif, bisa dipilih untuk pembelian baru.'
                    : 'Supplier nonaktif, hilang dari pilihan pembelian baru dan riwayatnya tetap utuh.'}
            >
                <StatusBadge label={supplier.is_active ? 'Aktif' : 'Nonaktif'} tone={supplier.is_active ? 'success' : 'slate'} />
                {canEdit && (
                    <Link href={route('suppliers.edit', supplier.id)} className={outlineClass}>
                        Edit Supplier
                    </Link>
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Sparepart Dipasok', value: supplied_parts_count, subtitle: 'Utama dan alternatif resmi', tone: 'slate' },
                    ...(can_view_managerial ? [{
                        title: 'Utang Belum Lunas',
                        value: debt_total,
                        subtitle: debts.length ? `${debts.length} utang dari barang diterima belum lunas` : 'Tidak ada utang terbuka',
                        tone: debt_total > 0 ? 'warning' : 'success',
                        format: 'currency',
                    }] : []),
                ]} />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
                <section className={cardClass} aria-label="Kontak supplier">
                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kontak</h2>
                    <dl className="mt-4 space-y-4 text-sm">
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400">PIC</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-50">{supplier.contact_person || 'Belum ada'}</dd>
                        </div>
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400">Telepon</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-50">
                                {supplier.phone ? <a href={`tel:${supplier.phone}`} className="hover:underline">{supplier.phone}</a> : 'Belum ada'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400">Email</dt>
                            <dd className="mt-0.5 break-all font-medium text-slate-900 dark:text-slate-50">
                                {supplier.email ? <a href={`mailto:${supplier.email}`} className="hover:underline">{supplier.email}</a> : 'Belum ada'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400">Alamat</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-50">{supplier.address || 'Belum ada'}</dd>
                        </div>
                    </dl>
                </section>

                {can_view_managerial ? (
                    <section className="min-w-0" aria-label="Utang belum lunas per pembelian">
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Utang Belum Lunas</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                    Per pembelian yang belum batal dan sisanya di atas nol, sama dengan kolom utang di daftar supplier.
                                </p>
                            </div>
                            {debts.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <Table.Thead>
                                            <tr>
                                                <Table.Th>Nomor Pembelian</Table.Th>
                                                <Table.Th>Tanggal</Table.Th>
                                                <Table.Th>Jatuh Tempo</Table.Th>
                                                <Table.Th align="right">Total</Table.Th>
                                                <Table.Th align="right">Sudah Dibayar</Table.Th>
                                                <Table.Th align="right">Sisa Utang</Table.Th>
                                            </tr>
                                        </Table.Thead>
                                        <Table.Tbody>
                                            {debts.map((debt) => (
                                                <tr key={debt.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                    <Table.Td>
                                                        <Link href={route('part-purchases.show', debt.id)} className="font-medium text-primary-700 hover:underline dark:text-primary-300">
                                                            {debt.purchase_number}
                                                        </Link>
                                                    </Table.Td>
                                                    <Table.Td>{debt.purchase_date ? toDisplayDate(debt.purchase_date) : '-'}</Table.Td>
                                                    <Table.Td>{debt.due_date ? <span className={debt.is_overdue ? 'font-semibold text-danger-700 dark:text-danger-300' : ''}>{toDisplayDate(debt.due_date)}{debt.is_overdue ? ' · lewat' : ''}</span> : 'Belum tercatat'}</Table.Td>
                                                    <td className={tableNumericCellClass}>{formatCurrency(debt.total_amount)}</td>
                                                    <td className={tableNumericCellClass}>{formatCurrency(debt.paid_amount)}</td>
                                                    <td className={`${tableNumericCellClass} font-semibold text-slate-900 dark:text-slate-50`}>{formatCurrency(debt.remaining_amount)}</td>
                                                </tr>
                                            ))}
                                        </Table.Tbody>
                                    </Table>
                                </div>
                            ) : (
                                <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                                    Tidak ada utang terbuka ke supplier ini.
                                </p>
                            )}
                            {debts.length > 0 && (
                                <div className="flex items-center justify-between border-t border-slate-200 px-5 py-4 dark:border-slate-800">
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Total utang belum lunas</span>
                                    <span className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(debt_total)}</span>
                                </div>
                            )}
                        </div>
                    </section>
                ) : (
                    <section className={cardClass} aria-label="Utang supplier">
                        <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Utang Supplier</h2>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            Rincian utang per supplier hanya untuk manajerial.
                        </p>
                    </section>
                )}
            </div>
        </>
    );
}
