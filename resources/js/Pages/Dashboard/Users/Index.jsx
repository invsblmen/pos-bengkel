import React, { useState } from "react";
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, useForm, usePage, Link } from "@inertiajs/react";
import Button from "@/Components/Dashboard/Button";
import {
    IconCirclePlus,
    IconTrash,
    IconPencilCog,
    IconUser,
    IconShield,
    IconMail,
    IconLayoutGrid,
    IconList,
} from "@tabler/icons-react";
import Search from "@/Components/Dashboard/Search";
import Table from "@/Components/Dashboard/Table";
import Checkbox from "@/Components/Dashboard/Checkbox";
import Pagination from "@/Components/Dashboard/Pagination";
import Swal from "sweetalert2";

// User Card for Grid View
function UserCard({ user, isSelected, onSelect, onDelete, isSelf }) {
    return (
        <div
            className={`
            group rounded-xl border bg-white shadow-xs dark:bg-slate-900
            ${
                isSelected
                    ? "border-primary-500 ring-1 ring-primary-500/30 dark:border-primary-500"
                    : "border-slate-200 dark:border-slate-800"
            }
            overflow-hidden transition hover:border-slate-300 dark:hover:border-slate-700
        `}
        >
            {/* Header with checkbox */}
            <div className="p-4 flex items-start justify-between">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white dark:bg-slate-50 dark:text-slate-900">
                        {user.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                            {user.name}
                        </h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <IconMail size={14} />
                            {user.email}
                        </p>
                    </div>
                </div>
                {!isSelf && (
                    <Checkbox
                        value={user.id}
                        onChange={onSelect}
                        checked={isSelected}
                    />
                )}
            </div>

            {/* Roles */}
            <div className="px-4 pb-3">
                <div className="flex flex-wrap gap-1.5">
                    {user.roles.map((role, index) => (
                        <span
                            key={index}
                            className="inline-flex items-center gap-1 rounded-md border border-accent-200 bg-accent-100 px-2 py-0.5 text-xs font-medium text-accent-700 dark:border-accent-900/50 dark:bg-accent-950/40 dark:text-accent-300"
                        >
                            <IconShield size={12} />
                            {role.name}
                        </span>
                    ))}
                </div>
            </div>

            {/* Actions */}
            <div className="flex border-t border-slate-100 dark:border-slate-800">
                <Link
                    href={route("users.edit", user.id)}
                    className="flex min-h-10 flex-1 items-center justify-center gap-1.5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconPencilCog size={16} />
                    <span>Edit</span>
                </Link>
                {!isSelf && <div className="w-px bg-slate-100 dark:bg-slate-800" />}
                {!isSelf && (
                <button
                    onClick={() => onDelete(user.id)}
                    className="flex min-h-10 flex-1 items-center justify-center gap-1.5 py-3 text-sm font-medium text-danger-600 transition hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/50"
                >
                    <IconTrash size={16} />
                    <span>Hapus</span>
                </button>
                )}
            </div>
        </div>
    );
}

export default function Index() {
    const { users, filters, auth } = usePage().props;
    const [viewMode, setViewMode] = useState("grid");

    const {
        data,
        setData,
        delete: destroy,
        reset,
    } = useForm({
        selectedUser: [],
    });

    const setSelectedUser = (e) => {
        let items = data.selectedUser;
        if (items.some((id) => id === e.target.value))
            items = items.filter((id) => id !== e.target.value);
        else items.push(e.target.value);
        setData("selectedUser", items);
    };

    const deleteData = async (id) => {
        Swal.fire({
            title: "Hapus Pengguna?",
            text: "Data yang dihapus tidak dapat dikembalikan!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#e11d48",
            cancelButtonColor: "#71717a",
            confirmButtonText: "Ya, Hapus!",
            cancelButtonText: "Batal",
        }).then((result) => {
            if (result.isConfirmed) {
                destroy(route("users.destroy", [id]));
                Swal.fire({
                    title: "Berhasil!",
                    text: "Data berhasil dihapus!",
                    icon: "success",
                    showConfirmButton: false,
                    timer: 1500,
                });
                setData("selectedUser", []);
            }
        });
    };

    return (
        <>
            <Head title="Pengguna" />

            {/* Header */}
            <div className="mb-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            Pengguna
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {users.total || users.data?.length || 0} pengguna
                            terdaftar
                        </p>
                    </div>
                    <div className="flex gap-2">
                        {data.selectedUser.length > 0 && (
                            <Button
                                type={"bulk"}
                                icon={<IconTrash size={18} />}
                                className={
                                    "bg-danger-600 hover:bg-danger-700 text-white"
                                }
                                label={`Hapus ${data.selectedUser.length}`}
                                onClick={() => deleteData(data.selectedUser)}
                            />
                        )}
                        <Button
                            type={"link"}
                            href={route("users.create")}
                            icon={
                                <IconCirclePlus size={18} strokeWidth={1.5} />
                            }
                            className={
                                "bg-slate-900 dark:bg-slate-50 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 shadow-xs"
                            }
                            label={"Tambah Pengguna"}
                        />
                    </div>
                </div>
            </div>

            {/* Toolbar */}
            <div className="mb-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                <div className="w-full sm:w-80">
                    <Search
                        url={route("users.index")}
                        placeholder="Cari pengguna..."
                        initialValue={filters?.search || ""}
                    />
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        aria-label="Tampilan kisi"
                        title="Tampilan kisi"
                        aria-pressed={viewMode === "grid"}
                        onClick={() => setViewMode("grid")}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition ${
                            viewMode === "grid"
                                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                : "border-slate-300 bg-white text-slate-500 shadow-xs hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        }`}
                    >
                        <IconLayoutGrid size={20} />
                    </button>
                    <button
                        type="button"
                        aria-label="Tampilan daftar"
                        title="Tampilan daftar"
                        aria-pressed={viewMode === "list"}
                        onClick={() => setViewMode("list")}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition ${
                            viewMode === "list"
                                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                : "border-slate-300 bg-white text-slate-500 shadow-xs hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        }`}
                    >
                        <IconList size={20} />
                    </button>
                </div>
            </div>

            {/* Content */}
            {users.data.length > 0 ? (
                viewMode === "grid" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {users.data.map((user) => (
                            <UserCard
                                key={user.id}
                                user={user}
                                isSelected={data.selectedUser.includes(
                                    user.id.toString()
                                )}
                                onSelect={setSelectedUser}
                                onDelete={deleteData}
                                isSelf={user.id === auth?.user?.id}
                            />
                        ))}
                    </div>
                ) : (
                    <Table.Card title={"Data Pengguna"}>
                        <Table>
                            <Table.Thead>
                                <tr>
                                    <Table.Th className={"w-10"}>
                                        <Checkbox
                                            onChange={(e) => {
                                                const allUserIds =
                                                    users.data
                                                        .filter((user) => user.id !== auth?.user?.id)
                                                        .map((user) =>
                                                            user.id.toString()
                                                        );
                                                setData(
                                                    "selectedUser",
                                                    e.target.checked
                                                        ? allUserIds
                                                        : []
                                                );
                                            }}
                                            checked={
                                                data.selectedUser.length > 0 &&
                                                data.selectedUser.length ===
                                                    users.data.filter((user) => user.id !== auth?.user?.id).length
                                            }
                                        />
                                    </Table.Th>
                                    <Table.Th className={"w-10"}>No</Table.Th>
                                    <Table.Th>Pengguna</Table.Th>
                                    <Table.Th>Grup Akses</Table.Th>
                                    <Table.Th className={"text-right"}>Aksi</Table.Th>
                                </tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {users.data.map((user, i) => (
                                    <tr
                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                        key={user.id}
                                    >
                                        <Table.Td>
                                            {user.id !== auth?.user?.id && (
                                            <Checkbox
                                                value={user.id}
                                                onChange={setSelectedUser}
                                                checked={data.selectedUser.includes(
                                                    user.id.toString()
                                                )}
                                            />
                                            )}
                                        </Table.Td>
                                        <Table.Td className={"text-center"}>
                                            {++i +
                                                (users.current_page - 1) *
                                                    users.per_page}
                                        </Table.Td>
                                        <Table.Td>
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white dark:bg-slate-50 dark:text-slate-900">
                                                    {user.name
                                                        .charAt(0)
                                                        .toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                                                        {user.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        {user.email}
                                                    </p>
                                                </div>
                                            </div>
                                        </Table.Td>
                                        <Table.Td>
                                            <div className="flex flex-wrap gap-1">
                                                {user.roles.map(
                                                    (role, index) => (
                                                        <span
                                                            key={index}
                                                            className="rounded-md border border-accent-200 bg-accent-100 px-2 py-0.5 text-xs font-medium text-accent-700 dark:border-accent-900/50 dark:bg-accent-950/40 dark:text-accent-300"
                                                        >
                                                            {role.name}
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </Table.Td>
                                        <Table.Td>
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    type={"edit"}
                                                    aria-label={`Edit pengguna ${user.name}`}
                                                    title={`Edit pengguna ${user.name}`}
                                                    icon={
                                                        <IconPencilCog
                                                            size={16}
                                                            strokeWidth={1.5}
                                                        />
                                                    }
                                                    className={
                                                        "border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    }
                                                    href={route(
                                                        "users.edit",
                                                        user.id
                                                    )}
                                                />
                                                {user.id !== auth?.user?.id && (
                                                <Button
                                                    type={"delete"}
                                                    aria-label={`Hapus pengguna ${user.name}`}
                                                    title={`Hapus pengguna ${user.name}`}
                                                    icon={
                                                        <IconTrash
                                                            size={16}
                                                            strokeWidth={1.5}
                                                        />
                                                    }
                                                    className={
                                                        "border border-danger-200 bg-white text-danger-700 shadow-xs hover:bg-danger-50 dark:border-danger-900/50 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/30"
                                                    }
                                                    url={route(
                                                        "users.destroy",
                                                        user.id
                                                    )}
                                                />
                                                )}
                                            </div>
                                        </Table.Td>
                                    </tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </Table.Card>
                )
            ) : (
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <EmptyState title="Belum ada pengguna" description="Tambahkan pengguna pertama, atau ubah kata kunci pencarian." className="py-10" action={<Button
                        type={"link"}
                        icon={<IconCirclePlus size={18} />}
                        className={
                            "bg-slate-900 dark:bg-slate-50 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900"
                        }
                        label={"Tambah Pengguna"}
                        href={route("users.create")}
                    />} />
                </div>
            )}

            {users.last_page !== 1 && <Pagination links={users.links} />}
        </>
    );
}
