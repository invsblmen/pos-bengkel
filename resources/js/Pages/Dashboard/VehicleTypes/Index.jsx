import React, { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import { confirmAction } from '@/Utils/confirm';
import { IconMotorbike, IconPencil, IconPlus, IconPower, IconSearch } from '@tabler/icons-react';

const inputClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50';
const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200';

export default function Index({ types, brands = [], filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const [q, setQ] = useState(filters.q || '');
    const [brand, setBrand] = useState(filters.brand || '');
    const [status, setStatus] = useState(filters.status || 'all');
    const [editing, setEditing] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const form = useForm({ brand: '', model: '', variant: '', year_from: '', year_to: '', is_active: true });

    const applyFilters = (next = {}) => {
        router.get(route('vehicle-types.index'), {
            q: next.q ?? q,
            brand: next.brand ?? brand,
            status: next.status ?? status,
        }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        form.setData({ brand: '', model: '', variant: '', year_from: '', year_to: '', is_active: true });
        setShowForm(true);
    };

    const openEdit = (type) => {
        setEditing(type);
        form.clearErrors();
        form.setData({
            brand: type.brand || '',
            model: type.model || '',
            variant: type.variant || '',
            year_from: type.year_from || '',
            year_to: type.year_to || '',
            is_active: Boolean(type.is_active),
        });
        setShowForm(true);
    };

    const submit = (event) => {
        event.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => setShowForm(false) };
        if (editing) form.put(route('vehicle-types.update', editing.id), options);
        else form.post(route('vehicle-types.store'), options);
    };

    const deactivate = async (type) => {
        const confirmed = await confirmAction({
            title: 'Nonaktifkan tipe motor ini?',
            text: `${type.label} tidak akan muncul di pencarian pemilih. Kendaraan, sparepart, dan jasa yang sudah memakainya tidak berubah.`,
            confirmText: 'Nonaktifkan',
        });
        if (confirmed) router.delete(route('vehicle-types.destroy', type.id), { preserveScroll: true });
    };

    const hasFilters = q || brand || status !== 'all';

    return (
        <>
            <Head title="Tipe Motor" />
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Tipe Motor</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Master merek, model, dan varian untuk kesesuaian sparepart dan jasa, termasuk merek lain titipan partnership.
                        </p>
                    </div>
                    {can('vehicle-types-create') && (
                        <button type="button" onClick={openCreate} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            <IconPlus size={18} aria-hidden="true" /> Tambah Tipe Motor
                        </button>
                    )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-3 lg:flex-row">
                        <div className="relative flex-1">
                            <IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                            <input
                                type="search"
                                value={q}
                                onChange={(event) => setQ(event.target.value)}
                                onKeyDown={(event) => event.key === 'Enter' && applyFilters()}
                                placeholder="Cari merek, model, atau varian..."
                                aria-label="Cari tipe motor"
                                className={`${inputClass} pl-10`}
                            />
                        </div>
                        <select value={brand} onChange={(event) => { setBrand(event.target.value); applyFilters({ brand: event.target.value }); }} aria-label="Saring merek" className={`${inputClass} lg:w-48`}>
                            <option value="">Semua merek</option>
                            {brands.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                        <select value={status} onChange={(event) => { setStatus(event.target.value); applyFilters({ status: event.target.value }); }} aria-label="Saring status" className={`${inputClass} lg:w-44`}>
                            <option value="all">Semua status</option>
                            <option value="active">Aktif</option>
                            <option value="inactive">Nonaktif</option>
                        </select>
                        <button type="button" onClick={() => applyFilters()} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            Terapkan
                        </button>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[820px] text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                    <th className="px-3 py-2.5 font-semibold">Tipe Motor</th>
                                    <th className="px-3 py-2.5 font-semibold">Tahun</th>
                                    <th className="px-3 py-2.5 text-right font-semibold">Kendaraan</th>
                                    <th className="px-3 py-2.5 text-right font-semibold">Sparepart</th>
                                    <th className="px-3 py-2.5 text-right font-semibold">Jasa</th>
                                    <th className="px-3 py-2.5 font-semibold">Status</th>
                                    <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {types.data.map((type) => (
                                    <tr key={type.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                                        <td className="px-3 py-3">
                                            <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-50">
                                                <IconMotorbike size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                                                {type.brand} {type.model}{type.variant ? ` ${type.variant}` : ''}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                                            {type.year_from || type.year_to ? `${type.year_from || '…'}–${type.year_to || 'sekarang'}` : 'Semua tahun'}
                                        </td>
                                        <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{type.vehicles_count}</td>
                                        <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{type.parts_count}</td>
                                        <td className="px-3 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{type.services_count}</td>
                                        <td className="px-3 py-3">
                                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${type.is_active
                                                ? 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300'
                                                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'}`}>
                                                {type.is_active ? 'Aktif' : 'Nonaktif'}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex justify-end gap-1.5">
                                                {can('vehicle-types-update') && (
                                                    <button type="button" onClick={() => openEdit(type)} aria-label={`Ubah ${type.label}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                        <IconPencil size={15} aria-hidden="true" /> Ubah
                                                    </button>
                                                )}
                                                {can('vehicle-types-delete') && type.is_active && (
                                                    <button type="button" onClick={() => deactivate(type)} aria-label={`Nonaktifkan ${type.label}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-100 focus:outline-hidden focus:ring-2 focus:ring-danger-500/25 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300 dark:hover:bg-danger-900/40">
                                                        <IconPower size={15} aria-hidden="true" /> Nonaktifkan
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {types.data.length === 0 && (
                            <div className="py-14 text-center">
                                <IconMotorbike size={36} className="mx-auto text-slate-300 dark:text-slate-600" aria-hidden="true" />
                                <p className="mt-3 font-medium text-slate-800 dark:text-slate-100">
                                    {hasFilters ? 'Tidak ada tipe motor yang cocok' : 'Belum ada tipe motor'}
                                </p>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {hasFilters ? 'Coba longgarkan pencarian atau saringan.' : 'Tambahkan tipe motor pertama untuk menandai kesesuaian sparepart dan jasa.'}
                                </p>
                            </div>
                        )}
                    </div>
                    <Pagination links={types.links} />
                </div>
            </div>

            {showForm && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={editing ? 'Ubah tipe motor' : 'Tambah tipe motor'}>
                    <form onSubmit={submit} className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{editing ? 'Ubah Tipe Motor' : 'Tambah Tipe Motor'}</h2>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="vehicle-type-brand" className={labelClass}>Merek</label>
                                <input id="vehicle-type-brand" value={form.data.brand} onChange={(e) => form.setData('brand', e.target.value)} placeholder="Contoh: Honda" className={inputClass} />
                                {form.errors.brand && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{form.errors.brand}</p>}
                            </div>
                            <div>
                                <label htmlFor="vehicle-type-model" className={labelClass}>Model</label>
                                <input id="vehicle-type-model" value={form.data.model} onChange={(e) => form.setData('model', e.target.value)} placeholder="Contoh: Beat" className={inputClass} />
                                {form.errors.model && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{form.errors.model}</p>}
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="vehicle-type-variant" className={labelClass}>Varian (boleh kosong)</label>
                                <input id="vehicle-type-variant" value={form.data.variant} onChange={(e) => form.setData('variant', e.target.value)} placeholder="Contoh: Street, CBS, Deluxe" className={inputClass} />
                                {form.errors.variant && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{form.errors.variant}</p>}
                            </div>
                            <div>
                                <label htmlFor="vehicle-type-year-from" className={labelClass}>Tahun awal (boleh kosong)</label>
                                <input id="vehicle-type-year-from" type="number" min="1950" max="2100" value={form.data.year_from} onChange={(e) => form.setData('year_from', e.target.value)} placeholder="2020" className={`${inputClass} tabular-nums`} />
                                {form.errors.year_from && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{form.errors.year_from}</p>}
                            </div>
                            <div>
                                <label htmlFor="vehicle-type-year-to" className={labelClass}>Tahun akhir (boleh kosong)</label>
                                <input id="vehicle-type-year-to" type="number" min="1950" max="2100" value={form.data.year_to} onChange={(e) => form.setData('year_to', e.target.value)} placeholder="Kosong berarti sekarang" className={`${inputClass} tabular-nums`} />
                                {form.errors.year_to && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{form.errors.year_to}</p>}
                            </div>
                            <label className="flex min-h-11 items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 sm:col-span-2">
                                <input type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} className="h-5 w-5 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500/30 dark:border-slate-600 dark:bg-slate-800" />
                                Aktif, muncul di pencarian pemilih tipe
                            </label>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setShowForm(false)} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                            <button type="submit" disabled={form.processing} className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                {form.processing ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Tambah Tipe'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </>
    );
}
