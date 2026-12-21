import React, { useMemo, useState, useEffect } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    IconArrowLeft,
    IconPencil,
    IconCar,
    IconUser,
    IconTool,
    IconCalendar,
    IconClock,
    IconCurrencyDollar,
    IconHistory,
    IconCircleCheck,
    IconCircle,
    IconAlertCircle,
    IconFileText,
    IconX,
    IconArrowsExchange,
    IconArrowRight,
} from '@tabler/icons-react';
import { toDisplayDate, toDisplayDateTime } from '@/Utils/datetime';
import { formatCylinderVolume, formatPrice } from '@/Utils/format';
import Modal from '@/Components/Dashboard/Modal';
import PartySearchPicker from '@/Components/Dashboard/PartySearchPicker';

export default function Show({ vehicle, service_orders, ownership_histories = [] }) {
    const { auth } = usePage().props;
    const canTransfer = Boolean(auth?.super || auth?.permissions?.['vehicles-edit']);
    const [showTransfer, setShowTransfer] = useState(false);
    const [newOwner, setNewOwner] = useState(null);
    const transferForm = useForm({ new_customer_id: '', transferred_on: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(), notes: '' });
    const sameOwner = newOwner && vehicle.customer && newOwner.id === vehicle.customer.id;
    const submitTransfer = (e) => {
        e.preventDefault();
        if (!newOwner || sameOwner) return;
        transferForm.transform((data) => ({ ...data, new_customer_id: newOwner.id, notes: data.notes || undefined }));
        transferForm.post(route('vehicles.transfer-ownership', vehicle.id), {
            preserveScroll: true,
            onSuccess: () => { setShowTransfer(false); setNewOwner(null); transferForm.reset(); },
        });
    };
    const [liveVehicle, setLiveVehicle] = useState(vehicle);
    const [statusFilter, setStatusFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [mechanicFilter, setMechanicFilter] = useState('all');

    useEffect(() => {
        setLiveVehicle(vehicle);
    }, [vehicle]);
    const currentData = liveVehicle || vehicle;


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');
    const formatDateTime = (dateString) => (dateString ? toDisplayDateTime(dateString) : '-');

    const statusBadge = (status) => {
        const map = {
            pending: { label: 'Menunggu', color: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-900 dark:text-warning-200 dark:border-warning-800' },
            in_progress: { label: 'Dikerjakan', color: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900 dark:text-primary-200 dark:border-primary-800' },
            completed: { label: 'Selesai', color: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-900 dark:text-success-200 dark:border-success-800' },
            paid: { label: 'Sudah Dibayar', color: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900 dark:text-primary-200 dark:border-primary-800' },
            cancelled: { label: 'Dibatalkan', color: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-900 dark:text-danger-200 dark:border-danger-800' },
        };
        return map[status] || map.pending;
    };

    const totalSpent = service_orders?.reduce((sum, order) => sum + (order.total || 0), 0) || 0;

    // Get unique mechanics for filter dropdown
    const uniqueMechanics = useMemo(() => {
        if (!service_orders) return [];
        const mechanics = service_orders
            .filter(order => order.mechanic)
            .map(order => order.mechanic)
            .filter((mechanic, index, self) =>
                index === self.findIndex(m => m.id === mechanic.id)
            );
        return mechanics;
    }, [service_orders]);

    const filteredOrders = useMemo(() => {
        if (!service_orders) return [];

        let filtered = service_orders;

        // Filter by status
        if (statusFilter !== 'all') {
            filtered = filtered.filter(order => order.status === statusFilter);
        }

        // Filter by mechanic
        if (mechanicFilter !== 'all') {
            filtered = filtered.filter(order => order.mechanic?.id === parseInt(mechanicFilter));
        }

        // Filter by date range
        if (dateFrom) {
            filtered = filtered.filter(order => {
                const orderDate = new Date(order.created_at);
                const filterDate = new Date(dateFrom);
                return orderDate >= filterDate;
            });
        }

        if (dateTo) {
            filtered = filtered.filter(order => {
                const orderDate = new Date(order.created_at);
                const filterDate = new Date(dateTo);
                filterDate.setDate(filterDate.getDate() + 1); // Include the entire end date
                return orderDate < filterDate;
            });
        }

        return filtered;
    }, [service_orders, statusFilter, mechanicFilter, dateFrom, dateTo]);

    const hasHistoryFilter = statusFilter !== 'all' || dateFrom || dateTo || mechanicFilter !== 'all';

    return (
        <>
            <Head title={`Kendaraan ${currentData.plate_number}`} />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {currentData.brand} {currentData.model}
                        </h1>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                <IconCar size={16} /> {currentData.plate_number}
                            </span>
                            {currentData.year && <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">Tahun {currentData.year}</span>}
                            {currentData.color && <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{currentData.color}</span>}
                            {currentData.km && <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">{currentData.km.toLocaleString('id-ID')} km</span>}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link
                            href={route('vehicles.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={18} />
                            Kembali
                        </Link>
                        <Link
                            href={route('vehicles.edit', vehicle.id)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconPencil size={18} />
                            Edit Kendaraan
                        </Link>
                        <Link
                            href={`${route('service-orders.create')}?vehicle_id=${vehicle.id}`}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconTool size={18} />
                            Buat Order Layanan
                        </Link>
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid gap-4 md:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Total Servis</p>
                            <IconHistory size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">{service_orders?.length || 0}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Riwayat order yang tercatat</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Total Pengeluaran</p>
                            <IconCurrencyDollar size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">{formatPrice(totalSpent)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Akumulasi biaya jasa dan sparepart</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Servis Terakhir</p>
                            <IconCalendar size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">{formatDate(vehicle.last_service_date)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Tanggal terakhir tercatat</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Servis Berikutnya</p>
                            <IconClock size={18} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">{formatDate(vehicle.next_service_date)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Pengingat terjadwal</p>
                    </div>
                </div>

                {/* Info Grid */}
                <div className="grid gap-6 lg:grid-cols-3">
                    {/* Owner */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconUser size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pemilik</h2>
                        </div>
                        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Nama</p>
                                <p className="font-medium text-slate-900 dark:text-slate-50">{vehicle.customer?.name || '-'}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Telepon</p>
                                <p className="font-medium text-slate-900 dark:text-slate-50">{vehicle.customer?.phone || '-'}</p>
                            </div>
                        </div>
                        {canTransfer && (
                            <button type="button" onClick={() => setShowTransfer(true)} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                <IconArrowsExchange size={16} aria-hidden="true" />
                                Pindah Pemilik
                            </button>
                        )}
                    </div>

                    {/* Specs */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconCar size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Spesifikasi</h2>
                        </div>
                        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 dark:text-slate-400">Tipe Mesin</span>
                                <span className="text-right font-medium text-slate-900 dark:text-slate-50">{vehicle.engine_type || '-'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 dark:text-slate-400">Transmisi</span>
                                <span className="text-right font-medium capitalize text-slate-900 dark:text-slate-50">{vehicle.transmission_type || '-'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 dark:text-slate-400">Kapasitas Mesin</span>
                                <span className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-50">{vehicle.cylinder_volume ? formatCylinderVolume(vehicle.cylinder_volume) : '-'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-slate-500 dark:text-slate-400">Kilometer</span>
                                <span className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-50">{vehicle.km ? `${vehicle.km.toLocaleString('id-ID')} km` : '-'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Features & Notes */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconAlertCircle size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Catatan</h2>
                        </div>
                        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                            {vehicle.features?.length ? (
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Fitur / Kondisi</p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {vehicle.features.map((feature, idx) => (
                                            <span
                                                key={idx}
                                                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                                            >
                                                {feature}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                            <div>
                                <p className="text-slate-500 dark:text-slate-400">Catatan Tambahan</p>
                                <p className="mt-1 whitespace-pre-line text-slate-900 dark:text-slate-200">{vehicle.notes || 'Tidak ada catatan'}</p>
                            </div>
                        </div>
                    </div>
                </div>


                {/* Ownership History */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center gap-2">
                        <IconArrowsExchange size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Riwayat Pemilik</h2>
                    </div>
                    {ownership_histories?.length ? (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {ownership_histories.map((history) => (
                                <li key={history.id} className="py-3 text-sm">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-slate-900 dark:text-slate-50">{history.previous_customer?.name || '-'}</span>
                                        <IconArrowRight size={14} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                                        <span className="font-medium text-slate-900 dark:text-slate-50">{history.new_customer?.name || '-'}</span>
                                        <span className="text-slate-600 dark:text-slate-300">pindah {formatDate(history.transferred_on)}</span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                        Dicatat {history.recorded_by?.name || '-'} pada {formatDateTime(history.created_at)}
                                        {history.notes ? ` · ${history.notes}` : ''}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-slate-600 dark:text-slate-300">Belum ada perpindahan pemilik tercatat. Pemilik saat ini {vehicle.customer?.name || '-'}.</p>
                    )}
                </div>

                <Modal show={showTransfer} onClose={() => setShowTransfer(false)} title="Pindah Pemilik Kendaraan" maxWidth="lg">
                    <form onSubmit={submitTransfer} className="space-y-4">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                            Pemilik saat ini <span className="font-medium text-slate-900 dark:text-slate-50">{vehicle.customer?.name || '-'}</span>.
                            Garansi aktif dan booking mendatang kendaraan ini ikut berpindah ke pemilik baru.
                        </p>
                        <PartySearchPicker
                            label="Pemilik baru"
                            routeName="customers.search"
                            selected={newOwner}
                            onSelect={setNewOwner}
                            placeholder="Cari nama atau telepon pelanggan"
                            error={sameOwner ? 'Pemilik baru sama dengan pemilik saat ini.' : transferForm.errors.new_customer_id}
                        />
                        {newOwner?.phone && <p className="text-xs text-slate-600 dark:text-slate-300">Telepon pemilik baru: {newOwner.phone}</p>}
                        <div>
                            <label htmlFor="transferred-on" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tanggal pindah</label>
                            <input id="transferred-on" type="date" lang="id" required value={transferForm.data.transferred_on} onChange={(e) => transferForm.setData('transferred_on', e.target.value)} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                            {transferForm.errors.transferred_on && <p className="mt-1 text-xs text-danger-700 dark:text-danger-300">{transferForm.errors.transferred_on}</p>}
                        </div>
                        <div>
                            <label htmlFor="transfer-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Catatan (opsional)</label>
                            <textarea id="transfer-notes" rows={2} value={transferForm.data.notes} onChange={(e) => transferForm.setData('notes', e.target.value)} className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                            {transferForm.errors.notes && <p className="mt-1 text-xs text-danger-700 dark:text-danger-300">{transferForm.errors.notes}</p>}
                        </div>
                        <div className="flex flex-wrap justify-end gap-3 pt-2">
                            <button type="button" onClick={() => setShowTransfer(false)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                            <button type="submit" disabled={!newOwner || sameOwner || transferForm.processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                <IconArrowsExchange size={16} aria-hidden="true" />
                                {transferForm.processing ? 'Memindahkan...' : 'Pindahkan Pemilik'}
                            </button>
                        </div>
                    </form>
                </Modal>

                {/* Service History */}
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-6 flex flex-col gap-4">
                        {/* Header */}
                        <div className="flex items-center gap-2">
                            <IconHistory size={20} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Riwayat Servis</h2>
                        </div>

                        {/* Status Filter Pills */}
                        <div className="flex flex-wrap gap-2">
                            {[{ key: 'all', label: 'Semua' }, { key: 'pending', label: 'Menunggu' }, { key: 'in_progress', label: 'Dikerjakan' }, { key: 'completed', label: 'Selesai' }, { key: 'paid', label: 'Sudah Dibayar' }, { key: 'cancelled', label: 'Dibatalkan' }].map((item) => {
                                const active = statusFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => setStatusFilter(item.key)}
                                        aria-pressed={active}
                                        className={`inline-flex min-h-9 items-center rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
 active
 ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900'
 : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
 }`}
                                    >
                                        {item.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Advanced Filters */}
                        <div className="grid gap-4 md:grid-cols-3">
                            {/* Date From Filter */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Dari Tanggal
                                </label>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>

                            {/* Date To Filter */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Sampai Tanggal
                                </label>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>

                            {/* Mechanic Filter */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Mekanik
                                </label>
                                <select
                                    value={mechanicFilter}
                                    onChange={(e) => setMechanicFilter(e.target.value)}
                                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="all">Semua Mekanik</option>
                                    {uniqueMechanics.map((mechanic) => (
                                        <option key={mechanic.id} value={mechanic.id}>
                                            {mechanic.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Clear Filters Button */}
                        {(dateFrom || dateTo || mechanicFilter !== 'all' || statusFilter !== 'all') && (
                            <button
                                onClick={() => {
                                    setStatusFilter('all');
                                    setDateFrom('');
                                    setDateTo('');
                                    setMechanicFilter('all');
                                }}
                                className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
<IconX size={16} aria-hidden="true" />
                                Reset Filter
                            </button>
                        )}
                    </div>

                    {filteredOrders && filteredOrders.length ? (
                        <div className="relative space-y-6">
                            <div className="absolute left-[13px] top-3 bottom-3 w-[2px] bg-slate-200 dark:bg-slate-800" />
                            {filteredOrders.map((order) => {
                                const badge = statusBadge(order.status);
                                return (
                                    <div key={order.id} className="relative ml-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                        <div className="absolute left-[-31px] top-5 h-3 w-3 rounded-full border-2 border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900" aria-hidden="true" />
                                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                                    <IconTool size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Order {order.order_number}</p>
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatDateTime(order.created_at)}</p>
                                                    {order.mechanic && (
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">Mekanik: {order.mechanic.name}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`rounded-md border px-3 py-1 text-xs font-semibold ${badge.color}`}>
                                                    {badge.label}
                                                </span>
                                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                                    Total {formatPrice(order.total)}
                                                </span>
                                                {order.odometer_km !== null && (
                                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                                        {order.odometer_km.toLocaleString('id-ID')} km
                                                    </span>
                                                )}
                                                <Link
                                                    href={route('service-orders.show', order.id)}
                                                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    <IconFileText size={14} />
                                                    Detail Order
                                                </Link>
                                            </div>
                                        </div>

                                        <div className="mt-4 grid gap-3 md:grid-cols-3">
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">Estimasi Selesai</p>
                                                <p className="font-medium text-slate-900 dark:text-slate-50">{formatDateTime(order.estimated_finish_at)}</p>
                                                {order.actual_finish_at && (
                                                    <p className="text-xs text-success-700 dark:text-success-300">Selesai aktual: {formatDateTime(order.actual_finish_at)}</p>
                                                )}
                                            </div>
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">Biaya Jasa</p>
                                                <p className="font-medium text-slate-900 dark:text-slate-50">{formatPrice(order.labor_cost)}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">Biaya sparepart: {formatPrice(order.material_cost)}</p>
                                            </div>
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">Rincian Item</p>
                                                {order.details?.length ? (
                                                    <div className="mt-2 space-y-1">
                                                        {order.details.map((detail) => (
                                                            <div key={detail.id} className="flex items-center justify-between text-xs">
                                                                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                                    {detail.service ? (
                                                                        <IconCircleCheck size={14} className="text-success-700" />
                                                                    ) : (
                                                                        <IconCircle size={14} className="text-warning-700" />
                                                                    )}
                                                                    <span>{detail.service?.title || detail.part?.name || '-'}</span>
                                                                </div>
                                                                <span className="text-slate-500 dark:text-slate-400">{detail.qty}x</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">Tidak ada rincian item.</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900">
                            <IconHistory size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-50">{hasHistoryFilter ? 'Tidak ada riwayat yang cocok' : 'Belum ada riwayat servis'}</p>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{hasHistoryFilter ? 'Reset filter untuk melihat semua riwayat servis kendaraan ini.' : 'Catat servis pertama kendaraan ini lewat order layanan.'}</p>
                            {hasHistoryFilter ? (
                                <button
                                    type="button"
                                    onClick={() => { setStatusFilter('all'); setDateFrom(''); setDateTo(''); setMechanicFilter('all'); }}
                                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconX size={16} />
                                    Reset Filter
                                </button>
                            ) : (
                                <Link
                                    href={`${route('service-orders.create')}?vehicle_id=${vehicle.id}`}
                                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconTool size={16} />
                                    Buat Order Layanan
                                </Link>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
