import React from "react";
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, usePage } from "@inertiajs/react";
import { IconKey, IconShield } from "@tabler/icons-react";
import Search from "@/Components/Dashboard/Search";
import Pagination from "@/Components/Dashboard/Pagination";

export default function Index() {
    const { permissions, filters } = usePage().props;

    return (
        <>
            <Head title="Hak Akses" />

            {/* Header */}
            <div className="mb-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"><IconKey size={20} /></span>
                            Hak Akses
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {permissions.total || permissions.data?.length || 0}{" "}
                            hak akses terdaftar
                        </p>
                    </div>
                </div>
            </div>

            {/* Search */}
            <div className="mb-4 w-full sm:w-80">
                <Search
                    url={route("permissions.index")}
                    placeholder="Cari hak akses..."
                    initialValue={filters?.search || ""}
                />
            </div>

            {/* Permissions Grid */}
            {permissions.data.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {permissions.data.map((permission, i) => (
                        <div
                            key={permission.id || i}
                            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                        >
                            <div className="flex items-start gap-2">
                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                    <IconShield
                                        size={16}

                                    />
                                </div>
                                <span title={permission.name} className="min-w-0 break-words text-sm font-medium leading-snug text-slate-700 [overflow-wrap:anywhere] dark:text-slate-200">
                                    {permission.name}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <EmptyState title="Hak akses tidak ditemukan" description="Tidak ada hak akses yang cocok dengan pencarian. Coba kata kunci lain." className="py-10" />
                </div>
            )}

            {permissions.last_page !== 1 && (
                <Pagination links={permissions.links} />
            )}
        </>
    );
}
