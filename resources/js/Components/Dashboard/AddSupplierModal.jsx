import React, { useState } from "react";
import axios from "axios";
import {
    IconTruck,
    IconX,
    IconLoader2,
    IconCheck,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import Modal from '@/Components/Dashboard/Modal';
import { confirmAction } from '@/Utils/confirm';

/**
 * AddSupplierModal - Modal to add new supplier from part creation page
 */
export default function AddSupplierModal({ isOpen, onClose, onSuccess }) {
    const [form, setForm] = useState({
        name: "",
        contact_person: "",
        phone: "",
        email: "",
        address: "",
    });
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        // Clear error when user types
        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: null }));
        }
    };

    const submitSupplier = async (confirmDuplicate = false) => {
        setIsSubmitting(true);
        try {
            const response = await axios.post(
                route("suppliers.storeAjax"),
                { ...form, confirm_duplicate: confirmDuplicate }
            );

            if (response.data.success) {
                toast.success("Supplier berhasil ditambahkan");
                setForm({
                    name: "",
                    contact_person: "",
                    phone: "",
                    email: "",
                    address: "",
                });
                setErrors({});
                onSuccess?.(response.data.data?.supplier || response.data.supplier);
                onClose();
            } else {
                setErrors(response.data.errors || {});
                toast.error(
                    response.data.message || "Gagal menambahkan supplier"
                );
            }
        } catch (err) {
            const serverErrors = err.response?.data?.errors || {};
            const duplicateMessage = serverErrors.duplicate_name?.[0] || serverErrors.duplicate_name;
            // Nama sama diperingatkan server seperti jasa; simpan
            // ulang hanya sesudah pengguna mengonfirmasi sadar.
            if (duplicateMessage && !confirmDuplicate) {
                setIsSubmitting(false);
                const ok = await confirmAction(duplicateMessage, {
                    title: 'Nama supplier sudah ada',
                    confirmText: 'Tetap Simpan',
                });
                if (ok) await submitSupplier(true);
                return;
            }
            if (Object.keys(serverErrors).length > 0) {
                setErrors(Object.fromEntries(
                    Object.entries(serverErrors).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
                ));
            }
            toast.error(
                err.response?.data?.message || "Gagal menambahkan supplier"
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const newErrors = {};
        if (!form.name.trim()) newErrors.name = "Nama supplier wajib diisi";
        if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
            newErrors.email = "Email tidak valid";
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        await submitSupplier(false);
    };

    const handleClose = () => {
        setForm({
            name: "",
            contact_person: "",
            phone: "",
            email: "",
            address: "",
        });
        setErrors({});
        onClose();
    };

    return (
        <Modal show={isOpen} onClose={handleClose} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl overflow-hidden">
                {/* Header */}
                <div className="border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-slate-900 dark:text-slate-50">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                            <IconTruck size={20} />
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg">
                                Tambah Supplier
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Supplier sparepart baru
                            </p>
                        </div>
                    </div>
                    <button aria-label="Tutup"
                        onClick={handleClose}
                        className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    >
                        <IconX size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Nama Supplier{" "}
                            <span className="text-danger-600 dark:text-danger-400">*</span>
                        </label>
                        <input
                            type="text"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="PT. Supplier Jaya"
                            className={`w-full h-11 px-4 rounded-lg border ${
                                errors.name
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                            autoFocus
                        />
                        {errors.name && (
                            <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                {errors.name}
                            </p>
                        )}
                    </div>

                    {/* Contact Person */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Nama Kontak (Opsional)
                        </label>
                        <input
                            type="text"
                            name="contact_person"
                            value={form.contact_person}
                            onChange={handleChange}
                            placeholder="Nama orang yang dapat dihubungi"
                            className={`w-full h-11 px-4 rounded-lg border ${
                                errors.contact_person
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                        />
                        {errors.contact_person && (
                            <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                {errors.contact_person}
                            </p>
                        )}
                    </div>

                    {/* Phone */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            No. Telepon (Opsional)
                        </label>
                        <input
                            type="tel"
                            name="phone"
                            value={form.phone}
                            onChange={handleChange}
                            placeholder="08123456789"
                            className={`w-full h-11 px-4 rounded-lg border ${
                                errors.phone
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                        />
                        {errors.phone && (
                            <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                {errors.phone}
                            </p>
                        )}
                    </div>

                    {/* Email */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Email (Opsional)
                        </label>
                        <input
                            type="email"
                            name="email"
                            value={form.email}
                            onChange={handleChange}
                            placeholder="supplier@email.com"
                            className={`w-full h-11 px-4 rounded-lg border ${
                                errors.email
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                        />
                        {errors.email && (
                            <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                {errors.email}
                            </p>
                        )}
                    </div>

                    {/* Address */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Alamat (Opsional)
                        </label>
                        <textarea
                            name="address"
                            value={form.address}
                            onChange={handleChange}
                            placeholder="Alamat lengkap supplier"
                            rows={3}
                            className={`w-full px-4 py-3 rounded-lg border ${
                                errors.address
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors resize-none`}
                        />
                        {errors.address && (
                            <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                {errors.address}
                            </p>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="flex-1 h-11 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1 h-11 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                        >
                            {isSubmitting ? (
                                <>
                                    <IconLoader2
                                        size={18}
                                        className="animate-spin"
                                    />
                                    Menyimpan...
                                </>
                            ) : (
                                <>
                                    <IconCheck size={18} />
                                    Simpan
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
