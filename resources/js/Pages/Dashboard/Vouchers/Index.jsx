import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Pagination from '@/Components/Dashboard/Pagination';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import { PerPageSelect, SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { EmptyList, RowActions, StatusBadge, ViewToggle, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import toast from 'react-hot-toast';
import { IconCirclePlus, IconX } from '@tabler/icons-react';
import { formatCurrency, formatNumber } from '@/Utils/format';
import { toDisplayDateShort } from '@/Utils/datetime';
import { confirmAction } from '@/Utils/confirm';

const selectClass = 'h-11 rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-700 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300';
const outlineClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const scopeMeta = {
    transaction: { label: 'Transaksi', tone: 'primary' },
    item_part: { label: 'Sparepart', tone: 'warning' },
    item_service: { label: 'Layanan', tone: 'accent' },
};

const sortOptions = [
    { key: 'latest', label: 'Terbaru' },
    { key: 'code-asc', label: 'Kode A-Z' },
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'quota-used-desc', label: 'Kuota Terpakai Terbanyak' },
];

function voucherStatus(voucher) {
    if (!voucher.is_active) return { label: 'Nonaktif', tone: 'slate' };
    if (voucher.ends_at && new Date(voucher.ends_at) < new Date()) return { label: 'Kedaluwarsa', tone: 'danger' };
    if (voucher.quota_total && voucher.quota_used >= voucher.quota_total) return { label: 'Kuota Habis', tone: 'warning' };
    if (voucher.starts_at && new Date(voucher.starts_at) > new Date()) return { label: 'Belum Mulai', tone: 'primary' };
    return { label: 'Aktif', tone: 'success' };
}

export default function Index({ vouchers, summary = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('vouchers-create');
    const canEdit = can('vouchers-edit');
    const canDelete = can('vouchers-delete');

    const [viewMode, setViewMode] = useStoredView('pos-bengkel:vouchers-view');
    const [search, setSearch] = useState(filters.q || '');
    const [pendingId, setPendingId] = useState(null);

    const items = vouchers.data || [];
    const hasFilter = Boolean(filters.q)
        || (filters.status && filters.status !== 'all')
        || (filters.scope && filters.scope !== 'all');

    const visit = (next) => {
        const params = { ...filters, ...next };
        router.get(route('vouchers.index'), {
            q: params.q || undefined,
            status: params.status !== 'all' ? params.status : undefined,
            scope: params.scope !== 'all' ? params.scope : undefined,
            sort: params.sort !== 'latest' ? params.sort : undefined,
            per_page: params.per_page,
        }, { preserveScroll: true, preserveState: true, replace: true });
    };

    useDebouncedSearch(search, filters.q || '', (value) => visit({ q: value }));

    const clearFilters = () => {
        setSearch('');
        visit({ q: '', status: 'all', scope: 'all' });
    };

    const toggleStatus = async (voucher) => {
        const next = !voucher.is_active;
        if (!next && !(await confirmAction(
            `Nonaktifkan voucher ${voucher.code}? Voucher ini tidak bisa dipakai transaksi baru, riwayat pemakaian tetap utuh.`,
            { title: 'Nonaktifkan Voucher?', confirmText: 'Ya, Nonaktifkan' },
        ))) return;
        setPendingId(voucher.id);
        router.patch(route('vouchers.status', voucher.id), { is_active: next }, {
            preserveScroll: true,
            onSuccess: () => toast.success(next ? 'Voucher diaktifkan kembali.' : 'Voucher dinonaktifkan.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal mengubah status voucher.'),
            onFinish: () => setPendingId(null),
        });
    };

    const deleteVoucher = async (voucher) => {
        if (!(await confirmAction(
            `Hapus voucher ${voucher.code}? Hapus hanya bisa bila belum pernah dipakai; yang sudah berriwayat cukup dinonaktifkan.`,
            { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true },
        ))) return;
        setPendingId(voucher.id);
        router.delete(route('vouchers.destroy', voucher.id), {
            preserveScroll: true,
            onSuccess: () => toast.success('Voucher berhasil dihapus.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal menghapus voucher.'),
            onFinish: () => setPendingId(null),
        });
    };

    const rowActions = (voucher) => (
        <RowActions
            primary={{ label: 'Riwayat', variant: 'outline', href: route('vouchers.usages.index', voucher.id) }}
            label={voucher.code}
            actions={[
                canEdit && { label: 'Edit', href: route('vouchers.edit', voucher.id) },
                canEdit && {
                    label: voucher.is_active ? 'Nonaktifkan' : 'Aktifkan',
                    disabled: pendingId === voucher.id,
                    onClick: () => toggleStatus(voucher),
                },
                canDelete && { label: 'Hapus', danger: true, disabled: pendingId === voucher.id, onClick: () => deleteVoucher(voucher) },
            ]}
        />
    );

    const discountLabel = (voucher) => (voucher.discount_type === 'percent'
        ? `${Number(voucher.discount_value || 0).toLocaleString('id-ID')}%`
        : formatCurrency(voucher.discount_value || 0));

    const periodLabel = (voucher) => {
        if (!voucher.starts_at && !voucher.ends_at) return 'Tanpa batas waktu';
        return `${voucher.starts_at ? toDisplayDateShort(voucher.starts_at) : 'sekarang'} sampai ${voucher.ends_at ? toDisplayDateShort(voucher.ends_at) : 'tanpa akhir'}`;
    };

    const quotaCell = (voucher) => {
        const percent = voucher.quota_total
            ? Math.min(100, Math.round((voucher.quota_used / voucher.quota_total) * 100))
            : 0;
        return (
            <div className="space-y-1.5">
                {voucher.quota_total ? (
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                        <div
                            className={`h-full rounded-full ${percent >= 90 ? 'bg-danger-500' : percent >= 70 ? 'bg-warning-500' : 'bg-success-500'}`}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                ) : null}
                <div className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400">
                    {formatNumber(voucher.quota_used)}/{voucher.quota_total ? formatNumber(voucher.quota_total) : 'tanpa batas'}
                </div>
            </div>
        );
    };

    const statusBadge = (voucher) => {
        const meta = voucherStatus(voucher);
        return <StatusBadge label={meta.label} tone={meta.tone} />;
    };

    const scopeBadge = (voucher) => {
        const meta = scopeMeta[voucher.scope] || { label: voucher.scope, tone: 'slate' };
        return <StatusBadge label={meta.label} tone={meta.tone} />;
    };

    return (
        <>
            <Head title="Voucher" />

            <PageHeader title="Voucher" description="Kelola diskon dan promosi untuk transaksi sparepart dan order servis. Yang nonaktif tidak bisa dipakai transaksi baru, riwayatnya tetap utuh.">
                {canCreate && (
                    <Button type="link" href={route('vouchers.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Voucher" />
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Total Voucher', value: summary.total ?? vouchers.total ?? 0, subtitle: filters.q || filters.scope !== 'all' ? 'Sesuai pencarian dan cakupan' : 'Semua terdaftar', tone: 'slate' },
                    { title: 'Aktif', value: summary.active ?? 0, subtitle: 'Berstatus aktif', tone: 'success', active: filters.status === 'active', onClick: () => visit({ status: filters.status === 'active' ? 'all' : 'active' }) },
                    { title: 'Nonaktif', value: summary.inactive ?? 0, subtitle: 'Tidak bisa dipakai transaksi baru', tone: 'warning', active: filters.status === 'inactive', onClick: () => visit({ status: filters.status === 'inactive' ? 'all' : 'inactive' }) },
                ]} />
            </div>

            <div className="mb-6 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="w-full sm:w-80">
                    <SearchInput
                        id="voucher-search"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => visit({ q: search })}
                        placeholder="Cari kode, nama, atau deskripsi"
                        ariaLabel="Cari voucher"
                    />
                </div>
                <select aria-label="Filter status voucher" value={filters.status || 'all'} onChange={(e) => visit({ status: e.target.value })} className={selectClass}>
                    <option value="all">Semua Status</option>
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                </select>
                <select aria-label="Filter cakupan voucher" value={filters.scope || 'all'} onChange={(e) => visit({ scope: e.target.value })} className={selectClass}>
                    <option value="all">Semua Cakupan</option>
                    <option value="transaction">Transaksi</option>
                    <option value="item_part">Item Sparepart</option>
                    <option value="item_service">Item Layanan</option>
                </select>
                <select aria-label="Urutkan voucher" value={filters.sort || 'latest'} onChange={(e) => visit({ sort: e.target.value })} className={selectClass}>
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
                    <PerPageSelect value={filters.per_page || 15} options={[10, 15, 25, 50]} onChange={(value) => visit({ per_page: value })} ariaLabel="Jumlah voucher per halaman" />
                    <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                </div>
            </div>

            {items.length > 0 ? (
                viewMode === 'card' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {items.map((voucher) => (
                            <div key={voucher.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{voucher.code}</h3>
                                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{voucher.name}</p>
                                    </div>
                                    {statusBadge(voucher)}
                                </div>
                                <div className="mt-3 flex items-center gap-2">
                                    {scopeBadge(voucher)}
                                    <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{discountLabel(voucher)}</span>
                                </div>
                                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{periodLabel(voucher)}</p>
                                <div className="mt-3">{quotaCell(voucher)}</div>
                                <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                    {rowActions(voucher)}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead>
                                <tr>
                                    <Table.Th>Kode</Table.Th>
                                    <Table.Th>Nama Voucher</Table.Th>
                                    <Table.Th>Cakupan</Table.Th>
                                    <Table.Th align="right">Diskon</Table.Th>
                                    <Table.Th>Periode</Table.Th>
                                    <Table.Th>Kuota Terpakai</Table.Th>
                                    <Table.Th align="center">Status</Table.Th>
                                    <Table.Th align="right">Aksi</Table.Th>
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {items.map((voucher) => (
                                    <tr key={voucher.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <Table.Td>
                                            <span className="font-semibold text-slate-900 dark:text-slate-50">{voucher.code}</span>
                                        </Table.Td>
                                        <Table.Td>
                                            <div className="font-medium text-slate-900 dark:text-slate-50">{voucher.name}</div>
                                            {voucher.description && <div className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{voucher.description}</div>}
                                        </Table.Td>
                                        <Table.Td>{scopeBadge(voucher)}</Table.Td>
                                        <td className={`${tableNumericCellClass} font-medium text-slate-900 dark:text-slate-50`}>{discountLabel(voucher)}</td>
                                        <Table.Td>
                                            <span className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-400">{periodLabel(voucher)}</span>
                                        </Table.Td>
                                        <Table.Td>{quotaCell(voucher)}</Table.Td>
                                        <Table.Td align="center">{statusBadge(voucher)}</Table.Td>
                                        <Table.Td align="right">{rowActions(voucher)}</Table.Td>
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                )
            ) : (
                <EmptyList
                    filtered={hasFilter}
                    title="Belum ada voucher"
                    filteredText="Tidak ada voucher untuk filter ini. Reset filter untuk melihat semua voucher."
                    emptyText="Buat voucher pertama untuk mulai memberikan diskon kepada pelanggan."
                    onReset={clearFilters}
                    createHref={canCreate ? route('vouchers.create') : null}
                    createLabel="Tambah Voucher Pertama"
                />
            )}

            {vouchers.last_page > 1 && <Pagination links={vouchers.links} />}
        </>
    );
}
