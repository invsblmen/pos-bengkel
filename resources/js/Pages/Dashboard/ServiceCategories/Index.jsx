import React, { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Search from '@/Components/Dashboard/Search';
import Pagination from '@/Components/Dashboard/Pagination';
import {
    IconCirclePlus,
    IconPencilCog,
    IconTrash,
    IconDatabaseOff,
    IconLayoutGrid,
    IconList,
    IconSettings,
    IconAdjustmentsHorizontal,
    IconBolt,
    IconCategory,
    IconSearch,
    IconArrowsSort,
    IconArrowLeft,
    IconTool,
} from '@tabler/icons-react';

const sortOptions = [
    { key: 'latest', label: 'Terbaru' },
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'order-asc', label: 'Urutan Terkecil' },
    { key: 'order-desc', label: 'Urutan Terbesar' },
];

function StatCard({ title, value, icon, tone }) {
    const iconTones = {
        yellow: 'text-warning-700 dark:text-warning-300',
        blue: 'text-primary-700 dark:text-primary-300',
        green: 'text-success-700 dark:text-success-300',
        amber: 'text-warning-700 dark:text-warning-300',
        indigo: 'text-primary-700 dark:text-primary-300',
        primary: 'text-primary-700 dark:text-primary-300',
        success: 'text-success-700 dark:text-success-300',
        warning: 'text-warning-700 dark:text-warning-300',
        slate: 'text-slate-600 dark:text-slate-300',
    };

    return (
        <div className="h-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900 ${iconTones[tone] || iconTones.slate}`}>{icon}</div>
            </div>
        </div>
    );
}

const BROKEN_ICON_PATTERN = /[\u00c2\u00c3\u00e2\u00f0]/u;

function CategoryIcon({ icon }) {
    const usable = typeof icon === 'string' && icon.trim() && !BROKEN_ICON_PATTERN.test(icon);
    return (
        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300" aria-hidden="true">
            {usable ? icon : <IconTool size={20} />}
        </span>
    );
}

function CategoryCard({ category, isHighlighted }) {
    return (
        <div className={`group rounded-xl border overflow-hidden hover:shadow-sm  transition-colors duration-200 ${isHighlighted ? 'bg-warning-50 dark:bg-warning-900/20 border-warning-300 dark:border-warning-700' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`}>
            <div className="flex items-center border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <CategoryIcon icon={category.icon} />
            </div>
            <div className="p-4">
                <h2 className="mb-1 line-clamp-2 text-base font-semibold text-slate-900 dark:text-slate-50">{category.name}</h2>
                {category.description && <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mb-3">{category.description}</p>}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 mb-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Urutan</span>
                    <span className="px-2.5 py-1 text-xs font-semibold bg-slate-100 border border-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-md dark:border-slate-700">
                        {category.sort_order || 0}
                    </span>
                </div>
                <div className="flex gap-2">
                    <Link href={route('service-categories.edit', category.id)} className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconPencilCog size={16} /> <span>Edit</span>
                    </Link>
                    <Button type="delete" icon={<IconTrash size={16} />} className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-danger-200 bg-danger-50 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('service-categories.destroy', category.id)} label="Hapus" />
                </div>
            </div>
        </div>
    );
}

