import React, { useMemo, useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import {
    IconCalendarPlus,
    IconChevronLeft,
    IconChevronRight,
    IconList,
} from "@tabler/icons-react";
import Button from "@/Components/Dashboard/Button";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import { SearchInput } from "@/Components/Dashboard/Toolbar";
import { EmptyList, FilterSelect, RowActions } from "@/Components/Dashboard/PartTransactionList";
import {
    BOOKING_STATUS,
    BookingStatus,
    bookingName,
    bookingPhone,
    bookingPlate,
    useBookingActions,
} from "@/Components/Dashboard/AppointmentBooking";
import { toDisplayDateLong, toDisplayTime, todayLocalDate } from "@/Utils/datetime";

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

// Kalender booking: klik tanggal memilih agenda, bukan membuka modal.
// Buat booking selalu tombol jelas menuju halaman formulir.
export default function Calendar({
    calendar_days = [],
    year,
    month,
    selected_date = null,
    stats = {},
    settings = null,
}) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const { primaryFor, actionsFor } = useBookingActions(can);
    const today = todayLocalDate();
    const [selectedDate, setSelectedDate] = useState(selected_date || today);
    const [statusFilter, setStatusFilter] = useState("");
    const [query, setQuery] = useState("");

    const closedWeekdays = (settings?.appointment_closed_weekdays || []).map(Number);
    const holidays = new Set(
        (settings?.appointment_holidays || []).map((item) =>
            typeof item === "string" ? item : item?.date,
        ),
    );
    const dayState = (date) => {
        if (!date) return null;
        if (holidays.has(date)) return "Libur";
        const weekday = new Date(`${date}T00:00:00`).getDay();
        if (closedWeekdays.includes(weekday)) return "Tutup";
        return null;
    };

    const matches = (appointment) => {
        if (statusFilter && appointment.status !== statusFilter) return false;
        const term = query.trim().toLowerCase();
        if (!term) return true;
        return [bookingName(appointment), bookingPhone(appointment), bookingPlate(appointment), appointment.service?.title]
            .filter(Boolean)
            .some((value) => value.toLowerCase().includes(term));
    };
    const hasFilter = Boolean(statusFilter || query.trim());

    const agenda = useMemo(() => {
        const day = calendar_days.find((item) => item?.date === selectedDate);
        return [...(day?.appointments || [])]
            .filter(matches)
            .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [calendar_days, selectedDate, statusFilter, query]);

    const goMonth = (offset) => {
        const target = new Date(year, month - 1 + offset, 1);
        router.get(
            route("appointments.calendar"),
            { year: target.getFullYear(), month: target.getMonth() + 1 },
            { preserveScroll: true },
        );
    };
    const goToday = () => {
        const now = new Date();
        if (now.getFullYear() === year && now.getMonth() + 1 === month) {
            setSelectedDate(today);
        } else {
            router.get(
                route("appointments.calendar"),
                { year: now.getFullYear(), month: now.getMonth() + 1, date: today },
                { preserveScroll: true },
            );
        }
    };

    const statItems = [
        { title: "Hari Ini", value: stats.today ?? 0, subtitle: "Booking datang hari ini", tone: "warning", onClick: goToday },
        { title: "Mendatang", value: stats.upcoming ?? 0, subtitle: "Terjadwal dan dikonfirmasi", tone: "primary", active: !statusFilter, onClick: () => setStatusFilter("") },
        { title: "Sudah Datang", value: stats.checked_in ?? 0, subtitle: "Sudah jadi order servis", tone: "success", active: statusFilter === "checked_in", onClick: () => setStatusFilter("checked_in") },
        { title: "Selesai", value: stats.completed ?? 0, subtitle: "Order servis selesai", tone: "success", active: statusFilter === "completed", onClick: () => setStatusFilter("completed") },
        { title: "Tidak Datang", value: stats.no_show ?? 0, subtitle: "Booking tidak dihadiri", tone: "slate", active: statusFilter === "no_show", onClick: () => setStatusFilter("no_show") },
        { title: "Dibatalkan", value: stats.cancelled ?? 0, subtitle: "Riwayat tetap tersimpan", tone: "danger", active: statusFilter === "cancelled", onClick: () => setStatusFilter("cancelled") },
    ];

    const selectedState = dayState(selectedDate);

    return (
        <>
            <Head title="Kalender Booking" />

            <div className="space-y-5">
                <PageHeader
                    title="Kalender Booking"
                    description="Janji jam kedatangan pelanggan. Klik tanggal untuk melihat agendanya."
                >
                    <Button
                        type="link"
                        variant="outline"
                        icon={<IconList size={18} aria-hidden="true" />}
                        label="Daftar Booking"
                        href={route("appointments.index")}
                    />
                    {can("appointments-create") && (
                        <Button
                            type="link"
                            icon={<IconCalendarPlus size={18} aria-hidden="true" />}
                            pressFeedback
                            label="Buat Booking"
                            href={route("appointments.create", { date: selectedDate })}
                        />
                    )}
                </PageHeader>

                <StatStrip items={statItems} />

                {(stats.overdue ?? 0) > 0 && (
                    <Link
                        href={route("appointments.index", { date_to: new Date(Date.now() - 86400000).toLocaleDateString("en-CA") })}
                        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-900 transition-colors hover:bg-warning-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-100 dark:hover:bg-warning-950/60"
                    >
                        <span className="font-semibold">Lewat Jadwal: {stats.overdue} booking</span>
                        <span>terjadwal atau dikonfirmasi yang tanggalnya sudah lewat dan belum ditindaklanjuti. Klik untuk melihatnya di Daftar Booking.</span>
                    </Link>
                )}

                <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
                    <section
                        aria-label={`Kalender ${MONTHS[month - 1]} ${year}`}
                        className="order-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:order-1"
                    >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                {MONTHS[month - 1]} {year}
                            </h2>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => goMonth(-1)}
                                    aria-label="Bulan sebelumnya"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    <IconChevronLeft size={18} aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    onClick={goToday}
                                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Hari Ini
                                </button>
                                <button
                                    type="button"
                                    onClick={() => goMonth(1)}
                                    aria-label="Bulan berikutnya"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    <IconChevronRight size={18} aria-hidden="true" />
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-7 gap-1" role="row" aria-hidden="true">
                            {WEEKDAYS.map((day) => (
                                <div key={day} className="pb-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {day}
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                            {calendar_days.map((day, index) => {
                                if (!day?.date) return <div key={`empty-${index}`} aria-hidden="true" />;
                                const appointments = (day.appointments || []).filter(matches);
                                const state = dayState(day.date);
                                const isSelected = day.date === selectedDate;
                                const isToday = day.date === today;
                                const inMonth = Number(day.date.slice(5, 7)) === month;
                                return (
                                    <button
                                        key={day.date}
                                        type="button"
                                        onClick={() => setSelectedDate(day.date)}
                                        aria-pressed={isSelected}
                                        aria-label={`${toDisplayDateLong(day.date)}${state ? `, bengkel ${state.toLowerCase()}` : ""}, ${appointments.length} booking`}
                                        className={`min-h-16 rounded-lg border p-1.5 text-left align-top transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 sm:min-h-20 lg:min-h-24 ${
                                            isSelected
                                                ? "border-primary-500 bg-primary-50 ring-1 ring-primary-500 dark:border-primary-400 dark:bg-primary-950/40 dark:ring-primary-400"
                                                : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50"
                                        } ${state ? "bg-slate-50 dark:bg-slate-800/40" : ""} ${inMonth ? "" : "opacity-45"}`}
                                    >
                                        <span className="flex items-center justify-between gap-1">
                                            <span
                                                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm font-semibold tabular-nums ${
                                                    isToday
                                                        ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900"
                                                        : "text-slate-700 dark:text-slate-200"
                                                }`}
                                            >
                                                {day.day_num ?? Number(day.date.slice(8, 10))}
                                            </span>
                                            {state && (
                                                <span className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 sm:inline">
                                                    {state}
                                                </span>
                                            )}
                                        </span>
                                        <span className="mt-1 hidden space-y-0.5 sm:block">
                                            {appointments.slice(0, 2).map((appointment) => (
                                                <span key={appointment.id} className="flex items-center gap-1 truncate text-xs text-slate-600 dark:text-slate-300">
                                                    <span
                                                        aria-hidden="true"
                                                        className={`h-1.5 w-1.5 flex-none rounded-full ${BOOKING_STATUS[appointment.status]?.dot || "bg-slate-400"}`}
                                                    />
                                                    <span className="tabular-nums">{toDisplayTime(appointment.scheduled_at).replace(":", ".")}</span>
                                                    <span className="truncate">{bookingName(appointment)}</span>
                                                </span>
                                            ))}
                                            {appointments.length > 2 && (
                                                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                                                    +{appointments.length - 2} lagi
                                                </span>
                                            )}
                                        </span>
                                        {appointments.length > 0 && (
                                            <span className="mt-1 block text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400 sm:hidden">
                                                {appointments.length} booking
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section
                        aria-label={`Agenda ${toDisplayDateLong(selectedDate)}`}
                        className="order-1 space-y-3 lg:order-2"
                    >
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        {toDisplayDateLong(selectedDate)}
                                    </h2>
                                    {(selectedState || agenda.length > 0) && (
                                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                            {selectedState
                                                ? `Bengkel ${selectedState.toLowerCase()} pada tanggal ini.`
                                                : `${agenda.length} booking pada tanggal ini.`}
                                        </p>
                                    )}
                                </div>
                                {can("appointments-create") && !selectedState && agenda.length > 0 && (
                                    <Link
                                        href={route("appointments.create", { date: selectedDate })}
                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconCalendarPlus size={16} aria-hidden="true" />
                                        Buat Booking
                                    </Link>
                                )}
                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_155px]">
                                <div>
                                    <label htmlFor="calendar-booking-search" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Cari dalam Bulan Ini
                                    </label>
                                    <SearchInput
                                        id="calendar-booking-search"
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Nama, telepon, plat"
                                        ariaLabel="Cari booking dalam bulan ini"
                                    />
                                </div>
                                <FilterSelect
                                    id="calendar-booking-status"
                                    label="Status"
                                    value={statusFilter}
                                    onChange={setStatusFilter}
                                >
                                    <option value="">Semua status</option>
                                    {Object.entries(BOOKING_STATUS).map(([value, status]) => (
                                        <option key={value} value={value}>
                                            {status.label}
                                        </option>
                                    ))}
                                </FilterSelect>
                            </div>
                        </div>

                        {agenda.length === 0 ? (
                            <EmptyList
                                filtered={hasFilter}
                                title="Tidak ada booking"
                                filteredText="Tidak ada booking yang cocok dengan saringan pada tanggal ini."
                                emptyText={
                                    selectedState
                                        ? "Tidak ada agenda pada hari tutup atau libur ini."
                                        : "Agenda tanggal ini masih kosong."
                                }
                                onReset={() => {
                                    setQuery("");
                                    setStatusFilter("");
                                }}
                                createHref={
                                    can("appointments-create") && !selectedState
                                        ? route("appointments.create", { date: selectedDate })
                                        : null
                                }
                                createLabel="Buat Booking"
                            />
                        ) : (
                            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                {agenda.map((appointment) => (
                                    <li key={appointment.id} className="p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                    <span className="tabular-nums">{toDisplayTime(appointment.scheduled_at).replace(":", ".")}</span>
                                                    {" · "}
                                                    {bookingName(appointment)}
                                                </p>
                                                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {[
                                                        bookingPlate(appointment),
                                                        appointment.service?.title,
                                                        bookingPhone(appointment),
                                                    ]
                                                        .filter(Boolean)
                                                        .join(" · ") || "Tanpa detail kendaraan dan jasa"}
                                                </p>
                                                {appointment.complaint && (
                                                    <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                                                        {appointment.complaint}
                                                    </p>
                                                )}
                                            </div>
                                            <BookingStatus appointment={appointment} />
                                        </div>
                                        <div className="mt-3">
                                            <RowActions
                                                primary={primaryFor(appointment)}
                                                actions={actionsFor(appointment)}
                                                label={`booking ${bookingName(appointment)}`}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
        </>
    );
}
