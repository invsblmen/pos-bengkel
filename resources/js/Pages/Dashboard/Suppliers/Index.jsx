import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Pagination from '@/Components/Dashboard/Pagination';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import { PerPageSelect, SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { EmptyList, RowActions, StatusBadge, ViewToggle, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import toast from 'react-hot-toast';
import { IconCirclePlus, IconX } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { confirmAction } from '@/Utils/confirm';

const selectClass = 'h-11 rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-700 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300';
const outlineClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const sortOptions = [
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'latest', label: 'Terbaru' },
];

export default function Index({ suppliers, summary = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('suppliers-create');
    const canEdit = can('suppliers-update');
    const canDelete = can('suppliers-delete');
    // Utang per supplier hanya manajerial; server juga tidak
    // mengirimnya ke pengguna tanpa reports-access.
    const managerial = can('reports-access');

    const [viewMode, setViewMode] = useStoredView('pos-bengkel:suppliers-view');
    const [search, setSearch] = useState(filters.q || '');
    const [pendingId, setPendingId] = useState(null);

    const items = suppliers.data || [];
    const hasFilter = Boolean(filters.q) || (filters.status && filters.status !== 'all');

    const visit = (next) => {
        const params = { ...filters, ...next };
        router.get(route('suppliers.index'), {
            q: params.q || undefined,
            status: params.status !== 'all' ? params.status : undefined,
            sort: params.sort !== 'name-asc' ? params.sort : undefined,
            per_page: params.per_page,
        }, { preserveScroll: true, preserveState: true, replace: true });
    };

    useDebouncedSearch(search, filters.q || '', (value) => visit({ q: value }));

    const clearFilters = () => {
        setSearch('');
        visit({ q: '', status: 'all' });
    };

    const toggleStatus = async (supplier) => {
        const next = !supplier.is_active;
        if (!next && !(await confirmAction(
            `Nonaktifkan ${supplier.name}? Supplier ini hilang dari pilihan pembelian baru, riwayat pembelian tetap utuh.`,
            { title: 'Nonaktifkan Supplier?', confirmText: 'Ya, Nonaktifkan' },
        ))) return;
        setPendingId(supplier.id);
        router.patch(route('suppliers.status', supplier.id), { is_active: next }, {
            preserveScroll: true,
            onSuccess: () => toast.success(next ? 'Supplier diaktifkan kembali.' : 'Supplier dinonaktifkan.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal mengubah status supplier.'),
            onFinish: () => setPendingId(null),
        });
    };

    const deleteSupplier = async (supplier) => {
        if (!(await confirmAction(
            `Hapus supplier ${supplier.name}? Hapus hanya bisa bila belum pernah dipakai; yang sudah berriwayat cukup dinonaktifkan.`,
            { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true },
        ))) return;
        setPendingId(supplier.id);
        router.delete(route('suppliers.destroy', supplier.id), {
            preserveScroll: true,
            onSuccess: () => toast.success('Supplier berhasil dihapus.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal menghapus supplier.'),
            onFinish: () => setPendingId(null),
        });
    };

    const rowActions = (supplier) => (canEdit || canDelete) ? (
        <RowActions
            label={supplier.name}
            actions={[
                canEdit && { label: 'Edit', href: route('suppliers.edit', supplier.id) },
                canEdit && {
                    label: supplier.is_active ? 'Nonaktifkan' : 'Aktifkan',
                    disabled: pendingId === supplier.id,
                    onClick: () => toggleStatus(supplier),
                },
                canDelete && { label: 'Hapus', danger: true, disabled: pendingId === supplier.id, onClick: () => deleteSupplier(supplier) },
            ]}
        />
    ) : null;

    const statusBadge = (supplier) => (
        <StatusBadge label={supplier.is_active ? 'Aktif' : 'Nonaktif'} tone={supplier.is_active ? 'success' : 'slate'} />
    );

    const contact = (supplier) => (
        <div className="space-y-0.5">
            {supplier.phone && (
                <a href={`tel:${supplier.phone}`} className="block text-sm text-slate-700 hover:underline dark:text-slate-200">{supplier.phone}</a>
            )}
            {supplier.email && (
                <a href={`mailto:${supplier.email}`} className="block truncate text-xs text-slate-500 hover:underline dark:text-slate-400">{supplier.email}</a>
            )}
            {!supplier.phone && !supplier.email && <span className="text-sm text-slate-500 dark:text-slate-400">-</span>}
        </div>
    );

    return (
        <>
            <Head title="Supplier" />

            <PageHeader title="Supplier" description="Kelola supplier sparepart untuk pembelian dan purchase order. Yang nonaktif hilang dari pilihan transaksi baru, riwayatnya tetap utuh.">
                {canCreate && (
                    <Button type="link" href={route('suppliers.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Supplier" />
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Total Supplier', value: summary.total ?? suppliers.total ?? 0, subtitle: filters.q ? 'Sesuai pencarian' : 'Semua terdaftar', tone: 'slate' },
                    { title: 'Aktif', value: summary.active ?? 0, subtitle: 'Bisa dipilih transaksi baru', tone: 'success', active: filters.status === 'active', onClick: () => visit({ status: filters.status === 'active' ? 'all' : 'active' }) },
                    { title: 'Nonaktif', value: summary.inactive ?? 0, subtitle: 'Tidak bisa dipilih transaksi baru', tone: 'warning', active: filters.status === 'inactive', onClick: () => visit({ status: filters.status === 'inactive' ? 'all' : 'inactive' }) },
                ]} />
            </div>

            <div className="mb-6 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="w-full sm:w-80">
                    <SearchInput
                        id="supplier-search"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => visit({ q: search })}
                        placeholder="Cari nama, telepon, email, PIC, atau alamat"
                        ariaLabel="Cari supplier"
                    />
                </div>
                <select aria-label="Filter status supplier" value={filters.status || 'all'} onChange={(e) => visit({ status: e.target.value })} className={selectClass}>
                    <option value="all">Semua Status</option>
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                </select>
                <select aria-label="Urutkan supplier" value={filters.sort || 'name-asc'} onChange={(e) => visit({ sort: e.target.value })} className={selectClass}>
                    {sortOptions.map((option) => (
                        <option key={option.key} value={option.key}>{option.label}</option>
                    ))}
                </select>
                {hasFilter && (
                    <button type="button" onClick={clearFilters} className={outlineClass}>
                        <IconX size={18} aria-hidden="true" /> Reset Filter
                    </button>
                )}
                <div className="ml-auto flex items-center gap-3">
                    <PerPageSelect value={filters.per_page || 15} options={[10, 15, 25, 50]} onChange={(value) => visit({ per_page: value })} ariaLabel="Jumlah supplier per halaman" />
                    <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                </div>
            </div>

            {items.length > 0 ? (
                viewMode === 'card' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {items.map((supplier) => (
                            <div key={supplier.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{supplier.name}</h3>
                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{supplier.contact_person ? `PIC: ${supplier.contact_person}` : 'PIC belum ada'}</p>
                                    </div>
                                    {statusBadge(supplier)}
                                </div>
                                <div className="mt-3">{contact(supplier)}</div>
                                {supplier.address && <p className="mt-2 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{supplier.address}</p>}
                                {managerial && (
                                    <div className="mt-4 flex items-end justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Utang belum lunas</span>
                                        <span className={`text-base font-semibold tabular-nums ${supplier.debt_amount > 0 ? 'text-slate-900 dark:text-slate-50' : 'text-slate-400 dark:text-slate-500'}`}>{formatCurrency(supplier.debt_amount || 0)}</span>
                                    </div>
                                )}
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                                    <Link href={route('suppliers.show', supplier.id)} className={outlineClass}>Detail</Link>
                                    {rowActions(supplier)}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead>
                                <tr>
                                    <Table.Th>No</Table.Th>
                                    <Table.Th>Supplier</Table.Th>
                                    <Table.Th>Kontak</Table.Th>
                                    <Table.Th>Alamat</Table.Th>
                                    {managerial && <Table.Th align="right">Utang Belum Lunas</Table.Th>}
                                    <Table.Th align="center">Status</Table.Th>
                                    <Table.Th align="right">Aksi</Table.Th>
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {items.map((supplier, idx) => (
                                    <tr key={supplier.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <Table.Td>{(suppliers.from || 1) + idx}</Table.Td>
                                        <Table.Td>
                                            <div className="font-medium text-slate-900 dark:text-slate-50">{supplier.name}</div>
                                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{supplier.contact_person ? `PIC: ${supplier.contact_person}` : 'PIC belum ada'}</div>
                                        </Table.Td>
                                        <Table.Td>{contact(supplier)}</Table.Td>
                                        <Table.Td>
                                            <span className="line-clamp-2 max-w-xs" title={supplier.address || undefined}>{supplier.address || '-'}</span>
                                        </Table.Td>
                                        {managerial && (
                                            <td className={`${tableNumericCellClass} ${supplier.debt_amount > 0 ? 'font-medium text-slate-900 dark:text-slate-50' : 'text-slate-400 dark:text-slate-500'}`}>
                                                {formatCurrency(supplier.debt_amount || 0)}
                                            </td>
                                        )}
                                        <Table.Td align="center">{statusBadge(supplier)}</Table.Td>
                                        <Table.Td align="right">
                                            <div className="flex items-center justify-end gap-2">
                                                <Link href={route('suppliers.show', supplier.id)} className={outlineClass}>Detail</Link>
                                                {rowActions(supplier)}
                                            </div>
                                        </Table.Td>
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                )
            ) : (
                <EmptyList
                    filtered={hasFilter}
                    title="Belum ada supplier"
                    filteredText="Tidak ada supplier untuk filter ini. Reset filter untuk melihat semua supplier."
                    emptyText="Tambahkan supplier pertama agar pembelian sparepart bisa dicatat atas nama suppliernya."
                    onReset={clearFilters}
                    createHref={canCreate ? route('suppliers.create') : null}
                    createLabel="Tambah Supplier Pertama"
                />
            )}

            {suppliers.last_page > 1 && <Pagination links={suppliers.links} />}
        </>
    );
}
