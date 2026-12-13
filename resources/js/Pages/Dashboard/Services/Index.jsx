import React, { useMemo, useState, useEffect } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import Search from '@/Components/Dashboard/Search';
import Pagination from '@/Components/Dashboard/Pagination';
import Modal from '@/Components/Dashboard/Modal';
import toast from 'react-hot-toast';
import {
    IconCirclePlus,
    IconPencilCog,
    IconTrash,
    IconDatabaseOff,
    IconLayoutGrid,
    IconList,
    IconClock,
    IconCurrencyDollar,
    IconAdjustmentsHorizontal,
    IconBolt,
    IconCategory,
    IconSearch,
    IconChecks,
    IconX,
    IconArrowsSort,
    IconDownload,
    IconCategory2,
    IconTool,
} from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { confirmAction } from '@/Utils/confirm';


const complexityBadge = {
    simple: { class: 'bg-success-100 border border-success-200 text-success-700 dark:bg-success-900 dark:text-success-300 dark:border-success-800', label: 'Sederhana' },
    easy: { class: 'bg-success-100 border border-success-200 text-success-700 dark:bg-success-900 dark:text-success-300 dark:border-success-800', label: 'Sederhana' },
    medium: { class: 'bg-warning-100 border border-warning-200 text-warning-700 dark:bg-warning-900 dark:text-warning-300 dark:border-warning-800', label: 'Menengah' },
    complex: { class: 'bg-danger-100 border border-danger-200 text-danger-700 dark:bg-danger-900 dark:text-danger-300 dark:border-danger-800', label: 'Kompleks' },
    hard: { class: 'bg-danger-100 border border-danger-200 text-danger-700 dark:bg-danger-900 dark:text-danger-300 dark:border-danger-800', label: 'Kompleks' },
};

const statusBadge = {
    active: { class: 'bg-success-100 border border-success-200 text-success-700 dark:bg-success-900 dark:text-success-300 dark:border-success-800', label: 'Aktif' },
    inactive: { class: 'bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700', label: 'Nonaktif' },
};

const sortOptions = [
    { key: 'latest', label: 'Terbaru' },
    { key: 'name-asc', label: 'Nama A-Z' },
    { key: 'name-desc', label: 'Nama Z-A' },
    { key: 'price-high', label: 'Harga Tertinggi' },
    { key: 'price-low', label: 'Harga Terendah' },
    { key: 'duration-long', label: 'Durasi Terlama' },
    { key: 'duration-short', label: 'Durasi Tersingkat' },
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

function ServiceCard({ service, checked, onToggle, isHighlighted }) {
    const complexity = complexityBadge[service.complexity_level] || complexityBadge.simple;
    const status = statusBadge[service.status] || statusBadge.active;

    return (
        <div className={`relative overflow-hidden rounded-xl border shadow-sm transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${isHighlighted ? 'bg-warning-50 dark:bg-warning-900/20 border-warning-300 dark:border-warning-700 ' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800  hover:border-slate-300 dark:hover:border-slate-700'}`}>
            <div className="absolute top-3 left-3 z-10">
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(service.id)}
                    aria-label={`Pilih layanan ${service.name}`}
                    className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
            </div>

            <div className="border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between mb-2 gap-2 pl-6">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        <span className="inline-flex items-center justify-center text-slate-500 dark:text-slate-400">
                            <IconTool size={14} aria-hidden="true" />
                        </span>
                        <span>{service.category?.name || 'Tanpa Kategori'}</span>
                    </span>
                    <span className={`px-2.5 py-1 text-xs font-semibold rounded-md ${status.class}`}>
                        {status.label}
                    </span>
                </div>
                <span className={`ml-6 px-2.5 py-1 text-xs font-semibold rounded-md ${complexity.class}`}>
                    {complexity.label}
                </span>
            </div>

            <div className="p-4">
                <h3 className="mb-1 line-clamp-2 text-base font-semibold text-slate-900 dark:text-slate-50">{service.name}</h3>
                {service.description && <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mb-3">{service.description}</p>}
                <div className="mb-3">
                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        Kode: {service.code || `SVC-${service.id}`}
                    </span>
                </div>
                <div className="mb-3 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <IconClock size={16} aria-hidden="true" />
                        <span className="text-sm font-medium tabular-nums">{service.duration} menit</span>
                    </div>
                    <div className="text-right">
                        <p className="text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(service.price)}</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Link href={route('services.edit', service.id)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconPencilCog size={16} /> <span>Edit</span>
                    </Link>
                    <Button type="delete" icon={<IconTrash size={16} />} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('services.destroy', service.id)} label="Hapus" />
                </div>
            </div>
        </div>
    );
}