function Index({ categories }) {
    const [viewMode, setViewMode] = useState('grid');
    const [liveServiceCategories, setLiveServiceCategories] = useState(categories?.data || []);
    const [quickSearch, setQuickSearch] = useState('');
    const [sortBy, setSortBy] = useState('latest');

    const summary = useMemo(() => {
        const total = liveServiceCategories.length;
        const withDescription = liveServiceCategories.filter((item) => item.description && item.description.trim().length > 0).length;
        const highestSort = total ? Math.max(...liveServiceCategories.map((item) => Number(item.sort_order) || 0)) : 0;
        return { total, withDescription, highestSort };
    }, [liveServiceCategories]);

    const filteredCategories = useMemo(() => {
        const normalizedSearch = quickSearch.trim().toLowerCase();
        let collection = [...liveServiceCategories];

        if (normalizedSearch) {
            collection = collection.filter((item) => {
                const haystack = [item.name, item.description, item.icon]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                return haystack.includes(normalizedSearch);
            });
        }

        collection.sort((a, b) => {
            if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
            if (sortBy === 'name-desc') return (b.name || '').localeCompare(a.name || '');
            if (sortBy === 'order-asc') return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
            if (sortBy === 'order-desc') return (Number(b.sort_order) || 0) - (Number(a.sort_order) || 0);
            return (new Date(b.updated_at || b.created_at || 0)).getTime() - (new Date(a.updated_at || a.created_at || 0)).getTime();
        });

        return collection;
    }, [liveServiceCategories, quickSearch, sortBy]);

    const clearFilters = () => {
        setQuickSearch('');
        setSortBy('latest');
    };

    const hasFilter = quickSearch || sortBy !== 'latest';

    return (
        <>
            <Head title="Kategori Layanan" />

            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kategori Layanan</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Kelompokkan jasa bengkel agar pilihan layanan pada order tetap rapi dan konsisten.</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href={route('services.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={18} />
                            Kembali ke Layanan
                        </Link>
                        <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <button
                                type="button"
                                onClick={() => setViewMode('grid')}
                                aria-label="Tampilan kartu"
                                aria-pressed={viewMode === 'grid'}
                                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}
                                title="Tampilan kartu"
                            >
                                <IconLayoutGrid size={18} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('list')}
                                aria-label="Tampilan daftar"
                                aria-pressed={viewMode === 'list'}
                                className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'list' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}
                                title="Tampilan daftar"
                            >
                                <IconList size={18} />
                            </button>
                        </div>
                        <Search route={route('service-categories.index')} />
                        <Button type="link" href={route('service-categories.create')} icon={<IconCirclePlus size={18} />} label="Tambah Kategori" />
                    </div>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <StatCard title="Total Kategori" value={summary.total} icon={<IconCategory size={20} />} tone="primary" />
                <StatCard title="Punya Deskripsi" value={summary.withDescription} icon={<IconBolt size={20} />} tone="success" />
                <StatCard title="Urutan Tertinggi" value={summary.highestSort} icon={<IconSettings size={20} />} tone="warning" />
            </div>

            <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                        <IconAdjustmentsHorizontal size={18} />
                        <h2 className="text-sm font-semibold">Filter dan Urutan</h2>
                    </div>
                    <div className="relative w-full xl:w-80">
                        <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            value={quickSearch}
                            onChange={(e) => setQuickSearch(e.target.value)}
                            type="text"
                            aria-label="Cari kategori"
                            placeholder="Cari nama atau deskripsi kategori"
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="relative">
                        <IconArrowsSort size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <select
                            aria-label="Urutkan kategori"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            {sortOptions.map((option) => (
                                <option key={option.key} value={option.key}>{option.label}</option>
                            ))}
                        </select>
                    </div>
                    <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Reset Filter
                    </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 font-medium tabular-nums text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        <IconBolt size={14} />
                        Menampilkan {filteredCategories.length} dari {liveServiceCategories.length} kategori
                    </span>
                    {hasFilter && <span className="font-medium text-primary-700 dark:text-primary-300">Filter aktif</span>}
                </div>
            </div>

            {filteredCategories.length > 0 ? (
                <>
                    {viewMode === 'grid' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {filteredCategories.map((category) => (
                                <CategoryCard key={category.id} category={category} isHighlighted={false} />
                            ))}
                        </div>
                    ) : (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">No</th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Ikon</th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Nama Kategori</th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Deskripsi</th>
                                            <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Urutan</th>
                                            <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {filteredCategories.map((category, idx) => (
                                            <tr key={category.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="px-4 py-4 text-sm tabular-nums text-slate-500 dark:text-slate-400">{idx + 1}</td>
                                                <td className="px-4 py-4 whitespace-nowrap">
                                                    <CategoryIcon icon={category.icon} />
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{category.name}</div>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="text-sm text-slate-600 dark:text-slate-400 line-clamp-1">{category.description || '-'}</div>
                                                </td>
                                                <td className="px-4 py-4 text-right">
                                                    <span className="inline-flex items-center rounded-md px-2.5 py-1 tabular-nums text-xs font-semibold bg-slate-100 border border-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 dark:border-slate-700">
                                                        {category.sort_order || 0}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Link href={route('service-categories.edit', category.id)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                            <IconPencilCog size={14} className="mr-1" /> Edit
                                                        </Link>
                                                        <Button type="delete" icon={<IconTrash size={14} />} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-1.5 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('service-categories.destroy', category.id)} label="Hapus" />
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        <IconDatabaseOff size={24} strokeWidth={1.5} />
                    </div>
                    <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-slate-50">{liveServiceCategories.length === 0 ? 'Belum ada kategori layanan' : 'Tidak ada kategori yang cocok'}</h2>
                    <p className="mb-4 max-w-md text-sm text-slate-500 dark:text-slate-400">{liveServiceCategories.length === 0 ? 'Buat kategori pertama agar jasa bengkel mudah dikelompokkan.' : 'Ubah kata pencarian atau reset filter untuk melihat kategori lain.'}</p>
                    {liveServiceCategories.length === 0 ? (
                        <Button type="link" href={route('service-categories.create')} icon={<IconCirclePlus size={18} />} label="Tambah Kategori Pertama" />
                    ) : (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Reset Filter
                        </button>
                    )}
                </div>
            )}

            {categories.last_page > 1 && <Pagination links={categories.links} />}
        </>
    );
}
export default Index;


