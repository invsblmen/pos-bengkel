import React, { useState } from "react";
import axios from "axios";
import {
    IconUserPlus,
    IconX,
    IconLoader2,
    IconCheck,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import Modal from '@/Components/Dashboard/Modal';

/**
 * Modal tambah pelanggan dari halaman transaksi kasir.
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

    return (
        <Modal show={isOpen} onClose={handleClose} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
            <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <div aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                            <IconUserPlus size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                Tambah Pelanggan
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Daftarkan pelanggan baru untuk transaksi ini.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Tutup form pelanggan baru"
                        title="Tutup form pelanggan baru"
                        onClick={handleClose}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    >
                        <IconX size={18} aria-hidden="true" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Name */}
                    <div>
                        <label htmlFor="customer-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Nama Pelanggan{" "}
                            <span aria-hidden="true" className="text-danger-600 dark:text-danger-400">*</span><span className="sr-only">(wajib diisi)</span>
                        </label>
                        <input
                            id="customer-name"
                            type="text"
                            name="name"
                            autoComplete="name"
                            required
                            aria-invalid={errors.name ? true : undefined}
                            aria-describedby={errors.name ? "customer-name-error" : undefined}
                            value={form.name}
                            onChange={handleChange}
                            placeholder="Masukkan nama lengkap"
                            className={`h-11 w-full rounded-lg border px-3.5 text-sm ${
                                errors.name
                                    ? "border-danger-500"
                                    : "border-slate-300 dark:border-slate-700"
                            } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400`}
                            autoFocus
                        />
                        {errors.name && (
                            <p id="customer-name-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.name}
                            </p>
                        )}
                    </div>

                    {/* Phone */}
                    <div>
                        <label htmlFor="customer-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            No. Telepon{" "}
                            <span aria-hidden="true" className="text-danger-600 dark:text-danger-400">*</span><span className="sr-only">(wajib diisi)</span>
                        </label>
                        <input
                            id="customer-phone"
                            type="tel"
                            name="phone"
                            autoComplete="tel"
                            inputMode="tel"
                            required
                            aria-invalid={errors.phone ? true : undefined}
                            aria-describedby={errors.phone ? "customer-phone-error" : "customer-phone-hint"}
                            value={form.phone}
                            onChange={handleChange}
                            placeholder="Contoh: 08123456789"
                            className={`h-11 w-full rounded-lg border px-3.5 text-sm ${
                                errors.phone
                                    ? "border-danger-500"
                                    : "border-slate-300 dark:border-slate-700"
                            } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400`}
                        />
                        <p id="customer-phone-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                            Nomor ini dipakai untuk notifikasi WhatsApp.
                        </p>
                        {errors.phone && (
                            <p id="customer-phone-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.phone}
                            </p>
                        )}
                    </div>

                    {/* Identity Type */}
                    <div>
                        <label htmlFor="customer-identity-type" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Tipe Identitas
                        </label>
                        <select
                            id="customer-identity-type"
                            name="identity_type"
                            aria-invalid={errors.identity_type ? true : undefined}
                            aria-describedby={errors.identity_type ? "customer-identity-type-error" : undefined}
                            value={form.identity_type}
                            onChange={handleChange}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                        >
                            <option value="">Pilih tipe identitas</option>
                            <option value="KTP">KTP</option>
                            <option value="SIM">SIM</option>
                            <option value="Passport">Passport</option>
                        </select>
                        {errors.identity_type && (
                            <p id="customer-identity-type-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.identity_type}
                            </p>
                        )}
                    </div>

                    {/* Identity Number */}
                    <div>
                        <label htmlFor="customer-identity-number" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Nomor Identitas
                        </label>
                        <input
                            id="customer-identity-number"
                            type="text"
                            name="identity_number"
                            aria-invalid={errors.identity_number ? true : undefined}
                            aria-describedby={errors.identity_number ? "customer-identity-number-error" : undefined}
                            value={form.identity_number}
                            onChange={handleChange}
                            placeholder="Nomor KTP / SIM / Passport"
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                        />
                        {errors.identity_number && (
                            <p id="customer-identity-number-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.identity_number}
                            </p>
                        )}
                    </div>

                    {/* Email (optional) */}
                    <div>
                        <label htmlFor="customer-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Email (opsional)
                        </label>
                        <input
                            id="customer-email"
                            type="email"
                            name="email"
                            autoComplete="email"
                            aria-invalid={errors.email ? true : undefined}
                            aria-describedby={errors.email ? "customer-email-error" : undefined}
                            value={form.email}
                            onChange={handleChange}
                            placeholder="pelanggan@email.com"
                            className={`h-11 w-full rounded-lg border px-3.5 text-sm ${
                                errors.email
                                    ? "border-danger-500"
                                    : "border-slate-300 dark:border-slate-700"
                            } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400`}
                        />
                        {errors.email && (
                            <p id="customer-email-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.email}
                            </p>
                        )}
                    </div>

                    {/* Address */}
                    <div>
                        <label htmlFor="customer-address" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Alamat <span aria-hidden="true" className="text-danger-600 dark:text-danger-400">*</span><span className="sr-only">(wajib diisi)</span>
                        </label>
                        <textarea
                            id="customer-address"
                            name="address"
                            autoComplete="street-address"
                            required
                            aria-invalid={errors.address ? true : undefined}
                            aria-describedby={errors.address ? "customer-address-error" : undefined}
                            value={form.address}
                            onChange={handleChange}
                            placeholder="Masukkan alamat lengkap"
                            rows={3}
                            className={`w-full rounded-lg border px-3.5 py-3 text-sm ${
                                errors.address
                                    ? "border-danger-500"
                                    : "border-slate-300 dark:border-slate-700"
                            } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400 resize-none`}
                        />
                        {errors.address && (
                            <p id="customer-address-error" role="alert" className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">
                                {errors.address}
                            </p>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="h-11 flex-1 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                        >
                            {isSubmitting ? (
                                <>
                                    <IconLoader2
                                        size={18}
                                        aria-hidden="true"
                                        className="animate-spin"
                                    />
                                    Menyimpan...
                                </>
                            ) : (
                                <>
                                    <IconCheck size={18} aria-hidden="true" />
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

/**
 * Tombol ringkas untuk membuka modal tambah pelanggan.
 */
export function AddCustomerButton({ onClick, className = "" }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex h-12 items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-slate-50 ${className}`}
            title="Tambah pelanggan baru"
            aria-label="Tambah pelanggan baru"
        >
            <IconUserPlus size={18} aria-hidden="true" />
            <span className="hidden sm:inline">Tambah</span>
        </button>
    );
}
