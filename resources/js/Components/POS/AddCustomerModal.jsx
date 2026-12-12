import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import {
    IconUserPlus,
    IconX,
    IconLoader2,
    IconCheck,
} from "@tabler/icons-react";
import toast from "react-hot-toast";

/**
 * AddCustomerModal - Modal to add new customer from transaction page
 */
export default function AddCustomerModal({ isOpen, onClose, onSuccess }) {
    const [form, setForm] = useState({
        name: "",
        phone: "",
        identity_type: "",
        identity_number: "",
        email: "",
        address: "",
    });
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        // Clear error when user types
        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: null }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Basic validation
        const newErrors = {};
        if (!form.name.trim()) newErrors.name = "Nama wajib diisi";
        if (!form.phone.trim()) newErrors.phone = "No. telepon wajib diisi";
        if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
            newErrors.email = "Email tidak valid";
        }
        if (!form.address.trim()) newErrors.address = "Alamat wajib diisi";

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        setIsSubmitting(true);

        try {
            const response = await axios.post(
                route("customers.storeAjax"),
                form
            );

            if (response.data.success) {
                toast.success("Pelanggan berhasil ditambahkan");
                setForm({ name: "", phone: "", identity_type: "", identity_number: "", email: "", address: "" });
                setErrors({});
                setIsSubmitting(false);
                onSuccess?.(response.data.customer);
                onClose();
            } else {
                setErrors(response.data.errors || {});
                toast.error(
                    response.data.message || "Gagal menambahkan pelanggan"
                );
                setIsSubmitting(false);
            }
        } catch (err) {
            console.error("Add customer error:", {
                status: err.response?.status,
                data: err.response?.data,
                message: err.message
            });

            const errorMessage = err.response?.data?.message || err.message || "Gagal menambahkan pelanggan";

            // Handle validation errors from server
            if (err.response?.data?.errors) {
                const serverErrors = err.response.data.errors;
                setErrors(serverErrors);
            } else if (err.response?.status === 422) {
                // Unprocessable entity - validation error
                toast.error("Data tidak valid: " + errorMessage);
            } else if (err.response?.status === 401) {
                toast.error("Anda harus login terlebih dahulu");
            } else if (err.response?.status === 403) {
                toast.error("Anda tidak memiliki izin untuk membuat pelanggan");
            } else {
                toast.error(errorMessage);
            }

            setIsSubmitting(false);
        }
    };

    const handleClose = () => {
        setForm({ name: "", phone: "", identity_type: "", identity_number: "", email: "", address: "" });
        setErrors({});
        onClose();
    };

    if (!isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={(e) => {
                // Only close if clicking the overlay background, not the modal itself
                if (e.target === e.currentTarget) {
                    handleClose();
                }
            }}
        >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="bg-gradient-to-r from-primary-500 to-primary-600 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-white">
                        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                            <IconUserPlus size={20} />
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg">
                                Tambah Pelanggan
                            </h3>
                            <p className="text-sm text-white/80">
                                Daftarkan pelanggan baru
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Tutup form pelanggan baru"
                        onClick={handleClose}
                        className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
                    >
                        <IconX size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Name */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Nama Pelanggan{" "}
                            <span className="text-danger-500">*</span>
                        </label>
                        <input
                            type="text"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="Masukkan nama lengkap"
                            className={`w-full h-11 px-4 rounded-xl border ${
                                errors.name
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all`}
                            autoFocus
                        />
                        {errors.name && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.name}
                            </p>
                        )}
                    </div>

                    {/* Phone */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            No. Telepon{" "}
                            <span className="text-danger-500">*</span>
                        </label>
                        <input
                            type="tel"
                            name="phone"
                            value={form.phone}
                            onChange={handleChange}
                            placeholder="Contoh: 08123456789"
                            className={`w-full h-11 px-4 rounded-xl border ${
                                errors.phone
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all`}
                        />
                        {errors.phone && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.phone}
                            </p>
                        )}
                    </div>

                    {/* Identity Type */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Tipe Identitas
                        </label>
                        <select
                            name="identity_type"
                            value={form.identity_type}
                            onChange={handleChange}
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 focus:ring-primary-500/20 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all"
                        >
                            <option value="">Pilih tipe identitas</option>
                            <option value="KTP">KTP</option>
                            <option value="SIM">SIM</option>
                            <option value="Passport">Passport</option>
                        </select>
                        {errors.identity_type && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.identity_type}
                            </p>
                        )}
                    </div>

                    {/* Identity Number */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Nomor Identitas
                        </label>
                        <input
                            type="text"
                            name="identity_number"
                            value={form.identity_number}
                            onChange={handleChange}
                            placeholder="Nomor KTP / SIM / Passport"
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 focus:ring-primary-500/20 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all"
                        />
                        {errors.identity_number && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.identity_number}
                            </p>
                        )}
                    </div>

                    {/* Email (optional) */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Email (opsional)
                        </label>
                        <input
                            type="email"
                            name="email"
                            value={form.email}
                            onChange={handleChange}
                            placeholder="pelanggan@email.com"
                            className={`w-full h-11 px-4 rounded-xl border ${
                                errors.email
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all`}
                        />
                        {errors.email && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.email}
                            </p>
                        )}
                    </div>

                    {/* Address */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Alamat <span className="text-danger-500">*</span>
                        </label>
                        <textarea
                            name="address"
                            value={form.address}
                            onChange={handleChange}
                            placeholder="Masukkan alamat lengkap"
                            rows={3}
                            className={`w-full px-4 py-3 rounded-xl border ${
                                errors.address
                                    ? "border-danger-500 focus:ring-danger-500/20"
                                    : "border-slate-200 dark:border-slate-700 focus:ring-primary-500/20"
                            } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-all resize-none`}
                        />
                        {errors.address && (
                            <p className="mt-1 text-xs text-danger-500">
                                {errors.address}
                            </p>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1 h-11 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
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
        </div>,
        document.body
    );
}

/**
 * AddCustomerButton - Compact button to trigger modal
 */
export function AddCustomerButton({ onClick, className = "" }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`h-12 px-4 rounded-xl border-2 border-dashed border-primary-300 dark:border-primary-700
                text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-950/30
                font-medium flex items-center gap-2 transition-colors ${className}`}
            title="Tambah pelanggan baru"
        >
            <IconUserPlus size={18} />
            <span className="hidden sm:inline">Tambah</span>
        </button>
    );
}
