import React, { useEffect, useState } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import toast from 'react-hot-toast';
import Pagination from '@/Components/Dashboard/Pagination';
import {
    IconDatabaseOff,
    IconFilter,
    IconSearch,
    IconX,
    IconCirclePlus,
    IconChevronDown,
    IconTruck,
    IconPhone,
    IconMail,
    IconMapPin,
    IconEdit,
    IconTrash
} from '@tabler/icons-react';
import { confirmAction } from '@/Utils/confirm';


// Filters
const defaultFilters = { q: '' };

export default function Index({ suppliers, filters }) {
    // filter state
    const [filterData, setFilterData] = useState({
        ...defaultFilters,
        ...(typeof filters !== 'undefined' ? filters : {}),
    });
    const [showFilters, setShowFilters] = useState(false);
    const [liveItems, setLiveItems] = useState(suppliers?.data || []);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });
    useEffect(() => {
        setFilterData({
            ...defaultFilters,
            ...(typeof filters !== 'undefined' ? filters : {}),
        });
    }, [filters]);

    const handleChange = (field, value) => {
        setFilterData((prev) => ({ ...prev, [field]: value }));
    };

    const applyFilters = (event) => {
        event.preventDefault();
        router.get(route('suppliers.index'), filterData, { preserveScroll: true, preserveState: true });
        setShowFilters(false);
    };

    const resetFilters = () => {
        setFilterData(defaultFilters);
        router.get(route('suppliers.index'), defaultFilters, { preserveScroll: true, preserveState: true, replace: true });
    };

    const remove = async (id) => {
        const key = `${id}:delete`;
        if (pendingActions.has(key)) return;
        if (!(await confirmAction('Hapus supplier ini?', { danger: true, confirmText: 'Ya, Hapus' }))) return;

        addPending(key);
        router.delete(route('suppliers.destroy', id), {
            onSuccess: () => {
                toast.success('Supplier dihapus');
            },
            onError: () => {
                toast.error('Gagal menghapus supplier');
            },
            onFinish: () => clearPending(key),
        });
    };

    const activeFiltersCount = Object.values(filterData).filter(v => v !== '').length;

    return (
        <>
            <Head title="Supplier" />

            {/* Header */}
            <div className="mb-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="flex items-center gap-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                            <IconTruck size={24} />
                        </div>
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Daftar Supplier</h1>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{liveItems.length} supplier terdaftar pada halaman ini.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setShowFilters(!showFilters)}
                            aria-expanded={showFilters}
                            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                                showFilters || activeFiltersCount > 0
                                    ? 'border border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
                                    : 'border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            <IconFilter size={18} />
                            <span>Filter</span>
                            {activeFiltersCount > 0 && (
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 dark:bg-slate-50 text-xs font-bold text-white dark:text-slate-900">
                                    {activeFiltersCount}
                                </span>
                            )}
                            <IconChevronDown
                                size={16}
                                className={`transition-transform ${showFilters ? 'rotate-180' : ''}`}
                            />
                        </button>
                        <Link
                            href={route('suppliers.create')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={18} />
                            Tambah Supplier
                        </Link>
                    </div>
                </div>
            </div>

            {/* Filters Panel */}
            {showFilters && (
                <div className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconFilter size={20} />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Filter Pencarian</h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Cari supplier berdasarkan kriteria</p>
                            </div>
                        </div>
                    </div>
                    <div className="p-6">
                        <form onSubmit={applyFilters}>
                            <div className="grid gap-4 md:grid-cols-3">
                                <div className="md:col-span-2">
                                    <label htmlFor="supplier-search" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Pencarian
                                    </label>
                                    <input
                                        id="supplier-search"
                                        type="text"
                                        placeholder="Cari nama, telepon, email, atau nama kontak..."
                                        value={filterData.q}
                                        onChange={(e) => handleChange('q', e.target.value)}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>
                                <div className="flex items-end gap-2">
                                    <button
                                        type="submit"
                                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-6 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconSearch size={18} />
                                        Cari
                                    </button>
                                    {activeFiltersCount > 0 && (
                                        <button aria-label="Reset filter" title="Reset filter"
                                            type="button"
                                            onClick={resetFilters}
                                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            <IconX size={18} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Supplier List */}
            {suppliers.data && suppliers.data.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                                    <th scope="col" className="px-6 py-4 text-left font-semibold">
                                        No
                                    </th>
                                    <th scope="col" className="px-6 py-4 text-left font-semibold">
                                        Supplier
                                    </th>
                                    <th scope="col" className="px-6 py-4 text-left font-semibold">
                                        Kontak
                                    </th>
                                    <th scope="col" className="px-6 py-4 text-left font-semibold">
                                        Alamat
                                    </th>
                                    <th scope="col" className="px-6 py-4 text-right font-semibold">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {liveItems.map((s, idx) => (
                                    <tr
                                        key={s.id}
                                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                    >
                                        <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                                            {idx + 1 + ((suppliers.current_page || 1) - 1) * (suppliers.per_page || liveItems.length)}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                                    <IconTruck size={20} />
                                                </div>
                                                <div>
                                                    <div className="font-semibold text-slate-900 dark:text-slate-50">
                                                        {s.name}
                                                    </div>
                                                    {s.contact_person && (
                                                        <div className="text-xs text-slate-500 dark:text-slate-400">
                                                            PIC: {s.contact_person}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="space-y-1">
                                                {s.phone && (
                                                    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                                                        <IconPhone size={14} className="text-slate-500 dark:text-slate-400" />
                                                        {s.phone}
                                                    </div>
                                                )}
                                                {s.email && (
                                                    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                                                        <IconMail size={14} className="text-slate-500 dark:text-slate-400" />
                                                        {s.email}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            {s.address ? (
                                                <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                                                    <IconMapPin size={14} className="mt-0.5 flex-shrink-0 text-slate-500 dark:text-slate-400" />
                                                    <span className="line-clamp-2">{s.address}</span>
                                                </div>
                                            ) : (
                                                <span className="text-sm text-slate-500 dark:text-slate-400">-</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <Link
                                                    href={route('suppliers.edit', s.id)}
                                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    <IconEdit size={16} />
                                                    Edit
                                                </Link>
                                                <button
                                                    onClick={() => remove(s.id)}
                                                    disabled={pendingActions.has(`${s.id}:delete`)}
                                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-danger-200 bg-white px-3 py-2 text-sm font-medium text-danger-700 shadow-sm transition hover:bg-danger-50 dark:border-danger-900/50 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/30 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    <IconTrash size={16} />
                                                    {pendingActions.has(`${s.id}:delete`) ? 'Menghapus...' : 'Hapus'}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                        <IconDatabaseOff size={24} strokeWidth={1.5} />
                    </div>
                    <h3 className="mb-1 text-lg font-semibold text-slate-800 dark:text-slate-200">
                        {activeFiltersCount > 0 ? 'Tidak ada supplier untuk pencarian ini' : 'Belum ada supplier'}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {activeFiltersCount > 0 ? 'Coba ubah kata kunci atau reset filter.' : 'Supplier akan muncul di sini setelah dibuat.'}
                    </p>
                    {activeFiltersCount > 0 ? (
                        <button type="button" onClick={resetFilters} className="mt-4 inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Reset Filter</button>
                    ) : (
                        <Link href={route('suppliers.create')} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"><IconCirclePlus size={18} /> Tambah Supplier</Link>
                    )}
                </div>
            )}

            {suppliers.last_page !== 1 && <Pagination links={suppliers.links} />}
        </>
    );
}
