import React, { useState } from "react";
import { Head, useForm } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import AuditReasonField from "@/Components/Dashboard/AuditReasonField";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { IconDeviceFloppy, IconBuildingStore, IconPlus, IconX } from "@tabler/icons-react";
import { toDisplayDateLong } from "@/Utils/datetime";

// Nilai hari tutup mengikuti Carbon dayOfWeek: 0 Minggu sampai 6 Sabtu.
const WEEKDAYS = [
    [1, "Senin"],
    [2, "Selasa"],
    [3, "Rabu"],
    [4, "Kamis"],
    [5, "Jumat"],
    [6, "Sabtu"],
    [0, "Minggu"],
];

export default function BusinessProfile({ profile }) {
    const { data, setData, put, errors, processing } = useForm({
        business_name: profile?.business_name ?? "",
        business_phone: profile?.business_phone ?? "",
        business_address: profile?.business_address ?? "",
        facebook: profile?.facebook ?? "",
        instagram: profile?.instagram ?? "",
        tiktok: profile?.tiktok ?? "",
        google_my_business: profile?.google_my_business ?? "",
        website: profile?.website ?? "",
        receipt_note_transaction: profile?.receipt_note_transaction ?? "",
        receipt_note_service_order: profile?.receipt_note_service_order ?? "",
        receipt_note_part_sale: profile?.receipt_note_part_sale ?? "",
        receipt_note_part_purchase: profile?.receipt_note_part_purchase ?? "",
        appointment_open_time: String(profile?.appointment_open_time ?? "07:30").slice(0, 5),
        appointment_close_time: String(profile?.appointment_close_time ?? "16:30").slice(0, 5),
        appointment_slot_minutes: profile?.appointment_slot_minutes ?? 60,
        appointment_capacity_per_slot: profile?.appointment_capacity_per_slot ?? 2,
        appointment_closed_weekdays: (profile?.appointment_closed_weekdays ?? []).map(Number),
        appointment_holidays: (profile?.appointment_holidays ?? []).map((item) =>
            typeof item === "string" ? item : item?.date,
        ).filter(Boolean),
        audit_reason: "",
    });
    const [holidayInput, setHolidayInput] = useState("");

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route("settings.business-profile.update"), { preserveScroll: true });
    };

    return (
        <>
            <Head title="Profil Bisnis" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
                <PageHeader title="Profil Bisnis" description="Informasi bisnis ini akan ditampilkan pada hasil cetak transaksi.">
                    <button type="submit" form="business-profile-form" disabled={processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                        <IconDeviceFloppy size={18} aria-hidden="true" />
                        {processing ? "Menyimpan..." : "Simpan Profil"}
                    </button>
                </PageHeader>
            </div>

            {!profile?.business_name && (
                <div role="status" className="mx-auto mb-6 w-full max-w-4xl rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:border-warning-900 dark:bg-warning-950/50 dark:text-warning-400">
                    Profil bisnis belum diisi. Faktur dan struk tercetak tanpa identitas usaha sampai nama, telepon, dan alamat diisi di bawah.
                </div>
            )}

            <form id="business-profile-form" onSubmit={handleSubmit} className="settings-sticky-form mx-auto w-full max-w-4xl space-y-6">
                <div className="velora-layered space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Informasi Usaha</h2>
                    <Input
                        label="Nama Usaha"
                        type="text"
                        value={data.business_name}
                        onChange={(e) => setData("business_name", e.target.value)}
                        errors={errors?.business_name}
                        placeholder="Contoh: Bengkel Maju Jaya"
                    />

                    <Input
                        label="Nomor HP Usaha"
                        type="text"
                        value={data.business_phone}
                        onChange={(e) => setData("business_phone", e.target.value)}
                        errors={errors?.business_phone}
                        placeholder="Contoh: 081234567890"
                    />

                    <div>
                        <label htmlFor="business-address" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Alamat Usaha
                        </label>
                        <textarea
                            rows={4}
                            id="business-address"
                            value={data.business_address}
                            onChange={(e) =>
                                setData("business_address", e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            placeholder="Contoh: Jl. Raya Contoh No. 12, Jakarta"
                        />
                        {errors?.business_address && (
                            <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                {errors.business_address}
                            </small>
                        )}
                    </div>

                    <h2 className="pt-2 text-base font-semibold text-slate-900 dark:text-slate-50">Media Sosial dan Web</h2>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Input
                            label="Facebook"
                            type="text"
                            value={data.facebook}
                            onChange={(e) => setData("facebook", e.target.value)}
                            errors={errors?.facebook}
                            placeholder="Contoh: bengkelmajujaya"
                        />

                        <Input
                            label="Instagram"
                            type="text"
                            value={data.instagram}
                            onChange={(e) => setData("instagram", e.target.value)}
                            errors={errors?.instagram}
                            placeholder="Contoh: @bengkelmajujaya"
                        />

                        <Input
                            label="TikTok"
                            type="text"
                            value={data.tiktok}
                            onChange={(e) => setData("tiktok", e.target.value)}
                            errors={errors?.tiktok}
                            placeholder="Contoh: @bengkelmajujaya"
                        />

                        <Input
                            label="Google My Business"
                            type="text"
                            value={data.google_my_business}
                            onChange={(e) =>
                                setData("google_my_business", e.target.value)
                            }
                            errors={errors?.google_my_business}
                            placeholder="Contoh: Bengkel Maju Jaya Official"
                        />

                        <Input
                            label="Website"
                            type="text"
                            value={data.website}
                            onChange={(e) => setData("website", e.target.value)}
                            errors={errors?.website}
                            placeholder="Contoh: https://bengkelmajujaya.com"
                        />
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-slate-50">
                            Catatan Nota per Tipe Transaksi
                        </h3>
                        <div className="grid gap-4">
                            <div>
                                <label htmlFor="receipt-note-transaction" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Kasir
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-transaction"
                            value={data.receipt_note_transaction}
                                    onChange={(e) => setData("receipt_note_transaction", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai bukti transaksi. Keluhan dan pengembalian sesuai kebijakan toko."
                                />
                                {errors?.receipt_note_transaction && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_transaction}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-service-order" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Order Servis
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-service-order"
                            value={data.receipt_note_service_order}
                                    onChange={(e) => setData("receipt_note_service_order", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini untuk klaim garansi servis sesuai ketentuan bengkel."
                                />
                                {errors?.receipt_note_service_order && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_service_order}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-part-sale" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Penjualan Sparepart
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-part-sale"
                            value={data.receipt_note_part_sale}
                                    onChange={(e) => setData("receipt_note_part_sale", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai bukti pembelian sparepart."
                                />
                                {errors?.receipt_note_part_sale && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_part_sale}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-part-purchase" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Pembelian Sparepart
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-part-purchase"
                            value={data.receipt_note_part_purchase}
                                    onChange={(e) => setData("receipt_note_part_purchase", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai arsip pembelian sparepart."
                                />
                                {errors?.receipt_note_part_purchase && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_part_purchase}
                                    </small>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="velora-layered space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Booking</h2>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Jam kedatangan yang ditawarkan ke pelanggan, kapasitas motor per slot, hari tutup, dan hari libur.
                        </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        <Input
                            id="appointment-open-time"
                            label="Jam Buka Booking"
                            type="time"
                            value={data.appointment_open_time}
                            onChange={(e) => setData("appointment_open_time", e.target.value)}
                            errors={errors?.appointment_open_time}
                            required
                        />
                        <Input
                            id="appointment-close-time"
                            label="Jam Tutup Booking"
                            type="time"
                            value={data.appointment_close_time}
                            onChange={(e) => setData("appointment_close_time", e.target.value)}
                            errors={errors?.appointment_close_time}
                            required
                        />
                        <div>
                            <label htmlFor="appointment-slot-minutes" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                Interval Slot
                            </label>
                            <select
                                id="appointment-slot-minutes"
                                value={data.appointment_slot_minutes}
                                onChange={(e) => setData("appointment_slot_minutes", Number(e.target.value))}
                                aria-invalid={errors?.appointment_slot_minutes ? true : undefined}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                {[15, 30, 60, 120].map((minutes) => (
                                    <option key={minutes} value={minutes}>
                                        {minutes === 120 ? "2 jam" : `${minutes} menit`}
                                    </option>
                                ))}
                            </select>
                            {errors?.appointment_slot_minutes && (
                                <small className="mt-1 block text-xs text-danger-600 dark:text-danger-300">
                                    {errors.appointment_slot_minutes}
                                </small>
                            )}
                        </div>
                        <Input
                            id="appointment-capacity-per-slot"
                            label="Kapasitas per Slot (motor)"
                            type="number"
                            min="1"
                            max="50"
                            step="1"
                            inputMode="numeric"
                            value={data.appointment_capacity_per_slot}
                            onChange={(e) => setData("appointment_capacity_per_slot", e.target.value)}
                            errors={errors?.appointment_capacity_per_slot}
                            required
                        />
                    </div>

                    <fieldset>
                        <legend className="text-sm font-medium text-slate-700 dark:text-slate-200">Hari Tutup</legend>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {WEEKDAYS.map(([value, label]) => {
                                const checked = data.appointment_closed_weekdays.includes(value);
                                return (
                                    <label
                                        key={value}
                                        className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                                            checked
                                                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() =>
                                                setData(
                                                    "appointment_closed_weekdays",
                                                    checked
                                                        ? data.appointment_closed_weekdays.filter((day) => day !== value)
                                                        : [...data.appointment_closed_weekdays, value].sort(),
                                                )
                                            }
                                            className="h-4 w-4 rounded-sm border-slate-400 text-slate-900 focus:ring-primary-500/25 dark:border-slate-600"
                                        />
                                        {label}
                                    </label>
                                );
                            })}
                        </div>
                        {errors?.appointment_closed_weekdays && (
                            <small className="mt-1 block text-xs text-danger-600 dark:text-danger-300">
                                {errors.appointment_closed_weekdays}
                            </small>
                        )}
                    </fieldset>

                    <div>
                        <label htmlFor="appointment-holiday-input" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Hari Libur
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <input
                                id="appointment-holiday-input"
                                type="date"
                                value={holidayInput}
                                onChange={(e) => setHolidayInput(e.target.value)}
                                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            <button
                                type="button"
                                disabled={!holidayInput || data.appointment_holidays.includes(holidayInput)}
                                onClick={() => {
                                    setData("appointment_holidays", [...data.appointment_holidays, holidayInput].sort());
                                    setHolidayInput("");
                                }}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <IconPlus size={16} aria-hidden="true" /> Tambah Hari Libur
                            </button>
                        </div>
                        {data.appointment_holidays.length > 0 ? (
                            <ul className="mt-3 flex flex-wrap gap-2">
                                {data.appointment_holidays.map((holiday) => (
                                    <li
                                        key={holiday}
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    >
                                        {toDisplayDateLong(holiday)}
                                        <button
                                            type="button"
                                            aria-label={`Hapus hari libur ${toDisplayDateLong(holiday)}`}
                                            onClick={() =>
                                                setData(
                                                    "appointment_holidays",
                                                    data.appointment_holidays.filter((item) => item !== holiday),
                                                )
                                            }
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-700"
                                        >
                                            <IconX size={15} aria-hidden="true" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Belum ada hari libur tercatat.</p>
                        )}
                        {errors?.appointment_holidays && (
                            <small className="mt-1 block text-xs text-danger-600 dark:text-danger-300">
                                {errors.appointment_holidays}
                            </small>
                        )}
                    </div>
                </div>

                <div className="velora-layered rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <AuditReasonField
                        value={data.audit_reason}
                        onChange={(e) => setData("audit_reason", e.target.value)}
                        errors={errors?.audit_reason}
                        label="Alasan perubahan pengaturan"
                        placeholder="Contoh: Ganti gerbang pembayaran sesuai arahan pemilik"
                    />
                </div>

                <div className="sticky bottom-4 flex justify-end rounded-xl border border-slate-200 bg-white/90 p-3 shadow-xs backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90">
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-xs transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconDeviceFloppy size={18} />
                        {processing ? "Menyimpan..." : "Simpan Profil"}
                    </button>
                </div>
            </form>
        </>
    );
}
