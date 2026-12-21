import React, { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import Modal from '@/Components/Dashboard/Modal';
import { EmptyList, FilterSelect, QueueCards, SearchField, useDirectFilters } from '@/Components/Dashboard/PartTransactionList';
import {
    IconAlertTriangle,
    IconCar,
    IconCheck,
    IconChevronDown,
    IconClock,
    IconDownload,
    IconFilter,
    IconReceipt,
    IconShieldCheck,
    IconTool,
    IconX,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import { toDisplayDateShort } from '@/Utils/datetime';

const statusConfig = {
    active: {
        label: 'Aktif',
        badgeClass: 'bg-success-100 text-success-700 border-success-200 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    },
    expiring: {
        label: 'Akan Kedaluwarsa',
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

const defaults = {
    search: '',
    warranty_status: 'all',
    source_type: 'all',
    item_type: 'all',
    customer_id: '',
    vehicle_id: '',
    mechanic_id: '',
    date_from: '',
    date_to: '',
    expiring_in_days: 30,
};


function sourceLabel(sourceType) {
    if ((sourceType || '').includes('PartSale')) return 'Penjualan Sparepart';
    if ((sourceType || '').includes('ServiceOrder')) return 'Order Service';
    return '-';
}

function remainingLabel(item) {
    if (item.resolved_status === 'claimed') return item.claimed_at ? `Diklaim ${(toDisplayDateShort(item.claimed_at) || '-')}` : 'Sudah diklaim';
    if (item.remaining_days === null || item.remaining_days === undefined) return '-';
    if (item.remaining_days < 0) return `Berakhir ${Math.abs(item.remaining_days)} hari lalu`;
    if (item.remaining_days === 0) return 'Berakhir hari ini';
    if (item.remaining_days === 1) return 'Sisa 1 hari';
    return `Sisa ${item.remaining_days} hari`;
}

export default function Index({ warranties, summary, filters, customers = [], vehicles = [], mechanics = [], can = {}, hasWarranties = false }) {
    const { values, change, reset, searching } = useDirectFilters('part-sales.warranties.index', filters, defaults);
    const [claimItem, setClaimItem] = useState(null);
    const [claimNotes, setClaimNotes] = useState('');
    const [claimQuantity, setClaimQuantity] = useState('1');
    const [claiming, setClaiming] = useState(false);

    const advancedActive = values.source_type !== 'all'
        || values.item_type !== 'all'
        || Boolean(values.customer_id)
        || Boolean(values.vehicle_id)
        || Boolean(values.mechanic_id)
        || Boolean(values.date_from)
        || Boolean(values.date_to)
        || Number(values.expiring_in_days) !== 30;
    const [advancedOpen, setAdvancedOpen] = useState(advancedActive);
    const filtered = Boolean(values.search) || values.warranty_status !== 'all' || advancedActive;

    const queueItems = useMemo(() => ([
        {
            key: 'expiring',
            label: 'Akan Kedaluwarsa',
            count: summary?.expiring || 0,
            hint: `Berakhir dalam ${values.expiring_in_days} hari, terdekat tampil dulu`,
            tone: 'warning',
        },
        {
            key: 'active',
            label: 'Garansi Aktif',
            count: summary?.active || 0,
            hint: 'Masih berlaku dan belum diklaim',
            tone: 'success',
        },
        {
            key: 'claimed',
            label: 'Sudah Diklaim',
            count: summary?.claimed || 0,
            hint: 'Klaim sudah dicatat',
            tone: 'primary',
        },
    ]), [summary, values.expiring_in_days]);

    const selectQueue = (item) => {
        change('warranty_status', values.warranty_status === item.key ? 'all' : item.key, true);
    };

    const openClaim = (item) => {
        setClaimItem(item);
        setClaimNotes('');
        setClaimQuantity('1');
    };

    const submitClaim = () => {
        if (!claimItem || claiming) return;
        setClaiming(true);

        const isPartSale = (claimItem.source_type || '').includes('PartSale');
        const url = isPartSale
            ? route('part-sales.details.claim-warranty', { partSale: claimItem.source_id, detail: claimItem.source_detail_id })
            : route('service-orders.details.claim-warranty', { id: claimItem.source_id, detailId: claimItem.source_detail_id });

        router.post(url, isPartSale ? { quantity: Number(claimQuantity || 1), warranty_claim_notes: claimNotes } : { claim_notes: claimNotes }, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Klaim garansi berhasil dicatat');
                setClaimItem(null);
            },
            onError: (errors) => toast.error(errors?.quantity?.[0] || errors?.error?.[0] || errors?.error || 'Gagal mencatat klaim garansi'),
            onFinish: () => setClaiming(false),
        });
    };

    const handleExport = () => {
        window.location.href = route('part-sales.warranties.export', values);
    };

    return (
        <>
            <Head title="Manajemen Garansi" />

            <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconShieldCheck size={20} aria-hidden="true" />
                            </span>
                            Manajemen Garansi
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Garansi aktif diurutkan dari yang paling dekat kedaluwarsa. Total {summary?.all || 0} garansi, {summary?.expired || 0} sudah kedaluwarsa.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href={route('part-sales.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconReceipt size={16} aria-hidden="true" /> Penjualan Sparepart
                        </Link>
                        <button
                            type="button"
                            onClick={handleExport}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDownload size={16} aria-hidden="true" /> Ekspor CSV
                        </button>
                    </div>
                </div>

                <QueueCards items={queueItems} activeKey={values.warranty_status} onSelect={selectQueue} />

                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900" aria-label="Saringan garansi">
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end">
                        <SearchField
                            id="warranty-search"
                            label="Cari garansi"
                            value={values.search}
                            onChange={(value) => change('search', value)}
                            placeholder="Nama pelanggan, nomor referensi, atau sparepart"
                            searching={searching}
                        />
                        <FilterSelect
                            id="warranty-status"
                            label="Status"
                            value={values.warranty_status}
                            onChange={(value) => change('warranty_status', value, true)}
                        >
                            <option value="all">Semua status</option>
                            <option value="expiring">Akan kedaluwarsa</option>
                            <option value="active">Aktif</option>
                            <option value="expired">Kedaluwarsa</option>
                            <option value="claimed">Sudah diklaim</option>
                        </FilterSelect>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setAdvancedOpen((open) => !open)}
                                aria-expanded={advancedOpen}
                                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <IconFilter size={16} aria-hidden="true" />
                                Saringan Lanjutan
                                <IconChevronDown size={16} aria-hidden="true" className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {filtered && (
                                <button
                                    type="button"
                                    onClick={reset}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    <IconX size={16} aria-hidden="true" /> Atur Ulang
                                </button>
                            )}
                        </div>
                    </div>

                    {advancedOpen && (
                        <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                            <FilterSelect id="warranty-source" label="Sumber" value={values.source_type} onChange={(value) => change('source_type', value, true)}>
                                <option value="all">Semua sumber</option>
                                <option value="part_sale">Penjualan Sparepart</option>
                                <option value="service_order">Order Service</option>
                            </FilterSelect>
                            <FilterSelect id="warranty-item-type" label="Jenis item" value={values.item_type} onChange={(value) => change('item_type', value, true)}>
                                <option value="all">Semua item</option>
                                <option value="part">Sparepart</option>
                                <option value="service">Jasa</option>
                            </FilterSelect>
                            <FilterSelect id="warranty-expiring" label="Akan kedaluwarsa dalam" value={String(values.expiring_in_days)} onChange={(value) => change('expiring_in_days', Number(value), true)}>
                                {[7, 14, 30, 60, 90].map((days) => <option key={days} value={days}>{days} hari</option>)}
                            </FilterSelect>
                            <FilterSelect id="warranty-customer" label="Pelanggan" value={values.customer_id} onChange={(value) => change('customer_id', value, true)}>
                                <option value="">Semua pelanggan</option>
                                {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                            </FilterSelect>
                            <FilterSelect id="warranty-vehicle" label="Kendaraan" value={values.vehicle_id} onChange={(value) => change('vehicle_id', value, true)}>
                                <option value="">Semua kendaraan</option>
                                {vehicles.map((vehicle) => (
                                    <option key={vehicle.id} value={vehicle.id}>{vehicle.plate_number} {vehicle.brand} {vehicle.model}</option>
                                ))}
                            </FilterSelect>
                            <FilterSelect id="warranty-mechanic" label="Mekanik" value={values.mechanic_id} onChange={(value) => change('mechanic_id', value, true)}>
                                <option value="">Semua mekanik</option>
                                {mechanics.map((mechanic) => <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>)}
                            </FilterSelect>
                            <div>
                                <label htmlFor="warranty-from" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Mulai garansi dari</label>
                                <input
                                    type="date"
                                    lang="id-ID"
                                    id="warranty-from"
                                    value={values.date_from}
                                    onChange={(event) => change('date_from', event.target.value, true)}
                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                            <div>
                                <label htmlFor="warranty-to" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Mulai garansi sampai</label>
                                <input
                                    type="date"
                                    lang="id-ID"
                                    id="warranty-to"
                                    value={values.date_to}
                                    onChange={(event) => change('date_to', event.target.value, true)}
                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>
                        </div>
                    )}
                </section>

                {warranties?.data?.length > 0 ? (
                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900" aria-label="Daftar garansi">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[980px] text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
                                    <tr>
                                        <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Referensi</th>
                                        <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Pelanggan / Kendaraan</th>
                                        <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Item</th>
                                        <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Berakhir</th>
                                        <th scope="col" className="px-5 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                                        <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {warranties.data.map((item) => {
                                        const conf = statusConfig[item.resolved_status] || statusConfig.active;
                                        const isServiceOrder = (item.source_type || '').includes('ServiceOrder');
                                        const canClaim = ['active', 'expiring'].includes(item.resolved_status)
                                            && (isServiceOrder ? can.claimServiceOrder : can.claimPartSale && Number(item.remaining_quantity ?? 1) > 0);

                                        return (
                                            <tr key={item.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                <td className="px-5 py-4">
                                                    <div className="font-semibold text-slate-900 dark:text-slate-50">{item.reference_number || '-'}</div>
                                                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sourceLabel(item.source_type)} • {(toDisplayDateShort(item.source_date) || '-')}</div>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="font-semibold text-slate-900 dark:text-slate-50">{item.customer_name || '-'}</div>
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                                        <span className="inline-flex items-center gap-1"><IconCar size={12} aria-hidden="true" /> {item.vehicle_label || '-'}</span>
                                                        {isServiceOrder && <span className="inline-flex items-center gap-1"><IconTool size={12} aria-hidden="true" /> {item.mechanic_name || '-'}</span>}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="font-semibold text-slate-900 dark:text-slate-50">{item.item_name || '-'}</div>
                                                    {!isServiceOrder && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Unit sisa {item.remaining_quantity ?? 0} dari {item.quantity ?? 1} · diklaim {item.claimed_quantity ?? 0}</div>}
                                                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                        {item.item_type === 'service' ? 'Jasa' : 'Sparepart'}
                                                        {item.item_number && item.item_number !== '-' ? ` • ${item.item_number}` : ''}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{(toDisplayDateShort(item.warranty_end_date) || '-')}</div>
                                                    <div className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${item.resolved_status === 'expiring' ? 'text-warning-700 dark:text-warning-300' : item.resolved_status === 'expired' ? 'text-danger-700 dark:text-danger-300' : 'text-slate-500 dark:text-slate-400'}`}>
                                                        {item.resolved_status === 'expiring' ? <IconClock size={12} aria-hidden="true" /> : item.resolved_status === 'expired' ? <IconAlertTriangle size={12} aria-hidden="true" /> : <IconCheck size={12} aria-hidden="true" />}
                                                        {remainingLabel(item)}
                                                    </div>
                                                    <div className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                        {(toDisplayDateShort(item.warranty_start_date) || '-')} sampai {(toDisplayDateShort(item.warranty_end_date) || '-')} • {item.warranty_period_days || 0} hari
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-center">
                                                    <span className={`inline-flex items-center whitespace-nowrap rounded-md border px-3 py-1 text-xs font-semibold ${conf.badgeClass}`}>{conf.label}</span>
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    {canClaim ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => openClaim(item)}
                                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                                        >
                                                            <IconShieldCheck size={15} aria-hidden="true" /> Klaim
                                                        </button>
                                                    ) : (
                                                        <span className="text-xs text-slate-500 dark:text-slate-400">-</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
                            <Pagination links={warranties?.links || []} align="right" />
                        </div>
                    </section>
                ) : (
                    <EmptyList
                        filtered={hasWarranties && filtered}
                        title="Belum ada garansi"
                        filteredText="Tidak ada garansi yang cocok dengan pencarian atau saringan ini."
                        emptyText="Garansi tercatat otomatis sesudah penjualan sparepart atau Order Service selesai diserahkan."
                        onReset={reset}
                    />
                )}
            </div>

            <Modal show={Boolean(claimItem)} onClose={() => !claiming && setClaimItem(null)} title="Catat Klaim Garansi" maxWidth="md">
                {claimItem && (
                    <div className="space-y-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950">
                            <p className="font-semibold text-slate-900 dark:text-slate-50">{claimItem.item_name}</p>
                            <p className="mt-1 text-slate-500 dark:text-slate-400">
                                {claimItem.customer_name} • {claimItem.reference_number} • berakhir {(toDisplayDateShort(claimItem.warranty_end_date) || '-')}
                            </p>
                        </div>
                        <div>
                            {!(claimItem.source_type || '').includes('ServiceOrder') && (
                                <div>
                                    <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Sisa unit {claimItem.remaining_quantity ?? 0} dari {claimItem.quantity ?? 1}. Unit pengganti mengurangi stok FIFO.</p>
                                    <label htmlFor="warranty-claim-quantity" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Jumlah Unit Diklaim</label>
                                    <input id="warranty-claim-quantity" type="number" min="1" max={claimItem.remaining_quantity || 1} step="1" value={claimQuantity} onChange={(event) => setClaimQuantity(event.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                                </div>
                            )}
                            <label htmlFor="warranty-claim-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Catatan klaim <span className="font-normal text-slate-500 dark:text-slate-400">(opsional)</span>
                            </label>
                            <textarea
                                id="warranty-claim-notes"
                                value={claimNotes}
                                onChange={(event) => setClaimNotes(event.target.value)}
                                rows={3}
                                maxLength={1000}
                                placeholder="Keluhan atau keterangan klaim"
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setClaimItem(null)}
                                disabled={claiming}
                                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={submitClaim}
                                disabled={claiming}
                                className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                {claiming ? 'Mencatat...' : 'Catat Klaim'}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </>
    );
}
