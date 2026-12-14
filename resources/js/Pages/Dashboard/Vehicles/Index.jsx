import React, { useState, useEffect, useRef } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import Button from '@/Components/Dashboard/Button';
import { toDisplayDate } from '@/Utils/datetime';
import {
    IconPlus, IconEdit, IconTrash, IconCar, IconCalendar,
    IconFilter, IconX, IconArrowUp, IconArrowDown, IconArrowsSort,
    IconLayoutGrid, IconList, IconSearch, IconUsers,
    IconShieldCheck, IconAlertTriangle, IconDownload, IconPrinter, IconEye,
} from '@tabler/icons-react';

function StatCard({ title, value, subtitle, icon, tone }) {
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
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900 ${iconTones[tone] || iconTones.slate}`}>{icon}</div>
            </div>
        </div>
    );
}

function EmptyState({ hasFilters, onReset }) {
    return (
        <div className="py-16 text-center">
            <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                <IconCar size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{hasFilters ? 'Tidak ada kendaraan yang cocok' : 'Belum ada kendaraan'}</h3>
            <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
                {hasFilters
                    ? 'Tidak ada kendaraan yang sesuai dengan filter yang diterapkan.'
                    : 'Daftarkan kendaraan pertama untuk mencatat riwayat servisnya.'}
            </p>
            {hasFilters ? (
                <button
                    onClick={onReset}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconX size={18} /> Reset Filter
                </button>
            ) : (
                <Link
                    href={route('vehicles.create')}
                    className="inline-flex min-h-10 items-center gap-2 px-5 py-2.5 text-sm bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-medium rounded-lg transition-colors shadow-sm"
                >
                    <IconPlus size={18} /> Tambah Kendaraan
                </Link>
            )}
        </div>
    );
}

const formatDate = (d) => (d ? toDisplayDate(d) : '-');

export default function Index({ vehicles, filters, stats }) {
    const [search, setSearch]           = useState(filters?.search || '');
    const [showFilters, setShowFilters] = useState(false);
    const [viewMode, setViewMode]       = useState('grid');
    const [liveItems, setLiveItems]     = useState(vehicles?.data || []);
    const [activeFilters, setActiveFilters] = useState({
        brand:          filters?.brand || '',
        year:           filters?.year || '',
        transmission:   filters?.transmission || '',
        service_status: filters?.service_status || '',
    });

    useEffect(() => { setLiveItems(vehicles?.data || []); }, [vehicles?.data]);

    const handleSort = (col) => {
        const dir = filters?.sort_by === col && filters?.sort_direction === 'asc' ? 'desc' : 'asc';
        router.get(route('vehicles.index'), { ...filters, sort_by: col, sort_direction: dir }, { preserveState: true, preserveScroll: true });
    };

    const getSortIcon = (col) => {
        if (filters?.sort_by !== col) return <IconArrowsSort size={14} className="opacity-50" />;
        return filters?.sort_direction === 'asc'
            ? <IconArrowUp size={14} className="text-primary-600 dark:text-primary-400" />
            : <IconArrowDown size={14} className="text-primary-600 dark:text-primary-400" />;
    };

    const handleFilter = (e) => {
        e?.preventDefault();
        router.get(route('vehicles.index'), {
            search:         search || undefined,
            brand:          activeFilters.brand || undefined,
            year:           activeFilters.year || undefined,
            transmission:   activeFilters.transmission || undefined,
            service_status: activeFilters.service_status || undefined,
            per_page:       filters?.per_page || 8,
        }, { preserveState: true, preserveScroll: true });
    };

    const handleReset = () => {
        setSearch('');
        setActiveFilters({ brand: '', year: '', transmission: '', service_status: '' });
        router.get(route('vehicles.index'));
    };

    const activeFiltersCount = [search, activeFilters.brand, activeFilters.year, activeFilters.transmission, activeFilters.service_status].filter(Boolean).length;

    const handleExportCSV = () => {
        const headers = ['No. Plat', 'Merek', 'Model', 'Tahun', 'Warna', 'Pemilik', 'Transmisi', 'Mesin', 'KM'];
        const rows = vehicles.data.map(v => [
            v.plate_number, v.brand, v.model, v.year || '', v.color || '',
            v.customer?.name || '', v.transmission_type || '', v.engine_type || '', v.km || '',
        ].join(','));
        const csv  = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url  = window.URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url; a.download = `kendaraan-${new Date().toISOString().split('T')[0]}.csv`; a.click();
        window.URL.revokeObjectURL(url);
    };

    /*  VehicleCard (grid tile)  */
    const VehicleCard = ({ vehicle }) => {
        return (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
            <div className="border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-2">
                    <div className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{vehicle.plate_number}</div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{vehicle.brand}</span>
                        <span className="text-sm text-slate-600 dark:text-slate-300">{vehicle.model}</span>
                        {vehicle.vehicle_type && (
                            <span className="inline-block rounded-md border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300">{vehicle.vehicle_type.label}</span>
                        )}
                    </div>
                    {vehicle.transmission_type && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium capitalize text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{vehicle.transmission_type}</span>
                            {vehicle.year && <span className="text-xs text-slate-500 dark:text-slate-400">Tahun {vehicle.year}</span>}
                        </div>
                    )}
                </div>
            </div>
            {/* Body */}
            <div className="p-4 space-y-3">
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-500 dark:text-slate-400">Mesin</span>
                        <div className="flex items-center gap-1">
                            {vehicle.engine_type && <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{vehicle.engine_type}</span>}
                            {vehicle.cylinder_volume && <span className="font-medium text-slate-900 dark:text-slate-50">{vehicle.cylinder_volume} cc</span>}
                        </div>
                    </div>
                    {vehicle.km && (
                        <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="text-slate-500 dark:text-slate-400">Odometer</span>
                            <span className="font-medium text-slate-900 dark:text-slate-100">{vehicle.km.toLocaleString('id-ID')} km</span>
                        </div>
                    )}
                    {vehicle.customer && (
                        <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="text-slate-500 dark:text-slate-400">Pemilik</span>
                            <span className="line-clamp-1 font-medium text-slate-900 dark:text-slate-50">{vehicle.customer.name}</span>
                        </div>
                    )}
                </div>
                {vehicle.last_service_date && (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900">
                        <IconCalendar size={16} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-50">Servis terakhir: {formatDate(vehicle.last_service_date)}</p>
                            {vehicle.next_service_date && <p className="text-xs text-slate-500 dark:text-slate-400">Berikutnya: {formatDate(vehicle.next_service_date)}</p>}
                        </div>
                    </div>
                )}
                <div className="flex gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <Link href={route('vehicles.show', vehicle.id)} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Detail</Link>
                    <Link href={route('vehicles.edit', vehicle.id)} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Edit</Link>
                    <Button type="delete" label="Hapus" icon={null} url={route('vehicles.destroy', vehicle.id)} confirmText={`Hapus kendaraan ${vehicle.plate_number}? Kendaraan yang masih punya order, appointment, atau garansi tidak bisa dihapus.`} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" />
                </div>
            </div>
        </div>
        );
    };

    return (
        <>
            <Head title="Kendaraan" />
            <div className="space-y-6">

                {/*  Hero Banner  */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div>
                            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kendaraan</h1>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Kelola data kendaraan, riwayat servis, dan jadwal perawatan.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {/* View mode toggle */}
                            <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
                                <button type="button" onClick={() => setViewMode('grid')} aria-label="Tampilan kartu" title="Tampilan kartu" aria-pressed={viewMode === 'grid'} className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><IconLayoutGrid size={18} /></button>
                                <button type="button" onClick={() => setViewMode('list')} aria-label="Tampilan daftar" title="Tampilan daftar" aria-pressed={viewMode === 'list'} className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'list' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><IconList size={18} /></button>
                            </div>
                            <Link href={route('vehicles.create')} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                <IconPlus size={18} /> Tambah Kendaraan
                            </Link>
                        </div>
                    </div>

                    {/* Stat cards */}
                    <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard title="Total Kendaraan" value={stats?.total          ?? vehicles?.total ?? 0} subtitle="Semua terdaftar"   icon={<IconCar size={20} />}           tone="blue"   />
                        <StatCard title="Pernah Servis"  value={stats?.serviced        ?? 0}                   subtitle="Ada riwayat"       icon={<IconShieldCheck size={20} />}   tone="green"  />
                        <StatCard title="Belum Servis"   value={stats?.never_serviced  ?? 0}                   subtitle="Perlu perhatian"   icon={<IconAlertTriangle size={20} />} tone="amber"  />
                        <StatCard title="Bulan Ini"       value={stats?.this_month      ?? 0}                   subtitle="Servis bulan ini" icon={<IconCalendar size={20} />}      tone="indigo" />
                    </div>
                </div>

                {/*  Filter Bar  */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col lg:flex-row gap-3">
                        {/* Search */}
                        <div className="flex-1 relative">
                            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text" value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleFilter()}
                                placeholder="Cari nomor plat, merek, model, atau pemilik"
                                aria-label="Cari kendaraan"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            {/* Per page */}
                            <select
                                value={filters?.per_page || 8}
                                onChange={(e) => router.get(route('vehicles.index'), { ...filters, per_page: parseInt(e.target.value) }, { preserveState: true, preserveScroll: true })}
                                aria-label="Jumlah kendaraan per halaman"
                                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="8">8 per halaman</option>
                                <option value="12">12 per halaman</option>
                                <option value="16">16 per halaman</option>
                                <option value="24">24 per halaman</option>
                            </select>
                            {/* Export */}
                            <button type="button" onClick={handleExportCSV} title="Ekspor CSV" aria-label="Ekspor data kendaraan ke CSV" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconDownload size={18} /></button>
                            {/* Print */}
                            <button type="button" onClick={() => window.print()} title="Cetak" aria-label="Cetak daftar kendaraan" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconPrinter size={18} /></button>
                            {/* Filter toggle */}
                            <button
                                type="button" onClick={() => setShowFilters(prev => !prev)}
                                className={`relative inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${showFilters || activeFiltersCount > 0 ? 'bg-primary-50 border-primary-300 text-primary-700 dark:bg-primary-900/30 dark:border-primary-700 dark:text-primary-300' : 'bg-white border-slate-300 text-slate-700 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-300'}`}
                            >
                                <IconFilter size={16} /> Filter
                                {activeFiltersCount > 0 && (
                                    <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-semibold tabular-nums text-white dark:bg-slate-50 dark:text-slate-900">{activeFiltersCount}</span>
                                )}
                            </button>
                            <button type="button" onClick={handleFilter} className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">Terapkan</button>
                        </div>
                    </div>

                    {/* Advanced filter panel */}
                    {showFilters && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                            {/* Merek */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Merek</label>
                                <select value={activeFilters.brand} onChange={(e) => setActiveFilters(p => ({ ...p, brand: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Merek</option>
                                    {['Honda','Yamaha','Suzuki','Kawasaki','TVS','Viar'].map(b => <option key={b} value={b}>{b}</option>)}
                                </select>
                            </div>
                            {/* Tahun */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tahun</label>
                                <select value={activeFilters.year} onChange={(e) => setActiveFilters(p => ({ ...p, year: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Tahun</option>
                                    {Array.from({ length: 15 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
                                </select>
                            </div>
                            {/* Transmisi */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Transmisi</label>
                                <select value={activeFilters.transmission} onChange={(e) => setActiveFilters(p => ({ ...p, transmission: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Transmisi</option>
                                    <option value="manual">Manual</option>
                                    <option value="automatic">Otomatis</option>
                                    <option value="semi-automatic">Semi-otomatis</option>
                                </select>
                            </div>
                            {/* Status Service */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Status Servis</label>
                                <select value={activeFilters.service_status} onChange={(e) => setActiveFilters(p => ({ ...p, service_status: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Status</option>
                                    <option value="serviced">Pernah Servis</option>
                                    <option value="never">Belum Pernah</option>
                                </select>
                            </div>
                            <div className="md:col-span-4 flex justify-end gap-2 mt-1">
                                <button type="button" onClick={handleReset} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconX size={16} /> Reset</button>
                                <button type="button" onClick={handleFilter} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"><IconFilter size={16} /> Terapkan</button>
                            </div>
                        </div>
                    )}
                </div>

                {/*  Data Container  */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    {liveItems && liveItems.length > 0 ? (
                        <>
                            {/* Grid view */}
                            {viewMode === 'grid' && (
                                <div className="p-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                    {liveItems.map(v => <VehicleCard key={v.id} vehicle={v} />)}
                                </div>
                            )}

                            {/* List (table) view */}
                            {viewMode === 'list' && (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                        <thead className="bg-slate-50 dark:bg-slate-800/70">
                                            <tr>
                                                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('plate_number')} className="flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-slate-50">No. Plat {getSortIcon('plate_number')}</button></th>
                                                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('brand')} className="flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-slate-50">Kendaraan {getSortIcon('brand')}</button></th>
                                                <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Pemilik</th>
                                                <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('year')} className="flex items-center justify-center gap-1.5 w-full transition-colors hover:text-slate-900 dark:hover:text-slate-50">Spesifikasi {getSortIcon('year')}</button></th>
                                                <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Servis Terakhir</th>
                                                <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {liveItems.map(v => (
                                                <tr key={v.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                                                <IconCar size={18} aria-hidden="true" />
                                                            </div>
                                                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">{v.plate_number}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{v.brand} {v.model}</div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400">{v.year && `Tahun ${v.year}`}{v.color && `  ${v.color}`}</div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{v.customer?.name || '-'}</div>
                                                        {v.customer?.phone && <div className="text-xs text-slate-500 dark:text-slate-400">{v.customer.phone}</div>}
                                                    </td>
                                                    <td className="px-4 py-3 text-center text-xs text-slate-600 dark:text-slate-400">
                                                        {v.engine_type && <div>{v.engine_type}</div>}
                                                        {v.cylinder_volume && <div>{v.cylinder_volume} cc</div>}
                                                        {v.transmission_type && <div className="capitalize">{v.transmission_type}</div>}
                                                        {v.km && <div className="font-medium mt-0.5">{v.km.toLocaleString('id-ID')} km</div>}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        {v.last_service_date ? (
                                                            <div className="flex flex-col items-center gap-0.5">
                                                                <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400"><IconCalendar size={13} />{formatDate(v.last_service_date)}</div>
                                                                {v.next_service_date && <div className="text-xs text-slate-500 dark:text-slate-400">Berikutnya: {formatDate(v.next_service_date)}</div>}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-slate-500 dark:text-slate-400">Belum pernah</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Link href={route('vehicles.show', v.id)} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 dark:bg-slate-900 text-slate-700 dark:text-slate-200 px-2.5 min-h-10 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 dark:border-slate-700 shadow-sm"><IconEye size={14} /> Detail</Link>
                                                            <Link href={route('vehicles.edit', v.id)} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 dark:bg-slate-900 text-slate-700 dark:text-slate-200 px-2.5 min-h-10 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 dark:border-slate-700 shadow-sm"><IconEdit size={14} /> Edit</Link>
                                                            <Button type="delete" icon={<IconTrash size={14} />} label="Hapus" url={route('vehicles.destroy', v.id)} confirmText={`Hapus kendaraan ${v.plate_number}? Kendaraan yang masih punya order, appointment, atau garansi tidak bisa dihapus.`} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-danger-200 bg-danger-50 px-2.5 py-1.5 text-xs font-semibold text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" />
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* Pagination */}
                            <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-3 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-4">
                                <p className="text-sm text-slate-600 dark:text-slate-400">
                                    Menampilkan <span className="font-semibold tabular-nums">{vehicles.from}</span> sampai <span className="font-semibold tabular-nums">{vehicles.to}</span> dari <span className="font-semibold tabular-nums">{vehicles.total}</span> kendaraan
                                </p>
                                <Pagination links={vehicles.links} />
                            </div>
                        </>
                    ) : (
                        <EmptyState hasFilters={activeFiltersCount > 0} onReset={handleReset} />
                    )}
                </div>

            </div>
        </>
    );
}
