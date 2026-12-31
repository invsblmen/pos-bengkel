import React, { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import Pagination from '@/Components/Dashboard/Pagination';
import Table from '@/Components/Dashboard/Table';
import { toDisplayDateTime } from '@/Utils/datetime';

// Halaman minimal tahap backend audit log; tampilan dipoles Gan.
const inputClass =
    'h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';

const EVENT_LABELS = {
    created: 'Dibuat',
    updated: 'Diubah',
    deleted: 'Dihapus',
    restored: 'Dipulihkan',
    status_changed: 'Status berubah',
    price_changed: 'Harga berubah',
    settings_changed: 'Pengaturan berubah',
    role_changed: 'Role berubah',
    role_assigned: 'Role pengguna berubah',
    role_permissions_changed: 'Permission role berubah',
    login: 'Login',
    logout: 'Logout',
    login_failed: 'Login gagal',
    batch_import: 'Impor batch',
};

function DiffCell({ oldValues, newValues }) {
    const keys = [...new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})])];
    if (keys.length === 0) return <span className="text-slate-400">-</span>;

    const format = (value) => {
        if (value === null || value === undefined) return '-';
        if (Array.isArray(value)) return value.join(', ') || '-';
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
    };

    return (
        <ul className="space-y-0.5 text-xs">
            {keys.map((key) => (
                <li key={key}>
                    <span className="font-medium text-slate-700 dark:text-slate-200">{key}</span>
                    {': '}
                    <span className="text-slate-500 line-through dark:text-slate-400">{format(oldValues?.[key])}</span>
                    {' -> '}
                    <span className="text-slate-900 dark:text-slate-50">{format(newValues?.[key])}</span>
                </li>
            ))}
        </ul>
    );
}

export default function Index({ logs, filters, events, actors, types }) {
    const [data, setData] = useState({
        search: filters.search || '',
        event: filters.event || '',
        actor_id: filters.actor_id || '',
        auditable_type: filters.auditable_type || '',
        date_from: filters.date_from || '',
        date_to: filters.date_to || '',
    });

    const apply = (patch) => {
        const next = { ...data, ...patch };
        setData(next);
        router.get(route('audit-logs.index'), next, { preserveScroll: true, preserveState: true, replace: true });
    };

    return (
        <>
            <Head title="Audit Log" />
            <div className="space-y-4">
                <PageHeader
                    title="Audit Log"
                    description="Catatan perubahan data oleh pengguna selain super admin, plus perubahan role dan pengaturan oleh super admin. Hanya super admin yang bisa melihat halaman ini."
                />

                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="search"
                        aria-label="Cari audit log"
                        placeholder="Cari pengguna, data, alasan..."
                        className={`${inputClass} min-w-64 flex-1`}
                        value={data.search}
                        onChange={(e) => setData((d) => ({ ...d, search: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && apply({})}
                    />
                    <select aria-label="Filter peristiwa" className={`${inputClass} pr-9`} value={data.event} onChange={(e) => apply({ event: e.target.value })}>
                        <option value="">Semua peristiwa</option>
                        {events.map((event) => (
                            <option key={event} value={event}>{EVENT_LABELS[event] || event}</option>
                        ))}
                    </select>
                    <select aria-label="Filter pengguna" className={`${inputClass} pr-9`} value={data.actor_id} onChange={(e) => apply({ actor_id: e.target.value })}>
                        <option value="">Semua pengguna</option>
                        {actors.map((actor) => (
                            <option key={actor.actor_id} value={actor.actor_id}>{actor.actor_name}</option>
                        ))}
                    </select>
                    <select aria-label="Filter jenis data" className={`${inputClass} pr-9`} value={data.auditable_type} onChange={(e) => apply({ auditable_type: e.target.value })}>
                        <option value="">Semua data</option>
                        {types.map((type) => (
                            <option key={type} value={type}>{type.split('\\').pop()}</option>
                        ))}
                    </select>
                    <input type="date" lang="id" aria-label="Dari tanggal" className={inputClass} value={data.date_from} onChange={(e) => apply({ date_from: e.target.value })} />
                    <input type="date" lang="id" aria-label="Sampai tanggal" className={inputClass} value={data.date_to} onChange={(e) => apply({ date_to: e.target.value })} />
                </div>

                <Table.Card title="Catatan Audit">
                    <Table>
                        <Table.Thead>
                            <tr>
                                <Table.Th>Waktu</Table.Th>
                                <Table.Th>Pengguna</Table.Th>
                                <Table.Th>Peristiwa</Table.Th>
                                <Table.Th>Data</Table.Th>
                                <Table.Th>Perubahan</Table.Th>
                                <Table.Th>Alasan</Table.Th>
                            </tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {logs.data.length === 0 ? (
                                <Table.Empty colSpan={6} message="Belum ada catatan audit untuk filter ini." />
                            ) : (
                                logs.data.map((log) => (
                                    <tr key={log.id}>
                                        <Table.Td>{toDisplayDateTime(log.created_at)}</Table.Td>
                                        <Table.Td>
                                            <div className="font-medium text-slate-900 dark:text-slate-50">{log.actor_name || 'Sistem'}</div>
                                            {log.actor_roles && <div className="text-xs text-slate-500 dark:text-slate-400">{log.actor_roles}</div>}
                                        </Table.Td>
                                        <Table.Td>{EVENT_LABELS[log.event] || log.event}</Table.Td>
                                        <Table.Td>{log.auditable_label || '-'}</Table.Td>
                                        <Table.Td>
                                            <DiffCell oldValues={log.old_values} newValues={log.new_values} />
                                        </Table.Td>
                                        <Table.Td>{log.reason || '-'}</Table.Td>
                                    </tr>
                                ))
                            )}
                        </Table.Tbody>
                    </Table>
                </Table.Card>

                <Pagination links={logs.links} />
            </div>
        </>
    );
}
