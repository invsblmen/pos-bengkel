import React, { useState } from "react";
import { router } from "@inertiajs/react";
import { IconBrandWhatsapp } from "@tabler/icons-react";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { confirmAction } from "@/Utils/confirm";
import { todayLocalDate, toDisplayDateTime } from "@/Utils/datetime";
import { formatPlate } from "@/Utils/plate";

// Status booking dan aksi baris bersama daftar + kalender, agar dua
// halaman tidak punya aturan transisi dan permission yang berbeda.
export const BOOKING_STATUS = {
    scheduled: { label: "Terjadwal", dot: "bg-warning-500" },
    confirmed: { label: "Dikonfirmasi", dot: "bg-primary-500" },
    checked_in: { label: "Sudah Datang", dot: "bg-success-500" },
    no_show: { label: "Tidak Datang", dot: "bg-slate-400 dark:bg-slate-500" },
    cancelled: { label: "Dibatalkan", dot: "bg-danger-500" },
    completed: { label: "Selesai", dot: "bg-success-500" },
};

export const bookingName = (appointment) =>
    appointment?.customer?.name || appointment?.guest_name || "Tanpa nama";

export const bookingPhone = (appointment) =>
    appointment?.customer?.phone || appointment?.guest_phone || "";

export const bookingPlate = (appointment) =>
    formatPlate(appointment?.vehicle?.plate_number || appointment?.plate_number || "");

export const bookingVehicleLabel = (appointment) =>
    [appointment?.vehicle?.brand, appointment?.vehicle?.model].filter(Boolean).join(" ");

const WHATSAPP_LABELS = {
    queued: "menunggu kirim",
    pending: "menunggu kirim",
    sent: "terkirim",
    delivered: "diterima",
    read: "dibaca",
    failed: "gagal terkirim",
};

