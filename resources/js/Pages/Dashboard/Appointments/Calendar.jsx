import React, { useEffect, useMemo, useRef, useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import {
    IconCalendar,
    IconChevronLeft,
    IconChevronRight,
    IconClock,
    IconFilter,
    IconList,
    IconPlus,
    IconSearch,
    IconUser,
    IconX,
} from "@tabler/icons-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/Components/Card";
import Modal from '@/Components/Dashboard/Modal';
import {
    dateToLocalDateInput,
    toDisplayDateLong,
    toDisplayTime,
    todayLocalDate,
} from "@/Utils/datetime";
import toast from 'react-hot-toast';

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTHS = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
];

const statusLabels = {
    scheduled: "Terjadwal",
    confirmed: "Dikonfirmasi",
    completed: "Selesai",
    cancelled: "Dibatalkan",
};

const statusBadgeClass = {
    scheduled: "bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800",
    confirmed: "bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800",
    completed: "bg-success-100 text-success-700 border-success-200 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800",
    cancelled: "bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800",
};

const statusDotClass = {
    scheduled: "bg-warning-500",
    confirmed: "bg-primary-500",
    completed: "bg-success-500",
    cancelled: "bg-danger-500",
};

export default function AppointmentCalendar({
    calendar_days,
    year,
    month,
    mechanics,
    selected_date = null,
}) {
    const { props } = usePage();
    const csrfToken = props.csrf_token;
    // Sorotan realtime belum terhubung; daftar kosong menjaga render tetap aman.
    const highlightedAppointmentIds = [];

    const [selectedDate, setSelectedDate] = useState(selected_date);
    const [showModal, setShowModal] = useState(false);
    const [booking, setBooking] = useState(false);

    const [selectedMechanic, setSelectedMechanic] = useState("");
    const [selectedSlot, setSelectedSlot] = useState("");
    const [availableSlots, setAvailableSlots] = useState([]);
    const [availableSlotsLoading, setAvailableSlotsLoading] = useState(false);

    const [viewMechanicId, setViewMechanicId] = useState("");
    const [viewStatus, setViewStatus] = useState("all");
    const [agendaQuery, setAgendaQuery] = useState("");

    const [customerQuery, setCustomerQuery] = useState("");
    const [customerResults, setCustomerResults] = useState([]);
    const [customerLoading, setCustomerLoading] = useState(false);
    const [customerError, setCustomerError] = useState("");
    const [selectedCustomer, setSelectedCustomer] = useState(null);

    const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState("");
    const [newCustomerPhone, setNewCustomerPhone] = useState("");
    const [newCustomerEmail, setNewCustomerEmail] = useState("");
    const [newCustomerAddress, setNewCustomerAddress] = useState("");
    const [creatingCustomer, setCreatingCustomer] = useState(false);

    const [notes, setNotes] = useState("");

    const todayStr = todayLocalDate();

    const toDate = (value) =>
        typeof value === "string"
            ? new Date(`${value}T00:00:00`)
            : new Date(value);

    const dayAppointmentsWithFilter = (day) => {
        if (!day || !day.appointments) return [];
        return day.appointments.filter((a) => {
            const byMechanic =
                !viewMechanicId ||
                String(a?.mechanic?.id ?? a?.mechanic_id) === String(viewMechanicId);
            const byStatus = viewStatus === "all" || a.status === viewStatus;
            return byMechanic && byStatus;
        });
    };

    const monthAppointments = useMemo(() => {
        return calendar_days
            .filter((day) => day)
            .flatMap((day) => dayAppointmentsWithFilter(day));
    }, [calendar_days, viewMechanicId, viewStatus]);

    const stats = useMemo(() => {
        return {
            total: monthAppointments.length,
            scheduled: monthAppointments.filter((a) => a.status === "scheduled").length,
            confirmed: monthAppointments.filter((a) => a.status === "confirmed").length,
            completed: monthAppointments.filter((a) => a.status === "completed").length,
            cancelled: monthAppointments.filter((a) => a.status === "cancelled").length,
        };
    }, [monthAppointments]);

    const agendaItems = useMemo(() => {
        let items = [];

        if (selectedDate) {
            const selectedDay = calendar_days.find((d) => d && d.date === selectedDate);
            items = selectedDay ? dayAppointmentsWithFilter(selectedDay) : [];
        } else {
            items = monthAppointments
                .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)))
                .slice(0, 12);
        }

        if (!agendaQuery.trim()) return items;

        const q = agendaQuery.toLowerCase();
        return items.filter((a) => {
            return (
                (a.customer?.name || "").toLowerCase().includes(q) ||
                (a.mechanic?.name || "").toLowerCase().includes(q) ||
                (a.status || "").toLowerCase().includes(q)
            );
        });
    }, [calendar_days, selectedDate, monthAppointments, agendaQuery, viewMechanicId, viewStatus]);

    const handleNavigate = (targetMonth, targetYear) => {
        router.get(route("appointments.calendar"), {
            year: targetYear,
            month: targetMonth,
        });
    };

    const handlePrevMonth = () => {
        const newMonth = month === 1 ? 12 : month - 1;
        const newYear = month === 1 ? year - 1 : year;
        handleNavigate(newMonth, newYear);
    };

    const handleNextMonth = () => {
        const newMonth = month === 12 ? 1 : month + 1;
        const newYear = month === 12 ? year + 1 : year;
        handleNavigate(newMonth, newYear);
    };

    const handleGoToday = () => {
        const now = new Date();
        handleNavigate(now.getMonth() + 1, now.getFullYear());
        setSelectedDate(todayStr);
    };

    const handleMonthChange = (e) => {
        handleNavigate(Number(e.target.value), year);
    };

    const handleYearChange = (e) => {
        handleNavigate(month, Number(e.target.value));
    };

    const handleSelectDate = (day) => {
        if (!day) return;

        setSelectedDate(day.date);
        setShowModal(true);
        setSelectedMechanic("");
        setSelectedSlot("");
        setAvailableSlots([]);
        setSelectedCustomer(null);
        setCustomerQuery("");
        setCustomerResults([]);
        setNotes("");
    };

    const handleMechanicSelect = (mechanicId) => {
        setSelectedMechanic(mechanicId);
        setSelectedSlot("");

        let formattedDate = selectedDate;
        if (typeof selectedDate === "object" && selectedDate.format) {
            formattedDate = selectedDate.format("YYYY-MM-DD");
        } else if (selectedDate instanceof Date) {
            formattedDate = dateToLocalDateInput(selectedDate);
        }

        if (!mechanicId || !formattedDate) {
            setAvailableSlots([]);
            return;
        }

        setAvailableSlotsLoading(true);
        fetch(
            `${route("appointments.available-slots")}?mechanic_id=${mechanicId}&date=${formattedDate}`
        )
            .then((res) => res.json())
            .then((data) => {
                setAvailableSlots(data.available_slots || []);
            })
            .catch(() => {
                setAvailableSlots([]);
            })
            .finally(() => setAvailableSlotsLoading(false));
    };

    const handleBookAppointment = (e) => {
        e.preventDefault();
        if (booking) return;

        if (!selectedMechanic || !selectedSlot) {
            toast.error("Pilih mekanik dan jam terlebih dahulu.");
            return;
        }

        setBooking(true);
        router.post(
            route("appointments.store"),
            {
                mechanic_id: selectedMechanic,
                scheduled_at: selectedSlot,
                customer_id: selectedCustomer?.id ?? null,
                notes: notes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowModal(false);
                    setSelectedMechanic("");
                    setSelectedSlot("");
                    setSelectedCustomer(null);
                    setCustomerQuery("");
                    setAvailableSlots([]);
                    setNotes("");
                },
                onFinish: () => setBooking(false),
                onError: (errors) => {
                    if (errors.scheduled_at) {
                        toast.error(errors.scheduled_at);
                    } else {
                        toast.error("Gagal membuat booking. Silakan coba lagi.");
                    }
                },
            }
        );
    };

    return (
        <>
            <Head title="Kalender Booking" />

            <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Kalender Booking</h1>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                Pantau slot dan agenda booking harian, lalu pilih tanggal untuk membuat booking.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={handleGoToday}
                                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Hari Ini
                            </button>
                            <Link
                                href={route("appointments.index")}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconList size={16} />
                                Daftar Appointment
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />Total Bulan Ini</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{stats.total}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className="h-2 w-2 rounded-full bg-warning-500" aria-hidden="true" />Terjadwal</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{stats.scheduled}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className="h-2 w-2 rounded-full bg-primary-500" aria-hidden="true" />Dikonfirmasi</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{stats.confirmed}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className="h-2 w-2 rounded-full bg-success-500" aria-hidden="true" />Selesai</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{stats.completed}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><span className="h-2 w-2 rounded-full bg-danger-500" aria-hidden="true" />Dibatalkan</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{stats.cancelled}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
                    <div className="xl:col-span-3">
                        <Card>
                            <CardHeader>
                                <div className="flex flex-col gap-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <button aria-label="Bulan sebelumnya"
                                                onClick={handlePrevMonth}
                                                title="Bulan sebelumnya"
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                <IconChevronLeft size={18} />
                                            </button>
                                            <button aria-label="Bulan berikutnya"
                                                onClick={handleNextMonth}
                                                title="Bulan berikutnya"
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                <IconChevronRight size={18} />
                                            </button>
                                            <CardTitle>{MONTHS[month - 1]} {year}</CardTitle>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={month}
                                                aria-label="Bulan"
                                                onChange={handleMonthChange}
                                                className="h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            >
                                                {MONTHS.map((name, idx) => (
                                                    <option key={name} value={idx + 1}>
                                                        {name}
                                                    </option>
                                                ))}
                                            </select>
                                            <select
                                                value={year}
                                                aria-label="Tahun"
                                                onChange={handleYearChange}
                                                className="h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            >
                                                {Array.from({ length: 11 }, (_, i) => year - 5 + i).map((y) => (
                                                    <option key={y} value={y}>
                                                        {y}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                                            <IconFilter size={15} />
                                            <span>Filter</span>
                                        </div>
                                        <select
                                            value={viewMechanicId}
                                            aria-label="Filter mekanik"
                                            onChange={(e) => setViewMechanicId(e.target.value)}
                                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="">Semua Mekanik</option>
                                            {mechanics.map((m) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name}
                                                </option>
                                            ))}
                                        </select>
                                        <select
                                            value={viewStatus}
                                            aria-label="Filter status"
                                            onChange={(e) => setViewStatus(e.target.value)}
                                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="all">Semua Status</option>
                                            {Object.keys(statusLabels).map((key) => (
                                                <option key={key} value={key}>
                                                    {statusLabels[key]}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </CardHeader>

                            <CardBody>
                                <div className="grid grid-cols-7 gap-2 mb-2">
                                    {WEEKDAYS.map((day) => (
                                        <div
                                            key={day}
                                            className="py-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400"
                                        >
                                            {day}
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-7 gap-2">
                                    {calendar_days.map((day, index) => {
                                        if (!day) {
                                            return (
                                                <div
                                                    key={`empty-${index}`}
                                                    className="min-h-[112px] rounded-lg bg-slate-50/70 dark:bg-slate-900/30"
                                                />
                                            );
                                        }

                                        const isToday = day.date === todayStr;
                                        const isSelected = selectedDate === day.date;
                                        const dayNum = day.day_num || toDate(day.date).getDate();
                                        const appointments = dayAppointmentsWithFilter(day);
                                        const isDayHighlighted = appointments.some((apt) => highlightedAppointmentIds.includes(String(apt.id)));

                                        return (
                                            <button
                                                key={day.date}
                                                onClick={() => handleSelectDate(day)}
                                                aria-pressed={isSelected}
                                                aria-label={`${toDisplayDateLong(`${day.date} 00:00:00`)}${appointments.length ? `, ${appointments.length} booking` : ""}`}
                                                className={`min-h-[112px] rounded-lg border p-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/25 ${
 isSelected
 ? "border-primary-500 ring-2 ring-primary-500/25"
 : isDayHighlighted
 ? "border-warning-300 dark:border-warning-700"
 : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
 } ${isToday ? "bg-primary-50/60 dark:bg-primary-950/30" : isDayHighlighted ? "bg-warning-50 dark:bg-warning-900/20" : "bg-white dark:bg-slate-900"}`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span
                                                        className={`text-sm font-semibold inline-flex h-7 w-7 items-center justify-center rounded-full ${
 isToday ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900" : "text-slate-800 dark:text-slate-200"
 }`}
                                                    >
                                                        {dayNum}
                                                    </span>
                                                    {appointments.length > 0 && (
                                                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            {appointments.length} booking
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="mt-2 space-y-1">
                                                    {appointments.slice(0, 3).map((apt) => (
                                                        <div
                                                            key={apt.id}
                                                            className="flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-1"
                                                        >
                                                            <span className={`h-2 w-2 rounded-full ${statusDotClass[apt.status] || "bg-slate-400"}`} />
                                                            <span className="truncate text-[11px] text-slate-700 dark:text-slate-200">
                                                                {toDisplayTime(apt.scheduled_at)} {apt.customer?.name || "Tanpa nama"}
                                                            </span>
                                                        </div>
                                                    ))}
                                                    {appointments.length > 3 && (
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">+{appointments.length - 3} lainnya</p>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </CardBody>
                        </Card>
                    </div>

                    <div>
                        <Card>
                            <CardHeader>
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle>
                                        {selectedDate
                                            ? `Agenda ${toDisplayDateLong(`${selectedDate} 00:00:00`)}`
                                            : "Agenda Bulan Ini"}
                                    </CardTitle>
                                    {selectedDate && (
                                        <button
                                            onClick={() => setSelectedDate(null)}
                                            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            Reset
                                        </button>
                                    )}
                                </div>
                            </CardHeader>
                            <CardBody>
                                <div className="relative mb-3">
                                    <IconSearch size={16} className="absolute left-2.5 top-2.5 text-slate-400" />
                                    <input
                                        value={agendaQuery}
                                        onChange={(e) => setAgendaQuery(e.target.value)}
                                        placeholder="Cari pelanggan, mekanik, atau status"
                                        aria-label="Cari agenda booking"
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>

                                <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                                    {agendaItems.length === 0 ? (
                                        <div className="py-10 text-center">
                                            <IconCalendar size={28} className="mx-auto mb-3 text-slate-400" aria-hidden="true" />
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Tidak ada booking yang cocok</p>
                                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Coba ubah kata kunci atau filter agenda.</p>
                                        </div>
                                    ) : (
                                        agendaItems.map((apt) => (
                                            <div
                                                key={apt.id}
                                                className={`rounded-lg border p-3 transition-colors ${highlightedAppointmentIds.includes(String(apt.id)) ? 'border-warning-300 bg-warning-50 dark:border-warning-700 dark:bg-warning-900/20' : 'border-slate-200 dark:border-slate-700'}`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                            {apt.customer?.name || "Belum dipilih"}
                                                        </p>
                                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                            {toDisplayDateLong(apt.scheduled_at)}
                                                        </p>
                                                    </div>
                                                    <span
                                                        className={`text-[11px] font-medium px-2 py-1 rounded-md border ${statusBadgeClass[apt.status] || "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                                                    >
                                                        {statusLabels[apt.status] || apt.status}
                                                    </span>
                                                </div>
                                                <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                                                    <p className="flex items-center gap-1">
                                                        <IconClock size={14} />
                                                        {toDisplayTime(apt.scheduled_at)}
                                                    </p>
                                                    <p className="flex items-center gap-1">
                                                        <IconUser size={14} />
                                                        {apt.mechanic?.name || "-"}
                                                    </p>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                </div>

                <Modal show={showModal} onClose={() => setShowModal(false)} maxWidth="2xl" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="mx-auto max-w-2xl">
                            <Card className="shadow-sm">
                                <CardHeader>
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <CardTitle>Buat Booking</CardTitle>
                                            <p className="text-xs text-slate-500 mt-1">
                                                {selectedDate
                                                    ? toDisplayDateLong(`${selectedDate} 00:00:00`)
                                                    : "Pilih tanggal terlebih dahulu"}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShowModal(false)}
                                            aria-label="Tutup formulir booking"
                                            title="Tutup"
                                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                        >
                                            <IconX size={18} />
                                        </button>
                                    </div>
                                </CardHeader>

                                <CardBody>
                                    <form onSubmit={handleBookAppointment} className="space-y-4">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Mekanik</label>
                                                <select
                                                    value={selectedMechanic}
                                                    onChange={(e) => handleMechanicSelect(e.target.value)}
                                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                >
                                                    <option value="">Pilih mekanik</option>
                                                    {mechanics.map((mechanic) => (
                                                        <option key={mechanic.id} value={mechanic.id}>
                                                            {mechanic.name}
                                                            {mechanic.specialty ? ` (${mechanic.specialty})` : ""}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Slot Waktu</label>
                                                <div className="min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-slate-50 dark:bg-slate-900">
                                                    {availableSlotsLoading ? (
                                                        <p className="text-sm text-slate-500">Memuat slot...</p>
                                                    ) : !selectedMechanic ? (
                                                        <p className="text-sm text-slate-500">Pilih mekanik terlebih dahulu</p>
                                                    ) : availableSlots.length === 0 ? (
                                                        <p className="text-sm font-medium text-warning-700 dark:text-warning-300">Tidak ada slot tersedia pada tanggal ini.</p>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {availableSlots.map((slot) => (
                                                                <button
                                                                    type="button"
                                                                    key={slot.timestamp}
                                                                    onClick={() => setSelectedSlot(slot.timestamp)}
                                                                    aria-pressed={selectedSlot === slot.timestamp}
                                                                        className={`min-h-9 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
 selectedSlot === slot.timestamp
 ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
 : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
 }`}
                                                                >
                                                                    {slot.display}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Pelanggan (opsional)</label>
                                            {selectedCustomer ? (
                                                <div className="flex items-center justify-between px-3 py-2 border rounded-lg bg-slate-50 dark:bg-slate-800">
                                                    <div>
                                                        <p className="text-sm font-medium">{selectedCustomer.name}</p>
                                                        <p className="text-xs text-slate-500">{selectedCustomer.phone}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="text-xs font-medium text-danger-600 hover:underline dark:text-danger-400"
                                                        onClick={() => setSelectedCustomer(null)}
                                                    >
                                                        Ganti
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="relative">
                                                        <IconSearch size={16} className="absolute left-2.5 top-2.5 text-slate-400" />
                                                        <input
                                                            type="text"
                                                            value={customerQuery}
                                                            onChange={(e) => {
                                                                const q = e.target.value;
                                                                setCustomerQuery(q);
                                                                setCustomerError("");
                                                                if (q && q.length >= 1) {
                                                                    setCustomerLoading(true);
                                                                    fetch(`${route("customers.search")}?q=${encodeURIComponent(q)}`)
                                                                        .then(async (r) => {
                                                                            if (!r.ok) throw new Error(`HTTP ${r.status}`);
                                                                            return r.json();
                                                                        })
                                                                        .then((data) => setCustomerResults(data.data || []))
                                                                        .catch(() => {
                                                                            setCustomerResults([]);
                                                                            setCustomerError("Tidak dapat mencari pelanggan.");
                                                                        })
                                                                        .finally(() => setCustomerLoading(false));
                                                                } else {
                                                                    setCustomerResults([]);
                                                                }
                                                            }}
                                                            placeholder="Cari nama atau telepon pelanggan"
                                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                        />
                                                    </div>

                                                    {customerError && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{customerError}</p>}
                                                    {customerLoading && <p className="text-xs text-slate-500 mt-1">Mencari pelanggan...</p>}

                                                    {!customerLoading && customerQuery && customerResults.length === 0 && !showNewCustomerForm && (
                                                        <div className="mt-1 flex items-center justify-between">
                                                            <p className="text-xs text-slate-500">Tidak ada hasil.</p>
                                                            {customerQuery.length >= 3 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setShowNewCustomerForm(true);
                                                                        setNewCustomerName(customerQuery);
                                                                    }}
                                                                    className="text-xs font-medium text-primary-700 hover:underline dark:text-primary-300"
                                                                >
                                                                    Tambah pelanggan baru
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}

                                                    {!customerLoading && customerResults.length > 0 && (
                                                        <div className="mt-2 max-h-36 overflow-y-auto border rounded-lg divide-y dark:border-slate-700 dark:divide-slate-700">
                                                            {customerResults.map((c) => (
                                                                <button
                                                                    type="button"
                                                                    key={c.id}
                                                                    onClick={() => {
                                                                        setSelectedCustomer(c);
                                                                        setCustomerResults([]);
                                                                    }}
                                                                    className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                                >
                                                                    <p className="text-sm font-medium">{c.name}</p>
                                                                    <p className="text-xs text-slate-500">{c.phone}</p>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {showNewCustomerForm && (
                                                        <div className="mt-2 p-3 border rounded-lg space-y-2 dark:border-slate-700">
                                                            <input
                                                                type="text"
                                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                                value={newCustomerName}
                                                                onChange={(e) => setNewCustomerName(e.target.value)}
                                                                aria-label="Nama"
                                                                placeholder="Nama"
                                                            />
                                                            <input
                                                                type="text"
                                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                                value={newCustomerPhone}
                                                                onChange={(e) => setNewCustomerPhone(e.target.value)}
                                                                aria-label="No. Telepon"
                                                                placeholder="No. Telepon"
                                                            />
                                                            <input
                                                                type="email"
                                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                                value={newCustomerEmail}
                                                                onChange={(e) => setNewCustomerEmail(e.target.value)}
                                                                aria-label="Email (opsional)"
                                                                placeholder="Email (opsional)"
                                                            />
                                                            <textarea
                                                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                                rows={2}
                                                                value={newCustomerAddress}
                                                                onChange={(e) => setNewCustomerAddress(e.target.value)}
                                                                aria-label="Alamat"
                                                                placeholder="Alamat"
                                                            />
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                                                    disabled={
                                                                        creatingCustomer ||
                                                                        !newCustomerName ||
                                                                        !newCustomerPhone ||
                                                                        !newCustomerAddress
                                                                    }
                                                                    onClick={async () => {
                                                                        try {
                                                                            setCreatingCustomer(true);
                                                                            const res = await fetch(route("customers.storeAjax"), {
                                                                                method: "POST",
                                                                                headers: {
                                                                                    "Content-Type": "application/json",
                                                                                    "X-CSRF-TOKEN": csrfToken,
                                                                                    Accept: "application/json",
                                                                                },
                                                                                body: JSON.stringify({
                                                                                    name: newCustomerName,
                                                                                    no_telp: newCustomerPhone,
                                                                                    email: newCustomerEmail,
                                                                                    address: newCustomerAddress,
                                                                                }),
                                                                            });

                                                                            const data = await res.json();
                                                                            if (!res.ok || !data.success) {
                                                                                toast.error(data.message || "Gagal membuat pelanggan.");
                                                                                setCreatingCustomer(false);
                                                                                return;
                                                                            }

                                                                            setSelectedCustomer(data.customer);
                                                                            setShowNewCustomerForm(false);
                                                                            setCustomerQuery("");
                                                                            setCustomerResults([]);
                                                                            setNewCustomerEmail("");
                                                                            setNewCustomerName("");
                                                                            setNewCustomerPhone("");
                                                                            setNewCustomerAddress("");
                                                                            setCreatingCustomer(false);
                                                                        } catch {
                                                                            toast.error("Gagal menambahkan pelanggan.");
                                                                            setCreatingCustomer(false);
                                                                        }
                                                                    }}
                                                                >
                                                                    {creatingCustomer ? "Menyimpan..." : "Simpan & Pilih"}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                    onClick={() => setShowNewCustomerForm(false)}
                                                                >
                                                                    Batal
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Catatan</label>
                                            <textarea
                                                value={notes}
                                                onChange={(e) => setNotes(e.target.value)}
                                                rows={3}
                                                placeholder="Keluhan, permintaan, atau catatan teknis"
                                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            />
                                        </div>

                                        <div className="flex gap-2 pt-2">
                                            <button
                                                type="button"
                                                onClick={() => setShowModal(false)}
                                                className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                Tutup
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={!selectedSlot || booking}
                                                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                            >
                                                <IconPlus size={16} />
                                                {booking ? 'Memproses...' : 'Buat Booking'}
                                            </button>
                                        </div>
                                    </form>
                                </CardBody>
                            </Card>
                        </div>
                </Modal>
            </div>
        </>
    );
}


