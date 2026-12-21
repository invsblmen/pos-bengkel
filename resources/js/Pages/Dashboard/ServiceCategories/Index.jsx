import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Pagination from '@/Components/Dashboard/Pagination';
import Table, { tableNumericCellClass } from '@/Components/Dashboard/Table';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import { PerPageSelect, SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { RowActions, ViewToggle, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import Swal from 'sweetalert2';
import { IconCirclePlus, IconDatabaseOff, IconTool, IconX } from '@tabler/icons-react';
import { confirmAction } from '@/Utils/confirm';

const sortOptions = [
    { key: 'order-asc', label: 'Urutan Terkecil' },
    { key: 'order-desc', label: 'Urutan Terbesar' },
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'latest', label: 'Terbaru' },
];

const selectClass = 'h-11 rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-700 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300';
const outlineClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

const BROKEN_ICON_PATTERN = /[\u00c2\u00c3\u00e2\u00f0]/u;

function CategoryIcon({ icon }) {
    const usable = typeof icon === 'string' && icon.trim() && !BROKEN_ICON_PATTERN.test(icon);
    return (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300" aria-hidden="true">
            {usable ? icon : <IconTool size={20} />}
        </span>
    );
}

export default function Index({ categories, summary = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canCreate = can('service-categories-create');
    const canEdit = can('service-categories-edit');
    const canDelete = can('service-categories-delete');

    const [viewMode, setViewMode] = useStoredView('pos-bengkel:service-categories-view');
    const [search, setSearch] = useState(filters.q || '');
    const items = categories?.data || [];
    const hasFilter = Boolean(filters.q);

    const visit = (next) => {
        const params = { ...filters, ...next };
        router.get(route('service-categories.index'), {
            q: params.q || undefined,
            sort: params.sort !== 'order-asc' ? params.sort : undefined,
            per_page: params.per_page,
        }, { preserveScroll: true, preserveState: true, replace: true });
    };

    useDebouncedSearch(search, filters.q || '', (value) => visit({ q: value }));

    const clearFilters = () => {
        setSearch('');
        visit({ q: '' });
    };

    const deleteCategory = async (category) => {
        if (!(await confirmAction(`Hapus kategori ${category.name}? Kategori yang masih berisi jasa atau subkategori tidak bisa dihapus.`, { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true }))) return;
        router.delete(route('service-categories.destroy', category.id), {
            preserveScroll: true,
            onSuccess: (page) => Swal.fire({ title: 'Berhasil!', text: page.props?.flash?.success || 'Kategori berhasil dihapus.', icon: 'success', showConfirmButton: false, timer: 1500 }),
            onError: (errors) => Swal.fire({ title: 'Tidak Bisa Dihapus', text: Object.values(errors || {}).flat()[0] || 'Gagal menghapus kategori.', icon: 'error' }),
        });
    };

    const categoryActions = (category) => [
        canEdit && { label: 'Edit', href: route('service-categories.edit', category.id) },
        canDelete && { label: 'Hapus', danger: true, onClick: () => deleteCategory(category) },
    ];

    return (
        <>
            <Head title="Kategori Layanan" />

            <PageHeader title="Kategori Layanan" description="Kelompokkan jasa bengkel agar pilihan layanan pada order tetap rapi dan konsisten.">
                {can('services-access') && (
                    <Link href={route('services.index')} className={outlineClass}>Kembali ke Layanan</Link>
                )}
                {canCreate && (
                    <Button type="link" href={route('service-categories.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Kategori" />
                )}
            </PageHeader>

            <div className="mt-6">
                <StatStrip items={[
                    { title: 'Total Kategori', value: summary.total ?? categories.total ?? 0, subtitle: hasFilter ? 'Sesuai pencarian' : 'Semua terdaftar', tone: 'slate' },
                    { title: 'Punya Jasa', value: summary.with_services ?? 0, subtitle: 'Berisi minimal satu jasa', tone: 'success' },
                    { title: 'Tanpa Jasa', value: summary.empty ?? 0, subtitle: 'Belum dipakai jasa', tone: 'warning' },
                ]} />
            </div>

            <div className="mb-6 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="w-full sm:w-80">
                    <SearchInput
                        id="service-category-search"
                        value={search}
                        onChange={setSearch}
                        onEnter={() => visit({ q: search })}
                        placeholder="Cari nama atau deskripsi kategori"
                        ariaLabel="Cari kategori layanan"
                    />
                </div>
                <select aria-label="Urutkan kategori" value={filters.sort || 'order-asc'} onChange={(e) => visit({ sort: e.target.value })} className={selectClass}>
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
                    <PerPageSelect value={filters.per_page || 15} options={[10, 15, 25, 50]} onChange={(value) => visit({ per_page: value })} ariaLabel="Jumlah kategori per halaman" />
                    <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                </div>
            </div>

            {items.length > 0 ? (
                viewMode === 'card' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {items.map((category) => (
                            <div key={category.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                <div className="flex items-start gap-3">
                                    <CategoryIcon icon={category.icon} />
                                    <div className="min-w-0">
                                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">{category.name}</h3>
                                        {category.parent && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">Induk: {category.parent.name}</p>}
                                    </div>
                                </div>
                                {category.description && <p className="mt-3 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{category.description}</p>}
                                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
                                    <span className="tabular-nums text-slate-600 dark:text-slate-300">{category.services_count} jasa</span>
                                    <span className="tabular-nums text-slate-500 dark:text-slate-400">Urutan {category.sort_order || 0}</span>
                                </div>
                                {(canEdit || canDelete) && (
                                    <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                        <RowActions actions={categoryActions(category)} label={category.name} />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <Table>
                            <Table.Thead>
                                <tr>
                                    <Table.Th>No</Table.Th>
                                    <Table.Th>Nama Kategori</Table.Th>
                                    <Table.Th>Deskripsi</Table.Th>
                                    <Table.Th align="right">Jumlah Jasa</Table.Th>
                                    <Table.Th align="right">Urutan</Table.Th>
                                    {(canEdit || canDelete) && <Table.Th align="right">Aksi</Table.Th>}
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {items.map((category, idx) => (
                                    <tr key={category.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <Table.Td>{(categories.from || 1) + idx}</Table.Td>
                                        <Table.Td>
                                            <div className="flex items-center gap-3">
                                                <CategoryIcon icon={category.icon} />
                                                <div className="min-w-0">
                                                    <div className="font-medium text-slate-900 dark:text-slate-50">{category.name}</div>
                                                    {category.parent && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Induk: {category.parent.name}</div>}
                                                </div>
                                            </div>
                                        </Table.Td>
                                        <Table.Td><span className="line-clamp-1">{category.description || '-'}</span></Table.Td>
                                        <td className={tableNumericCellClass}>{category.services_count}</td>
                                        <td className={tableNumericCellClass}>{category.sort_order || 0}</td>
                                        {(canEdit || canDelete) && (
                                            <Table.Td align="right">
                                                <RowActions actions={categoryActions(category)} label={category.name} />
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
                    <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{hasFilter ? 'Tidak ada kategori yang cocok' : 'Belum ada kategori layanan'}</h3>
                    <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">{hasFilter ? 'Ubah kata pencarian atau reset filter untuk melihat kategori lain.' : 'Buat kategori pertama agar jasa bengkel mudah dikelompokkan.'}</p>
                    {hasFilter ? (
                        <button type="button" onClick={clearFilters} className={outlineClass}>Reset Filter</button>
                    ) : canCreate ? (
                        <Button type="link" href={route('service-categories.create')} icon={<IconCirclePlus size={18} />} pressFeedback label="Tambah Kategori Pertama" />
                    ) : null}
                </div>
            )}

            {categories.last_page > 1 && <Pagination links={categories.links} />}
        </>
    );
}