export function BookingStatus({ appointment }) {
    const status = BOOKING_STATUS[appointment?.status] || {
        label: appointment?.status || "-",
        dot: "bg-slate-400",
    };
    const whatsapp = appointment?.whatsapp;
    return (
        <span className="block">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${status.dot}`} />
                {status.label}
            </span>
            {whatsapp?.status && (
                <span
                    className={`mt-0.5 flex items-center gap-1 text-xs ${
                        whatsapp.status === "failed"
                            ? "text-danger-600 dark:text-danger-300"
                            : "text-slate-500 dark:text-slate-400"
                    }`}
                    title={whatsapp.created_at ? toDisplayDateTime(whatsapp.created_at) : undefined}
                >
                    <IconBrandWhatsapp size={13} aria-hidden="true" className="flex-none" />
                    WhatsApp {WHATSAPP_LABELS[whatsapp.status] || whatsapp.status}
                </span>
            )}
            {appointment?.status === "cancelled" && appointment?.cancellation_reason && (
                <span className="mt-0.5 block max-w-56 truncate text-xs text-slate-500 dark:text-slate-400" title={appointment.cancellation_reason}>
                    {appointment.cancellation_reason}
                </span>
            )}
        </span>
    );
}

export function useBookingActions(can) {
    const [busyId, setBusyId] = useState(null);

    const changeStatus = async (appointment, status, { title, text, confirmText, reasonRequired = false, reasonOptional = false }) => {
        let reason = null;
        if (reasonRequired || reasonOptional) {
            const result = await Swal.fire({
                title,
                text,
                icon: "warning",
                input: "textarea",
                inputLabel: reasonRequired ? "Alasan (wajib)" : "Alasan (opsional)",
                inputPlaceholder: reasonRequired
                    ? "Contoh: pelanggan membatalkan lewat telepon"
                    : "Contoh: tidak ada kabar sampai jam booking lewat",
                showCancelButton: true,
                confirmButtonColor: status === "cancelled" ? "#e11d48" : "#4f46e5",
                cancelButtonColor: "#64748b",
                confirmButtonText: confirmText,
                cancelButtonText: "Kembali",
                reverseButtons: true,
                preConfirm: (value) => {
                    if (reasonRequired && !String(value || "").trim()) {
                        Swal.showValidationMessage("Alasan wajib diisi.");
                        return false;
                    }
                    return String(value || "").trim();
                },
            });
            if (!result.isConfirmed) return;
            reason = result.value || null;
        } else {
            const ok = await confirmAction(text, { title, confirmText });
            if (!ok) return;
        }

        setBusyId(appointment.id);
        router.patch(
            route("appointments.updateStatus", appointment.id),
            { status, reason, expected_updated_at: appointment.updated_at },
            {
                preserveScroll: true,
                onSuccess: (page) => toast.success(page.props?.flash?.success || "Status booking diperbarui."),
                onError: (errors) =>
                    toast.error(Object.values(errors || {}).flat()[0] || "Status booking gagal diperbarui."),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const sendReminder = async (appointment) => {
        const ok = await confirmAction(
            `Kirim pengingat WhatsApp ke ${bookingName(appointment)}${bookingPhone(appointment) ? ` (${bookingPhone(appointment)})` : ""}?`,
            { title: "Kirim Pengingat?", confirmText: "Ya, Kirim" },
        );
        if (!ok) return;
        setBusyId(appointment.id);
        router.post(
            route("whatsapp.messages.reminder", appointment.id),
            {},
            {
                preserveScroll: true,
                onSuccess: (page) => toast.success(page.props?.flash?.success || "Pengingat WhatsApp masuk antrean kirim."),
                onError: (errors) =>
                    toast.error(Object.values(errors || {}).flat()[0] || "Pengingat WhatsApp gagal dikirim."),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const isActive = (appointment) => ["scheduled", "confirmed"].includes(appointment.status);
    const isToday = (appointment) =>
        String(appointment.scheduled_at || "").slice(0, 10) === todayLocalDate();

    const primaryFor = (appointment) => {
        if (
            isActive(appointment) &&
            isToday(appointment) &&
            can("appointments-update") &&
            can("service-orders-create")
        ) {
            return { label: "Terima", href: route("appointments.check-in", appointment.id) };
        }
        if (appointment.service_order?.id) {
            return {
                label: "Buka Order",
                variant: "outline",
                href: route("service-orders.show", appointment.service_order.id),
            };
        }
        return null;
    };

    const actionsFor = (appointment) => {
        const busy = busyId === appointment.id;
        const canUpdate = can("appointments-update");
        return [
            canUpdate && appointment.status === "scheduled" && {
                label: "Konfirmasi",
                disabled: busy,
                onClick: () =>
                    changeStatus(appointment, "confirmed", {
                        title: "Konfirmasi Booking?",
                        text: `Booking ${bookingName(appointment)} ditandai sudah dikonfirmasi ke pelanggan.`,
                        confirmText: "Ya, Konfirmasi",
                    }),
            },
            canUpdate && isActive(appointment) && {
                label: "Tandai Tidak Datang",
                disabled: busy,
                onClick: () =>
                    changeStatus(appointment, "no_show", {
                        title: "Tandai Tidak Datang?",
                        text: `Booking ${bookingName(appointment)} ditandai tidak datang dan slotnya dilepas.`,
                        confirmText: "Ya, Tidak Datang",
                        reasonOptional: true,
                    }),
            },
            canUpdate && isActive(appointment) && {
                label: "Edit Booking",
                href: route("appointments.edit", appointment.id),
            },
            canUpdate && isActive(appointment) && bookingPhone(appointment) && {
                label: "Kirim Pengingat WhatsApp",
                disabled: busy,
                onClick: () => sendReminder(appointment),
            },
            can("appointments-access") && {
                label: "Ekspor ICS",
                onClick: () => {
                    window.location.href = route("appointments.export", appointment.id);
                },
            },
            canUpdate && isActive(appointment) && {
                label: "Batalkan Booking",
                danger: true,
                disabled: busy,
                onClick: () =>
                    changeStatus(appointment, "cancelled", {
                        title: "Batalkan Booking?",
                        text: `Booking ${bookingName(appointment)} dibatalkan dan slotnya dilepas. Riwayatnya tetap tersimpan.`,
                        confirmText: "Ya, Batalkan",
                        reasonRequired: true,
                    }),
            },
        ];
    };

    return { primaryFor, actionsFor };
}
