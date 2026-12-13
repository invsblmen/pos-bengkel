import React, { useState, useEffect } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { Card, CardBody, CardHeader, CardTitle } from '@/Components/Card';
import {
    IconArrowLeft,
    IconSearch,
    IconCalendar,
    IconClock,
    IconUser,
    IconTool,
} from '@tabler/icons-react';
import { toDisplayDateLong, toDisplayTime, toInputValue } from '@/Utils/datetime';

export default function Edit({ appointment, mechanics }) {
    const [formData, setFormData] = useState({
        customer_id: appointment.customer_id || '',
        vehicle_id: appointment.vehicle_id || '',
        mechanic_id: appointment.mechanic_id,
        scheduled_at: appointment.scheduled_at,
        notes: appointment.notes || '',
    });

    const [customerQuery, setCustomerQuery] = useState('');
    const [customerResults, setCustomerResults] = useState([]);
    const [customerLoading, setCustomerLoading] = useState(false);
    const [selectedCustomer, setSelectedCustomer] = useState(appointment.customer || null);
    const [availableSlots, setAvailableSlots] = useState([]);
    const [availableSlotsLoading, setAvailableSlotsLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    // Format date for datetime-local input (preserve server time, no timezone conversion)
    const formatDateForInput = (dateStr) => {
        // Parse as-is without timezone conversion
        if (!dateStr) return '';
        // If already in correct format, return it
        if (dateStr.includes('T') && dateStr.length >= 16) {
            return dateStr.substring(0, 16);
        }
        // Otherwise parse and format (assumes server sends in local timezone)
        return dateStr.replace(' ', 'T').substring(0, 16);
    };

    const [scheduledAtInput, setScheduledAtInput] = useState(toInputValue(appointment.scheduled_at));

    useEffect(() => {
        setFormData({
            customer_id: appointment.customer_id || '',
            vehicle_id: appointment.vehicle_id || '',
            mechanic_id: appointment.mechanic_id,
            scheduled_at: appointment.scheduled_at,
            notes: appointment.notes || '',
        });
        setSelectedCustomer(appointment.customer || null);
        setScheduledAtInput(toInputValue(appointment.scheduled_at));
    }, [appointment]);

    // Fetch available slots when mechanic or date changes
    useEffect(() => {
        if (formData.mechanic_id && scheduledAtInput) {
            const date = scheduledAtInput.split('T')[0];
            setAvailableSlotsLoading(true);
            fetch(
                route('appointments.available-slots') +
                `?mechanic_id=${formData.mechanic_id}&date=${date}`
            )
                .then((res) => res.json())
                .then((data) => setAvailableSlots(data.available_slots))
                .catch(() => setAvailableSlots([]))
                .finally(() => setAvailableSlotsLoading(false));
        }
    }, [formData.mechanic_id, scheduledAtInput]);

    const handleCustomerSearch = (q) => {
        setCustomerQuery(q);
        if (q && q.length >= 1) {
            setCustomerLoading(true);
            fetch(route('customers.search') + `?q=${encodeURIComponent(q)}`)
                .then((r) => r.json())
                .then((data) => setCustomerResults(data.data || []))
                .catch(() => setCustomerResults([]))
                .finally(() => setCustomerLoading(false));
        } else {
            setCustomerResults([]);
        }
    };

    const handleSelectCustomer = (customer) => {
        setSelectedCustomer(customer);
        setFormData({ ...formData, customer_id: customer.id });
        setCustomerResults([]);
        setCustomerQuery('');
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (submitting) return;
        setErrors({});

        const submitData = {
            customer_id: selectedCustomer?.id || null,
            vehicle_id: formData.vehicle_id || null,
            mechanic_id: formData.mechanic_id,
            scheduled_at: scheduledAtInput.replace('T', ' ') + ':00',
            notes: formData.notes || null,
        };

        setSubmitting(true);
        router.put(route('appointments.update', appointment.id), submitData, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Appointment diperbarui');
                router.reload();
            },
            onError: (errors) => setErrors(errors),
            onFinish: () => setSubmitting(false),
        });
    };

    return (
        <>
            <Head title="Edit Booking" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center gap-4">
                    <Link
                        href={route('appointments.index')}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    >
                        <IconArrowLeft size={20} />
                        Kembali
                    </Link>
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Edit Booking</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Ubah detail booking #{appointment.id}
                        </p>
                    </div>
                </div>

                {/* Current Info */}
                <Card>
                    <CardBody>
                        <div className="grid md:grid-cols-2 gap-4">
                            <div>
                                <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Tanggal & Waktu Saat Ini</p>
                                <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{toDisplayDateLong(appointment.scheduled_at)} {toDisplayTime(appointment.scheduled_at)}</p>
                            </div>
                            <div>
                                <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">Mekanik Saat Ini</p>
                                <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{appointment.mechanic?.name}</p>
                            </div>
                        </div>
                    </CardBody>
                </Card>

                {/* Form */}
                <Card>
                    <CardHeader>
                        <CardTitle>Detail Booking</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Customer */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Pelanggan
                                </label>
                                {selectedCustomer ? (
                                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                                        <div className="flex items-center gap-2">
                                            <IconUser size={18} className="text-slate-400" />
                                            <div>
                                                <p className="font-medium">{selectedCustomer.name}</p>
                                                <p className="text-sm text-slate-500">{selectedCustomer.phone}</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            className="text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
                                            onClick={() => {
                                                setSelectedCustomer(null);
                                                setFormData({ ...formData, customer_id: null });
                                            }}
                                        >
                                            Ganti
                                        </button>
                                    </div>
                                ) : (
                                    <div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-400">
                                                <IconSearch size={16} />
                                            </span>
                                            <input
                                                type="text"
                                                placeholder="Cari nama atau nomor telepon"
                                                value={customerQuery}
                                                onChange={(e) => handleCustomerSearch(e.target.value)}
                                                aria-label="Cari pelanggan"
                                                className="w-full pl-10 pr-4 h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            />
                                        </div>
                                        {customerLoading && (
                                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Mencari...</p>
                                        )}
                                        {!customerLoading && customerQuery && customerResults.length === 0 && (
                                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Tidak ada hasil.</p>
                                        )}
                                        {customerResults.length > 0 && (
                                            <div className="mt-2 max-h-40 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                                {customerResults.map((c) => (
                                                    <button
                                                        type="button"
                                                        key={c.id}
                                                        onClick={() => handleSelectCustomer(c)}
                                                        className="min-h-10 w-full px-4 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                                                    >
                                                        <p className="font-medium text-sm">{c.name}</p>
                                                        <p className="text-xs text-slate-500">{c.phone}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Opsional, kosongkan bila pelanggan belum ditentukan.</p>
                            </div>

                            {/* Mechanic */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Mekanik <span className="text-danger-600">*</span>
                                </label>
                                <div className="flex items-center gap-2">
                                    <IconTool size={18} className="text-slate-400" />
                                    <select
                                        value={formData.mechanic_id}
                                        onChange={(e) => {
                                            setFormData({ ...formData, mechanic_id: e.target.value });
                                            setAvailableSlots([]);
                                        }}
                                        className="flex-1 h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        {mechanics.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name} ({m.specialty})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                {errors.mechanic_id && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.mechanic_id}</p>
                                )}
                            </div>

                            {/* Date & Time */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Tanggal & Waktu <span className="text-danger-600">*</span>
                                </label>
                                <div className="flex items-center gap-2">
                                    <IconCalendar size={18} className="text-slate-400" />
                                    <input
                                        type="datetime-local"
                                        value={scheduledAtInput}
                                        onChange={(e) => setScheduledAtInput(e.target.value)}
                                        className="flex-1 h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>
                                {errors.scheduled_at && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.scheduled_at}</p>
                                )}
                            </div>

                            {/* Available Slots */}
                            {availableSlotsLoading && (
                                <div className="text-sm text-slate-500 dark:text-slate-400" role="status">Memuat slot tersedia...</div>
                            )}

                            {!availableSlotsLoading && availableSlots.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Slot tersedia untuk mekanik ini</p>
                                    <div className="grid grid-cols-3 gap-2">
                                        {availableSlots.map((slot, idx) => (
                                            <button
                                                type="button"
                                                key={idx}
                                                onClick={() => setScheduledAtInput(toInputValue(slot.timestamp))}
                                                className="min-h-10 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                {slot.display}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Notes */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan (opsional)
                                </label>
                                <textarea
                                    value={formData.notes}
                                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                    placeholder="Tambahkan catatan atau permintaan khusus"
                                    rows={4}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                            </div>

                            {/* Actions */}
                            <div className="flex gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    onClick={() => router.get(route('appointments.index'))}
                                    className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </CardBody>
                </Card>
            </div>
        </>
    );
}
