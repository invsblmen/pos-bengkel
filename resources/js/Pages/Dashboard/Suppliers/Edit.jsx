import React from 'react';
import { Head, useForm, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import {
    IconTruck,
    IconDeviceFloppy,
    IconArrowLeft,
    IconInfoCircle,
    IconPhone,
    IconMapPin
} from '@tabler/icons-react';

export default function Edit({ supplier }) {
    const { data, setData, patch, processing, errors } = useForm({
        name: supplier.name || '',
        phone: supplier.phone || '',
        email: supplier.email || '',
        address: supplier.address || '',
        contact_person: supplier.contact_person || '',
    });

    const submit = (e) => {
        e.preventDefault();
        patch(route('suppliers.update', supplier.id), {
            onSuccess: () => { toast.success('Supplier berhasil diperbarui'); router.reload(); },
            onError: () => toast.error('Gagal memperbarui supplier'),
        });
    };

    return (
        <>
            <Head title="Edit Supplier" />

            <div className="mx-auto w-full max-w-4xl space-y-6">
                {/* Header */}
                <div>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconTruck size={24} />
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    Edit Supplier
                                </h1>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {supplier.name}
                                </p>
                            </div>
                        </div>
                        <Link
                            href={route('suppliers.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={18} />
                            Kembali
                        </Link>
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={submit} className="space-y-6">
                    {/* Informasi Dasar */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/50">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconInfoCircle size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                                        Informasi Supplier
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Data identitas supplier
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid gap-6 md:grid-cols-2">
                                {/* Name */}
                                <div className="md:col-span-2">
                                    <label htmlFor="supplier-name" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nama Supplier <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        id="supplier-name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        placeholder="Masukkan nama supplier"
                                        className={`h-10 w-full rounded-lg border px-3 ${
                                            errors.name
                                                ? 'border-danger-500 dark:border-danger-500'
                                                : 'border-slate-300 dark:border-slate-700'
                                        } bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50`}
                                        required
                                    />
                                    {errors.name && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-300">{errors.name}</p>
                                    )}
                                </div>

                                {/* Email */}
                                <div>
                                    <label htmlFor="supplier-email" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Email
                                    </label>
                                    <input
                                        type="email"
                                        id="supplier-email"
                                        value={data.email}
                                        onChange={(e) => setData('email', e.target.value)}
                                        placeholder="email@supplier.com"
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.email && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-300">{errors.email}</p>
                                    )}
                                </div>

                                {/* Nama Kontak (PIC) */}
                                <div>
                                    <label htmlFor="supplier-contact" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nama Kontak (PIC)
                                    </label>
                                    <input
                                        type="text"
                                        id="supplier-contact"
                                        value={data.contact_person}
                                        onChange={(e) => setData('contact_person', e.target.value)}
                                        placeholder="Nama PIC"
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.contact_person && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-300">{errors.contact_person}</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Kontak */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/50">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconPhone size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                                        Informasi Kontak
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Nomor telepon yang bisa dihubungi
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div>
                                <label htmlFor="supplier-phone" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Nomor Telepon
                                </label>
                                <input
                                    type="text"
                                    id="supplier-phone"
                                    value={data.phone}
                                    onChange={(e) => setData('phone', e.target.value)}
                                    placeholder="08123456789"
                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                                {errors.phone && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-300">{errors.phone}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Alamat */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/50">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconMapPin size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                                        Alamat Supplier
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Lokasi atau alamat lengkap
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <label htmlFor="supplier-address" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Alamat</label>
                            <textarea
                                id="supplier-address"
                                value={data.address}
                                onChange={(e) => setData('address', e.target.value)}
                                rows="4"
                                placeholder="Masukkan alamat lengkap supplier"
                                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            {errors.address && (
                                <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-300">{errors.address}</p>
                            )}
                        </div>
                    </div>

                    {/* Submit Buttons */}
                    <div className="sticky bottom-0 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end">

                        <Link
                            href={route('suppliers.index')}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Batal
                        </Link>                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconDeviceFloppy size={20} />
                            {processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
