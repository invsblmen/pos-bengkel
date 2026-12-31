import React from "react";
import EmptyState from '@/Components/Dashboard/EmptyState';
import { Head, useForm, usePage } from "@inertiajs/react";
import Button from "@/Components/Dashboard/Button";
import Input from "@/Components/Dashboard/Input";
import ListBox from "@/Components/Dashboard/ListBox";
import Modal from "@/Components/Dashboard/Modal";
import Search from "@/Components/Dashboard/Search";
import Pagination from "@/Components/Dashboard/Pagination";
import {
    IconCirclePlus,
    IconTrash,
    IconUserShield,
    IconPencilCog,
    IconPencilCheck,
    IconShield,
} from "@tabler/icons-react";
import { confirmWithReason } from '@/Utils/confirm';
import AuditReasonField from '@/Components/Dashboard/AuditReasonField';

// Role Card Component
function RoleCard({ role, onEdit, onDelete }) {
    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        <IconUserShield size={24} />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200 capitalize">
                            {role.name}
                        </h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {role.permissions.length} hak akses
                        </p>
                    </div>
                </div>
            </div>

            {/* Permissions */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50">
                <div className="flex flex-wrap gap-1.5">
                    {role.permissions.slice(0, 6).map((permission, index) => (
                        <span
                            key={index}
                            className="inline-flex items-center gap-1 rounded-md border border-accent-200 bg-accent-100 px-2 py-0.5 text-xs font-medium text-accent-700 dark:border-accent-900/50 dark:bg-accent-950/40 dark:text-accent-300"
                        >
                            <IconShield size={10} />
                            {permission.name}
                        </span>
                    ))}
                    {role.permissions.length > 6 && (
                        <span className="px-2 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                            +{role.permissions.length - 6} lainnya
                        </span>
                    )}
                </div>
            </div>

            {/* Actions */}
            <div className="flex border-t border-slate-100 dark:border-slate-800">
                <button
                    onClick={onEdit}
                    className="flex min-h-10 flex-1 items-center justify-center gap-1.5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconPencilCog size={16} />
                    <span>Edit</span>
                </button>
                {role.name !== "super-admin" && <div className="w-px bg-slate-100 dark:bg-slate-800" />}
                {role.name !== "super-admin" && (
                <button
                    onClick={onDelete}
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
    const { roles, permissions, errors, filters } = usePage().props;

    const {
        data,
        setData,
        transform,
        post,
        delete: destroy,
    } = useForm({
        id: "",
        name: "",
        selectedPermission: [],
        audit_reason: "",
        isUpdate: false,
        isOpen: false,
    });

    const setSelectedPermission = (value) =>
        setData("selectedPermission", value);

    transform((data) => ({
        ...data,
        selectedPermission: data.selectedPermission.map(
            (permission) => permission.id
        ),
        _method: data.isUpdate === true ? "put" : "post",
    }));

    const saveRole = async (e) => {
        e.preventDefault();
        post(route("roles.store"), {
            onSuccess: () =>
                setData({ selectedPermission: [], name: "", audit_reason: "", isOpen: false }),
        });
    };

    const updateRole = async (e) => {
        e.preventDefault();
        post(route("roles.update", data.id), {
            onSuccess: () =>
                setData({
                    id: "",
                    name: "",
                    selectedPermission: [],
                    audit_reason: "",
                    isUpdate: false,
                    isOpen: false,
                }),
        });
    };

    const handleEdit = (role) => {
        setData({
            id: role.id,
            selectedPermission: role.permissions,
            audit_reason: "",
            name: role.name,
            isUpdate: true,
            isOpen: true,
        });
    };

    const handleDelete = async (roleId) => {
        const reason = await confirmWithReason("Hapus grup akses ini?", { danger: true, confirmText: 'Ya, Hapus' });
        if (reason) {
            destroy(route("roles.destroy", roleId), { data: { audit_reason: reason } });
        }
    };

    return (
        <>
            <Head title="Grup Akses" />

            {/* Header */}
            <div className="mb-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"><IconUserShield size={20} /></span>
                            Grup Akses
                        </h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {roles.total || roles.data?.length || 0} grup
                            terdaftar
                        </p>
                    </div>
                    <Button
                        type={"button"}
                        icon={<IconCirclePlus size={18} strokeWidth={1.5} />}
                        className={
                            "bg-slate-900 dark:bg-slate-50 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 shadow-xs"
                        }
                        label={"Tambah Grup"}
                        onClick={() => setData("isOpen", true)}
                    />
                </div>
            </div>

            {/* Search */}
            <div className="mb-4 w-full sm:w-80">
                <Search
                    url={route("roles.index")}
                    placeholder="Cari grup akses..."
                    initialValue={filters?.search || ""}
                />
            </div>

            {/* Modal */}
            <Modal
                show={data.isOpen}
                onClose={() =>
                    setData({
                        isOpen: false,
                        id: "",
                        name: "",
                        selectedPermission: [],
                        isUpdate: false,
                    })
                }
                title={
                    data.isUpdate ? "Ubah Grup Akses" : "Tambah Grup Akses"
                }
                icon={<IconUserShield size={20} strokeWidth={1.5} />}
            >
                <form onSubmit={data.isUpdate ? updateRole : saveRole}>
                    <div className="mb-4">
                        <Input
                            label={"Nama grup"}
                            type={"text"}
                            placeholder={"Masukkan nama grup"}
                            value={data.name}
                            onChange={(e) => setData("name", e.target.value)}
                            errors={errors.name}
                        />
                    </div>
                    <div className="mb-4">
                        <ListBox
                            label={"Pilih hak akses"}
                            data={permissions}
                            selected={data.selectedPermission}
                            setSelected={setSelectedPermission}
                            errors={errors.selectedPermission}
                        />
                    </div>
                    <div className="mb-4">
                        <AuditReasonField
                        value={data.audit_reason}
                        onChange={(e) => setData('audit_reason', e.target.value)}
                        errors={errors?.audit_reason}
                    />
                    </div>
                    <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={() =>
                            setData({
                                isOpen: false,
                                id: "",
                                name: "",
                                selectedPermission: [],
                                audit_reason: "",
                                isUpdate: false,
                            })
                        }
                        className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Batal
                    </button>
                    <Button
                        type={"submit"}
                        icon={<IconPencilCheck size={18} />}
                        className={
                            "flex-1 justify-center bg-slate-900 text-white shadow-xs hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        }
                        label={"Simpan"}
                    />
                    </div>
                </form>
            </Modal>

            {/* Content */}
            {roles.data.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {roles.data.map((role) => (
                        <RoleCard
                            key={role.id}
                            role={role}
                            onEdit={() => handleEdit(role)}
                            onDelete={() => handleDelete(role.id)}
                        />
                    ))}
                </div>
            ) : (
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <EmptyState title="Belum ada grup akses" description="Tambahkan grup akses pertama, atau ubah kata kunci pencarian." className="py-10" action={<Button
                        type={"button"}
                        icon={<IconCirclePlus size={18} />}
                        className={
                            "bg-slate-900 dark:bg-slate-50 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900"
                        }
                        label={"Tambah Grup"}
                        onClick={() => setData("isOpen", true)}
                    />} />
                </div>
            )}

            {roles.last_page !== 1 && <Pagination links={roles.links} />}
        </>
    );
}
