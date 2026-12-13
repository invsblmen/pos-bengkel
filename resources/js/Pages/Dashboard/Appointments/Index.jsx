import React, { useState, useEffect } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import {
    IconCalendar,
    IconClock,
    IconUser,
    IconCar,
    IconTool,
    IconCheck,
    IconX,
    IconTrash,
    IconFileExport,
    IconSearch,
    IconPencil,
    IconLayoutGrid,
    IconList,
} from '@tabler/icons-react';
import { toDisplayDate, toDisplayTime, isPast as isPastDate } from '@/Utils/datetime';
import { confirmAction } from '@/Utils/confirm';

const statusConfig = {
    scheduled: {
        label: 'Terjadwal',
        color: 'bg-warning-100 text-warning-800 border-warning-200 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800',
        icon: IconClock,
    },
    confirmed: {
        label: 'Dikonfirmasi',
        color: 'bg-primary-100 text-primary-800 border-primary-200 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800',
        icon: IconCheck,
    },
    completed: {
        label: 'Selesai',
        color: 'bg-success-100 text-success-800 border-success-200 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800',
        icon: IconCheck,
    },
    cancelled: {
        label: 'Dibatalkan',
        color: 'bg-danger-100 text-danger-800 border-danger-200 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800',
        icon: IconX,
    },
};

