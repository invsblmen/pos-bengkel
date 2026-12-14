import React, { useState, useEffect, useRef } from "react";
import { Head, usePage, Link, router } from "@inertiajs/react";
import Button from "@/Components/Dashboard/Button";
import {
    IconCirclePlus,
    IconDatabaseOff,
    IconPencilCog,
    IconTrash,
    IconLayoutGrid,
    IconList,
    IconPhone,
    IconMapPin,
    IconMail,
    IconId,
    IconCar,
    IconEye,
    IconDots,
    IconX,
} from "@tabler/icons-react";
import Search from "@/Components/Dashboard/Search";
import Table from "@/Components/Dashboard/Table";
import Pagination from "@/Components/Dashboard/Pagination";

// Customer Card for Grid View
function CustomerCard({ customer }) {
    return (
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
            {/* Kepala kartu pelanggan */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-base font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200" aria-hidden="true">
                        {customer.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">
                            {customer.name}
                        </h3>
                    </div>
                </div>
            </div>

            {/* Contact Info - Condensed */}
            {(customer.phone || customer.email || customer.address) && (
                <div className="space-y-2.5 mb-4">
                    {customer.phone && (
                        <div className="flex items-center gap-2.5 min-w-0 group/item">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconPhone size={15} aria-hidden="true" />
                            </div>
                            <span className="text-sm text-slate-700 dark:text-slate-300 truncate">{customer.phone}</span>
                        </div>
                    )}
                    {(customer.identity_type || customer.identity_number) && (
                        <div className="flex items-center gap-2.5 min-w-0 group/item">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconId size={15} aria-hidden="true" />
                            </div>
                            <span className="text-sm text-slate-700 dark:text-slate-300 truncate">
                                {[customer.identity_type, customer.identity_number].filter(Boolean).join(' • ')}
                            </span>
                        </div>
                    )}
                    {customer.email && (
                        <div className="flex items-center gap-2.5 min-w-0 group/item">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconMail size={15} aria-hidden="true" />
                            </div>
                            <span className="text-sm text-slate-700 dark:text-slate-300 truncate">{customer.email}</span>
                        </div>
                    )}
                    {customer.address && (
                        <div className="flex items-start gap-2.5 min-w-0 group/item">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconMapPin size={15} aria-hidden="true" />
                            </div>
                            <span className="text-sm text-slate-700 dark:text-slate-300 line-clamp-2 leading-snug">{customer.address}</span>
                        </div>
                    )}
                </div>
            )}

            {/* Vehicles Badge - Compact */}
            {customer.vehicles && customer.vehicles.length > 0 && (
                <div className="mb-4">
                    <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900">
                        <IconCar size={15} className="shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {customer.vehicles.length} Kendaraan
                        </span>
                    </div>
                    <div className="mt-2 space-y-1">
                        {customer.vehicles.slice(0, 1).map((vehicle) => (
                            <div key={vehicle.id} className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true"></span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{vehicle.plate_number}</span>
                            </div>
                        ))}
                        {customer.vehicles.length > 1 && (
                            <div className="text-xs font-medium text-primary-700 dark:text-primary-300">
                                +{customer.vehicles.length - 1} lainnya
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-1.5 pt-3.5 border-t border-slate-200 dark:border-slate-800">
                <Link
                    href={route("customers.show", customer.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    title="Detail"
                    aria-label={`Lihat detail pelanggan ${customer.name}`}
                >
                    <IconEye size={17} />
                </Link>
                <Link
                    href={route("customers.edit", customer.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    title="Edit"
                    aria-label={`Edit pelanggan ${customer.name}`}
                >
                    <IconPencilCog size={17} />
                </Link>
                <Button
                    type={"delete"}
                    icon={<IconTrash size={17} />}
                    className={
                        "inline-flex h-10 w-10 items-center justify-center rounded-lg text-danger-600 transition-colors hover:bg-danger-100 dark:text-danger-400 dark:hover:bg-danger-900/30"
                    }
                    url={route("customers.destroy", customer.id)}
                    confirmText={`Hapus pelanggan ${customer.name}? Pelanggan yang masih punya kendaraan atau riwayat transaksi tidak bisa dihapus.`}
                    label=""
                    title="Hapus"
                    aria-label={`Hapus pelanggan ${customer.name}`}
                />
            </div>
        </div>
    );
}

export default function Index({ customers }) {
    const { roles, permissions, errors, url } = usePage().props;
    const [viewMode, setViewMode] = useState("grid");
    const [perPage, setPerPage] = useState(customers.per_page || 8);
    const [liveItems, setLiveItems] = useState(customers?.data || []);
    // Sorotan realtime belum terhubung; nilai kosong menjaga render tetap aman.
    const highlightedCustomerIds = [];
    const highlightSecondsLeft = 0;


    // Check if there's an active filter/search
    const hasActiveFilter = new URLSearchParams(window.location.search).has('search');

    // Sync perPage state with customers data
    useEffect(() => {
        if (customers.per_page) {
            setPerPage(customers.per_page);
        }
    }, [customers.per_page]);

    // Sync liveItems when customers prop updates
    useEffect(() => {
        setLiveItems(customers?.data || []);
    }, [customers?.data]);

    const handlePerPageChange = (newPerPage) => {
        setPerPage(newPerPage);
        router.get(route('customers.index'), { per_page: newPerPage }, {
            preserveScroll: true,
            preserveState: true
        });
    };

    const handleClearFilter = () => {
        router.get(route('customers.index'), {}, {
            preserveScroll: true,
            preserveState: false
        });
    };

    return (
        <>
            <Head title="Pelanggan" />

            {/* Header */}
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pelanggan</h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                        {customers.total ?? liveItems.length} pelanggan terdaftar beserta kendaraan dan riwayat servisnya.
                    </p>
                </div>
                <Button
                    type={"link"}
                    icon={<IconCirclePlus size={18} />}
                    label={"Tambah Pelanggan"}
                    href={route("customers.create")}
                />
            </div>

            {/* Toolbar */}
            <div className="mb-6 flex flex-col items-stretch justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
                <div className="flex-1 flex items-center gap-3">
                    <div className="w-full sm:w-96">
                        <Search
                            url={route("customers.index")}
                            placeholder="Cari nama, telepon, atau email"
                        />
                    </div>
                    {/* Clear Filter Button */}
                    {hasActiveFilter && (
                        <button
                            onClick={handleClearFilter}
                            className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            title="Reset filter pencarian"
                        >
                            <IconX size={18} />
                            <span className="hidden text-sm sm:inline">Reset Filter</span>
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    {/* Per Page Select */}
                    {viewMode === "grid" && (
                        <select
                            value={perPage}
                            onChange={(e) => handlePerPageChange(parseInt(e.target.value))}
                            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            title="Jumlah per halaman"
                            aria-label="Jumlah pelanggan per halaman"
                        >
                            <option value="8">8 per halaman</option>
                            <option value="12">12 per halaman</option>
                            <option value="16">16 per halaman</option>
                            <option value="20">20 per halaman</option>
                            <option value="24">24 per halaman</option>
                        </select>
                    )}

                    {/* View Mode Toggle */}
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <button
                            onClick={() => setViewMode("grid")}
                            aria-label="Tampilan kartu"
                            aria-pressed={viewMode === "grid"}
                            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
 viewMode === "grid"
 ? "bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900"
 : "text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
 }`}
                            title="Tampilan kartu"
                        >
                            <IconLayoutGrid size={18} />
                            <span className="hidden sm:inline">Kartu</span>
                        </button>
                        <button
                            onClick={() => setViewMode("list")}
                            aria-label="Tampilan daftar"
                            aria-pressed={viewMode === "list"}
                            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
 viewMode === "list"
 ? "bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900"
 : "text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
 }`}
                            title="Tampilan daftar"
                        >
                            <IconList size={18} />
                            <span className="hidden sm:inline">Daftar</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Content */}
            {liveItems.length > 0 ? (
                viewMode === "grid" ? (
                    /* Grid View */
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                        {liveItems.map((customer) => (
                            <CustomerCard
                                key={customer.id}
                                customer={customer}
                            />
                        ))}
                    </div>
                ) : (
                    /* List View */
                    <Table.Card title={"Data Pelanggan"}>
                        <div className="overflow-x-auto">
                            <Table>
                                <Table.Thead>
                                    <tr>
                                        <Table.Th className="w-12">No</Table.Th>
                                        <Table.Th>Nama Pelanggan</Table.Th>
                                        <Table.Th className="hidden md:table-cell">Telepon</Table.Th>
                                        <Table.Th className="hidden lg:table-cell">Email</Table.Th>
                                        <Table.Th className="hidden xl:table-cell">Alamat</Table.Th>
                                        <Table.Th className="hidden sm:table-cell text-center">Kendaraan</Table.Th>
                                        <Table.Th className="w-32 text-right">Aksi</Table.Th>
                                    </tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {liveItems.map((customer, i) => {
                                        const isHighlighted = highlightedCustomerIds.includes(String(customer.id)) && highlightSecondsLeft > 0;
                                        return (
                                            <tr
                                                className={`border-b border-slate-200 dark:border-slate-700 transition-colors ${
 isHighlighted
 ? 'bg-warning-50 hover:bg-warning-100 dark:bg-warning-900/20 dark:hover:bg-warning-900/30'
 : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
 }`}
                                                key={customer.id}
                                            >
                                            <Table.Td className="text-center text-sm text-slate-500">
                                                {++i + (customers.current_page - 1) * customers.per_page}
                                            </Table.Td>
                                            <Table.Td>
                                                <div className="flex items-center gap-3 py-2">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200" aria-hidden="true">
                                                        {customer.name.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                                                            {customer.name}
                                                        </p>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400 md:hidden">
                                                            {[customer.phone, customer.identity_number]
                                                                .filter(Boolean)
                                                                .join(' • ') || "Tanpa kontak"}
                                                        </p>
                                                        {(customer.identity_type || customer.identity_number) && (
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 hidden md:block">
                                                                {[customer.identity_type, customer.identity_number].filter(Boolean).join(' • ')}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </Table.Td>
                                            <Table.Td className="hidden md:table-cell">
                                                <span className="text-sm text-slate-600 dark:text-slate-400">
                                                    {customer.phone || "-"}
                                                </span>
                                            </Table.Td>
                                            <Table.Td className="hidden lg:table-cell">
                                                <span className="text-sm text-slate-600 dark:text-slate-400 truncate max-w-xs block">
                                                    {customer.email || "-"}
                                                </span>
                                            </Table.Td>
                                            <Table.Td className="hidden xl:table-cell">
                                                <span className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 max-w-xs">
                                                    {customer.address || "-"}
                                                </span>
                                            </Table.Td>
                                            <Table.Td className="hidden sm:table-cell">
                                                <div className="flex items-center justify-center">
                                                    {customer.vehicles && customer.vehicles.length > 0 ? (
                                                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                                            <IconCar size={14} />
                                                            {customer.vehicles.length}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-slate-500 dark:text-slate-400">-</span>
                                                    )}
                                                </div>
                                            </Table.Td>
                                            <Table.Td>
                                                <div className="flex items-center justify-end gap-1">
                                                    <Link
                                                        href={route("customers.show", customer.id)}
                                                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                                                        title="Detail"
                                                        aria-label={`Lihat detail pelanggan ${customer.name}`}
                                                    >
                                                        <IconEye size={16} />
                                                    </Link>
                                                    <Link
                                                        href={route("customers.edit", customer.id)}
                                                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                                                        title="Edit"
                                                        aria-label={`Edit pelanggan ${customer.name}`}
                                                    >
                                                        <IconPencilCog size={16} />
                                                    </Link>
                                                    <Button
                                                        type={"delete"}
                                                        icon={<IconTrash size={16} />}
                                                        className={
                                                            "inline-flex h-10 w-10 items-center justify-center rounded-lg text-danger-600 hover:bg-danger-100 dark:text-danger-400 dark:hover:bg-danger-900/30"
                                                        }
                                                        url={route("customers.destroy", customer.id)}
                    confirmText={`Hapus pelanggan ${customer.name}? Pelanggan yang masih punya kendaraan atau riwayat transaksi tidak bisa dihapus.`}
                                                        title="Hapus"
                                                        aria-label={`Hapus pelanggan ${customer.name}`}
                                                    />
                                                </div>
                                            </Table.Td>
                                        </tr>
                                            );
                                        })}
                                </Table.Tbody>
                            </Table>
                        </div>
                    </Table.Card>
                )
            ) : (
                /* Empty State */
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-8 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                        <IconDatabaseOff size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">
                        {hasActiveFilter ? "Tidak ada pelanggan yang cocok" : "Belum ada pelanggan"}
                    </h3>
                    <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                        {hasActiveFilter
                            ? "Tidak ada pelanggan untuk pencarian ini. Reset filter untuk melihat semua pelanggan."
                            : "Tambahkan pelanggan pertama untuk mencatat kendaraan dan riwayat servisnya."}
                    </p>
                    {hasActiveFilter ? (
                        <button
                            type="button"
                            onClick={handleClearFilter}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconX size={18} />
                            Reset Filter
                        </button>
                    ) : (
                        <Button
                            type={"link"}
                            icon={<IconCirclePlus size={18} />}
                            label={"Tambah Pelanggan Pertama"}
                            href={route("customers.create")}
                        />
                    )}
                </div>
            )}

            {customers.last_page !== 1 && (
                <Pagination links={customers.links} />
            )}
        </>
    );
}
