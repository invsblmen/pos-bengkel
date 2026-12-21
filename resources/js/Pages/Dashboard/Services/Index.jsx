import React, { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Pagination from '@/Components/Dashboard/Pagination';
import Modal from '@/Components/Dashboard/Modal';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import { PerPageSelect, SearchInput, ToolbarOverflow, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { RowActions, ViewToggle, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2';
import { IconCirclePlus, IconDatabaseOff, IconDownload, IconX } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { confirmAction } from '@/Utils/confirm';

const statusBadge = {
    active: 'bg-success-100 border-success-200 text-success-700 dark:bg-success-900 dark:text-success-300 dark:border-success-800',
    inactive: 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700',
};

const sortOptions = [
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'latest', label: 'Terbaru' },
    { key: 'price-high', label: 'Harga Tertinggi' },
    { key: 'price-low', label: 'Harga Terendah' },
    { key: 'duration-long', label: 'Durasi Terlama' },
    { key: 'duration-short', label: 'Durasi Tersingkat' },
];

const selectClass = 'h-11 rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-700 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300';
const outlineClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

function StatusBadge({ status }) {
    return (
        <span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-semibold ${statusBadge[status] || statusBadge.active}`}>
            {status === 'active' ? 'Aktif' : 'Nonaktif'}
        </span>
    );
}

export default function Index({ services, categories = [], summary = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('services-create');
    const canEdit = can('services-edit');
    const canDelete = can('services-delete');
    const canSelect = canEdit || canDelete;

    const [viewMode, setViewMode] = useStoredView('pos-bengkel:services-view');
    const [search, setSearch] = useState(filters.q || '');
    const [selectedIds, setSelectedIds] = useState([]);
    const [showQuickCreate, setShowQuickCreate] = useState(false);
    const [pendingAction, setPendingAction] = useState(null);

    const items = services?.data || [];
    const hasFilter = Boolean(filters.q) || filters.status !== 'all' || Boolean(filters.category_id);
    const allPageSelected = items.length > 0 && items.every((item) => selectedIds.includes(item.id));

    const visit = (next) => {
        const params = { ...filters, ...next };
        setSelectedIds([]);
        router.get(route('services.index'), {
            q: params.q || undefined,
            status: params.status !== 'all' ? params.status : undefined,
            category_id: params.category_id || undefined,
            sort: params.sort !== 'name-asc' ? params.sort : undefined,
            per_page: params.per_page,
        }, { preserveScroll: true, preserveState: true, replace: true });
    };

    useDebouncedSearch(search, filters.q || '', (value) => visit({ q: value }));

    const clearFilters = () => {
        setSearch('');
        visit({ q: '', status: 'all', category_id: null });
    };

    const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    const toggleSelectPage = () => setSelectedIds(allPageSelected ? [] : items.map((item) => item.id));

    const exportUrl = (format) => route('services.export', {
        format,
        q: filters.q || undefined,
        status: filters.status !== 'all' ? filters.status : undefined,
        category_id: filters.category_id || undefined,
        sort: filters.sort,
    });

    const deleteService = async (service) => {
        if (!(await confirmAction(`Hapus layanan ${service.name}? Layanan yang sudah dipakai di order servis tidak bisa dihapus.`, { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true }))) return;
        router.delete(route('services.destroy', service.id), {
            preserveScroll: true,
            onSuccess: (page) => Swal.fire({ title: 'Berhasil!', text: page.props?.flash?.success || 'Layanan berhasil dihapus.', icon: 'success', showConfirmButton: false, timer: 1500 }),
            onError: (errors) => Swal.fire({ title: 'Tidak Bisa Dihapus', text: Object.values(errors || {}).flat()[0] || 'Gagal menghapus layanan.', icon: 'error' }),
        });
    };

    const serviceActions = (service) => [
        canEdit && { label: 'Edit', href: route('services.edit', service.id) },
        canDelete && { label: 'Hapus', danger: true, onClick: () => deleteService(service) },
    ];

    const runBulkStatus = (status) => {
        if (pendingAction || selectedIds.length === 0) return;
        setPendingAction(`bulk-${status}`);
        router.post(route('services.bulk-status'), { ids: selectedIds, status }, {
            preserveScroll: true,
            onSuccess: () => { setSelectedIds([]); toast.success(`Status ${selectedIds.length} layanan berhasil diperbarui.`); },
            onError: () => toast.error('Gagal memperbarui status layanan.'),
            onFinish: () => setPendingAction(null),
        });
    };

    const runBulkDelete = async () => {
        if (pendingAction || selectedIds.length === 0) return;
        if (!(await confirmAction(`Hapus ${selectedIds.length} layanan terpilih? Layanan yang sudah dipakai di order servis akan terhalang. Aksi ini tidak bisa dibatalkan.`, { danger: true, confirmText: 'Ya, Hapus' }))) return;
        setPendingAction('bulk-delete');
        router.post(route('services.bulk-delete'), { ids: selectedIds }, {
            preserveScroll: true,
            onSuccess: (page) => { setSelectedIds([]); toast.success(page.props?.flash?.success || page.props?.flash?.warning || 'Layanan terpilih berhasil dihapus.'); },
            onError: (errors) => toast.error(Object.values(errors || {}).flat()[0] || 'Gagal menghapus layanan terpilih.'),
            onFinish: () => setPendingAction(null),
        });
    };

    const { data: quickData, setData: setQuickData, post: postQuickService, processing: quickProcessing, errors: quickErrors, reset: resetQuickForm } = useForm({
        service_category_id: '',
        name: '',
        description: '',
        price: '',
        duration: '',
        status: 'active',
        required_tools: [],
        incentive_mode: 'same',
        default_incentive_percentage: 0,
        price_adjustments: [],
        mechanic_incentives: [],
    });

    const submitQuickCreate = (e, confirmDuplicate = false) => {
        e?.preventDefault();
        postQuickService(route('services.store'), {
            preserveScroll: true,
            data: { ...quickData, confirm_duplicate: confirmDuplicate },
            onSuccess: () => { toast.success('Layanan berhasil ditambahkan.'); setShowQuickCreate(false); resetQuickForm(); },
            onError: async (errors) => {
                if (errors.duplicate_name && !confirmDuplicate) {
                    const ok = await confirmAction(errors.duplicate_name, { title: 'Nama layanan sudah ada', confirmText: 'Tetap Simpan' });
                    if (ok) submitQuickCreate(null, true);
                    return;
                }
                toast.error(Object.values(errors || {}).flat()[0] || 'Gagal menambahkan layanan. Cek input wajib.');
            },
        });
    };

    const checkbox = (service) => (
        <input
            type="checkbox"
            checked={selectedIds.includes(service.id)}
            onChange={() => toggleSelect(service.id)}
            aria-label={`Pilih layanan ${service.name}`}
            className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500"
        />
    );

    return (
        <>
            <Head title="Daftar Layanan" />

            <PageHeader title="Layanan Bengkel" description="Kelola katalog jasa, harga, durasi, dan status layanan.">
                {canCreate && (
                    <button type="button" onClick={() => setShowQuickCreate(true)} className={outlineClass}>
                        <IconCirclePlus size={18} aria-hidden="true" /> Tambah Cepat
                    </button>
                )}
                {can('service-categories-access') && (
                    <Link href={route('service-categories.index')} className={outlineClass}>Kategori Layanan</Link>
                )}
                {canCreate && (
                    <Button type="link" href={route('services.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Layanan" />
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Total Layanan', value: summary.total ?? services.total ?? 0, subtitle: filters.q || filters.category_id ? 'Sesuai pencarian dan kategori' : 'Semua terdaftar', tone: 'slate' },
                    { title: 'Aktif', value: summary.active ?? 0, subtitle: 'Bisa dipilih kasir', tone: 'success', active: filters.status === 'active', onClick: () => visit({ status: filters.status === 'active' ? 'all' : 'active' }) },
                    { title: 'Nonaktif', value: summary.inactive ?? 0, subtitle: 'Tidak bisa dipilih kasir', tone: 'warning', active: filters.status === 'inactive', onClick: () => visit({ status: filters.status === 'inactive' ? 'all' : 'inactive' }) },
                ]} />
            </div>

            <div className="mb-6 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="w-full sm:w-80">
                    <SearchInput
                        id="service-search"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => visit({ q: search })}
                        placeholder="Cari nama, kode, atau kategori"
                        ariaLabel="Cari layanan"
                    />
                </div>
                <select aria-label="Filter status layanan" value={filters.status || 'all'} onChange={(e) => visit({ status: e.target.value })} className={selectClass}>
                    <option value="all">Semua Status</option>
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                </select>
                <select aria-label="Filter kategori layanan" value={filters.category_id || ''} onChange={(e) => visit({ category_id: e.target.value ? Number(e.target.value) : null })} className={selectClass}>
                    <option value="">Semua Kategori</option>
                    {categories.map((category) => (
                        <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                </select>
                <select aria-label="Urutkan layanan" value={filters.sort || 'name-asc'} onChange={(e) => visit({ sort: e.target.value })} className={selectClass}>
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
                    <PerPageSelect value={filters.per_page || 15} options={[10, 15, 25, 50]} onChange={(value) => visit({ per_page: value })} ariaLabel="Jumlah layanan per halaman" />
                    <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                    <ToolbarOverflow items={[
                        { label: 'Ekspor CSV hasil filter', icon: <IconDownload size={16} aria-hidden="true" />, onClick: () => { window.location.href = exportUrl('csv'); } },
                        { label: 'Ekspor Excel hasil filter', icon: <IconDownload size={16} aria-hidden="true" />, onClick: () => { window.location.href = exportUrl('xls'); } },
                    ]} />
                </div>
            </div>

            {canSelect && selectedIds.length > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900" aria-live="polite">
                    <span className="px-1 text-sm font-medium text-slate-700 dark:text-slate-200">{selectedIds.length} layanan terpilih di halaman ini</span>
                    {canEdit && (
                        <>
                            <button type="button" onClick={() => runBulkStatus('active')} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg bg-success-600 px-3 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-success-700 disabled:cursor-not-allowed disabled:opacity-50">{pendingAction === 'bulk-active' ? 'Memproses...' : 'Set Aktif'}</button>
                            <button type="button" onClick={() => runBulkStatus('inactive')} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">{pendingAction === 'bulk-inactive' ? 'Memproses...' : 'Set Nonaktif'}</button>
                        </>
                    )}
                    {canDelete && (
                        <button type="button" onClick={runBulkDelete} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-danger-700 shadow-xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-slate-800">{pendingAction === 'bulk-delete' ? 'Menghapus...' : 'Hapus Terpilih'}</button>
                    )}
                    <button type="button" onClick={() => setSelectedIds([])} className="inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">Batal Pilih</button>
                </div>
            )}

            {items.length > 0 ? (
                viewMode === 'card' ? (
                    <>
                        {canSelect && (
                            <label className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                                <input type="checkbox" checked={allPageSelected} onChange={toggleSelectPage} className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500" />
                                Pilih semua di halaman ini
                            </label>
                        )}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {items.map((service) => (
                                <div key={service.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-start gap-3">
                                            {canSelect && <span className="pt-1">{checkbox(service)}</span>}
                                            <div className="min-w-0">
                                                <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{service.name}</h3>
                                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{service.category?.name || 'Tanpa Kategori'} · Kode: {service.code}</p>
                                            </div>
                                        </div>
                                        <StatusBadge status={service.status} />
                                    </div>
                                    {service.aliases?.length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{service.aliases.join(', ')}</p>}
                                    {service.description && <p className="mt-3 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{service.description}</p>}
                                    <div className="mt-4 flex items-end justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                                        <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{service.duration} menit</span>
                                        <span className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(service.price)}</span>
                                    </div>
                                    {(canEdit || canDelete) && (
                                        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                            <RowActions actions={serviceActions(service)} label={service.name} />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead>
                                <tr>
                                    {canSelect && (
                                        <Table.Th>
                                            <input type="checkbox" aria-label="Pilih semua layanan di halaman ini" checked={allPageSelected} onChange={toggleSelectPage} className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500" />
                                        </Table.Th>
                                    )}
                                    <Table.Th>No</Table.Th>
                                    <Table.Th>Nama Layanan</Table.Th>
                                    <Table.Th>Kategori</Table.Th>
                                    <Table.Th align="right">Harga</Table.Th>
                                    <Table.Th align="center">Durasi</Table.Th>
                                    <Table.Th align="center">Status</Table.Th>
                                    {(canEdit || canDelete) && <Table.Th align="right">Aksi</Table.Th>}
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {items.map((service, idx) => (
                                    <tr key={service.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        {canSelect && <Table.Td>{checkbox(service)}</Table.Td>}
                                        <Table.Td>{(services.from || 1) + idx}</Table.Td>
                                        <Table.Td>
                                            <div className="font-medium text-slate-900 dark:text-slate-50">{service.name}</div>
                                            {service.aliases?.length > 0 && <div className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{service.aliases.join(', ')}</div>}
                                            {service.description && <div className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{service.description}</div>}
                                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Kode: {service.code}</div>
                                        </Table.Td>
                                        <Table.Td>{service.category?.name || 'Tanpa Kategori'}</Table.Td>
                                        <td className={`${tableNumericCellClass} font-medium text-slate-900 dark:text-slate-50`}>{formatCurrency(service.price)}</td>
                                        <Table.Td align="center"><span className="tabular-nums">{service.duration} menit</span></Table.Td>
                                        <Table.Td align="center"><StatusBadge status={service.status} /></Table.Td>
                                        {(canEdit || canDelete) && (
                                            <Table.Td align="right">
                                                <RowActions actions={serviceActions(service)} label={service.name} />
                                            </Table.Td>
                                        )}
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </div>
                )
            ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                        <IconDatabaseOff size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{hasFilter ? 'Tidak ada layanan yang cocok' : 'Belum ada layanan'}</h3>
                    <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">{hasFilter ? 'Tidak ada layanan untuk filter ini. Reset filter untuk melihat semua layanan.' : 'Tambahkan layanan pertama agar bisa dipilih pada order servis.'}</p>
                    {hasFilter ? (
                        <button type="button" onClick={clearFilters} className={outlineClass}>Reset Filter</button>
                    ) : canCreate ? (
                        <Button type="link" href={route('services.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Layanan Pertama" />
                    ) : null}
                </div>
            )}

            {services.last_page > 1 && <Pagination links={services.links} />}

            {canCreate && (
                <Modal title="Tambah Layanan Cepat" show={showQuickCreate} maxWidth="lg" onClose={() => setShowQuickCreate(false)}>
                    <form onSubmit={submitQuickCreate} className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label htmlFor="quick-category" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Kategori *</label>
                                <select id="quick-category" value={quickData.service_category_id} onChange={(e) => setQuickData('service_category_id', e.target.value)} className={`${selectClass} w-full dark:bg-slate-950`}>
                                    <option value="">Pilih kategori</option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>{category.name}</option>
                                    ))}
                                </select>
                                {quickErrors.service_category_id && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.service_category_id}</p>}
                            </div>
                            <div>
                                <label htmlFor="quick-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nama Layanan *</label>
                                <input id="quick-name" value={quickData.name} onChange={(e) => setQuickData('name', e.target.value)} type="text" placeholder="Contoh: Ganti Oli" className={`${selectClass} w-full`} />
                                {quickErrors.name && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.name}</p>}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="quick-description" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Deskripsi</label>
                            <textarea id="quick-description" value={quickData.description} onChange={(e) => setQuickData('description', e.target.value)} rows={2} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                        </div>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="quick-price" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Harga (Rp) *</label>
                                <input id="quick-price" value={quickData.price} onChange={(e) => setQuickData('price', e.target.value)} type="number" min="0" className={`${selectClass} w-full`} />
                                {quickErrors.price && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.price}</p>}
                            </div>
                            <div>
                                <label htmlFor="quick-duration" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Durasi (menit) *</label>
                                <input id="quick-duration" value={quickData.duration} onChange={(e) => setQuickData('duration', e.target.value)} type="number" min="1" className={`${selectClass} w-full`} />
                                {quickErrors.duration && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.duration}</p>}
                            </div>
                            <div>
                                <label htmlFor="quick-status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Status *</label>
                                <select id="quick-status" value={quickData.status} onChange={(e) => setQuickData('status', e.target.value)} className={`${selectClass} w-full`}>
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                </select>
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                            <button type="button" onClick={() => setShowQuickCreate(false)} className={outlineClass}>Batal</button>
                            <button type="submit" disabled={quickProcessing} className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                {quickProcessing ? 'Menyimpan...' : 'Simpan Layanan'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
