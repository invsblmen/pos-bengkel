import React from 'react';
import { Head, useForm, Link, router } from '@inertiajs/react';
import { IconArrowLeft, IconDeviceFloppy } from '@tabler/icons-react';
import toast from 'react-hot-toast';

const BROKEN_ICON_PATTERN = /[\u00c2\u00c3\u00e2\u00f0]/u;

function sanitizeIconValue(value) {
    if (typeof value !== 'string') return '';
    return BROKEN_ICON_PATTERN.test(value) ? '' : value;
}

function Edit({ auth, category, parentCategories = [] }) {
    const { data, setData, put, processing, errors } = useForm({
        parent_id: category?.parent_id ? String(category.parent_id) : '',
        name: category?.name || '',
        description: category?.description || '',
        icon: sanitizeIconValue(category?.icon),
        sort_order: category?.sort_order || 0,
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route('service-categories.update', category.id), {
            preserveScroll: true,
            onSuccess: () => { toast.success('Kategori berhasil diperbarui'); router.reload(); },
            onError: () => toast.error('Gagal memperbarui kategori'),
        });
    };

    return (
        <>
            <Head title="Edit Kategori Layanan" />

            <div className="mx-auto w-full max-w-4xl">
                    {/* Header */}
                    <div className="mb-6">
                        <Link
                            href={route('service-categories.index')}
                            className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                        >
                            <IconArrowLeft size={20} />
                            <span>Kembali ke Kategori Layanan</span>
                        </Link>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            Edit Kategori Layanan
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Perbarui nama, deskripsi, dan urutan kategori ini.
                        </p>
                    </div>

                    {/* Form */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Parent Category */}
                            <div>
                                <label htmlFor="parent_id" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Kategori Induk
                                </label>
                                <select
                                    id="parent_id"
                                    value={data.parent_id}
                                    onChange={(e) => setData('parent_id', e.target.value)}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.parent_id
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                >
                                    <option value="">Tidak ada (kategori utama)</option>
                                    {parentCategories.map((parent) => {
                                        const prefix = parent.depth > 0 ? '\u00a0'.repeat(parent.depth * 2) + '├ ' : '';
                                        return (
                                            <option key={parent.id} value={parent.id}>
                                                {prefix}{parent.name}
                                            </option>
                                        );
                                    })}
                                </select>
                                {errors.parent_id && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.parent_id}</p>
                                )}
                            </div>

                            {/* Name */}
                            <div>
                                <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Nama Kategori <span className="text-danger-600 dark:text-danger-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="name"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.name
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                    placeholder="Contoh: Servis Berkala"
                                    required
                                />
                                {errors.name && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.name}</p>
                                )}
                            </div>

                            {/* Description */}
                            <div>
                                <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Deskripsi
                                </label>
                                <textarea
                                    id="description"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    rows={4}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.description
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                    placeholder="Jelaskan jenis jasa dalam kategori ini"
                                />
                                {errors.description && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.description}</p>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Icon */}
                                <div>
                                    <label htmlFor="icon" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Simbol Kategori (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        id="icon"
                                        value={data.icon}
                                        onChange={(e) => setData('icon', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        placeholder="Kosongkan untuk ikon bawaan"
                                    />
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        Boleh diisi satu emoji. Bila kosong, ikon bawaan akan dipakai.
                                    </p>
                                </div>

                                {/* Sort Order */}
                                <div>
                                    <label htmlFor="sort_order" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Urutan Tampilan
                                    </label>
                                    <input
                                        type="number"
                                        id="sort_order"
                                        value={data.sort_order}
                                        onChange={(e) => setData('sort_order', parseInt(e.target.value) || 0)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        min="0"
                                    />
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        Urutan lebih kecil tampil lebih dulu.
                                    </p>
                                </div>
                            </div>

                            {/* Buttons */}
                            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white sm:order-2"
                                >
                                    <IconDeviceFloppy size={20} />
                                    {processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                                <Link
                                    href={route('service-categories.index')}
                                    className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:order-1"
                                >
                                    Batal
                                </Link>
                            </div>
                        </form>
                    </div>
            </div>
        </>
    );
}
export default Edit;
