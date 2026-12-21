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

const statusMeta = {
    active: { label: 'Aktif', tone: 'success' },
    inactive: { label: 'Nonaktif', tone: 'slate' },
    on_leave: { label: 'Cuti', tone: 'warning' },
};

const sortOptions = [
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'latest', label: 'Terbaru' },
];

export default function Index({ mechanics, summary = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('mechanics-create');
    const canEdit = can('mechanics-update');
    const canDelete = can('mechanics-delete');
    // Tarif dan komisi hanya manajerial; server juga tidak
    // mengirimnya ke pengguna tanpa reports-access.
    const managerial = can('reports-access');

    const [viewMode, setViewMode] = useStoredView('pos-bengkel:mechanics-view');
    const [search, setSearch] = useState(filters.q || '');
    const [pendingId, setPendingId] = useState(null);

    const items = mechanics.data || [];
    const hasFilter = Boolean(filters.q) || (filters.status && filters.status !== 'all');

    const visit = (next) => {
        const params = { ...filters, ...next };
        router.get(route('mechanics.index'), {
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

    const toggleStatus = async (mechanic) => {
        const next = mechanic.status === 'active' ? 'inactive' : 'active';
        if (next === 'inactive' && !(await confirmAction(
            `Nonaktifkan ${mechanic.name}? Mekanik ini hilang dari pilihan order baru, riwayat dan laporan gaji tetap utuh.`,
            { title: 'Nonaktifkan Mekanik?', confirmText: 'Ya, Nonaktifkan' },
        ))) return;
        setPendingId(mechanic.id);
        router.patch(route('mechanics.status', mechanic.id), { status: next }, {
            preserveScroll: true,
            onSuccess: () => toast.success(next === 'active' ? 'Mekanik diaktifkan kembali.' : 'Mekanik dinonaktifkan.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal mengubah status mekanik.'),
            onFinish: () => setPendingId(null),
        });
    };

    const deleteMechanic = async (mechanic) => {
        if (!(await confirmAction(
            `Hapus mekanik ${mechanic.name}? Hapus hanya bisa bila belum pernah dipakai; yang sudah berriwayat cukup dinonaktifkan.`,
            { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true },
        ))) return;
        setPendingId(mechanic.id);
        router.delete(route('mechanics.destroy', mechanic.id), {
            preserveScroll: true,
            onSuccess: () => toast.success('Mekanik berhasil dihapus.'),
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal menghapus mekanik.'),
            onFinish: () => setPendingId(null),
        });
    };

    const rowActions = (mechanic) => (
        <RowActions
            primary={{ label: 'Detail', variant: 'outline', href: route('mechanics.show', mechanic.id) }}
            label={mechanic.name}
            actions={[
                canEdit && { label: 'Edit', href: route('mechanics.edit', mechanic.id) },
                canEdit && {
                    label: mechanic.status === 'active' ? 'Nonaktifkan' : 'Aktifkan',
                    disabled: pendingId === mechanic.id,
                    onClick: () => toggleStatus(mechanic),
                },
                canDelete && { label: 'Hapus', danger: true, disabled: pendingId === mechanic.id, onClick: () => deleteMechanic(mechanic) },
            ]}
        />
    );

    const statusBadge = (mechanic) => {
        const meta = statusMeta[mechanic.status] || statusMeta.active;
        return <StatusBadge label={meta.label} tone={meta.tone} />;
    };

    return (
        <>
            <Head title="Mekanik" />

            <PageHeader title="Mekanik" description="Kelola mekanik untuk penugasan order servis. Yang nonaktif hilang dari pilihan order baru, riwayatnya tetap utuh.">
                <Link href={route('mechanics.performance.dashboard')} className={outlineClass}>Performa Mekanik</Link>
                {canCreate && (
                    <Button type="link" href={route('mechanics.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Mekanik" />
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Total Mekanik', value: summary.total ?? mechanics.total ?? 0, subtitle: filters.q ? 'Sesuai pencarian' : 'Semua terdaftar', tone: 'slate' },
                    { title: 'Aktif', value: summary.active ?? 0, subtitle: 'Bisa dipilih order baru', tone: 'success', active: filters.status === 'active', onClick: () => visit({ status: filters.status === 'active' ? 'all' : 'active' }) },
                    { title: 'Nonaktif', value: summary.inactive ?? 0, subtitle: 'Tidak bisa dipilih order baru', tone: 'warning', active: filters.status === 'inactive', onClick: () => visit({ status: filters.status === 'inactive' ? 'all' : 'inactive' }) },
                    { title: 'Cuti', value: summary.on_leave ?? 0, subtitle: 'Sedang tidak bertugas', tone: 'primary', active: filters.status === 'on_leave', onClick: () => visit({ status: filters.status === 'on_leave' ? 'all' : 'on_leave' }) },
                ]} />
            </div>

            <div className="mb-6 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="w-full sm:w-80">
                    <SearchInput
                        id="mechanic-search"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => visit({ q: search })}
                        placeholder="Cari nama, telepon, atau no. pegawai"
                        ariaLabel="Cari mekanik"
                    />
                </div>
                <select aria-label="Filter status mekanik" value={filters.status || 'all'} onChange={(e) => visit({ status: e.target.value })} className={selectClass}>
                    <option value="all">Semua Status</option>
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                    <option value="on_leave">Cuti</option>
                </select>
                <select aria-label="Urutkan mekanik" value={filters.sort || 'name-asc'} onChange={(e) => visit({ sort: e.target.value })} className={selectClass}>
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
                    <PerPageSelect value={filters.per_page || 15} options={[10, 15, 25, 50]} onChange={(value) => visit({ per_page: value })} ariaLabel="Jumlah mekanik per halaman" />
                    <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                </div>
            </div>

            {items.length > 0 ? (
                viewMode === 'card' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {items.map((mechanic) => (
                            <div key={mechanic.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{mechanic.name}</h3>
                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{mechanic.employee_number || 'No. pegawai belum ada'} · {mechanic.phone || 'Telepon belum ada'}</p>
                                    </div>
                                    {statusBadge(mechanic)}
                                </div>
                                {mechanic.notes && <p className="mt-3 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{mechanic.notes}</p>}
                                {managerial && (
                                    <div className="mt-4 flex items-end justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                                        <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">Komisi {Number(mechanic.commission_percentage || 0).toLocaleString('id-ID')}%</span>
                                        <span className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(mechanic.hourly_rate || 0)}/jam</span>
                                    </div>
                                )}
                                <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                    {rowActions(mechanic)}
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
                                    <Table.Th>Nama Mekanik</Table.Th>
                                    <Table.Th>Telepon</Table.Th>
                                    {managerial && <Table.Th align="right">Tarif per Jam</Table.Th>}
                                    {managerial && <Table.Th align="right">Komisi</Table.Th>}
                                    <Table.Th align="center">Status</Table.Th>
                                    <Table.Th align="right">Aksi</Table.Th>
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {items.map((mechanic, idx) => (
                                    <tr key={mechanic.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <Table.Td>{(mechanics.from || 1) + idx}</Table.Td>
                                        <Table.Td>
                                            <div className="font-medium text-slate-900 dark:text-slate-50">{mechanic.name}</div>
                                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{mechanic.employee_number || 'No. pegawai belum ada'}</div>
                                        </Table.Td>
                                        <Table.Td>{mechanic.phone || '-'}</Table.Td>
                                        {managerial && <td className={tableNumericCellClass}>{formatCurrency(mechanic.hourly_rate || 0)}</td>}
                                        {managerial && <td className={tableNumericCellClass}>{Number(mechanic.commission_percentage || 0).toLocaleString('id-ID')}%</td>}
                                        <Table.Td align="center">{statusBadge(mechanic)}</Table.Td>
                                        <Table.Td align="right">{rowActions(mechanic)}</Table.Td>
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                )
            ) : (
                <EmptyList
                    filtered={hasFilter}
                    title="Belum ada mekanik"
                    filteredText="Tidak ada mekanik untuk filter ini. Reset filter untuk melihat semua mekanik."
                    emptyText="Tambahkan mekanik pertama agar order servis bisa ditugaskan saat mulai dikerjakan."
                    onReset={clearFilters}
                    createHref={canCreate ? route('mechanics.create') : null}
                    createLabel="Tambah Mekanik Pertama"
                />
            )}

            {mechanics.last_page > 1 && <Pagination links={mechanics.links} />}

        </>
    );
}
