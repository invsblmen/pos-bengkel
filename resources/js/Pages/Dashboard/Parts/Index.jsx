import React, { Fragment, useState, useEffect, useRef, useMemo } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Pagination from '@/Components/Dashboard/Pagination';
import {
    IconCirclePlus, IconPencilCog, IconTrash,
    IconPackage, IconAlertCircle, IconMapPin,
    IconFilter, IconX, IconArrowUp, IconArrowDown, IconArrowsSort,
    IconCategory, IconTruck, IconBox, IconDownload, IconPrinter,
    IconEye, IconSearch, IconList, IconLayoutGrid,
    IconShieldCheck, IconAlertTriangle, IconRefresh, IconCloudSearch, IconCheck, IconAlertCircleFilled, IconDotsVertical,
} from '@tabler/icons-react';
import SDMSAuthModal from '@/Components/Dashboard/SDMSAuthModal';
import { Menu, MenuButton, MenuItem, MenuItems, Transition } from '@headlessui/react';
import { CloseMenuOnViewportChange } from '@/Components/Dashboard/PartTransactionList';
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateTime } from '@/Utils/datetime';


const stockMeta = {
    all:    { label: 'Semua',       chip: 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
    normal: { label: 'Normal',      chip: 'bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800' },
    low:    { label: 'Stok Rendah', chip: 'bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800' },
    out:    { label: 'Habis',       chip: 'bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800' },
};

const sdmsStatusMeta = {
    match: {
        label: 'Sesuai',
        chip: 'bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
        panel: 'border-success-200 bg-success-50 text-success-800 dark:border-success-900/50 dark:bg-success-950/30 dark:text-success-200',
    },
    local_lower: {
        label: 'Lokal Lebih Rendah',
        chip: 'bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
        panel: 'border-warning-200 bg-warning-50 text-warning-800 dark:border-warning-900/50 dark:bg-warning-950/30 dark:text-warning-200',
    },
    local_higher: {
        label: 'Lokal Lebih Tinggi',
        chip: 'bg-primary-100 text-primary-700 border border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
        panel: 'border-primary-200 bg-primary-50 text-primary-800 dark:border-primary-900/50 dark:bg-primary-950/30 dark:text-primary-200',
    },
    not_found: {
        label: 'Tidak Ditemukan',
        chip: 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        panel: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200',
    },
    missing_code: {
        label: 'Kode Kosong',
        chip: 'bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
        panel: 'border-danger-200 bg-danger-50 text-danger-800 dark:border-danger-900/50 dark:bg-danger-950/30 dark:text-danger-200',
    },
    error: {
        label: 'Gagal Cek',
        chip: 'bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
        panel: 'border-danger-200 bg-danger-50 text-danger-800 dark:border-danger-900/50 dark:bg-danger-950/30 dark:text-danger-200',
    },
};

function StatCard({ title, value, subtitle, icon, tone }) {
    const tones = {
        blue: 'text-primary-700 dark:text-primary-300',
        green: 'text-success-700 dark:text-success-300',
        amber: 'text-warning-700 dark:text-warning-300',
        red: 'text-danger-700 dark:text-danger-300',
    };
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${tones[tone]}`}>{icon}</div>
            </div>
        </div>
    );
}

function EmptyState({ hasFilters, onReset, canCreate }) {
    return (
        <div className="py-16 text-center">
            <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 mb-4">
                <IconBox size={40} className="text-slate-500 dark:text-slate-400" />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{hasFilters ? 'Tidak ada hasil untuk filter ini' : 'Belum ada sparepart'}</h3>
            <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
                {hasFilters
                    ? 'Tidak ada sparepart yang sesuai dengan filter. Atur ulang filter untuk melihat semua data.'
                    : 'Mulai dengan menambahkan sparepart pertama Anda.'}
            </p>
            {hasFilters ? (
                <button
                    onClick={onReset}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-6 py-2.5 font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconX size={18} /> Atur Ulang Filter
                </button>
            ) : canCreate ? (
                <Link
                    href={route('parts.create')}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-white font-medium rounded-lg transition-colors shadow-sm bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                >
                    <IconCirclePlus size={18} /> Tambah Sparepart Pertama
                </Link>
            ) : null}
        </div>
    );
}

export default function Index({ parts, filters, categories, suppliers, stats, can }) {
    const currentUrl = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}${window.location.hash}` : '';
    const [search, setSearch]             = useState(filters?.q || '');
    const [stockStatus, setStockStatus]   = useState(filters?.stock_status || 'all');
    const [showFilters, setShowFilters]   = useState(false);
    const [viewMode, setViewMode]         = useState('table');
    const [liveItems, setLiveItems]       = useState(parts?.data || []);
    const [showColumnToggle, setShowColumnToggle] = useState(false);
    const [sdmsPriceCheck, setSdmsPriceCheck] = useState(null);
    const [sdmsPriceLoading, setSdmsPriceLoading] = useState(false);
    const [sdmsPriceError, setSdmsPriceError] = useState(null);
    const [sdmsSessionState, setSdmsSessionState] = useState('idle');
    const [showSdmsLoginModal, setShowSdmsLoginModal] = useState(false);
    const [visibleColumns, setVisibleColumns] = useState({
        name: true, part_number: true, category: true, supplier: true,
        rack_location: true, stock: true, minimal_stock: true,
        buy_price: true, sell_price: true,
    });
    const [activeFilters, setActiveFilters] = useState({
        category_id: filters?.category_id || '',
        supplier_id: filters?.supplier_id || '',
    });

    useEffect(() => { setLiveItems(parts?.data || []); }, [parts?.data]);

    const searchTimer = useRef(null);
    const firstSearchRender = useRef(true);
    const [searching, setSearching] = useState(false);

    const applyFiltersNow = (overrides = {}) => {
        const next = {
            q: search || undefined,
            stock_status: stockStatus !== 'all' ? stockStatus : undefined,
            category_id: activeFilters.category_id || undefined,
            supplier_id: activeFilters.supplier_id || undefined,
            per_page: filters?.per_page || 10,
            ...overrides,
        };
        setSearching(true);
        router.get(route('parts.index'), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onFinish: () => setSearching(false),
        });
    };

    useEffect(() => {
        if (firstSearchRender.current) {
            firstSearchRender.current = false;
            return;
        }
        if (search === (filters?.q || '')) return;
        clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => applyFiltersNow({ q: search || undefined }), 400);
        return () => clearTimeout(searchTimer.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const sdmsResultByPartId = useMemo(() => {
        return new Map((sdmsPriceCheck?.items || []).map((item) => [Number(item.part_id), item]));
    }, [sdmsPriceCheck]);

    const hasSdmsResults = (sdmsPriceCheck?.items || []).length > 0;

    const handleSort = (column) => {
        const dir = filters?.sort_by === column && filters?.sort_direction === 'asc' ? 'desc' : 'asc';
        router.get(route('parts.index'), { ...filters, sort_by: column, sort_direction: dir }, { preserveState: true, preserveScroll: true });
    };

    const getSortIcon = (col) => {
        if (filters?.sort_by !== col) return <IconArrowsSort size={14} className="opacity-50" />;
        return filters?.sort_direction === 'asc'
            ? <IconArrowUp size={14} className="text-primary-700 dark:text-primary-300" />
            : <IconArrowDown size={14} className="text-primary-700 dark:text-primary-300" />;
    };

    const handleFilter = (e) => {
        e?.preventDefault();
        applyFiltersNow();
    };

    const handleQuickStockFilter = (val) => {
        setStockStatus(val);
        router.get(route('parts.index'), {
            q:            search || undefined,
            stock_status: val !== 'all' ? val : undefined,
            category_id:  activeFilters.category_id || undefined,
            supplier_id:  activeFilters.supplier_id || undefined,
            per_page:     filters?.per_page || 10,
        }, { preserveState: true, preserveScroll: true });
    };

    const handleReset = () => {
        setSearch(''); setStockStatus('all');
        setActiveFilters({ category_id: '', supplier_id: '' });
        router.get(route('parts.index'));
    };

    const handleCheckSdmsPrices = async () => {
        const selectedIds = (liveItems || []).map((part) => part.id).filter(Boolean);
        if (selectedIds.length === 0) {
            setSdmsPriceError({ message: 'Tidak ada sparepart pada halaman ini untuk dicek.' });
            return;
        }

        const params = new URLSearchParams();
        selectedIds.forEach((id) => params.append('part_ids[]', id));

        setSdmsPriceLoading(true);
        setSdmsPriceError(null);
        setSdmsSessionState('checking');

        try {
            const response = await fetch(`/dashboard/parts/sdms-price-check?${params.toString()}`, {
                headers: { Accept: 'application/json' },
            });
            const payload = await response.json().catch(() => ({}));

            if (!response.ok) {
                setSdmsSessionState(payload.login_url ? 'inactive' : 'unknown');
                setSdmsPriceError({
                    message: payload.message || 'Gagal mengecek harga SDMS.',
                    login_url: payload.login_url,
                });
                return;
            }

            setSdmsSessionState('active');
            setSdmsPriceCheck(payload);
        } catch (error) {
            setSdmsSessionState('unknown');
            setSdmsPriceError({ message: error.message || 'Gagal menghubungi endpoint cek harga SDMS.' });
        } finally {
            setSdmsPriceLoading(false);
        }
    };

    const toggleColumn = (col) => setVisibleColumns(prev => ({ ...prev, [col]: !prev[col] }));

    const handleExportCSV = () => {
        const colLabels = { name: 'Nama Part', part_number: 'Kode Part', category: 'Kategori', supplier: 'Supplier', rack_location: 'Lokasi Rak', stock: 'Stok', minimal_stock: 'Min. Stok', buy_price: 'Harga Beli', sell_price: 'Harga Jual' };
        const headers = Object.keys(colLabels).filter(c => visibleColumns[c]).map(c => colLabels[c]);
        const rows = parts.data.map(p => {
            const row = [];
            if (visibleColumns.name)          row.push(`"${p.name}"`);
            if (visibleColumns.part_number)   row.push(p.display_code || p.part_number || p.local_code || '');
            if (visibleColumns.category) {
                const cats = p.categories?.length > 0
                    ? p.categories.map(c => `${c.parent?.name ? c.parent.name + ' > ' : ''}${c.name}`).join('; ')
                    : (p.category?.name || '');
                row.push(`"${cats}"`);
            }
            if (visibleColumns.supplier)      row.push(p.supplier?.name || '');
            if (visibleColumns.rack_location) row.push(p.rack_location || '');
            if (visibleColumns.stock)         row.push(p.stock);
            if (visibleColumns.minimal_stock) row.push(p.minimal_stock || '');
            if (visibleColumns.buy_price)     row.push(p.buy_price || '');
            if (visibleColumns.sell_price)    row.push(p.sell_price || '');
            return row.join(',');
        });
        const csv  = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url  = window.URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href = url; a.download = `sparepart-${new Date().toISOString().split('T')[0]}.csv`; a.click();
    };

    const activeFiltersCount = [search, stockStatus !== 'all', activeFilters.category_id, activeFilters.supplier_id].filter(Boolean).length;
    const colLabels = { name: 'Nama Part', part_number: 'Kode Part', category: 'Kategori', supplier: 'Supplier', rack_location: 'Lokasi Rak', stock: 'Stok', minimal_stock: 'Min. Stok', buy_price: 'Harga Beli', sell_price: 'Harga Jual' };

    const getStockBadge = (p) => {
        const s = p.stock === 0 ? 'out' : (p.minimal_stock > 0 && p.stock <= p.minimal_stock ? 'low' : 'normal');
        return {
            key: s,
            cls: { out: 'bg-danger-100 text-danger-700 border border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800', low: 'bg-warning-100 text-warning-700 border border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800', normal: 'bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800' }[s],
            label: { out: 'Habis', low: 'Stok Rendah', normal: 'Normal' }[s],
        };
    };

    const renderSdmsBadge = (part) => {
        const result = sdmsResultByPartId.get(Number(part.id));
        if (!result) {
            return <span className="text-xs text-slate-500 dark:text-slate-400">Belum dicek</span>;
        }

        const meta = sdmsStatusMeta[result.status] || sdmsStatusMeta.error;
        const diff = Number(result.difference || 0);

        return (
            <div className="space-y-1">
                <span className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold ${meta.chip}`}>
                    {meta.label}
                </span>
                {result.sdms_price > 0 && (
                    <div className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                        Jual lokal {formatCurrency(result.local_price)} · SDMS {formatCurrency(result.sdms_price)}
                        {diff !== 0 && (
                            <span className={diff < 0 ? 'text-warning-700 dark:text-warning-400' : 'text-primary-700 dark:text-primary-300'}>
                                {' '}({diff > 0 ? '+' : ''}{formatCurrency(diff)})
                            </span>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <>
            <Head title="Sparepart" />
            <div className="space-y-6">

                {/* Header halaman */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 md:p-6 bg-white dark:bg-slate-900">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Sparepart</h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Kelola stok, harga, dan informasi seluruh sparepart bengkel.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Pilihan tampilan */}
                            <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
                                <button type="button" onClick={() => setViewMode('table')} aria-label="Tampilan tabel" aria-pressed={viewMode === 'table'} title="Tampilan tabel" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'table' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}><IconList size={18} /></button>
                                <button type="button" onClick={() => setViewMode('card')}  aria-label="Tampilan kartu" aria-pressed={viewMode === 'card'} title="Tampilan kartu" className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'card' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}><IconLayoutGrid size={18} /></button>
                            </div>
                            <button
                                type="button"
                                onClick={handleCheckSdmsPrices}
                                disabled={sdmsPriceLoading || (liveItems || []).length === 0}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                {sdmsPriceLoading ? <IconRefresh size={16} className="animate-spin" /> : <IconCloudSearch size={16} />}
                                {sdmsPriceLoading ? 'Mengecek...' : 'Cek Harga SDMS (20 Pertama)'}
                            </button>
                            {can?.categories && <Link href={route('part-categories.index')} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                <IconCategory size={16} /> Kategori
                            </Link>}
                            {can?.create && <Link href={route('parts.create')} className="inline-flex items-center gap-2 px-5 py-2.5 text-white font-semibold rounded-lg transition-colors shadow-sm text-sm bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                <IconCirclePlus size={18} /> Tambah Sparepart
                            </Link>}
                        </div>
                    </div>

                    {/* Kartu statistik */}
                    <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard title="Total Sparepart"    value={stats?.total        ?? parts?.total ?? 0} subtitle="Seluruh sparepart"  icon={<IconBox size={20} />}           tone="blue"  />
                        <StatCard title="Normal"        value={stats?.normal       ?? 0}                 subtitle="Stok aman"          icon={<IconShieldCheck size={20} />}   tone="green" />
                        <StatCard title="Stok Rendah"   value={stats?.low_stock    ?? 0}                 subtitle="Perlu stok ulang"      icon={<IconAlertTriangle size={20} />} tone="amber" />
                        <StatCard title="Habis"         value={stats?.out_of_stock ?? 0}                 subtitle="Tidak tersedia"     icon={<IconPackage size={20} />}       tone="red"   />
                    </div>
                </div>

                {(sdmsPriceLoading || sdmsPriceError || hasSdmsResults) && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 md:p-5 shadow-sm">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        <IconCloudSearch size={20} />
                                    </div>
                                    <div>
                                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Monitoring Harga SDMS</h2>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Membandingkan harga jual lokal dengan harga resmi SDMS, maksimal 20 sparepart pertama di halaman ini.
                                        </p>
                                    </div>
                                </div>
                                <div className="mt-3">
                                    {sdmsSessionState === 'active' && (
                                        <span className="inline-flex items-center gap-2 rounded-md border border-success-200 bg-success-100 px-3 py-1 text-xs font-semibold text-success-800 dark:border-success-800 dark:bg-success-950/40 dark:text-success-200">
                                            <IconCheck size={14} /> Sesi SDMS aktif
                                        </span>
                                    )}
                                    {sdmsSessionState === 'inactive' && (
                                        <span className="inline-flex items-center gap-2 rounded-md border border-danger-200 bg-danger-100 px-3 py-1 text-xs font-semibold text-danger-800 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-200">
                                            <IconAlertCircleFilled size={14} /> Sesi SDMS belum aktif
                                        </span>
                                    )}
                                    {sdmsSessionState === 'checking' && (
                                        <span className="inline-flex items-center gap-2 rounded-md border border-warning-200 bg-warning-100 px-3 py-1 text-xs font-semibold text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                            <IconRefresh size={14} className="animate-spin" /> Mengecek sesi SDMS...
                                        </span>
                                    )}
                                    {sdmsSessionState === 'unknown' && (
                                        <span className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                            <IconAlertCircle size={14} /> Status sesi belum pasti
                                        </span>
                                    )}
                                </div>
                                {sdmsPriceCheck?.checked_at && (
                                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                        Terakhir dicek: {toDisplayDateTime(sdmsPriceCheck.checked_at)}
                                    </p>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={handleCheckSdmsPrices}
                                disabled={sdmsPriceLoading}
                                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <IconRefresh size={16} className={sdmsPriceLoading ? 'animate-spin' : ''} />
                                Cek Ulang
                            </button>
                        </div>

                        {sdmsPriceError && (
                            <div className="mt-4 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-800 dark:border-danger-900/50 dark:bg-danger-950/30 dark:text-danger-200">
                                <p className="font-semibold">{sdmsPriceError.login_url ? 'Sesi SDMS belum aktif' : 'Gagal mengecek harga SDMS'}</p>
                                <p className="mt-1">
                                    {sdmsPriceError.login_url
                                        ? 'Login SDMS dulu untuk melanjutkan pengecekan harga.'
                                        : sdmsPriceError.message}
                                </p>
                                {sdmsPriceError.login_url && (
                                    <button
                                        type="button"
                                        onClick={() => setShowSdmsLoginModal(true)}
                                        className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        Login SDMS
                                    </button>
                                )}
                            </div>
                        )}

                        {hasSdmsResults && (
                            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                                {[
                                    ['match', 'Sesuai'],
                                    ['local_lower', 'Lokal Lebih Rendah'],
                                    ['local_higher', 'Lokal Lebih Tinggi'],
                                    ['not_found', 'Tidak Ditemukan'],
                                    ['missing_code', 'Kode Kosong'],
                                    ['error', 'Gagal'],
                                ].map(([key, label]) => {
                                    const meta = sdmsStatusMeta[key] || sdmsStatusMeta.error;
                                    return (
                                        <div key={key} className={`rounded-xl border p-3 ${meta.panel}`}>
                                            <p className="text-[11px] font-medium opacity-80">{label}</p>
                                            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{sdmsPriceCheck?.summary?.[key] ?? 0}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Filter */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                    {/* Filter stok cepat */}
                    <div className="flex flex-wrap items-center gap-2">
                        {['all', 'normal', 'low', 'out'].map((key) => (
                            <button
                                key={key} type="button"
                                onClick={() => handleQuickStockFilter(key)}
                                aria-pressed={stockStatus === key} className={`min-h-10 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${stockStatus === key ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900' : stockMeta[key].chip}`}
                            >
                                {stockMeta[key].label}
                            </button>
                        ))}
                    </div>

                    {/* Pencarian dan kontrol */}
                    <div className="flex flex-col lg:flex-row gap-3">
                        <div className="flex-1 relative">
                            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                type="text" value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleFilter()}
                                aria-label="Cari sparepart" placeholder="Cari kode, nama, alias pasaran, barcode, rak..." aria-describedby="parts-search-hint"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-4 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            <p id="parts-search-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
                                {searching ? 'Mencari...' : 'Pencarian berjalan otomatis saat mengetik.'}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Jumlah per halaman */}
                            <select
                                value={filters?.per_page || 10}
                                onChange={(e) => router.get(route('parts.index'), { ...filters, per_page: parseInt(e.target.value) }, { preserveState: true, preserveScroll: true })}
                                aria-label="Jumlah data per halaman" className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                            >
                                <option value="10">10</option>
                                <option value="25">25</option>
                                <option value="50">50</option>
                                <option value="100">100</option>
                            </select>

                            {/* Pilihan kolom */}
                            <div className="relative">
                                <button onClick={() => setShowColumnToggle(!showColumnToggle)} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800" aria-label="Pilih kolom yang ditampilkan">
                                    <IconEye size={16} /> Kolom
                                </button>
                                {showColumnToggle && (
                                    <div className="absolute right-0 top-full mt-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shadow-lg z-20 min-w-[11rem]">
                                        <div className="p-3 border-b border-slate-200 dark:border-slate-700">
                                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Tampilkan Kolom</p>
                                        </div>
                                        <div className="p-3 space-y-1.5 max-h-64 overflow-y-auto">
                                            {Object.entries(colLabels).map(([col, label]) => (
                                                <label key={col} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 p-1.5 rounded">
                                                    <input type="checkbox" checked={visibleColumns[col]} onChange={() => toggleColumn(col)} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900" />
                                                    <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Ekspor */}
                            <button onClick={handleExportCSV} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800" aria-label="Ekspor CSV"><IconDownload size={16} /> Ekspor</button>
                            {/* Cetak */}
                            <button onClick={() => window.print()} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800" aria-label="Cetak daftar sparepart"><IconPrinter size={16} /> Cetak</button>

                            {/* Filter lanjutan */}
                            <button
                                type="button" onClick={() => setShowFilters(prev => !prev)}
                                className={`relative inline-flex items-center gap-2 px-4 py-2.5 border rounded-lg font-semibold text-sm transition-colors ${showFilters || activeFiltersCount > 1 ? 'bg-primary-50 border-primary-300 text-primary-700 dark:bg-primary-900/30 dark:border-primary-700 dark:text-primary-300' : 'bg-white border-slate-300 text-slate-700 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-300'}`}
                            >
                                <IconFilter size={16} /> Filter
                                {activeFiltersCount > 1 && (
                                    <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary-500 text-[10px] font-bold text-white">{activeFiltersCount}</span>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Panel filter lanjutan */}
                    {showFilters && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                            <div>
                                <label htmlFor="parts-filter-1" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"><IconCategory size={14} /> Kategori</label>
                                <select id="parts-filter-1" value={activeFilters.category_id} onChange={(e) => { setActiveFilters(prev => ({ ...prev, category_id: e.target.value })); applyFiltersNow({ category_id: e.target.value || undefined }); }} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Kategori</option>
                                    {categories?.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="parts-filter-2" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"><IconTruck size={14} /> Supplier</label>
                                <select id="parts-filter-2" value={activeFilters.supplier_id} onChange={(e) => { setActiveFilters(prev => ({ ...prev, supplier_id: e.target.value })); applyFiltersNow({ supplier_id: e.target.value || undefined }); }} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Supplier</option>
                                    {suppliers?.map(sup => <option key={sup.id} value={sup.id}>{sup.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="parts-filter-3" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"><IconPackage size={14} /> Status Stok</label>
                                <select id="parts-filter-3" value={stockStatus !== 'all' ? stockStatus : ''} onChange={(e) => { const v = e.target.value; setStockStatus(v || 'all'); applyFiltersNow({ stock_status: v || undefined }); }} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                    <option value="">Semua Status</option>
                                    <option value="normal">Normal</option>
                                    <option value="low">Stok Rendah</option>
                                    <option value="out">Habis</option>
                                </select>
                            </div>
                            <div className="md:col-span-3 flex flex-wrap justify-end gap-2 mt-1">
                                <button type="button" onClick={handleReset} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconX size={16} /> Atur Ulang Filter</button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Tabel / kartu data */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    {liveItems && liveItems.length > 0 ? (
                        <>
                            {viewMode === 'table' ? (
                                <div className="overflow-x-auto">
                                    <table className="min-w-[1080px] w-full divide-y divide-slate-200 dark:divide-slate-700">
                                        <thead className="bg-slate-50 dark:bg-slate-800/70">
                                            <tr>
                                                <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">No</th>
                                                {visibleColumns.name && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('name')} className="flex items-center gap-1.5 hover:text-primary-700 dark:hover:text-primary-400">Nama Part {getSortIcon('name')}</button></th>}
                                                {visibleColumns.part_number && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('part_number')} className="flex items-center gap-1.5 hover:text-primary-700 dark:hover:text-primary-400">Kode Part {getSortIcon('part_number')}</button></th>}
                                                {visibleColumns.category && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Kategori</th>}
                                                {visibleColumns.supplier && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Supplier</th>}
                                                {visibleColumns.rack_location && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('rack_location')} className="flex items-center gap-1.5 hover:text-primary-700 dark:hover:text-primary-400">Lokasi Rak {getSortIcon('rack_location')}</button></th>}
                                                {visibleColumns.stock && <th scope="col" className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('stock')} className="flex items-center justify-center gap-1.5 w-full hover:text-primary-700 dark:hover:text-primary-400">Stok {getSortIcon('stock')}</button></th>}
                                                {visibleColumns.minimal_stock && <th scope="col" className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Min. Stok</th>}
                                                {visibleColumns.buy_price && <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('buy_price')} className="flex items-center justify-end gap-1.5 w-full hover:text-primary-700 dark:hover:text-primary-400">Harga Beli {getSortIcon('buy_price')}</button></th>}
                                                {visibleColumns.sell_price && <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400"><button onClick={() => handleSort('sell_price')} className="flex items-center justify-end gap-1.5 w-full hover:text-primary-700 dark:hover:text-primary-400">Harga Jual {getSortIcon('sell_price')}</button></th>}
                                                {hasSdmsResults && <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Status SDMS</th>}
                                                <th scope="col" className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {liveItems.map((p, idx) => {
                                                const { cls: stockCls } = getStockBadge(p);
                                                return (
                                                    <tr key={p.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                        <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{idx + 1 + ((parts.current_page || 1) - 1) * (parts.per_page || parts.data.length)}</td>
                                                        {visibleColumns.name && <td className="min-w-[190px] px-4 py-3"><div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{p.name}{p.status && p.status !== 'active' && <span className="ml-2 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">Nonaktif</span>}</div>{p.aliases?.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.aliases.map((a) => a.alias).join(', ')}</div>}{p.vehicle_types?.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Cocok: {p.vehicle_types.map((t) => t.label || `${t.brand} ${t.model}`).join(', ')}</div>}</td>}
                                                        {visibleColumns.part_number && <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600 dark:text-slate-400 font-mono">{p.display_code || p.part_number || p.local_code || '-'}</td>}
                                                        {visibleColumns.category && (
                                                            <td className="px-4 py-3">
                                                                <div className="flex flex-wrap gap-1">
                                                                    {p.categories && p.categories.length > 0 ? (
                                                                        p.categories.map((cat, idx) => (
                                                                            <span key={cat.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap">
                                                                                {cat.parent && <span className="opacity-75">{cat.parent.name}</span>}
                                                                                {cat.parent && <span className="opacity-50">›</span>}
                                                                                <span>{cat.name}</span>
                                                                            </span>
                                                                        ))
                                                                    ) : (
                                                                        <span className="text-sm text-slate-500">-</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        )}
                                                        {visibleColumns.supplier && <td className="max-w-[170px] truncate px-4 py-3 text-sm text-slate-600 dark:text-slate-400" title={p.supplier?.name || ''}>{p.supplier?.name || '-'}</td>}
                                                        {visibleColumns.rack_location && (
                                                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                                                {p.rack_location ? <div className="flex items-center gap-1"><IconMapPin size={13} className="text-slate-500 shrink-0" />{p.rack_location}</div> : '-'}
                                                            </td>
                                                        )}
                                                        {visibleColumns.stock && (
                                                            <td className="px-4 py-3 text-center">
                                                                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${stockCls}`}><IconPackage size={13} />{p.stock}</span>
                                                            </td>
                                                        )}
                                                        {visibleColumns.minimal_stock && (
                                                            <td className="px-4 py-3 text-center">
                                                                {p.minimal_stock > 0
                                                                    ? <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"><IconAlertCircle size={12} />{p.minimal_stock}</span>
                                                                    : <span className="text-xs text-slate-500">-</span>}
                                                            </td>
                                                        )}
                                                        {visibleColumns.buy_price && <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-600 dark:text-slate-400">{formatCurrency(p.buy_price || 0)}</td>}
                                                        {visibleColumns.sell_price && <td className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(p.sell_price || 0)}</td>}
                                                        {hasSdmsResults && <td className="px-4 py-3">{renderSdmsBadge(p)}</td>}
                                                        <td className="px-4 py-3">
                                                            <div className="flex items-center justify-center gap-1">
                                                                <Link href={route('parts.show', p.id)} className="inline-flex min-h-10 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconEye size={14} /> Detail</Link>
                                                                {(can?.update || can?.delete) && (
                                                                    <Menu as="div" className="relative">
                                                                        {({ open, close }) => (
                                                                            <>
                                                                                <CloseMenuOnViewportChange open={open} close={close} />
                                                                                <MenuButton aria-label={`Aksi lain untuk ${p.name}`} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                                                    <IconDotsVertical size={16} aria-hidden="true" />
                                                                                </MenuButton>
                                                                                <Transition as={Fragment} enter="transition duration-150 ease-out motion-reduce:transition-none" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="transition duration-100 ease-out motion-reduce:transition-none" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
                                                                                    <MenuItems anchor={{ to: 'bottom end', gap: 8, padding: 8 }} className="z-50 max-h-[calc(100vh-1rem)] w-44 origin-top-right overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg focus:outline-none data-[anchor~=top]:origin-bottom-right dark:border-slate-700 dark:bg-slate-900">
                                                                            {can?.update && (
                                                                                <MenuItem>
                                                                                    <Link href={route('parts.edit', p.id)} className="flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 data-[focus]:bg-slate-100 dark:text-slate-200 dark:data-[focus]:bg-slate-800">
                                                                                        <IconPencilCog size={15} /> Edit
                                                                                    </Link>
                                                                                </MenuItem>
                                                                            )}
                                                                            {can?.delete && (
                                                                                <MenuItem>
                                                                                    <Button type="delete" icon={<IconTrash size={15} />} className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-normal text-danger-700 shadow-none hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/40" url={route('parts.destroy', p.id)} label="Hapus" aria-label={`Hapus ${p.name}`} />
                                                                                </MenuItem>
                                                                            )}
                                                                                    </MenuItems>
                                                                                </Transition>
                                                                            </>
                                                                        )}
                                                                    </Menu>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                /* Card view */
                                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {liveItems.map((p) => {
                                        const { cls: stockCls, label: stockLabel } = getStockBadge(p);
                                        return (
                                            <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">{p.name}</p>
                                                        {(p.display_code || p.part_number || p.local_code) && <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{p.display_code || p.part_number || p.local_code}</p>}
                                                        {p.aliases?.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">{p.aliases.map((a) => a.alias).join(', ')}</p>}
                                                        {p.status && p.status !== 'active' && <span className="mt-1 inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">Nonaktif</span>}
                                                    </div>
                                                    <span className={`shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold ${stockCls}`}>{stockLabel}</span>
                                                </div>
                                                <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                                                    <div className="flex items-start gap-1.5">
                                                        <IconCategory size={13} className="shrink-0 text-slate-500 mt-0.5" />
                                                        <div className="flex flex-wrap gap-1">
                                                            {p.categories && p.categories.length > 0 ? (
                                                                p.categories.map(cat => (
                                                                    <span key={cat.id} className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                                        {cat.parent && <span className="opacity-75 mr-0.5">{cat.parent.name}</span>}
                                                                        {cat.parent && <span className="opacity-50 mr-0.5">›</span>}
                                                                        <span>{cat.name}</span>
                                                                    </span>
                                                                ))
                                                            ) : (
                                                                <span className="text-slate-500">-</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5"><IconTruck size={13} className="shrink-0 text-slate-500" /><span>{p.supplier?.name || '-'}</span></div>
                                                    {p.rack_location && <div className="flex items-center gap-1.5"><IconMapPin size={13} className="shrink-0 text-slate-500" /><span>{p.rack_location}</span></div>}
                                                </div>
                                                <div className="mt-3 flex items-center justify-between border-t border-slate-200 dark:border-slate-700 pt-3">
                                                    <div>
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Stok</p>
                                                        <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">{p.stock}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Harga Jual</p>
                                                        <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(p.sell_price || 0)}</p>
                                                    </div>
                                                </div>
                                                {hasSdmsResults && (
                                                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
                                                        <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">Status SDMS</p>
                                                        {renderSdmsBadge(p)}
                                                    </div>
                                                )}
                                                <div className="mt-3 flex items-center gap-2">
                                                    <Link href={route('parts.show', p.id)} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconEye size={14} /> Detail</Link>
                                                    {can?.update && <Link href={route('parts.edit', p.id)} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><IconPencilCog size={14} /> Edit</Link>}
                                                    {can?.delete && <Button type="delete" icon={<IconTrash size={14} />} className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-md bg-danger-50 p-1.5 text-xs font-medium text-danger-700 hover:bg-danger-100 dark:bg-danger-950/40 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('parts.destroy', p.id)} label="Hapus" aria-label={`Hapus ${p.name}`} title="Hapus" />}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            <div className="border-t border-slate-200 dark:border-slate-700 px-4 py-3 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-4">
                                <p className="text-sm text-slate-600 dark:text-slate-400">
                                    Menampilkan <span className="font-semibold tabular-nums">{parts.from}–{parts.to}</span> dari <span className="font-semibold tabular-nums">{parts.total}</span> sparepart
                                </p>
                                <Pagination links={parts.links} />
                            </div>
                        </>
                    ) : (
                        <EmptyState hasFilters={activeFiltersCount > 0} onReset={handleReset} canCreate={can?.create} />
                    )}
                </div>

            </div>

            <SDMSAuthModal
                show={showSdmsLoginModal}
                onClose={() => setShowSdmsLoginModal(false)}
                redirectTo={currentUrl}
            />
        </>
    );
}
