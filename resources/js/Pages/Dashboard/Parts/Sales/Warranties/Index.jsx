import React, { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import {
    IconShieldCheck,
    IconSearch,
    IconFilter,
    IconRefresh,
    IconAlertTriangle,
    IconCheck,
    IconClock,
    IconX,
    IconReceipt,
    IconDownload,
    IconTool,
    IconCar,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';

const statusConfig = {
    active: {
        label: 'Aktif',
        badgeClass: 'bg-success-100 text-success-700 border-success-200 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
    expiring: {
        label: 'Akan Habis',
        badgeClass: 'bg-warning-100 text-warning-700 border-warning-200 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    },
    expired: {
        label: 'Kedaluwarsa',
        badgeClass: 'bg-danger-100 text-danger-700 border-danger-200 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    },
    claimed: {
        label: 'Sudah Diklaim',
        badgeClass: 'bg-primary-100 text-primary-700 border-primary-200 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    },
};

function formatDate(value) {
    if (!value) return '-';
    return new Date(value).toLocaleDateString('id-ID', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

function sourceLabel(sourceType) {
    if ((sourceType || '').includes('PartSale')) return 'Penjualan Sparepart';
    if ((sourceType || '').includes('ServiceOrder')) return 'Service Order';
    return '-';
}

export default function Index({ warranties, summary, filters, customers = [], vehicles = [], mechanics = [] }) {
    const { auth } = usePage().props;
    const canClaimPartSale = Boolean(auth?.super || auth?.permissions?.['part-sales-warranty-claim']);
    const canClaimServiceOrder = Boolean(auth?.super || auth?.permissions?.['service-orders-update']);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });
    const currentFilters = {
        search: filters?.search || '',
        warranty_status: filters?.warranty_status || 'all',
        source_type: filters?.source_type || 'all',
        item_type: filters?.item_type || 'all',
        customer_id: filters?.customer_id || '',
        vehicle_id: filters?.vehicle_id || '',
        mechanic_id: filters?.mechanic_id || '',
        date_from: filters?.date_from || '',
        date_to: filters?.date_to || '',
        expiring_in_days: Number(filters?.expiring_in_days || 30),
    };


    const statusOptions = [
        { value: 'all', label: 'Semua' },
        { value: 'active', label: 'Aktif' },
        { value: 'expiring', label: 'Akan Habis' },
        { value: 'expired', label: 'Kedaluwarsa' },
        { value: 'claimed', label: 'Sudah Diklaim' },
    ];

    const cards = useMemo(() => ([
        {
            key: 'all',
            title: 'Total Garansi',
            value: summary?.all || 0,
            icon: IconShieldCheck,
                    },
        {
            key: 'active',
            title: 'Garansi Aktif',
            value: summary?.active || 0,
            icon: IconCheck,
                    },
        {
            key: 'expiring',
            title: 'Akan Kedaluwarsa',
            value: summary?.expiring || 0,
            icon: IconClock,
                    },
        {
            key: 'expired',
            title: 'Sudah Kedaluwarsa',
            value: summary?.expired || 0,
            icon: IconAlertTriangle,
                    },
        {
            key: 'claimed',
            title: 'Sudah Diklaim',
            value: summary?.claimed || 0,
            icon: IconReceipt,
                    },
    ]), [summary]);

    const applyFilters = (nextFilters) => {
        router.get(route('part-sales.warranties.index'), {
            search: nextFilters.search,
            warranty_status: nextFilters.warranty_status,
            source_type: nextFilters.source_type,
            item_type: nextFilters.item_type,
            customer_id: nextFilters.customer_id,
            vehicle_id: nextFilters.vehicle_id,
            mechanic_id: nextFilters.mechanic_id,
            date_from: nextFilters.date_from,
            date_to: nextFilters.date_to,
            expiring_in_days: nextFilters.expiring_in_days,
        }, {
            preserveScroll: true,
            preserveState: true,
            replace: true,
        });
    };

    const handleClaim = (item) => {
        const key = `${item.id}:claim`;
        if (pendingActions.has(key)) return;
        const notes = window.prompt('Catatan klaim garansi (opsional):') || '';

        if ((item.source_type || '').includes('PartSale')) {
            addPending(key);
            router.post(route('part-sales.details.claim-warranty', {
                partSale: item.source_id,
                detail: item.source_detail_id,
            }), {
                warranty_claim_notes: notes,
            }, {
                preserveScroll: true,
                onSuccess: () => toast.success('Klaim garansi berhasil dicatat'),
                onError: (errors) => toast.error(errors?.error || 'Gagal mencatat klaim garansi'),
                onFinish: () => clearPending(key),
            });
            return;
        }

        if ((item.source_type || '').includes('ServiceOrder')) {
            addPending(key);
            router.post(route('service-orders.details.claim-warranty', {
                id: item.source_id,
                detailId: item.source_detail_id,
            }), {
                claim_notes: notes,
            }, {
                preserveScroll: true,
                onSuccess: () => toast.success('Klaim garansi berhasil dicatat'),
                onError: (errors) => toast.error(errors?.error || 'Gagal mencatat klaim garansi'),
                onFinish: () => clearPending(key),
            });
            return;
        }

        toast.error('Sumber klaim tidak dikenali');
    };

    const handleExport = () => {
        const url = route('part-sales.warranties.export', {
            search: currentFilters.search,
            warranty_status: currentFilters.warranty_status,
            source_type: currentFilters.source_type,
            item_type: currentFilters.item_type,
            customer_id: currentFilters.customer_id,
            vehicle_id: currentFilters.vehicle_id,
            mechanic_id: currentFilters.mechanic_id,
            date_from: currentFilters.date_from,
            date_to: currentFilters.date_to,
            expiring_in_days: currentFilters.expiring_in_days,
        });

        window.location.href = url;
    };

    return (
        <>
            <Head title="Manajemen Garansi" />

            <div className="min-h-screen -m-6 p-4 sm:p-5 lg:p-6 space-y-6">
                <div className="rounded-xl shadow-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                    <div className="px-6 py-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-3">
                                <IconShieldCheck size={24} className="text-slate-500 dark:text-slate-400" />
                                Manajemen Garansi Terpadu
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Pantau garansi penjualan sparepart dan service order dari satu halaman.</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <Link
                                href={route('part-sales.index')}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium shadow-sm border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                            >
                                <IconReceipt size={16} /> Transaksi
                            </Link>
                            <button
                                type="button"
                                onClick={handleExport}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconDownload size={16} /> Ekspor CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => applyFilters(currentFilters)}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium shadow-sm border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                            >
                                <IconRefresh size={16} /> Muat Ulang
                            </button>
                        </div>
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {cards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <button
                                key={card.key}
                                type="button"
                                onClick={() => applyFilters({ ...currentFilters, warranty_status: card.key === 'all' ? 'all' : card.key })}
                                aria-pressed={currentFilters.warranty_status === card.key}
                                className={`rounded-xl border p-4 text-left shadow-sm transition-colors ${currentFilters.warranty_status === card.key ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-400 dark:bg-primary-950/40 dark:ring-primary-400' : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'}`}
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{card.title}</span>
                                    <Icon size={18} className="text-slate-500 dark:text-slate-400" />
                                </div>
                                <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{card.value}</div>
                            </button>
                        );
                    })}
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800">
                        <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-50">
                            <IconFilter size={16} className="text-slate-500 dark:text-slate-400" /> Filter Garansi
                        </h2>
                    </div>
                    <div className="p-5 grid gap-4 md:grid-cols-12">
                        <div className="md:col-span-4">
                            <label htmlFor="warranty-search" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Cari</label>
                            <div className="relative mt-1">
                                <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    type="text"
                                    id="warranty-search"
                                    value={currentFilters.search}
                                    onChange={(e) => applyFilters({ ...currentFilters, search: e.target.value })}
                                    placeholder="Nomor referensi, item, atau pelanggan"
                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm placeholder-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                />
                            </div>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-source" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Sumber</label>
                            <select
                                id="warranty-source"
                                    value={currentFilters.source_type}
                                onChange={(e) => applyFilters({ ...currentFilters, source_type: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="all">Semua</option>
                                <option value="part_sale">Penjualan Sparepart</option>
                                <option value="service_order">Service Order</option>
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-item-type" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Tipe Item</label>
                            <select
                                id="warranty-item-type"
                                    value={currentFilters.item_type}
                                onChange={(e) => applyFilters({ ...currentFilters, item_type: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="all">Semua</option>
                                <option value="part">Sparepart</option>
                                <option value="service">Layanan</option>
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Status</label>
                            <select
                                id="warranty-status"
                                    value={currentFilters.warranty_status}
                                onChange={(e) => applyFilters({ ...currentFilters, warranty_status: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                {statusOptions.map((option) => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-expiring" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Akan Kedaluwarsa (hari)</label>
                            <input
                                type="number"
                                min="1"
                                max="365"
                                id="warranty-expiring"
                                    value={currentFilters.expiring_in_days}
                                onChange={(e) => applyFilters({ ...currentFilters, expiring_in_days: Number(e.target.value) || 30 })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>

                        <div className="md:col-span-3">
                            <label htmlFor="warranty-customer" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Pelanggan</label>
                            <select
                                id="warranty-customer"
                                    value={currentFilters.customer_id}
                                onChange={(e) => applyFilters({ ...currentFilters, customer_id: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="">Semua Pelanggan</option>
                                {customers.map((customer) => (
                                    <option key={customer.id} value={customer.id}>{customer.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-3">
                            <label htmlFor="warranty-vehicle" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Kendaraan</label>
                            <select
                                id="warranty-vehicle"
                                    value={currentFilters.vehicle_id}
                                onChange={(e) => applyFilters({ ...currentFilters, vehicle_id: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="">Semua Kendaraan</option>
                                {vehicles.map((vehicle) => (
                                    <option key={vehicle.id} value={vehicle.id}>
                                        {vehicle.plate_number} {vehicle.brand} {vehicle.model}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-mechanic" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Mekanik</label>
                            <select
                                id="warranty-mechanic"
                                    value={currentFilters.mechanic_id}
                                onChange={(e) => applyFilters({ ...currentFilters, mechanic_id: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="">Semua Mekanik</option>
                                {mechanics.map((mechanic) => (
                                    <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-from" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Tanggal Mulai</label>
                            <input
                                type="date"
                                id="warranty-from"
                                    value={currentFilters.date_from}
                                onChange={(e) => applyFilters({ ...currentFilters, date_from: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="warranty-to" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Tanggal Akhir</label>
                            <input
                                type="date"
                                id="warranty-to"
                                    value={currentFilters.date_to}
                                onChange={(e) => applyFilters({ ...currentFilters, date_to: e.target.value })}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>

                        <div className="md:col-span-12 flex justify-end">
                            <button
                                type="button"
                                onClick={() => applyFilters({
                                    search: '', warranty_status: 'all', source_type: 'all', item_type: 'all',
                                    customer_id: '', vehicle_id: '', mechanic_id: '', date_from: '', date_to: '', expiring_in_days: 30,
                                })}
                                className="h-10 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-200 px-4 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                <IconX size={16} /> Atur Ulang
                            </button>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                                <tr>
                                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Sumber</th>
                                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Pelanggan / Kendaraan</th>
                                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Item</th>
                                    <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Periode</th>
                                    <th scope="col" className="px-5 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                                    <th scope="col" className="px-5 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {warranties?.data?.length > 0 ? warranties.data.map((item) => {
                                    const conf = statusConfig[item.resolved_status] || statusConfig.active;
                                    const canClaim = item.resolved_status === 'active'
                                        && ((item.source_type || '').includes('ServiceOrder') ? canClaimServiceOrder : canClaimPartSale);

                                    return (
                                        <tr key={item.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="px-5 py-4">
                                                <div className="font-semibold text-slate-900 dark:text-slate-50">{item.reference_number || '-'}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{sourceLabel(item.source_type)} • {formatDate(item.source_date)}</div>
                                            </td>
                                            <td className="px-5 py-4">
                                                <div className="font-semibold text-slate-900 dark:text-slate-50">{item.customer_name || '-'}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
                                                    <span className="inline-flex items-center gap-1"><IconCar size={12} /> {item.vehicle_label || '-'}</span>
                                                    {(item.source_type || '').includes('ServiceOrder') && (
                                                        <span className="inline-flex items-center gap-1"><IconTool size={12} /> {item.mechanic_name || '-'}</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-4">
                                                <div className="font-semibold text-slate-900 dark:text-slate-50">{item.item_name || '-'}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                    {(item.item_type || '').toLowerCase() === 'service' ? 'Layanan' : 'Sparepart'} {item.item_number && item.item_number !== '-' ? `• ${item.item_number}` : ''}
                                                </div>
                                            </td>
                                            <td className="px-5 py-4 text-right">
                                                <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{item.warranty_period_days || 0} hari</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                    {formatDate(item.warranty_start_date)} - {formatDate(item.warranty_end_date)}
                                                </div>
                                            </td>
                                            <td className="px-5 py-4 text-center">
                                                <span className={`inline-flex items-center rounded-md border px-3 py-1 text-xs font-semibold ${conf.badgeClass}`}>
                                                    {conf.label}
                                                </span>
                                                {item.claimed_at && (
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                                        Klaim: {formatDate(item.claimed_at)}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-5 py-4 text-center">
                                                {canClaim ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleClaim(item)}
                                                        disabled={pendingActions.has(`${item.id}:claim`)}
                                                        className="inline-flex min-h-10 items-center gap-1 rounded-md border border-primary-200 bg-white px-3 py-1.5 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-primary-800 dark:bg-slate-900 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                                    >
                                                        <IconShieldCheck size={14} /> {pendingActions.has(`${item.id}:claim`) ? 'Memproses...' : 'Klaim'}
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-slate-500 dark:text-slate-400">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                }) : (
                                    <tr>
                                        <td colSpan="6" className="px-5 py-12 text-center">
                                            <IconShieldCheck size={48} className="mx-auto mb-4 text-slate-300 dark:text-slate-600" />
                                            <p className="font-medium text-slate-900 dark:text-slate-50">Tidak ada garansi yang cocok</p>
                                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Coba longgarkan atau atur ulang filter di atas.</p>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800">
                        <Pagination links={warranties?.links || []} align="right" />
                    </div>
                </div>
            </div>
        </>
    );
}


