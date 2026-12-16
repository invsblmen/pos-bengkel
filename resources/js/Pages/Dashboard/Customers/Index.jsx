import React, { useState, useEffect, useRef } from "react";
import { Head, usePage, Link, router } from "@inertiajs/react";
import Button from "@/Components/Dashboard/Button";
import {
    IconCirclePlus,
    IconDatabaseOff,
    IconLayoutGrid,
    IconList,
    IconPhone,
    IconMapPin,
    IconMail,
    IconId,
    IconCar,
    IconX,
} from "@tabler/icons-react";
import { PerPageSelect, SearchInput, useDebouncedSearch } from "@/Components/Dashboard/Toolbar";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { RowActions, useStoredView } from "@/Components/Dashboard/PartTransactionList";
import { formatPlate } from "@/Utils/plate";
import { confirmAction } from "@/Utils/confirm";
import Swal from "sweetalert2";
import Table from "@/Components/Dashboard/Table";
import Pagination from "@/Components/Dashboard/Pagination";

async function deleteCustomer(customer) {
    const ok = await confirmAction(
        `Hapus pelanggan ${customer.name}? Pelanggan yang masih punya kendaraan atau riwayat transaksi tidak bisa dihapus.`,
        { title: "Hapus Data?", confirmText: "Ya, Hapus!", danger: true },
    );
    if (!ok) return;
    router.delete(route("customers.destroy", customer.id), {
        onSuccess: (page) => {
            Swal.fire({ title: "Berhasil!", text: page.props?.flash?.success || "Data berhasil dihapus!", icon: "success", showConfirmButton: false, timer: 1500 });
            router.reload();
        },
        onError: (errors) => {
            Swal.fire({ title: "Tidak Bisa Dihapus", text: Object.values(errors || {}).flat()[0] || "Gagal menghapus data", icon: "error" });
            router.reload();
        },
    });
}

function customerActions(customer, can) {
    return [
        can("customers-edit") && { label: "Edit", href: route("customers.edit", customer.id) },
        can("customers-delete") && { label: "Hapus", danger: true, onClick: () => deleteCustomer(customer) },
    ];
}

// Customer Card for Grid View
function CustomerCard({ customer, can }) {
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
                                <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{formatPlate(vehicle.plate_number)}</span>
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

            <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800">
                <RowActions
                    primary={{ label: "Detail", variant: "outline", href: route("customers.show", customer.id) }}
                    actions={customerActions(customer, can)}
                    label={customer.name}
                />
            </div>
        </div>
    );
}

export default function Index({ customers }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const [viewMode, setViewMode] = useStoredView("pos-bengkel:customers-view");
    const [perPage, setPerPage] = useState(customers.per_page || 8);
    const [liveItems, setLiveItems] = useState(customers?.data || []);
    // Sorotan realtime belum terhubung; nilai kosong menjaga render tetap aman.
    const highlightedCustomerIds = [];
    const highlightSecondsLeft = 0;


    const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('search') || '');
    const appliedSearch = new URLSearchParams(window.location.search).get('search') || '';
    const hasActiveFilter = Boolean(search);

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

    const visitCustomers = (nextSearch, nextPerPage = perPage) => {
        router.get(route('customers.index'), {
            search: nextSearch || undefined,
            per_page: nextPerPage,
        }, { preserveScroll: true, preserveState: true, replace: true });
    };

    // Pencarian otomatis; parameter server tetap "search".
    useDebouncedSearch(search, appliedSearch, (value) => visitCustomers(value));

    const handlePerPageChange = (newPerPage) => {
        setPerPage(newPerPage);
        visitCustomers(search, newPerPage);
    };

    const handleClearFilter = () => {
        setSearch('');
        visitCustomers('');
    };

    return (
        <>
            <Head title="Pelanggan" />

            <PageHeader
                title="Pelanggan"
                description={`${customers.total ?? liveItems.length} pelanggan terdaftar beserta kendaraan dan riwayat servisnya.`}
            >
                {can("customers-create") && (
                    <Button
                        type={"link"}
                        icon={<IconCirclePlus size={18} />}
                        label={"Tambah Pelanggan"}
                        href={route("customers.create")}
                    />
                )}
            </PageHeader>

            {/* Toolbar */}
            <div className="mb-6 mt-6 flex flex-col items-stretch justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
                <div className="flex-1 flex items-center gap-3">
                    <div className="w-full sm:w-96">
                        <SearchInput
                            id="customer-search"
                            value={search}
                            onChange={setSearch}
                            onEnter={() => visitCustomers(search)}
                            placeholder="Cari nama, telepon, atau email"
                            ariaLabel="Cari pelanggan"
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
                    {true && (
                        <PerPageSelect value={perPage} options={[8, 12, 16, 20, 24]} onChange={handlePerPageChange} ariaLabel="Jumlah pelanggan per halaman" />
                    )}

                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        {[
                            ["table", "Tabel", IconList],
                            ["card", "Kartu", IconLayoutGrid],
                        ].map(([mode, label, Icon]) => (
                            <button
                                key={mode}
                                onClick={() => setViewMode(mode)}
                                aria-label={`Tampilan ${label.toLowerCase()}`}
                                aria-pressed={viewMode === mode}
                                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${viewMode === mode ? "bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900" : "text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"}`}
                                title={`Tampilan ${label.toLowerCase()}`}
                            >
                                <Icon size={18} />
                                <span className="hidden sm:inline">{label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Content */}
            {liveItems.length > 0 ? (
                viewMode === "card" ? (
                    /* Grid View */
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                        {liveItems.map((customer) => (
                            <CustomerCard
                                key={customer.id}
                                customer={customer}
                                can={can}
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
                                        <Table.Th className="hidden sm:table-cell">Kendaraan</Table.Th>
                                        <Table.Th align="right" className="w-32">Aksi</Table.Th>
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
                                                <div className="flex items-center gap-3">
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
                                                {customer.vehicles?.length > 0 ? (
                                                    <div className="text-sm text-slate-700 dark:text-slate-200">
                                                        <span className="font-semibold tabular-nums">{customer.vehicles.length} kendaraan</span>
                                                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                            {formatPlate(customer.vehicles[0].plate_number)}
                                                            {customer.vehicles.length > 1 && ` +${customer.vehicles.length - 1} lainnya`}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-sm text-slate-500 dark:text-slate-400">-</span>
                                                )}
                                            </Table.Td>
                                            <Table.Td>
                                                <RowActions
                                                    primary={{ label: "Detail", variant: "outline", href: route("customers.show", customer.id) }}
                                                    actions={customerActions(customer, can)}
                                                    label={customer.name}
                                                />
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
                    ) : can("customers-create") ? (
                        <Button
                            type={"link"}
                            icon={<IconCirclePlus size={18} />}
                            label={"Tambah Pelanggan Pertama"}
                            href={route("customers.create")}
                        />
                    ) : null}
                </div>
            )}

            {customers.last_page !== 1 && (
                <Pagination links={customers.links} />
            )}
        </>
    );
}
