import React, { useState } from 'react';
import { Head, useForm, Link } from '@inertiajs/react';
import {
    IconArrowLeft, IconChevronDown, IconDeviceFloppy, IconBox, IconTruck, IconTool,
    IconBolt, IconCylinder, IconGauge, IconFilter, IconLink, IconCircle,
    IconShield, IconSparkles, IconAlertTriangle, IconSettings
} from '@tabler/icons-react';
import toast from 'react-hot-toast';

const AVAILABLE_ICONS = [
    { name: 'Box', icon: IconBox },
    { name: 'Truck', icon: IconTruck },
    { name: 'Tool', icon: IconTool },
    { name: 'Bolt', icon: IconBolt },
    { name: 'Cylinder', icon: IconCylinder },
    { name: 'Gauge', icon: IconGauge },
    { name: 'Filter', icon: IconFilter },
    { name: 'Link', icon: IconLink },
    { name: 'Circle', icon: IconCircle },
    { name: 'Shield', icon: IconShield },
    { name: 'Sparkles', icon: IconSparkles },
    { name: 'Alert', icon: IconAlertTriangle },
    { name: 'Settings', icon: IconSettings },
];

function Edit({ auth, category, parentCategories = [] }) {
    const { data, setData, put, processing, errors } = useForm({
        parent_id: category.parent_id ? String(category.parent_id) : '',
        name: category.name || '',
        description: category.description || '',
        icon: category.icon || 'Box',
    });
    const [showIconPicker, setShowIconPicker] = useState(false);
    const selectedIconDef = AVAILABLE_ICONS.find(i => i.name === data.icon);
    const SelectedIcon = selectedIconDef?.icon || IconBox;


    const handleSubmit = (e) => {
        e.preventDefault();
        put(route('part-categories.update', category.id), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Kategori sparepart berhasil diperbarui!');
            },
            onError: () => {
                toast.error('Gagal memperbarui kategori sparepart!');
            },
        });
    };

    return (
        <>
            <Head title="Edit Kategori Sparepart" />

            <div className="p-6">
                <div className="mx-auto w-full max-w-4xl">
                    {/* Header halaman */}
                    <div className="mb-8">
                        <Link
                            href={route('part-categories.index')}
                            className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-4 transition-colors"
                        >
                            <IconArrowLeft size={18} />
                            <span>Kembali ke Daftar</span>
                        </Link>
                        <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <SelectedIcon size={24} />
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    Edit Kategori Sparepart
                                </h1>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                    Perbarui informasi kategori sparepart
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Form kategori */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Kategori induk */}
                            <div>
                                <label htmlFor="parent_id" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Kategori Induk <span className="text-slate-500 font-normal">(Opsional)</span>
                                </label>
                                <select
                                    id="parent_id" aria-invalid={!!errors.parent_id} aria-describedby={errors.parent_id ? 'parent_id-error' : undefined}
                                    value={data.parent_id}
                                    onChange={(e) => setData('parent_id', e.target.value)}
                                    className={`w-full h-11 px-4 border rounded-lg shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 transition-colors ${
                                        errors.parent_id
                                            ? 'border-danger-500 focus:ring-primary-500/25/25'
                                            : 'border-slate-300 dark:border-slate-700'
                                    } bg-white dark:bg-slate-900 text-slate-900 dark:text-white`}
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
                                    <p id="parent_id-error" className="mt-1.5 text-xs text-danger-700 dark:text-danger-300">{errors.parent_id}</p>
                                )}
                            </div>

                            {/* Nama Kategori */}
                            <div>
                                <label htmlFor="name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Nama Kategori <span className="text-danger-700">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : undefined}
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    className={`w-full h-11 px-4 border rounded-lg shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 transition-colors ${
                                        errors.name
                                            ? 'border-danger-500 focus:ring-primary-500/25/25'
                                            : 'border-slate-300 dark:border-slate-700'
                                    } bg-white dark:bg-slate-900 text-slate-900 dark:text-white`}
                                    placeholder="Contoh: Mesin & Komponen"
                                    required
                                />
                                {errors.name && (
                                    <p id="parent_id-error" className="mt-1.5 text-xs text-danger-700 dark:text-danger-300 flex items-center gap-1">
                                        <IconAlertTriangle size={16} />
                                        {errors.name}
                                    </p>
                                )}
                            </div>

                            {/* Deskripsi */}
                            <div>
                                <label htmlFor="description" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Deskripsi <span className="text-slate-500 font-normal">(Opsional)</span>
                                </label>
                                <textarea
                                    id="description" aria-invalid={!!errors.description} aria-describedby={errors.description ? 'description-error' : undefined}
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    rows={4}
                                    className={`w-full h-11 px-4 border rounded-lg shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 transition-colors ${
                                        errors.description
                                            ? 'border-danger-500 focus:ring-primary-500/25/25'
                                            : 'border-slate-300 dark:border-slate-700'
                                    } bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-500`}
                                    placeholder="Deskripsi singkat tentang kategori ini..."
                                />
                                {errors.description && (
                                    <p id="description-error" className="mt-1.5 text-xs text-danger-700 dark:text-danger-300">{errors.description}</p>
                                )}
                            </div>

                            {/* Pemilih ikon */}
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">
                                    Pilih Ikon <span className="text-slate-500 font-normal">(Opsional)</span>
                                </label>

                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setShowIconPicker(!showIconPicker)} aria-haspopup="true" aria-expanded={showIconPicker}
                                        className="flex h-11 w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 shadow-xs transition-colors hover:border-slate-400 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:hover:border-slate-600"
                                    >
                                        <span className="flex items-center gap-3">
                                            <SelectedIcon size={20} className="text-slate-600 dark:text-slate-300" />
                                            <span>{data.icon}</span>
                                        </span>
                                        <IconChevronDown size={18} className={`text-slate-500 transition-transform duration-150 ${showIconPicker ? 'rotate-180' : ''}`} />
                                    </button>

                                    {/* Kisi ikon */}
                                    {showIconPicker && (
                                        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg p-4 z-50">
                                            <div className="grid grid-cols-4 gap-2">
                                                {AVAILABLE_ICONS.map((item) => {
                                                    const IconComponent = item.icon;
                                                    const isSelected = data.icon === item.name;
                                                    return (
                                                        <button
                                                            key={item.name}
                                                            type="button"
                                                            onClick={() => {
                                                                setData('icon', item.name);
                                                                setShowIconPicker(false);
                                                            }}
                                                            className={`p-3 rounded-lg flex flex-col items-center gap-1 transition-colors ${
                                                                isSelected
                                                                    ? 'bg-primary-100 dark:bg-primary-900/30 border border-primary-500'
                                                                    : 'bg-slate-100 dark:bg-slate-800 border border-transparent hover:border-primary-300'
                                                            }`}
                                                            title={item.name} aria-label={`Pilih ikon ${item.name}`} aria-pressed={isSelected}
                                                        >
                                                            <IconComponent size={24} className={isSelected ? 'text-primary-600 dark:text-primary-400' : 'text-slate-600 dark:text-slate-400'} />
                                                            <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">{item.name}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                    Klik untuk memilih ikon dari koleksi yang tersedia
                                </p>
                            </div>

                            {/* Aksi form */}
                            <div className="flex justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-800">
                                <Link
                                    href={route('part-categories.index')}
                                    className="inline-flex min-h-10 items-center px-6 py-2.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 font-medium rounded-lg transition-colors"
                                >
                                    Batal
                                </Link>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="inline-flex min-h-10 items-center gap-2 px-6 py-2.5 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconDeviceFloppy size={20} />
                                    {processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </>
    );
}
export default Edit;
