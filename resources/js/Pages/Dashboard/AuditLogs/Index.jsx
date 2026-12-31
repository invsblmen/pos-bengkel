import React, { useEffect, useRef, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import Pagination from '@/Components/Dashboard/Pagination';
import Table from '@/Components/Dashboard/Table';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

// Penampil audit log (hanya super admin). Kontrak props dari
// AuditLogController PR #142: logs paginator 25, filters, events,
// actors, types. Baca-saja, tidak ada aksi ubah/hapus.
const inputClass =
    'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const labelClass = 'mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300';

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

const EVENT_TONES = {
    created: 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    deleted: 'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    login_failed: 'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    price_changed: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    settings_changed: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    role_changed: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    role_assigned: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    role_permissions_changed: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
};
const DEFAULT_TONE = 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

const TYPE_LABELS = {
    Appointment: 'Booking',
    BusinessProfile: 'Profil bisnis',
    CashTransaction: 'Transaksi kas',
    Customer: 'Pelanggan',
    Mechanic: 'Mekanik',
    Part: 'Sparepart',
    PartCategory: 'Kategori sparepart',
    PartPurchase: 'Pembelian sparepart',
    PartPurchaseCorrection: 'Koreksi pembelian',
    PartSale: 'Penjualan sparepart',
    PartSaleDetail: 'Detail penjualan',
    PartSaleReturn: 'Retur penjualan',
    PartStockMovement: 'Mutasi stok',
    PaymentRecord: 'Pembayaran',
    PaymentSetting: 'Pengaturan pembayaran',
    Service: 'Jasa',
    ServiceCategory: 'Kategori jasa',
    ServiceOrder: 'Order servis',
    ServiceOrderDetail: 'Detail order servis',
    ServiceVehiclePrice: 'Harga jasa per tipe motor',
    StockOpnameSession: 'Opname stok',
    Supplier: 'Supplier',
    User: 'Pengguna',
    Vehicle: 'Kendaraan',
    VehicleType: 'Tipe kendaraan',
    Voucher: 'Voucher',
    WhatsAppSetting: 'Pengaturan WhatsApp',
    Role: 'Grup akses',
    Permission: 'Permission',
};

const FIELD_LABELS = {
    name: 'Nama',
    email: 'Email',
    phone: 'Telepon',
    address: 'Alamat',
    status: 'Status',
    price: 'Harga',
    buy_price: 'Harga beli',
    sell_price: 'Harga jual',
    base_price: 'Harga dasar',
    amount: 'Nominal',
    total: 'Total',
    total_amount: 'Total',
    discount: 'Diskon',
    discount_amount: 'Nominal diskon',
    stock: 'Stok',
    minimal_stock: 'Stok minimum',
    quantity: 'Jumlah',
    qty: 'Jumlah',
    roles: 'Role',
    permissions: 'Permission',
    is_active: 'Aktif',
    active: 'Aktif',
    enabled: 'Aktif',
    notes: 'Catatan',
    reason: 'Alasan',
    cancellation_reason: 'Alasan batal',
    plate_number: 'Nomor plat',
    part_number: 'Kode part',
    order_number: 'Nomor order',
    sale_number: 'Nomor penjualan',
    purchase_number: 'Nomor pembelian',
    customer_id: 'ID pelanggan',
    vehicle_id: 'ID kendaraan',
    mechanic_id: 'ID mekanik',
    supplier_id: 'ID supplier',
    part_id: 'ID sparepart',
    service_id: 'ID jasa',
    payment_status: 'Status pembayaran',
    payment_method: 'Metode pembayaran',
    paid_amount: 'Terbayar',
    remaining_amount: 'Sisa tagihan',
    commission: 'Komisi',
    commission_rate: 'Tarif komisi',
    duration_minutes: 'Durasi (menit)',
    standard_minutes: 'Menit standar',
};

const MONEY_FIELD = /(price|amount|total|cost|fee|discount|paid|remaining|balance|salary|wage)/;

function fieldLabel(key) {
    return FIELD_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function typeLabel(type) {
    if (!type) return 'Sistem';
    const base = type.split('\\').pop();
    return TYPE_LABELS[base] || base;
}

function formatValue(key, value) {
    if (value === null || value === undefined || value === '') return 'kosong';
    if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
    if (Array.isArray(value)) return value.length ? value.join(', ') : 'kosong';
    if (typeof value === 'object') return JSON.stringify(value);
    if (MONEY_FIELD.test(key) && Number.isFinite(Number(value))) return formatCurrency(Number(value));
    return String(value);
}

function EventBadge({ event }) {
    return (
        <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${EVENT_TONES[event] || DEFAULT_TONE}`}>
            {EVENT_LABELS[event] || event}
        </span>
    );
}

function DiffList({ event, oldValues, newValues }) {
    const keys = [...new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})])];
    if (keys.length === 0) return <span className="text-slate-400 dark:text-slate-500">Tidak ada rincian perubahan</span>;

    return (
        <ul className="space-y-1 text-xs leading-relaxed">
            {keys.map((key) => (
                <li key={key} className="break-words">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{fieldLabel(key)}:</span>{' '}
                    {event === 'created' ? (
                        <span className="font-medium text-slate-900 dark:text-slate-50">{formatValue(key, newValues?.[key])}</span>
                    ) : event === 'deleted' ? (
                        <span className="text-slate-500 line-through decoration-slate-400/60 dark:text-slate-400">{formatValue(key, oldValues?.[key])}</span>
                    ) : (
                        <>
                            <span className="text-slate-500 line-through decoration-slate-400/60 dark:text-slate-400">
                                {formatValue(key, oldValues?.[key])}
                            </span>{' '}
                            <span aria-hidden="true" className="text-slate-400">menjadi</span>{' '}
                            <span className="font-medium text-slate-900 dark:text-slate-50">{formatValue(key, newValues?.[key])}</span>
                        </>
                    )}
                </li>
            ))}
        </ul>
    );
}

function ReasonCell({ reason }) {
    if (!reason) return <span className="text-slate-400 dark:text-slate-500">Tanpa alasan</span>;
    return <span className="break-words text-slate-700 dark:text-slate-200">{reason}</span>;
}

const EMPTY_FILTERS = { search: '', event: '', actor_id: '', auditable_type: '', date_from: '', date_to: '' };

export default function Index({ logs, filters, events, actors, types }) {
    const [data, setData] = useState({ ...EMPTY_FILTERS, ...filters });
    const searchTimer = useRef(null);

    useEffect(() => () => clearTimeout(searchTimer.current), []);

    const apply = (next) => {
        setData(next);
        router.get(route('audit-logs.index'), next, { preserveScroll: true, preserveState: true, replace: true });
    };

    const onSearch = (value) => {
        const next = { ...data, search: value };
        setData(next);
        clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            router.get(route('audit-logs.index'), next, { preserveScroll: true, preserveState: true, replace: true });
        }, 400);
    };

    const hasFilters = Object.values(data).some(Boolean);
    const reset = () => apply(EMPTY_FILTERS);

    return (
        <>
            <Head title="Audit Log" />
            <div className="space-y-4">
                <PageHeader
                    title="Audit Log"
                    description="Catatan perubahan oleh pengguna selain super admin, plus perubahan role, permission, dan pengaturan oleh super admin. Hanya super admin yang bisa melihat halaman ini, dan catatan tidak bisa diubah atau dihapus."
                />

                <section aria-label="Saringan audit log" className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
                        <div className="sm:col-span-2">
                            <label htmlFor="audit-search" className={labelClass}>Cari</label>
                            <input
                                id="audit-search"
                                type="search"
                                placeholder="Pengguna, data, alasan..."
                                className={inputClass}
                                value={data.search}
                                onChange={(e) => onSearch(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="audit-event" className={labelClass}>Peristiwa</label>
                            <select id="audit-event" className={`${inputClass} pr-9`} value={data.event} onChange={(e) => apply({ ...data, event: e.target.value })}>
                                <option value="">Semua peristiwa</option>
                                {events.map((event) => (
                                    <option key={event} value={event}>{EVENT_LABELS[event] || event}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="audit-actor" className={labelClass}>Pengguna</label>
                            <select id="audit-actor" className={`${inputClass} pr-9`} value={data.actor_id} onChange={(e) => apply({ ...data, actor_id: e.target.value })}>
                                <option value="">Semua pengguna</option>
                                {actors.map((actor) => (
                                    <option key={actor.actor_id} value={actor.actor_id}>{actor.actor_name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="audit-type" className={labelClass}>Jenis data</label>
                            <select id="audit-type" className={`${inputClass} pr-9`} value={data.auditable_type} onChange={(e) => apply({ ...data, auditable_type: e.target.value })}>
                                <option value="">Semua data</option>
                                {types.map((type) => (
                                    <option key={type} value={type}>{typeLabel(type)}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="audit-date-from" className={labelClass}>Dari tanggal</label>
                            <input id="audit-date-from" type="date" lang="id" className={inputClass} value={data.date_from} onChange={(e) => apply({ ...data, date_from: e.target.value })} />
                        </div>
                        <div>
                            <label htmlFor="audit-date-to" className={labelClass}>Sampai tanggal</label>
                            <input id="audit-date-to" type="date" lang="id" className={inputClass} value={data.date_to} onChange={(e) => apply({ ...data, date_to: e.target.value })} />
                        </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
                            {logs.total === 0
                                ? 'Tidak ada catatan yang cocok'
                                : `Menampilkan ${logs.from} sampai ${logs.to} dari ${logs.total} catatan, terbaru dulu`}
                        </p>
                        {hasFilters && (
                            <button
                                type="button"
                                onClick={reset}
                                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                            >
                                Atur ulang saringan
                            </button>
                        )}
                    </div>
                </section>

                <div className="hidden md:block">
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
                                    <Table.Empty colSpan={6} message={hasFilters ? 'Tidak ada catatan untuk saringan ini' : 'Belum ada catatan audit'}>
                                        {hasFilters && (
                                            <button type="button" onClick={reset} className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                                Atur ulang saringan
                                            </button>
                                        )}
                                    </Table.Empty>
                                ) : (
                                    logs.data.map((log) => (
                                        <tr key={log.id} className="align-top transition-colors duration-150 hover:bg-primary-50/50 dark:hover:bg-primary-950/25">
                                            <Table.Td className="whitespace-nowrap">{toDisplayDateTime(log.created_at)}</Table.Td>
                                            <Table.Td>
                                                <div className="font-medium text-slate-900 dark:text-slate-50">{log.actor_name || 'Sistem'}</div>
                                                {log.actor_roles && <div className="text-xs text-slate-500 dark:text-slate-400">{log.actor_roles}</div>}
                                            </Table.Td>
                                            <Table.Td><EventBadge event={log.event} /></Table.Td>
                                            <Table.Td>
                                                <div className="break-words font-medium text-slate-900 dark:text-slate-50">{log.auditable_label || typeLabel(log.auditable_type)}</div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">{typeLabel(log.auditable_type)}</div>
                                            </Table.Td>
                                            <Table.Td className="min-w-64"><DiffList event={log.event} oldValues={log.old_values} newValues={log.new_values} /></Table.Td>
                                            <Table.Td className="min-w-40"><ReasonCell reason={log.reason} /></Table.Td>
                                        </tr>
                                    ))
                                )}
                            </Table.Tbody>
                        </Table>
                    </Table.Card>
                </div>

                <div className="space-y-3 md:hidden">
                    {logs.data.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <EmptyState
                                title={hasFilters ? 'Tidak ada catatan untuk saringan ini' : 'Belum ada catatan audit'}
                                className="py-10"
                                action={hasFilters && (
                                    <button type="button" onClick={reset} className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                        Atur ulang saringan
                                    </button>
                                )}
                            />
                        </div>
                    ) : (
                        logs.data.map((log) => (
                            <article key={log.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <EventBadge event={log.event} />
                                    <time className="text-xs text-slate-500 dark:text-slate-400">{toDisplayDateTime(log.created_at)}</time>
                                </div>
                                <h2 className="mt-2 break-words text-sm font-semibold text-slate-900 dark:text-slate-50">
                                    {log.auditable_label || typeLabel(log.auditable_type)}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    {typeLabel(log.auditable_type)} oleh {log.actor_name || 'Sistem'}
                                    {log.actor_roles ? ` (${log.actor_roles})` : ''}
                                </p>
                                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                    <DiffList event={log.event} oldValues={log.old_values} newValues={log.new_values} />
                                </div>
                                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                                    Alasan: <ReasonCell reason={log.reason} />
                                </p>
                            </article>
                        ))
                    )}
                </div>

                <Pagination links={logs.links} />
            </div>
        </>
    );
}