export default function Index({ appointments }) {
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState('grid');
    const [liveAppointments, setLiveAppointments] = useState(appointments?.data || []);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });

    const totalAppointments = liveAppointments?.length || 0;
    // Sorotan realtime belum terhubung; daftar kosong menjaga render tetap aman.
    const highlightedAppointmentIds = [];

    useEffect(() => {
        setLiveAppointments(appointments?.data || []);
    }, [appointments?.data]);

    const handleStatusChange = async (appointmentId, newStatus) => {
        const key = `${appointmentId}:status-${newStatus}`;
        if ([...pendingActions].some((k) => k.startsWith(`${appointmentId}:`))) return;
        if (await confirmAction(`Ubah status appointment menjadi ${statusConfig[newStatus].label}?`)) {
            addPending(key);
            router.patch(route('appointments.updateStatus', appointmentId), { status: newStatus }, {
                preserveScroll: true,
                onFinish: () => clearPending(key),
            });
        }
    };

    const handleDelete = async (appointmentId) => {
        const key = `${appointmentId}:delete`;
        if ([...pendingActions].some((k) => k.startsWith(`${appointmentId}:`))) return;
        if (await confirmAction('Yakin ingin membatalkan appointment ini?', { danger: true, confirmText: 'Ya, Batalkan' })) {
            addPending(key);
            router.delete(route('appointments.destroy', appointmentId), {
                preserveScroll: true,
                onFinish: () => clearPending(key),
            });
        }
    };

    const handleExport = (appointmentId) => {
        window.location.href = route('appointments.export', appointmentId);
    };

    const filteredAppointments = liveAppointments?.filter((apt) => {
        const matchesStatus = statusFilter === 'all' || apt.status === statusFilter;
        const matchesSearch = !searchQuery ||
            apt.customer?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            apt.mechanic?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            apt.vehicle?.plate_number?.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesStatus && matchesSearch;
    });

    return (
        <>
            <Head title="Daftar Appointment" />

            <div className="space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Daftar Appointment</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Kelola jadwal booking servis pelanggan. Menampilkan {totalAppointments} booking pada halaman ini.</p>
                    </div>
                    <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 w-full lg:w-auto">
                        <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1 self-start">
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
                        <div className="flex-1 md:w-72 relative">
                            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Cari pelanggan, mekanik, atau nomor plat"
                                aria-label="Cari booking"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <select
                                aria-label="Filter status booking"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="all">Semua Status</option>
                                {Object.entries(statusConfig).map(([key, { label }]) => (
                                    <option key={key} value={key}>{label}</option>
                                ))}
                            </select>
                            {(statusFilter !== 'all' || searchQuery) ? (
                                <button
                                    type="button"
                                    onClick={() => { setStatusFilter('all'); setSearchQuery(''); }}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconX size={18} />
                                    Reset Filter
                                </button>
                            ) : (
                                <Link
                                    href={route('appointments.calendar')}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconCalendar size={18} />
                                    Buat Booking di Kalender
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                <div className="space-y-4">
                    {filteredAppointments?.length ? (
                        <>
                            {viewMode === 'grid' ? (
                                <div className="grid grid-cols-1 gap-4">
                                    {filteredAppointments.map((apt) => {
                                        const StatusIcon = statusConfig[apt.status]?.icon || IconClock;
                                        const isPast = isPastDate(apt.scheduled_at);

                                        return (
                                            <div key={apt.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900">
                                                <div className="flex flex-col lg:flex-row gap-4">
                                                    {/* Left: Date & Time */}
                                                    <div className="lg:w-48 flex flex-col items-start lg:items-center lg:justify-center lg:border-r lg:pr-4 border-slate-100 dark:border-slate-800">
                                                        <div className="mb-1 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                                                            <IconCalendar size={16} />
                                                            {toDisplayDate(apt.scheduled_at)}
                                                        </div>
                                                        <div className="flex items-center gap-2 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                                                            <IconClock size={20} />
                                                            {toDisplayTime(apt.scheduled_at) || '00:00'}
                                                        </div>
                                                        {isPast && apt.status !== 'completed' && apt.status !== 'cancelled' && (
                                                            <span className="mt-1 text-xs font-medium text-danger-700 dark:text-danger-300">Lewat waktu</span>
                                                        )}
                                                    </div>

                                                    {/* Middle: Details */}
                                                    <div className="flex-1 space-y-3">
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div className="space-y-2">
                                                                <div className="flex items-center gap-2">
                                                                    <IconUser size={18} className="text-slate-400" />
                                                                    <span className="font-semibold text-slate-900 dark:text-slate-50">
                                                                        {apt.customer?.name || 'Belum dipilih'}
                                                                    </span>
                                                                </div>

                                                                {apt.vehicle && (
                                                                    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                                                                        <IconCar size={18} className="text-slate-400" />
                                                                        <span>{apt.vehicle.plate_number}</span>
                                                                        <span className="text-slate-400" aria-hidden="true">•</span>
                                                                        <span>{apt.vehicle.brand} {apt.vehicle.model}</span>
                                                                    </div>
                                                                )}

                                                                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                                                                    <IconTool size={18} className="text-slate-400" />
                                                                    <span>Mekanik: <span className="font-medium">{apt.mechanic?.name || '-'}</span></span>
                                                                    {apt.mechanic?.specialty && (
                                                                        <>
                                                                            <span className="text-slate-400" aria-hidden="true">•</span>
                                                                            <span className="text-xs">{apt.mechanic.specialty}</span>
                                                                        </>
                                                                    )}
                                                                </div>

                                                                {apt.notes && (
                                                                    <div className="mt-2 pl-6 text-sm text-slate-600 dark:text-slate-300">
                                                                        "{apt.notes}"
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <div className={`flex items-center gap-1 px-3 py-1 rounded-md text-sm font-medium border ${statusConfig[apt.status]?.color}`}>
                                                                <StatusIcon size={16} />
                                                                {statusConfig[apt.status]?.label}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Right: Actions */}
                                                    <div className="lg:w-48 flex lg:flex-col gap-2">
                                                        {apt.status === 'scheduled' && (
                                                            <button
                                                                onClick={() => handleStatusChange(apt.id, 'confirmed')}
                                                                disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))}
                                                                className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm bg-slate-900 text-white rounded-lg hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white flex items-center justify-center gap-1 disabled:cursor-not-allowed disabled:opacity-60"
                                                            >
                                                                <IconCheck size={16} />
                                                                {pendingActions.has(`${apt.id}:status-confirmed`) ? 'Memproses...' : 'Konfirmasi'}
                                                            </button>
                                                        )}
                                                        {apt.status === 'confirmed' && (
                                                            <button
                                                                onClick={() => handleStatusChange(apt.id, 'completed')}
                                                                disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))}
                                                                className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm bg-success-600 text-white rounded-lg hover:bg-success-700 flex items-center justify-center gap-1 disabled:cursor-not-allowed disabled:opacity-60"
                                                            >
                                                                <IconCheck size={16} />
                                                                {pendingActions.has(`${apt.id}:status-completed`) ? 'Memproses...' : 'Selesai'}
                                                            </button>
                                                        )}
                                                        {(apt.status === 'scheduled' || apt.status === 'confirmed') && (
                                                            <button
                                                                onClick={() => handleStatusChange(apt.id, 'cancelled')}
                                                                disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))}
                                                                className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1 disabled:cursor-not-allowed disabled:opacity-60"
                                                            >
                                                                <IconX size={16} />
                                                                {pendingActions.has(`${apt.id}:status-cancelled`) ? 'Memproses...' : 'Batal'}
                                                            </button>
                                                        )}

                                                        <button
                                                            onClick={() => handleExport(apt.id)}
                                                            className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
                                                            title="Ekspor ke kalender (ICS)"
                                                        >
                                                            <IconFileExport size={16} />
                                                            Ekspor ICS
                                                        </button>

                                                        {apt.status !== 'completed' && apt.status !== 'cancelled' && (
                                                            <Link
                                                                href={route('appointments.edit', apt.id)}
                                                                className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
                                                            >
                                                                <IconPencil size={16} />
                                                                Edit
                                                            </Link>
                                                        )}

                                                        <button
                                                            onClick={() => handleDelete(apt.id)}
                                                            disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))}
                                                            className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-2 text-sm border border-danger-200 text-danger-600 rounded-lg hover:bg-danger-50 dark:border-danger-900/40 dark:hover:bg-danger-900/20 flex items-center justify-center gap-1 disabled:cursor-not-allowed disabled:opacity-60"
                                                        >
                                                            <IconTrash size={16} />
                                                            {pendingActions.has(`${apt.id}:delete`) ? 'Menghapus...' : 'Hapus'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="bg-slate-50 dark:bg-slate-950/60">
                                                <tr className="border-b border-slate-200 dark:border-slate-800">
                                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Jadwal</th>
                                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Pelanggan</th>
                                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Kendaraan</th>
                                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Mekanik</th>
                                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Status</th>
                                                    <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {filteredAppointments.map((apt) => {
                                                    const StatusIcon = statusConfig[apt.status]?.icon || IconClock;
                                                    const isPast = isPastDate(apt.scheduled_at);
                                                    return (
                                                        <tr key={apt.id} className={`transition-colors ${highlightedAppointmentIds.includes(String(apt.id)) ? 'bg-warning-50 dark:bg-warning-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                                                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                                                                <div className="flex items-center gap-2">
                                                                    <IconCalendar size={16} className="text-slate-400" />
                                                                    <span>{toDisplayDate(apt.scheduled_at)}</span>
                                                                </div>
                                                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                                                                    <IconClock size={14} className="text-slate-400" />
                                                                    <span>{toDisplayTime(apt.scheduled_at) || '00:00'}</span>
                                                                    {isPast && apt.status !== 'completed' && apt.status !== 'cancelled' && (
                                                                        <span className="ml-1 text-danger-600 dark:text-danger-400">Lewat waktu</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-slate-50">{apt.customer?.name || '-'}</td>
                                                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                                                {apt.vehicle ? (
                                                                    <div className="space-y-0.5">
                                                                        <div>{apt.vehicle.plate_number}</div>
                                                                        <div className="text-xs text-slate-500 dark:text-slate-400">{apt.vehicle.brand} {apt.vehicle.model}</div>
                                                                    </div>
                                                                ) : '-'}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">{apt.mechanic?.name || '-'}</td>
                                                            <td className="px-4 py-3 text-sm">
                                                                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold border ${statusConfig[apt.status]?.color}`}>
                                                                    <StatusIcon size={14} />
                                                                    {statusConfig[apt.status]?.label}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3 text-right">
                                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                                    {apt.status === 'scheduled' && (
                                                                        <button onClick={() => handleStatusChange(apt.id, 'confirmed')} disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))} className="inline-flex items-center gap-1 px-3 min-h-10 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 shadow-sm">
                                                                            <IconCheck size={14} /> {pendingActions.has(`${apt.id}:status-confirmed`) ? 'Memproses...' : 'Konfirmasi'}
                                                                        </button>
                                                                    )}
                                                                    {apt.status === 'confirmed' && (
                                                                        <button onClick={() => handleStatusChange(apt.id, 'completed')} disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))} className="inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-lg text-xs font-medium bg-success-100 border border-success-200 text-success-700 hover:bg-success-200 dark:bg-success-900/30 dark:text-success-300 dark:hover:bg-success-900/50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-success-800">
                                                                            <IconCheck size={14} /> {pendingActions.has(`${apt.id}:status-completed`) ? 'Memproses...' : 'Selesai'}
                                                                        </button>
                                                                    )}
                                                                    {(apt.status === 'scheduled' || apt.status === 'confirmed') && (
                                                                        <button onClick={() => handleStatusChange(apt.id, 'cancelled')} disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))} className="inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700">
                                                                            <IconX size={14} /> {pendingActions.has(`${apt.id}:status-cancelled`) ? 'Memproses...' : 'Batal'}
                                                                        </button>
                                                                    )}
                                                                    <button onClick={() => handleExport(apt.id)} className="inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:bg-slate-800 dark:border-slate-700">
                                                                        <IconFileExport size={14} /> ICS
                                                                    </button>
                                                                    {apt.status !== 'completed' && apt.status !== 'cancelled' && (
                                                                        <Link href={route('appointments.edit', apt.id)} className="inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:bg-slate-800 dark:border-slate-700">
                                                                            <IconPencil size={14} /> Edit
                                                                        </Link>
                                                                    )}
                                                                    <button onClick={() => handleDelete(apt.id)} disabled={[...pendingActions].some((k) => k.startsWith(`${apt.id}:`))} className="inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-lg text-xs font-medium bg-danger-50 border border-danger-200 text-danger-700 hover:bg-danger-100 dark:bg-danger-900/30 dark:text-danger-300 dark:hover:bg-danger-900/50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-danger-800">
                                                                        <IconTrash size={14} /> {pendingActions.has(`${apt.id}:delete`) ? 'Menghapus...' : 'Hapus'}
                                                                    </button>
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

                            {appointments.last_page > 1 && <Pagination links={appointments.links} />}
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                                <IconCalendar size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            </div>
                            <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{(statusFilter !== 'all' || searchQuery) ? 'Tidak ada booking yang cocok' : 'Belum ada booking'}</h3>
                            <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">{(statusFilter !== 'all' || searchQuery) ? 'Tidak ada booking untuk pencarian atau filter ini. Reset filter untuk melihat semua booking.' : 'Buat booking dari kalender agar jadwal servis pelanggan tercatat.'}</p>
                            {(statusFilter !== 'all' || searchQuery) ? (
                                <button
                                    type="button"
                                    onClick={() => { setStatusFilter('all'); setSearchQuery(''); }}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <IconX size={18} />
                                    Reset Filter
                                </button>
                            ) : (
                                <Link
                                    href={route('appointments.calendar')}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconCalendar size={18} />
                                    Buat Booking di Kalender
                                </Link>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
