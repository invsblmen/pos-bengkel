import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import {
    IconArrowLeft,
    IconPencil,
    IconPackage,
    IconTrendingUp,
    IconTrendingDown,
    IconHistory,
    IconAlertCircle,
    IconCurrencyDollar,
    IconTruck,
    IconCategory,
    IconBarcode,
    IconMapPin,
    IconBox,
    IconFileText,
    IconCalendar,
    IconSearch,
    IconX,
    IconFilter,
    IconTool,
    IconExternalLink,
} from '@tabler/icons-react';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatPrice } from '@/Utils/format';

export default function Show({ part, stock_history, can }) {
    const [livePart, setLivePart] = useState(part);
    const [dateFilter, setDateFilter] = useState('all');
    const [typeFilter, setTypeFilter] = useState('all');
    const [directionFilter, setDirectionFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => setLivePart(part), [part]);

    const currentData = livePart || part;


    const formatDateTime = (dateString) => (dateString ? toDisplayDateTime(dateString) : '-');

    const getTransactionRoute = (movement) => {
        if (!movement.reference_type || !movement.reference_id) return null;

        const referenceType = movement.reference_type.split('\\').pop();

        const routeMap = {
            'ServiceOrder': 'service-orders.show',
            'PartPurchase': 'part-purchases.show',            'PartSale': 'part-sales.show',            // Add more mappings as needed
        };

        const routeName = routeMap[referenceType];

        try {
            return routeName ? route(routeName, movement.reference_id) : null;
        } catch (e) {
            return null;
        }
    };

    const getMovementColor = (type, reference_type) => {
        // Service order diberi warna aksen
        if (reference_type && reference_type.includes('ServiceOrder')) {
            return 'text-primary-700 dark:text-primary-300';
        }

        if (type === 'in' || type === 'purchase' || type === 'adjustment_in') {
            return 'text-success-700 dark:text-success-300';
        }
        return 'text-danger-700 dark:text-danger-300';
    };

    const getMovementIcon = (type, reference_type) => {
        // Service order diberi ikon khusus
        if (reference_type && reference_type.includes('ServiceOrder')) {
            return <IconTool size={18} className="text-slate-500 dark:text-slate-400" />;
        }

        if (type === 'in' || type === 'purchase' || type === 'adjustment_in') {
            return <IconTrendingUp size={18} className="text-success-700 dark:text-success-300" />;
        }
        return <IconTrendingDown size={18} className="text-danger-700 dark:text-danger-300" />;
    };

    const getMovementLabel = (movement) => {
        // Label service order
        if (movement.reference_type && movement.reference_type.includes('ServiceOrder')) {
            return 'Service Order';
        }

        const labels = {
            'in': 'Stok Masuk',
            'out': 'Stok Keluar',
            'purchase': 'Pembelian',
            'sale': 'Penjualan',
            'adjustment_in': 'Penyesuaian (+)',
            'adjustment_out': 'Penyesuaian (-)',
            'return': 'Retur',
        };
        return labels[movement.type] || movement.type;
    };

    const filteredHistory = useMemo(() => {
        if (!stock_history?.data) return [];

        let filtered = stock_history.data;

        // Saring menurut jenis
        if (typeFilter !== 'all') {
            if (typeFilter === 'service_order') {
                // Filter for Service Order (type 'out' with ServiceOrder reference)
                filtered = filtered.filter(item =>
                    item.type === 'out' &&
                    item.reference_type &&
                    item.reference_type.includes('ServiceOrder')
                );
            } else {
                filtered = filtered.filter(item => item.type === typeFilter);
            }
        }

        // Saring menurut arah masuk/keluar
        if (directionFilter !== 'all') {
            if (directionFilter === 'in') {
                filtered = filtered.filter(item => ['in', 'purchase', 'adjustment_in', 'return'].includes(item.type));
            } else if (directionFilter === 'out') {
                filtered = filtered.filter(item => ['out', 'sale', 'adjustment_out'].includes(item.type));
            }
        }

        // Saring menurut rentang tanggal
        if (dateFilter !== 'all') {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            filtered = filtered.filter(item => {
                const itemDate = new Date(item.created_at);

                switch(dateFilter) {
                    case 'today':
                        return itemDate >= today;
                    case 'week':
                        const weekAgo = new Date(today);
                        weekAgo.setDate(weekAgo.getDate() - 7);
                        return itemDate >= weekAgo;
                    case 'month':
                        const monthAgo = new Date(today);
                        monthAgo.setMonth(monthAgo.getMonth() - 1);
                        return itemDate >= monthAgo;
                    case 'year':
                        const yearAgo = new Date(today);
                        yearAgo.setFullYear(yearAgo.getFullYear() - 1);
                        return itemDate >= yearAgo;
                    default:
                        return true;
                }
            });
        }

        // Saring menurut kata pencarian
        if (searchQuery.trim() !== '') {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(item => {
                const notes = (item.notes || '').toLowerCase();
                const reference = (item.reference_type || '').toLowerCase();
                const user = (item.user?.name || '').toLowerCase();
                return notes.includes(query) || reference.includes(query) || user.includes(query);
            });
        }

        return filtered;
    }, [stock_history, typeFilter, directionFilter, dateFilter, searchQuery]);

    const stockStatusColor = () => {
        if (part.stock <= 0) return 'text-danger-700 dark:text-danger-300';
        if (part.stock <= part.minimal_stock) return 'text-warning-700 dark:text-warning-300';
        return 'text-success-700 dark:text-success-300';
    };

    const stockStatusBadge = () => {
        if (part.stock <= 0) {
            return <span className="inline-flex items-center gap-1 rounded-md border border-danger-200 bg-danger-100 px-3 py-1 text-xs font-semibold text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300">Habis</span>;
        }
        if (part.stock <= part.minimal_stock) {
            return <span className="inline-flex items-center gap-1 rounded-md border border-warning-200 bg-warning-100 px-3 py-1 text-xs font-semibold text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300">Stok Rendah</span>;
        }
        return <span className="inline-flex items-center gap-1 rounded-md border border-success-200 bg-success-100 px-3 py-1 text-xs font-semibold text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300">Tersedia</span>;
    };

    return (
        <>
            <Head title={`Sparepart ${currentData.name}`} />

            <div className="space-y-6">
                {/* Header halaman */}
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {currentData.name}
                        </h1>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                            {(currentData.display_code || currentData.part_number || currentData.local_code) && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    <IconBox size={16} /> {currentData.display_code || currentData.part_number || currentData.local_code}
                                </span>
                            )}
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {currentData.status === 'active' || !currentData.status ? 'Aktif' : 'Nonaktif'}
                            </span>
                            {stockStatusBadge()}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link
                            href={route('parts.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium shadow-sm transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={18} />
                            Kembali
                        </Link>
                        {can?.update && <Link
                            href={route('parts.edit', part.id)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconPencil size={18} />
                            Edit Sparepart
                        </Link>}
                    </div>
                </div>

                {/* Kartu ringkasan */}
                <div className="grid gap-4 md:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Stok Saat Ini</p>
                            <IconPackage size={18} className="text-slate-500 dark:text-slate-400" />
                        </div>
                        <p className={`mt-3 text-2xl font-semibold tracking-tight tabular-nums ${stockStatusColor()}`}>{part.stock || 0}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Stok minimal: {part.minimal_stock || 0}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Harga Beli</p>
                            <IconCurrencyDollar size={18} className="text-slate-500 dark:text-slate-400" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(part.buy_price)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Per unit</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Harga Jual</p>
                            <IconCurrencyDollar size={18} className="text-slate-500 dark:text-slate-400" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(part.sell_price)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Per unit</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Total Transaksi</p>
                            <IconHistory size={18} className="text-slate-500 dark:text-slate-400" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{stock_history?.total || 0}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Riwayat mutasi</p>
                    </div>
                </div>

                {/* Informasi */}
                <div className="grid gap-6 lg:grid-cols-3">
                    {/* Informasi dasar */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconBox size={20} className="text-slate-500 dark:text-slate-400" />
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Informasi Dasar</h2>
                        </div>
                        <div className="space-y-3 text-sm">
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">{part.part_number ? 'Kode Part' : 'Kode Lokal'}</p>
                                <p className="font-semibold font-mono text-slate-900 dark:text-slate-50">{part.display_code || part.part_number || part.local_code || '-'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Alias Pasaran</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.aliases?.length > 0 ? part.aliases.map((a) => a.alias).join(', ') : '-'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Barcode</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.barcode || '-'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Kategori</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.categories?.length > 0 ? part.categories.map((c) => c.name).join(', ') : (part.category?.name || '-')}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Kesesuaian Tipe Motor</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.vehicle_types?.length > 0 ? part.vehicle_types.map((t) => t.label || `${t.brand} ${t.model}`).join(', ') : 'Universal / belum tercatat'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Lokasi Rak</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.rack_location || '-'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Status</p>
                                <p className="font-semibold text-slate-900 dark:text-slate-50">{part.status === 'active' || !part.status ? 'Aktif' : 'Nonaktif'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Supplier */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconTruck size={20} className="text-slate-500 dark:text-slate-400" />
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Supplier</h2>
                        </div>
                        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                            {part.supplier ? (
                                <>
                                    <div>
                                        <p className="text-slate-500 dark:text-slate-400">Nama</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{part.supplier.name}</p>
                                    </div>
                                    {part.supplier.phone && (
                                        <div>
                                            <p className="text-slate-500 dark:text-slate-400">Telepon</p>
                                            <p className="font-semibold text-slate-900 dark:text-slate-50">{part.supplier.phone}</p>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className="text-slate-500">Tidak ada supplier</p>
                            )}
                        </div>
                    </div>

                    {/* Deskripsi */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconFileText size={20} className="text-slate-500 dark:text-slate-400" />
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Deskripsi</h2>
                        </div>
                        <div className="text-sm text-slate-700 dark:text-slate-300">
                            {part.description || <span className="text-slate-500">Tidak ada deskripsi</span>}
                        </div>
                    </div>
                </div>

                {/* Riwayat stok */}
                <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-200 p-6 dark:border-slate-800">
                        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <IconHistory size={20} className="text-slate-500 dark:text-slate-400" />
                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Riwayat Stok</h2>
                                </div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Riwayat keluar masuk sparepart {filteredHistory.length > 0 && `(${filteredHistory.length} data)`}
                                </p>
                            </div>
                            {(typeFilter !== 'all' || directionFilter !== 'all' || dateFilter !== 'all' || searchQuery !== '') && (
                                <button
                                    onClick={() => {
                                        setTypeFilter('all');
                                        setDirectionFilter('all');
                                        setDateFilter('all');
                                        setSearchQuery('');
                                    }}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconX size={16} />
                                    Atur Ulang Filter
                                </button>
                            )}
                        </div>

                        {/* Filter riwayat */}
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {/* Pencarian */}
                            <div className="relative">
                                <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    aria-label="Cari riwayat stok" placeholder="Cari catatan, pengguna..."
                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>

                            {/* Filter arah */}
                            <div className="relative">
                                <IconFilter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <select
                                    aria-label="Arah mutasi" value={directionFilter}
                                    onChange={(e) => setDirectionFilter(e.target.value)}
                                    className="h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-8 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua Arah</option>
                                    <option value="in">Masuk</option>
                                    <option value="out">Keluar</option>
                                </select>
                            </div>

                            {/* Filter jenis */}
                            <div className="relative">
                                <IconFilter size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <select
                                    aria-label="Jenis mutasi" value={typeFilter}
                                    onChange={(e) => setTypeFilter(e.target.value)}
                                    className="h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-8 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua Jenis</option>
                                    <option value="service_order">Service Order</option>
                                    <option value="purchase">Pembelian</option>
                                    <option value="sale">Penjualan</option>
                                    <option value="adjustment_in">Penyesuaian (+)</option>
                                    <option value="adjustment_out">Penyesuaian (-)</option>
                                    <option value="in">Stok Masuk</option>
                                    <option value="out">Stok Keluar</option>
                                    <option value="return">Retur</option>
                                </select>
                            </div>

                            {/* Filter tanggal */}
                            <div className="relative">
                                <IconCalendar size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <select
                                    aria-label="Rentang tanggal" value={dateFilter}
                                    onChange={(e) => setDateFilter(e.target.value)}
                                    className="h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-8 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua Waktu</option>
                                    <option value="today">Hari Ini</option>
                                    <option value="week">7 Hari Terakhir</option>
                                    <option value="month">30 Hari Terakhir</option>
                                    <option value="year">1 Tahun Terakhir</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="p-6">
                        {filteredHistory.length > 0 ? (
                            <div className="space-y-3">
                                {filteredHistory.map((movement) => {
                                    const transactionRoute = getTransactionRoute(movement);
                                    const isClickable = transactionRoute !== null;

                                    const content = (
                                        <>
                                            <div className="flex-shrink-0">
                                                {getMovementIcon(movement.type, movement.reference_type)}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <p className="font-semibold text-slate-900 dark:text-slate-50">
                                                            {getMovementLabel(movement)}
                                                        </p>
                                                        {isClickable && (
                                                            <IconExternalLink size={14} className="text-primary-700 opacity-0 transition-opacity group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                    <p className={`text-sm font-semibold tabular-nums ${getMovementColor(movement.type, movement.reference_type)}`}>
                                                        {movement.type === 'in' || movement.type === 'purchase' || movement.type === 'adjustment_in' ? '+' : '-'}{movement.qty}
                                                    </p>
                                                </div>
                                                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                                    <span>{formatDateTime(movement.created_at)}</span>
                                                    {movement.user && <span>oleh {movement.user.name}</span>}
                                                    {movement.reference_type && (
                                                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                                                            {movement.reference_type.split('\\').pop()}
                                                        </span>
                                                    )}
                                                </div>
                                                {movement.notes && (
                                                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                                        {movement.notes}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex-shrink-0 text-right">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">Stok Akhir</p>
                                                <p className="font-semibold text-slate-900 dark:text-slate-50">
                                                    {movement.after_stock}
                                                </p>
                                            </div>
                                        </>
                                    );

                                    return isClickable ? (
                                        <Link
                                            key={movement.id}
                                            href={transactionRoute}
                                            className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                                        >
                                            {content}
                                        </Link>
                                    ) : (
                                        <div
                                            key={movement.id}
                                            className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                                        >
                                            {content}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-12">
                                <IconHistory size={40} className="mb-3 text-slate-400 dark:text-slate-500" />
                                <p className="font-medium text-slate-900 dark:text-slate-50">{(stock_history?.total || 0) === 0 ? 'Belum ada riwayat stok' : 'Tidak ada riwayat yang cocok'}</p>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{(stock_history?.total || 0) === 0 ? 'Mutasi stok sparepart ini akan tampil di sini.' : 'Ubah filter atau atur ulang untuk melihat semua mutasi stok sparepart ini.'}</p>
                            </div>
                        )}

                        {/* Pagination */}
                        {stock_history?.links && stock_history.links.length > 3 && (
                            <div className="mt-6 flex items-center justify-center gap-2">
                                {stock_history.links.map((link, index) => (
                                    <Link
                                        key={index}
                                        href={link.url || '#'}
                                        className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-3 py-1.5 text-sm transition-colors ${
                                            link.active
                                                ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900'
                                                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                        } ${!link.url && 'cursor-not-allowed opacity-50'}`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
