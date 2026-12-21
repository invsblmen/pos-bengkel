import React, { useState } from "react";
import {
    IconX,
    IconGauge,
    IconLoader2,
    IconCheck,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import Modal from '@/Components/Dashboard/Modal';

export default function OdometerCheckInModal({
    isOpen,
    onClose,
    onSuccess,
    prevKm = null,
}) {
    const [form, setForm] = useState({
        odometer_km: "",
        notes: "",
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        // Validation
        if (!form.odometer_km.trim()) {
            toast.error("Odometer wajib diisi");
            return;
        }

        const odometerValue = parseInt(form.odometer_km);
        if (prevKm !== null && odometerValue < prevKm) {
            toast.error(
                `Odometer tidak boleh < ${prevKm.toLocaleString('id-ID')} km`
            );
            return;
        }

        setIsSubmitting(true);
        setTimeout(() => {
            onSuccess({
                odometer_km: form.odometer_km,
                notes: form.notes,
            });
            setForm({ odometer_km: "", notes: "" });
            setIsSubmitting(false);
        }, 300);
    };

    const handleClose = () => {
        setForm({ odometer_km: "", notes: "" });
        onClose();
    };

    return (
        <Modal show={isOpen} onClose={handleClose} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl overflow-hidden">
                {/* Header */}
                <div className="border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-slate-900 dark:text-slate-50">
                        <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                            <IconGauge size={20} />
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg">
                                Check-in Kendaraan
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Catat odometer masuk
                            </p>
                        </div>
                    </div>
                    <button aria-label="Tutup"
                        onClick={handleClose}
                        className="w-10 h-10 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors"
                    >
                        <IconX size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Odometer */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Odometer (Km) <span className="text-danger-600 dark:text-danger-400">*</span>
                        </label>
                        <input
                            type="number"
                            name="odometer_km"
                            value={form.odometer_km}
                            onChange={handleChange}
                            placeholder="Masukkan pembacaan odometer"
                            min="0"
                            autoFocus
                            className="w-full h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                        />
                    </div>

                    {/* Notes */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                            Keluhan / Catatan
                        </label>
                        <textarea
                            name="notes"
                            value={form.notes}
                            onChange={handleChange}
                            placeholder="Deskripsi keluhan atau kondisi kendaraan..."
                            rows={4}
                            className="w-full px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:ring-primary-500/20 focus:border-primary-500 transition-colors resize-none"
                        />
                    </div>

                    {/* Info */}
                    {prevKm !== null && (
                        <div className="p-3 bg-primary-50 dark:bg-primary-900/20 rounded-lg border border-primary-100 dark:border-primary-800">
                            <p className="text-xs text-primary-700 dark:text-primary-400">
                                <span className="font-semibold">Odometer terakhir:</span> {prevKm.toLocaleString('id-ID')} km
                            </p>
                        </div>
                    )}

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
                            className="flex-1 h-11 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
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