function Index({ services, categories = [] }) {
    const [viewMode, setViewMode] = useState('grid');
    const [liveServices, setLiveServices] = useState(services?.data || []);
    useEffect(() => { setLiveServices(services?.data || []); }, [services?.data]);
    const [quickSearch, setQuickSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [complexityFilter, setComplexityFilter] = useState('all');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [sortBy, setSortBy] = useState('latest');
    const [selectedIds, setSelectedIds] = useState([]);
    const [showQuickCreate, setShowQuickCreate] = useState(false);
    const [pendingAction, setPendingAction] = useState(null);
    const {
        data: quickData,
        setData: setQuickData,
        post: postQuickService,
        processing: quickProcessing,
        errors: quickErrors,
        reset: resetQuickForm,
    } = useForm({
        service_category_id: '',
        name: '',
        description: '',
        price: '',
        duration: '',
        complexity_level: 'simple',
        status: 'active',
        required_tools: [],
        incentive_mode: 'same',
        default_incentive_percentage: 0,
        price_adjustments: [],
        mechanic_incentives: [],
    });

    const computedSummary = useMemo(() => {
        const total = liveServices.length;
        const active = liveServices.filter((item) => item.status === 'active').length;
        const inactive = total - active;
        const avgPrice = total ? Math.round(liveServices.reduce((sum, item) => sum + (Number(item.price) || 0), 0) / total) : 0;
        return { total, active, inactive, avgPrice };
    }, [liveServices]);

    const categoryOptions = useMemo(() => {
        return categories.map((category) => ({
            id: category.id,
            name: category.name,
        }));
    }, [categories]);

    const filteredServices = useMemo(() => {
        const normalizedSearch = quickSearch.trim().toLowerCase();
        let collection = [...liveServices];

        collection = collection.filter((item) => {
            if (statusFilter !== 'all' && item.status !== statusFilter) return false;

            const normalizedComplexity = item.complexity_level === 'easy'
                ? 'simple'
                : item.complexity_level === 'hard'
                    ? 'complex'
                    : item.complexity_level;
            if (complexityFilter !== 'all' && normalizedComplexity !== complexityFilter) return false;

            if (categoryFilter !== 'all' && String(item.service_category_id || item.category?.id || '') !== categoryFilter) return false;

            if (normalizedSearch) {
                const haystack = [
                    item.name,
                    item.description,
                    item.category?.name,
                    item.code,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(normalizedSearch)) return false;
            }

            return true;
        });

        collection.sort((a, b) => {
            if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
            if (sortBy === 'name-desc') return (b.name || '').localeCompare(a.name || '');
            if (sortBy === 'price-high') return (Number(b.price) || 0) - (Number(a.price) || 0);
            if (sortBy === 'price-low') return (Number(a.price) || 0) - (Number(b.price) || 0);
            if (sortBy === 'duration-long') return (Number(b.duration) || 0) - (Number(a.duration) || 0);
            if (sortBy === 'duration-short') return (Number(a.duration) || 0) - (Number(b.duration) || 0);
            return (new Date(b.updated_at || b.created_at || 0)).getTime() - (new Date(a.updated_at || a.created_at || 0)).getTime();
        });

        return collection;
    }, [liveServices, quickSearch, statusFilter, complexityFilter, categoryFilter, sortBy]);

    const visibleSelectedIds = useMemo(() => {
        const visibleSet = new Set(filteredServices.map((item) => item.id));
        return selectedIds.filter((id) => visibleSet.has(id));
    }, [filteredServices, selectedIds]);

    const allVisibleSelected = filteredServices.length > 0 && visibleSelectedIds.length === filteredServices.length;
    const hasFilter = quickSearch || statusFilter !== 'all' || complexityFilter !== 'all' || categoryFilter !== 'all' || sortBy !== 'latest';

    const clearFilters = () => {
        setQuickSearch('');
        setStatusFilter('all');
        setComplexityFilter('all');
        setCategoryFilter('all');
        setSortBy('latest');
    };

    const toggleSelect = (serviceId) => {
        setSelectedIds((prev) => (prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]));
    };

    const toggleSelectAllVisible = () => {
        if (allVisibleSelected) {
            const visibleSet = new Set(filteredServices.map((item) => item.id));
            setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
            return;
        }

        const merged = new Set([...selectedIds, ...filteredServices.map((item) => item.id)]);
        setSelectedIds(Array.from(merged));
    };

    const runBulkStatus = (status) => {
        if (pendingAction) return;
        if (selectedIds.length === 0) {
            toast.error('Pilih layanan terlebih dahulu.');
            return;
        }

        setPendingAction(`bulk-${status}`);
        router.post(
            route('services.bulk-status'),
            { ids: selectedIds, status },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedIds([]);
                    toast.success(`Status ${selectedIds.length} layanan berhasil diperbarui.`);
                    router.reload();
                },
                onError: () => {
                    toast.error('Gagal memperbarui status layanan.');
                },
                onFinish: () => setPendingAction(null),
            }
        );
    };

    const runBulkDelete = async () => {
        if (pendingAction) return;
        if (selectedIds.length === 0) {
            toast.error('Pilih layanan terlebih dahulu.');
            return;
        }

        if (!(await confirmAction(`Hapus ${selectedIds.length} layanan terpilih? Aksi ini tidak bisa dibatalkan.`, { danger: true, confirmText: 'Ya, Hapus' }))) {
            return;
        }

        setPendingAction('bulk-delete');
        router.post(
            route('services.bulk-delete'),
            { ids: selectedIds },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedIds([]);
                    toast.success('Bulk delete diproses.');
                    router.reload();
                },
                onError: () => {
                    toast.error('Bulk delete gagal dijalankan.');
                },
                onFinish: () => setPendingAction(null),
            }
        );
    };

    const downloadFile = (filename, content, mimeType) => {
        const blob = new Blob([content], { type: mimeType });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    };

    const buildExportRows = () => {
        return filteredServices.map((item, index) => ({
            no: index + 1,
            code: item.code || `SVC-${item.id}`,
            name: item.name || '',
            category: item.category?.name || '-',
            price: Number(item.price) || 0,
            duration: Number(item.duration) || 0,
            complexity: complexityBadge[item.complexity_level]?.label || item.complexity_level || '-',
            status: statusBadge[item.status]?.label || item.status || '-',
            description: item.description || '',
        }));
    };

    const exportCsv = () => {
        const rows = buildExportRows();
        if (rows.length === 0) {
            toast.error('Tidak ada data untuk diekspor.');
            return;
        }

        const header = ['No', 'Kode', 'Nama Layanan', 'Kategori', 'Harga', 'Durasi (menit)', 'Kompleksitas', 'Status', 'Deskripsi'];
        const body = rows.map((row) => [
            row.no,
            row.code,
            row.name,
            row.category,
            row.price,
            row.duration,
            row.complexity,
            row.status,
            row.description.replace(/\n/g, ' '),
        ]);

        const escapeCsv = (value) => `"${String(value).replace(/"/g, '""')}"`;
        const csvContent = [header, ...body].map((line) => line.map(escapeCsv).join(',')).join('\n');

        downloadFile(`services-export-${new Date().toISOString().slice(0, 10)}.csv`, csvContent, 'text/csv;charset=utf-8;');
        toast.success('Export CSV berhasil dibuat.');
    };

    const exportExcel = () => {
        const rows = buildExportRows();
        if (rows.length === 0) {
            toast.error('Tidak ada data untuk diekspor.');
            return;
        }

        const header = ['No', 'Kode', 'Nama Layanan', 'Kategori', 'Harga', 'Durasi (menit)', 'Kompleksitas', 'Status', 'Deskripsi'];
        const tableRows = rows
            .map((row) => [
                row.no,
                row.code,
                row.name,
                row.category,
                row.price,
                row.duration,
                row.complexity,
                row.status,
                row.description,
            ])
            .map((line) => `<tr>${line.map((cell) => `<td>${String(cell).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>`).join('')}</tr>`)
            .join('');

        const html = `
<table>
    <thead><tr>${header.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${tableRows}</tbody>
</table>`;

        downloadFile(`services-export-${new Date().toISOString().slice(0, 10)}.xls`, html, 'application/vnd.ms-excel;charset=utf-8;');
        toast.success('Ekspor Excel berhasil dibuat.');
    };

    const submitQuickCreate = (e) => {
        e.preventDefault();

        postQuickService(route('services.store'), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Layanan berhasil ditambahkan.');
                setShowQuickCreate(false);
                resetQuickForm();
            },
            onError: () => {
                toast.error('Gagal menambahkan layanan. Cek input wajib.');
            },
        });
    };

    return (
        <>
            <Head title="Daftar Layanan" />

            <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Layanan Bengkel</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Kelola katalog jasa, harga, durasi, dan status layanan.</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1">
                            <button
                                onClick={() => setViewMode('grid')}
                                aria-label="Tampilan kartu"
                                aria-pressed={viewMode === 'grid'}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                title="Tampilan kartu"
                            >
                                <IconLayoutGrid size={18} />
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                aria-label="Tampilan daftar"
                                aria-pressed={viewMode === 'list'}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'list' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                title="Tampilan daftar"
                            >
                                <IconList size={18} />
                            </button>
                        </div>
                        <Search route={route('services.index')} />
                        <button
                            type="button"
                            onClick={() => setShowQuickCreate(true)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconCirclePlus size={18} />
                            Tambah Cepat
                        </button>
                        <Link
                            href={route('service-categories.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconCategory2 size={18} />
                            Kategori Layanan
                        </Link>
                        <Button type="link" href={route('services.create')} icon={<IconCirclePlus size={18} />} label="Tambah Layanan" />
                    </div>
                </div>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <StatCard title="Total Layanan" value={computedSummary.total} icon={<IconCategory size={20} />} tone="primary" />
                    <StatCard title="Status Aktif" value={computedSummary.active} icon={<IconChecks size={20} />} tone="success" />
                    <StatCard title="Status Nonaktif" value={computedSummary.inactive} icon={<IconX size={20} />} tone="slate" />
                    <StatCard title="Rata-rata Harga" value={formatCurrency(computedSummary.avgPrice)} icon={<IconCurrencyDollar size={20} />} tone="warning" />
                </div>
            </div>

            <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <IconAdjustmentsHorizontal size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Filter dan Urutan</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={exportCsv} type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <IconDownload size={16} /> Ekspor CSV
                        </button>
                        <button onClick={exportExcel} type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <IconDownload size={16} /> Ekspor Excel
                        </button>
                        <div className="relative w-full xl:w-80">
                            <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                value={quickSearch}
                                onChange={(e) => setQuickSearch(e.target.value)}
                                type="text"
                                placeholder="Cari nama, deskripsi, kategori, atau kode"
                                aria-label="Cari layanan"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    <select aria-label="Filter status layanan" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                        <option value="all">Semua Status</option>
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                    </select>

                    <select aria-label="Filter kompleksitas layanan" value={complexityFilter} onChange={(e) => setComplexityFilter(e.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                        <option value="all">Semua Kompleksitas</option>
                        <option value="simple">Sederhana</option>
                        <option value="medium">Menengah</option>
                        <option value="complex">Kompleks</option>
                    </select>

                    <select aria-label="Filter kategori layanan" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                        <option value="all">Semua Kategori</option>
                        {categoryOptions.map((category) => (
                            <option key={category.id} value={String(category.id)}>{category.name}</option>
                        ))}
                    </select>

                    <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                            <IconArrowsSort size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <select aria-label="Urutkan layanan" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                {sortOptions.map((option) => (
                                    <option key={option.key} value={option.key}>{option.label}</option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Reset Filter
                        </button>
                    </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        <IconBolt size={14} />
                        Menampilkan {filteredServices.length} dari {liveServices.length} layanan
                    </span>
                    {hasFilter && <span className="font-medium text-primary-700 dark:text-primary-300">Filter aktif</span>}
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                            <input
                                type="checkbox"
                                checked={allVisibleSelected}
                                onChange={toggleSelectAllVisible}
                                className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            />
                            Pilih semua hasil filter
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{selectedIds.length} terpilih</span>
                            <button type="button" onClick={() => runBulkStatus('active')} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg bg-success-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-success-700 disabled:cursor-not-allowed disabled:opacity-50">{pendingAction === 'bulk-active' ? 'Memproses...' : 'Set Aktif'}</button>
                            <button type="button" onClick={() => runBulkStatus('inactive')} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">{pendingAction === 'bulk-inactive' ? 'Memproses...' : 'Set Nonaktif'}</button>
                            <button type="button" onClick={runBulkDelete} disabled={!!pendingAction} className="inline-flex min-h-10 items-center rounded-lg bg-danger-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-danger-700 disabled:cursor-not-allowed disabled:opacity-50">{pendingAction === 'bulk-delete' ? 'Menghapus...' : 'Hapus Terpilih'}</button>
                        </div>
                    </div>
                </div>
            </div>

            {filteredServices.length > 0 ? (
                <>
                    {viewMode === 'grid' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredServices.map((service) => (
                                    <ServiceCard
                                        key={service.id}
                                        service={service}
                                        checked={selectedIds.includes(service.id)}
                                        onToggle={toggleSelect}
                                        isHighlighted={false}
                                    />
                            ))}
                        </div>
                    ) : (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60">
                                            <th scope="col" className="px-4 py-3 text-left"><input type="checkbox" aria-label="Pilih semua layanan hasil filter" checked={allVisibleSelected} onChange={toggleSelectAllVisible} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500" /></th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">No</th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Nama Layanan</th>
                                            <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Kategori</th>
                                            <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Harga</th>
                                            <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Durasi</th>
                                            <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Kompleksitas</th>
                                            <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Status</th>
                                            <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {filteredServices.map((service, idx) => {
                                            const complexity = complexityBadge[service.complexity_level] || complexityBadge.simple;
                                            const status = statusBadge[service.status] || statusBadge.active;

                                            return (
                                                <tr key={service.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedIds.includes(service.id)}
                                                            onChange={() => toggleSelect(service.id)}
                                                            aria-label={`Pilih layanan ${service.name}`}
                                                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-400">{idx + 1}</td>
                                                    <td className="px-4 py-4">
                                                        <div className="text-sm font-medium text-slate-900 dark:text-slate-50">{service.name}</div>
                                                        {service.description && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{service.description}</div>}
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Kode: {service.code || `SVC-${service.id}`}</div>
                                                    </td>
                                                    <td className="px-4 py-4 whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                                            <IconTool size={14} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                                                            <span>{service.category?.name || '-'}</span>
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(service.price)}</td>
                                                    <td className="px-4 py-4 text-center text-sm tabular-nums text-slate-600 dark:text-slate-400">{service.duration} menit</td>
                                                    <td className="px-4 py-4 text-center">
                                                        <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${complexity.class}`}>
                                                            {complexity.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-center">
                                                        <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${status.class}`}>
                                                            {status.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Link href={route('services.edit', service.id)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                                <IconPencilCog size={14} className="mr-1" /> Edit
                                                            </Link>
                                                            <Button type="delete" icon={<IconTrash size={14} />} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-1.5 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('services.destroy', service.id)} label="Hapus" />
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                        <IconDatabaseOff size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{liveServices.length === 0 ? 'Belum ada layanan' : 'Tidak ada layanan yang cocok'}</h3>
                    <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">{liveServices.length === 0 ? 'Tambahkan layanan pertama agar bisa dipilih pada order servis.' : 'Tidak ada layanan untuk filter ini. Reset filter untuk melihat semua layanan.'}</p>
                    {liveServices.length === 0 ? (
                        <Button type="link" href={route('services.create')} icon={<IconCirclePlus size={18} />} label="Tambah Layanan Pertama" />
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

            {services.last_page > 1 && <Pagination links={services.links} />}

            <Modal title="Tambah Layanan Cepat" show={showQuickCreate} maxWidth="lg" onClose={() => setShowQuickCreate(false)}>
                <form onSubmit={submitQuickCreate} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Kategori *</label>
                            <select
                                value={quickData.service_category_id}
                                onChange={(e) => setQuickData('service_category_id', e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="">Pilih kategori</option>
                                {categoryOptions.map((category) => (
                                    <option key={category.id} value={category.id}>{category.icon} {category.name}</option>
                                ))}
                            </select>
                            {quickErrors.service_category_id && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.service_category_id}</p>}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nama Layanan *</label>
                            <input
                                value={quickData.name}
                                onChange={(e) => setQuickData('name', e.target.value)}
                                type="text"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Contoh: Ganti Oli"
                            />
                            {quickErrors.name && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.name}</p>}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Deskripsi</label>
                        <textarea
                            value={quickData.description}
                            onChange={(e) => setQuickData('description', e.target.value)}
                            rows={2}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Harga (Rp) *</label>
                            <input
                                value={quickData.price}
                                onChange={(e) => setQuickData('price', e.target.value)}
                                type="number"
                                min="0"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            {quickErrors.price && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.price}</p>}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Durasi (menit) *</label>
                            <input
                                value={quickData.duration}
                                onChange={(e) => setQuickData('duration', e.target.value)}
                                type="number"
                                min="1"
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            {quickErrors.duration && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{quickErrors.duration}</p>}
                        </div>
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Kompleksitas *</label>
                            <select value={quickData.complexity_level} onChange={(e) => setQuickData('complexity_level', e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                <option value="simple">Sederhana</option>
                                <option value="medium">Menengah</option>
                                <option value="complex">Kompleks</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Status *</label>
                            <select value={quickData.status} onChange={(e) => setQuickData('status', e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                <option value="active">Aktif</option>
                                <option value="inactive">Nonaktif</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                        <button type="button" onClick={() => setShowQuickCreate(false)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                        <button type="submit" disabled={quickProcessing} className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            {quickProcessing ? 'Menyimpan...' : 'Simpan Layanan'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
export default Index;


