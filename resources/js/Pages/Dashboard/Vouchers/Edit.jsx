import React from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import VoucherForm from './VoucherForm';

export default function Edit({ voucher, parts, partCategories, services, serviceCategories }) {
    const { data, setData, put, processing, errors } = useForm({
        code: voucher.code || '',
        name: voucher.name || '',
        description: voucher.description || '',
        is_active: !!voucher.is_active,
        starts_at: voucher.starts_at || '',
        ends_at: voucher.ends_at || '',
        quota_total: voucher.quota_total || '',
        limit_per_customer: voucher.limit_per_customer || '',
        discount_type: voucher.discount_type || 'percent',
        discount_value: voucher.discount_value || '',
        scope: voucher.scope || 'transaction',
        min_purchase: voucher.min_purchase || 0,
        max_discount: voucher.max_discount || '',
        can_combine_with_discount: !!voucher.can_combine_with_discount,
        eligible_parts: (voucher.eligible_parts || []).map(p => String(p.id)),
        eligible_part_categories: (voucher.eligible_part_categories || []).map(p => String(p.id)),
        eligible_services: (voucher.eligible_services || []).map(s => String(s.id)),
        eligible_service_categories: (voucher.eligible_service_categories || []).map(s => String(s.id)),
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route('vouchers.update', voucher.id));
    };

    return (
        <>
            <Head title="Edit Voucher" />

            <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Edit Voucher</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Perbarui kode, nilai diskon, periode, dan kuota voucher.</p>
                    </div>
                    <Link href={route('vouchers.index')} className="inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Kembali</Link>
                </div>

                <VoucherForm
                    data={data}
                    setData={setData}
                    errors={errors}
                    parts={parts}
                    partCategories={partCategories}
                    services={services}
                    serviceCategories={serviceCategories}
                    submitting={processing}
                />

                <div className="flex justify-end gap-3">

                    <Link href={route('vouchers.index')} className="inline-flex min-h-10 items-center rounded-lg px-6 py-2.5 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</Link>
                    <button type="submit" disabled={processing} className="inline-flex min-h-10 items-center rounded-lg px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                        {processing ? 'Menyimpan...' : 'Perbarui Voucher'}
                    </button>
                </div>
            </form>
        </>
    );
}
