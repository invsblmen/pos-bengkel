import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import Pagination from '@/Components/Dashboard/Pagination';
import { EmptyList, RowActions, SearchField, useDirectFilters } from '@/Components/Dashboard/PartTransactionList';
import {
    IconAlertTriangle, IconBolt, IconBox, IconCircle, IconCirclePlus,
    IconCylinder, IconFilter, IconGauge, IconLink, IconList, IconPackage,
    IconSettings, IconShield, IconSparkles, IconTool, IconTruck,
} from '@tabler/icons-react';
import { confirmAction, confirmWithReason } from '@/Utils/confirm';
import { formatNumber } from '@/Utils/format';

const ICON_MAP = {
    Box: IconBox,
    Truck: IconTruck,
    Tool: IconTool,
    Bolt: IconBolt,
    Cylinder: IconCylinder,
    Gauge: IconGauge,
    Filter: IconFilter,
    Link: IconLink,
    Circle: IconCircle,
    Shield: IconShield,
    Sparkles: IconSparkles,
    Alert: IconAlertTriangle,
    Settings: IconSettings,
};

export default function Index({ categories, filters, can = {} }) {
    const { values, change, reset, searching } = useDirectFilters(
        'part-categories.index',
        filters,
        { q: '' },
    );
    const [busyId, setBusyId] = useState(null);
    const rows = categories?.data || [];
    const filtered = Boolean(values.q);
    const hasParent = rows.some((category) => category.parent);

    const remove = async (category) => {
        const count = Number(category.parts_count || 0);
        const text = count > 0
            ? `Hapus kategori ${category.name}? Kategori ini masih dipakai ${formatNumber(count)} sparepart, jadi penghapusan akan ditolak sampai sparepartnya dipindahkan.`
            : `Hapus kategori ${category.name}? Kategori ini belum dipakai sparepart.`;
        const auditReason = await confirmWithReason(text, { danger: true, confirmText: 'Hapus Kategori' });
        if (!auditReason) return;
        setBusyId(category.id);
        router.delete(route('part-categories.destroy', category.id), {
            data: { audit_reason: auditReason },
            preserveScroll: true,
            onError: (errors) => toast.error(
                Object.values(errors || {}).flat()[0] || 'Kategori gagal dihapus.',
            ),
            onFinish: () => setBusyId(null),
        });
    };

    return (
        <>
            <Head title="Kategori Sparepart" />

            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kategori Sparepart</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {formatNumber(categories?.total || 0)} kategori, jumlah sparepart pemakai tampil per kategori.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href={route('parts.index')}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconList size={18} aria-hidden="true" /> Kembali ke Sparepart
                    </Link>
                    {can.create && (
                        <Link
                            href={route('part-categories.create')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconCirclePlus size={18} aria-hidden="true" /> Tambah Kategori
                        </Link>
                    )}
                </div>
            </div>

            <div className="mb-4 max-w-md">
                <SearchField
                    id="part-category-search"
                    label="Cari kategori"
                    value={values.q}
                    onChange={(value) => change('q', value)}
                    placeholder="Nama atau deskripsi kategori..."
                    searching={searching}
                />
            </div>

            {rows.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px]">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Kategori</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Deskripsi</th>
                                    {hasParent && (
                                        <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Induk</th>
                                    )}
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Sparepart</th>
                                    {(can.edit || can.delete) && (
                                        <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Aksi</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {rows.map((category) => {
                                    const IconComponent = ICON_MAP[category.icon] || IconPackage;
                                    return (
                                        <tr key={category.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                        <IconComponent size={20} aria-hidden="true" strokeWidth={1.5} />
                                                    </span>
                                                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">{category.name}</span>
                                                </div>
                                            </td>
                                            <td className="max-w-xs px-4 py-3">
                                                <span className="block truncate text-sm text-slate-600 dark:text-slate-400" title={category.description || undefined}>
                                                    {category.description || 'Belum ada deskripsi'}
                                                </span>
                                            </td>
                                            {hasParent && (
                                                <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                                    {category.parent?.name || ''}
                                                </td>
                                            )}
                                            <td className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                {formatNumber(category.parts_count || 0)}
                                            </td>
                                            {(can.edit || can.delete) && (
                                                <td className="px-4 py-3">
                                                    <RowActions
                                                        label={`kategori ${category.name}`}
                                                        primary={can.edit ? { label: 'Edit', href: route('part-categories.edit', category.id) } : null}
                                                        actions={[
                                                            can.delete && {
                                                                label: 'Hapus Kategori',
                                                                danger: true,
                                                                disabled: busyId === category.id,
                                                                onClick: () => remove(category),
                                                            },
                                                        ]}
                                                    />
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <EmptyList
                    filtered={filtered}
                    title="Belum ada kategori sparepart"
                    filteredText="Tidak ada kategori yang cocok dengan pencarian ini. Ubah kata pencarian atau atur ulang saringan."
                    emptyText="Buat kategori pertama agar sparepart bisa dikelompokkan, misalnya Mesin, Rem, dan Kelistrikan."
                    onReset={reset}
                    createHref={can.create ? route('part-categories.create') : null}
                    createLabel="Tambah Kategori Pertama"
                />
            )}

            {categories?.last_page > 1 && <Pagination links={categories.links} />}
        </>
    );
}
