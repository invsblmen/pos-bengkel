import React, { useState, useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { toDisplayDate } from '@/Utils/datetime';
import { formatPlate } from '@/Utils/plate';
import { formatCylinderVolume } from '@/Utils/format';
import { RowActions, useStoredView } from '@/Components/Dashboard/PartTransactionList';
import { PerPageSelect, SearchInput, useDebouncedSearch } from '@/Components/Dashboard/Toolbar';
import { tableBodyClass, tableHeadClass, tableHeadRowClass, tableSortButtonClass } from '@/Components/Dashboard/Table';
import { confirmAction } from '@/Utils/confirm';
import Swal from 'sweetalert2';
import {
    IconPlus, IconCar, IconCalendar,
    IconFilter, IconX, IconArrowUp, IconArrowDown, IconArrowsSort,
    IconLayoutGrid, IconList, IconSearch,
    IconDownload, IconPrinter,
} from '@tabler/icons-react';

function VehiclesEmptyState({ hasFilters, onReset, canCreate }) {
    return (
        <EmptyState
            icon={IconCar}
            title={hasFilters ? 'Tidak ada kendaraan yang cocok' : 'Belum ada kendaraan'}
            description={hasFilters
                ? 'Tidak ada kendaraan yang sesuai dengan filter yang diterapkan.'
                : 'Daftarkan kendaraan pertama untuk mencatat riwayat servisnya.'}
            className="py-10"
            action={hasFilters ? (
                <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors duration-150 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconX size={18} aria-hidden="true" /> Reset Filter
                </button>
            ) : canCreate ? (
                <Link
                    href={route('vehicles.create')}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors duration-150 hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                >
                    <IconPlus size={18} aria-hidden="true" /> Tambah Kendaraan
                </Link>
            ) : null}
        />
    );
}

async function deleteVehicle(vehicle) {
    const ok = await confirmAction(
        `Hapus kendaraan ${formatPlate(vehicle.plate_number)}? Kendaraan yang masih punya order, appointment, atau garansi tidak bisa dihapus.`,
        { title: 'Hapus Data?', confirmText: 'Ya, Hapus!', danger: true },
    );
    if (!ok) return;
    router.delete(route('vehicles.destroy', vehicle.id), {
        onSuccess: (page) => {
            Swal.fire({ title: 'Berhasil!', text: page.props?.flash?.success || 'Data berhasil dihapus!', icon: 'success', showConfirmButton: false, timer: 1500 });
            router.reload();
        },
        onError: (errors) => {
            Swal.fire({ title: 'Tidak Bisa Dihapus', text: Object.values(errors || {}).flat()[0] || 'Gagal menghapus data', icon: 'error' });
            router.reload();
        },
    });
}

const formatDate = (d) => (d ? toDisplayDate(d) : '-');

export default function Index({ vehicles, filters, stats }) {
    const [search, setSearch]           = useState(filters?.search || '');
    const [showFilters, setShowFilters] = useState(false);
    const [openingCreate, setOpeningCreate] = useState(false);
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const [viewMode, setViewMode]       = useStoredView('pos-bengkel:vehicles-view');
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
        if (filters?.sort_by !== col) return <IconArrowsSort size={16} className="opacity-40" aria-hidden="true" />;
        return filters?.sort_direction === 'asc'
            ? <IconArrowUp size={16} className="text-primary-600 dark:text-primary-400" />
            : <IconArrowDown size={16} className="text-primary-600 dark:text-primary-400" />;
    };

    // Pencarian otomatis memakai filter terapan lain dari server;
    // panel filter lanjutan tetap diterapkan eksplisit.
    useDebouncedSearch(search, filters?.search || '', (value) => {
        router.get(route('vehicles.index'), {
            ...filters,
            search: value || undefined,
        }, { preserveState: true, preserveScroll: true, replace: true });
    });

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

    const vehicleActions = (vehicle) => [
        can('vehicles-edit') && { label: 'Edit', href: route('vehicles.edit', vehicle.id) },
        can('vehicles-delete') && { label: 'Hapus', danger: true, onClick: () => deleteVehicle(vehicle) },
    ];

    /*  VehicleCard (grid tile)  */
    const VehicleCard = ({ vehicle }) => {
        return (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
            <div className="border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-2">
                    <div className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{formatPlate(vehicle.plate_number)}</div>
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
                    {(vehicle.engine_type || vehicle.cylinder_volume) && (
                    <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-500 dark:text-slate-400">Mesin</span>
                        <div className="flex items-center gap-1">
                            {vehicle.engine_type && <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{vehicle.engine_type}</span>}
                            {vehicle.cylinder_volume && <span className="font-medium text-slate-900 dark:text-slate-50">{formatCylinderVolume(vehicle.cylinder_volume)}</span>}
                        </div>
                    </div>
                    )}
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
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <RowActions primary={{ label: 'Detail', variant: 'outline', href: route('vehicles.show', vehicle.id) }} actions={vehicleActions(vehicle)} label={formatPlate(vehicle.plate_number)} />
                </div>
            </div>
        </div>
        );
    };

    return (
        <>
            <Head title="Kendaraan" />
            <div className="space-y-6">

                <PageHeader
                    title="Kendaraan"
                    description="Kelola data kendaraan, riwayat servis, dan jadwal perawatan."
                >
                    {/* View mode toggle */}
                    <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
                        <button type="button" onClick={() => setViewMode('table')} aria-label="Tampilan tabel" title="Tampilan tabel" aria-pressed={viewMode === 'table'} className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${viewMode === 'table' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><IconList size={18} /><span className="hidden sm:inline">Tabel</span></button>
                        <button type="button" onClick={() => setViewMode('card')} aria-label="Tampilan kartu" title="Tampilan kartu" aria-pressed={viewMode === 'card'} className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${viewMode === 'card' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><IconLayoutGrid size={18} /><span className="hidden sm:inline">Kartu</span></button>
                    </div>
                    {can('vehicles-create') && (
                    <Link href={route('vehicles.create')} onClick={() => setOpeningCreate(true)} aria-disabled={openingCreate} className={`inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white ${openingCreate ? 'pointer-events-none opacity-60' : ''}`}>
                        <IconPlus size={18} /> {openingCreate ? 'Membuka...' : 'Tambah Kendaraan'}
                    </Link>
                    )}
                </PageHeader>

                <StatStrip
                    items={[
                        { title: "Total Kendaraan", value: stats?.total ?? vehicles?.total ?? 0, subtitle: "Semua terdaftar", tone: "slate" },
                        { title: "Pernah Servis", value: stats?.serviced ?? 0, subtitle: "Ada riwayat", tone: "success" },
                        { title: "Belum Servis", value: stats?.never_serviced ?? 0, subtitle: "Perlu perhatian", tone: "warning" },
                        { title: "Bulan Ini", value: stats?.this_month ?? 0, subtitle: "Servis bulan ini", tone: "primary" },
                    ]}
                />

                {/*  Filter Bar  */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col lg:flex-row gap-3">
                        {/* Search */}
                        <SearchInput id="vehicle-search" className="flex-1" value={search} onChange={setSearch} onEnter={() => handleFilter()} placeholder="Cari nomor plat, merek, model, atau pemilik" ariaLabel="Cari kendaraan" />
                        <div className="flex items-center gap-2">
                            {/* Per page */}
                            <PerPageSelect value={filters?.per_page || 8} options={[8, 12, 16, 24]} onChange={(value) => router.get(route('vehicles.index'), { ...filters, per_page: value }, { preserveState: true, preserveScroll: true })} ariaLabel="Jumlah kendaraan per halaman" />
                            {/* Export */}
                            <button type="button" onClick={handleExportCSV} title="Ekspor CSV" aria-label="Ekspor data kendaraan ke CSV" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconDownload size={18} /></button>
                            {/* Print */}
                            <button type="button" onClick={() => window.print()} title="Cetak" aria-label="Cetak daftar kendaraan" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconPrinter size={18} /></button>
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
                        </div>
                    </div>

                    {/* Advanced filter panel */}
                    {showFilters && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                            {/* Merek */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Merek</label>
                                <select value={activeFilters.brand} onChange={(e) => setActiveFilters(p => ({ ...p, brand: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Merek</option>
                                    {['Honda','Yamaha','Suzuki','Kawasaki','TVS','Viar'].map(b => <option key={b} value={b}>{b}</option>)}
                                </select>
                            </div>
                            {/* Tahun */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tahun</label>
                                <select value={activeFilters.year} onChange={(e) => setActiveFilters(p => ({ ...p, year: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Tahun</option>
                                    {Array.from({ length: 15 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
                                </select>
                            </div>
                            {/* Transmisi */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Transmisi</label>
                                <select value={activeFilters.transmission} onChange={(e) => setActiveFilters(p => ({ ...p, transmission: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Transmisi</option>
                                    <option value="manual">Manual</option>
                                    <option value="automatic">Otomatis</option>
                                    <option value="semi-automatic">Semi-otomatis</option>
                                </select>
                            </div>
                            {/* Status Service */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Status Servis</label>
                                <select value={activeFilters.service_status} onChange={(e) => setActiveFilters(p => ({ ...p, service_status: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Status</option>
                                    <option value="serviced">Pernah Servis</option>
                                    <option value="never">Belum Pernah</option>
                                </select>
                            </div>
                            <div className="md:col-span-4 flex justify-end gap-2 mt-1">
                                <button type="button" onClick={handleReset} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconX size={16} /> Reset</button>
                                <button type="button" onClick={handleFilter} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconFilter size={16} /> Terapkan Filter</button>
                            </div>
                        </div>
                    )}
                </div>

                {/*  Data Container  */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                    {liveItems && liveItems.length > 0 ? (
                        <>
                            {/* Grid view */}
                            {viewMode === 'card' && (
                                <div className="p-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                    {liveItems.map(v => <VehicleCard key={v.id} vehicle={v} />)}
                                </div>
                            )}

                            {/* List (table) view */}
                            {viewMode === 'table' && (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                                        <thead className={tableHeadRowClass}>
                                            <tr>
                                                <th scope="col" className={tableHeadClass()} aria-sort={filters?.sort_by === 'plate_number' ? (filters.sort_direction === 'asc' ? 'ascending' : 'descending') : undefined}><button onClick={() => handleSort('plate_number')} className={tableSortButtonClass()}>No. Plat {getSortIcon('plate_number')}</button></th>
                                                <th scope="col" className={tableHeadClass()} aria-sort={filters?.sort_by === 'brand' ? (filters.sort_direction === 'asc' ? 'ascending' : 'descending') : undefined}><button onClick={() => handleSort('brand')} className={tableSortButtonClass()}>Kendaraan {getSortIcon('brand')}</button></th>
                                                <th scope="col" className={tableHeadClass()}>Pemilik</th>
                                                <th scope="col" className={tableHeadClass('center')} aria-sort={filters?.sort_by === 'year' ? (filters.sort_direction === 'asc' ? 'ascending' : 'descending') : undefined}><button onClick={() => handleSort('year')} className={tableSortButtonClass('center')}>Spesifikasi {getSortIcon('year')}</button></th>
                                                <th scope="col" className={tableHeadClass('center')}>Servis Terakhir</th>
                                                <th scope="col" className={tableHeadClass('right')}>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className={tableBodyClass}>
                                            {liveItems.map(v => (
                                                <tr key={v.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                                                <IconCar size={18} aria-hidden="true" />
                                                            </div>
                                                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatPlate(v.plate_number)}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{v.brand} {v.model}</div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400">{[v.vehicle_type?.label, v.year && `Tahun ${v.year}`, v.color].filter(Boolean).join(' · ')}</div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{v.customer?.name || '-'}</div>
                                                        {v.customer?.phone && <div className="text-xs text-slate-500 dark:text-slate-400">{v.customer.phone}</div>}
                                                    </td>
                                                    <td className="min-w-44 px-4 py-3 text-center text-xs text-slate-600 dark:text-slate-400">
                                                        <div className="leading-relaxed">
                                                            {[v.engine_type, v.cylinder_volume ? formatCylinderVolume(v.cylinder_volume) : null, v.transmission_type ? v.transmission_type.charAt(0).toUpperCase() + v.transmission_type.slice(1) : null].filter(Boolean).join(' · ') || '-'}
                                                        </div>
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
                                                        <RowActions primary={{ label: 'Detail', variant: 'outline', href: route('vehicles.show', v.id) }} actions={vehicleActions(v)} label={formatPlate(v.plate_number)} />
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
                        <VehiclesEmptyState hasFilters={activeFiltersCount > 0} onReset={handleReset} canCreate={can('vehicles-create')} />
                    )}
                </div>

            </div>
        </>
    );
}
