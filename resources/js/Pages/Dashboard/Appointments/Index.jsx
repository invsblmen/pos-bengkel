import React from "react";
import { Head, Link, usePage } from "@inertiajs/react";
import { IconCalendar, IconCalendarPlus, IconX } from "@tabler/icons-react";
import Button from "@/Components/Dashboard/Button";
import Table from "@/Components/Dashboard/Table";
import Pagination from "@/Components/Dashboard/Pagination";
import { PageHeader, StatStrip } from "@/Components/Dashboard/PageHeader";
import { PerPageSelect, SearchInput } from "@/Components/Dashboard/Toolbar";
import {
    EmptyList,
    FilterSelect,
    RowActions,
    ViewToggle,
    useDirectFilters,
    useStoredView,
} from "@/Components/Dashboard/PartTransactionList";
import {
    BOOKING_STATUS,
    BookingStatus,
    bookingName,
    bookingPhone,
    bookingPlate,
    bookingVehicleLabel,
    useBookingActions,
} from "@/Components/Dashboard/AppointmentBooking";
import { toDisplayDateShort, toDisplayTime, todayLocalDate } from "@/Utils/datetime";

// Daftar booking satu pola modul: saringan server, tabel padat
// bawaan, satu aksi utama kontekstual (Terima), sisanya titik tiga.
export default function Index({ appointments, stats = {}, filters = {} }) {
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const { primaryFor, actionsFor } = useBookingActions(can);
    const [viewMode, setViewMode] = useStoredView("pos-bengkel:appointments-view");
    const { values, setValues, change, reset, searching, visit } = useDirectFilters("appointments.index", filters, {
        search: "",
        status: "",
        date_from: "",
        date_to: "",
        per_page: 20,
    });

    const items = appointments?.data || [];
    const today = todayLocalDate();
    const hasFilter = Boolean(values.search || values.status || values.date_from || values.date_to);
    const isTodayFilter = values.date_from === today && values.date_to === today && !values.status;

    const applyStat = (patch) => {
        const next = { search: values.search, status: "", date_from: "", date_to: "", per_page: values.per_page, ...patch };
        setValues(next);
        visit(next);
    };

    const statItems = [
        {
            title: "Hari Ini",
            value: stats.today ?? 0,
            subtitle: "Booking datang hari ini",
            tone: "warning",
            active: isTodayFilter,
            onClick: () => applyStat({ date_from: today, date_to: today }),
        },
        {
            title: "Mendatang",
            value: stats.upcoming ?? 0,
            subtitle: "Terjadwal dan dikonfirmasi",
            tone: "primary",
            active: values.date_from === today && !values.date_to && !values.status,
            onClick: () => applyStat({ date_from: today }),
        },
        {
            title: "Sudah Datang",
            value: stats.checked_in ?? 0,
            subtitle: "Sudah jadi order servis",
            tone: "success",
            active: values.status === "checked_in",
            onClick: () => applyStat({ status: "checked_in" }),
        },
        {
            title: "Selesai",
            value: stats.completed ?? 0,
            subtitle: "Order servis selesai",
            tone: "success",
            active: values.status === "completed",
            onClick: () => applyStat({ status: "completed" }),
        },
        {
            title: "Tidak Datang",
            value: stats.no_show ?? 0,
            subtitle: "Booking tidak dihadiri",
            tone: "slate",
            active: values.status === "no_show",
            onClick: () => applyStat({ status: "no_show" }),
        },
        {
            title: "Dibatalkan",
            value: stats.cancelled ?? 0,
            subtitle: "Riwayat tetap tersimpan",
            tone: "danger",
            active: values.status === "cancelled",
            onClick: () => applyStat({ status: "cancelled" }),
        },
    ];

    const scheduleCell = (appointment) => (
        <>
            <span className="block font-medium text-slate-900 dark:text-slate-50">
                {toDisplayDateShort(appointment.scheduled_at)}
            </span>
            <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">
                Pukul {toDisplayTime(appointment.scheduled_at).replace(":", ".")}
            </span>
        </>
    );

    const customerCell = (appointment) => (
        <>
            <span className="block font-medium text-slate-900 dark:text-slate-50">
                {bookingName(appointment)}
                {!appointment.customer && (
                    <span className="ml-2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        Baru
                    </span>
                )}
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
                {bookingPhone(appointment) || "Tanpa telepon"}
                {appointment.deliverer_name ? ` · Pengantar: ${appointment.deliverer_name}` : ""}
            </span>
        </>
    );

    const vehicleCell = (appointment) => (
        <>
            <span className="block font-medium tabular-nums text-slate-900 dark:text-slate-50">
                {bookingPlate(appointment) || "-"}
            </span>
            {bookingVehicleLabel(appointment) && (
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {bookingVehicleLabel(appointment)}
                </span>
            )}
        </>
    );

    const serviceCell = (appointment) => (
        <>
            <span className="block max-w-56 truncate text-slate-700 dark:text-slate-200" title={appointment.service?.title || ""}>
                {appointment.service?.title || "-"}
            </span>
            {appointment.complaint && (
                <span className="block max-w-56 truncate text-xs text-slate-500 dark:text-slate-400" title={appointment.complaint}>
                    {appointment.complaint}
                </span>
            )}
        </>
    );

    const orderCell = (appointment) =>
        appointment.service_order?.id ? (
            <Link
                href={route("service-orders.show", appointment.service_order.id)}
                className="font-medium text-primary-700 underline-offset-2 hover:underline focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300"
            >
                {appointment.service_order.order_number || "Buka order"}
            </Link>
        ) : (
            <span className="text-slate-400 dark:text-slate-500">-</span>
        );

    return (
        <>
            <Head title="Daftar Booking" />

            <div className="space-y-5">
                <PageHeader
                    title="Daftar Booking"
                    description={`${appointments?.total ?? items.length} booking janji kedatangan pelanggan.`}
                >
                    <Button
                        type="link"
                        variant="outline"
                        icon={<IconCalendar size={18} aria-hidden="true" />}
                        label="Kalender Booking"
                        href={route("appointments.calendar")}
                    />
                    {can("appointments-create") && (
                        <Button
                            type="link"
                            icon={<IconCalendarPlus size={18} aria-hidden="true" />}
                            pressFeedback
                            label="Buat Booking"
                            href={route("appointments.create")}
                        />
                    )}
                </PageHeader>

                <StatStrip items={statItems} />

                {(stats.overdue ?? 0) > 0 && (
                    <button
                        type="button"
                        onClick={() => applyStat({ date_to: new Date(Date.now() - 86400000).toLocaleDateString("en-CA") })}
                        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-warning-300 bg-warning-50 px-4 py-3 text-left text-sm text-warning-900 transition-colors hover:bg-warning-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-100 dark:hover:bg-warning-950/60"
                    >
                        <span className="font-semibold">Lewat Jadwal: {stats.overdue} booking</span>
                        <span>terjadwal atau dikonfirmasi yang tanggalnya sudah lewat dan belum ditindaklanjuti. Klik untuk melihatnya.</span>
                    </button>
                )}

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_200px_170px_170px_auto] xl:items-end">
                        <div>
                            <label htmlFor="booking-search" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Cari Booking
                            </label>
                            <SearchInput
                                id="booking-search"
                                value={values.search}
                                onChange={(value) => change("search", value)}
                                placeholder="Nama, telepon, atau nomor polisi"
                                ariaLabel="Cari booking"
                                hint={searching ? "Mencari..." : undefined}
                            />
                        </div>
                        <FilterSelect
                            id="booking-status-filter"
                            label="Status"
                            value={values.status}
                            onChange={(value) => change("status", value)}
                        >
                            <option value="">Semua status</option>
                            {Object.entries(BOOKING_STATUS).map(([value, status]) => (
                                <option key={value} value={value}>
                                    {status.label}
                                </option>
                            ))}
                        </FilterSelect>
                        <div>
                            <label htmlFor="booking-date-from" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Dari Tanggal
                            </label>
                            <input
                                id="booking-date-from"
                                type="date"
                                value={values.date_from}
                                onChange={(event) => change("date_from", event.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <div>
                            <label htmlFor="booking-date-to" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Sampai Tanggal
                            </label>
                            <input
                                id="booking-date-to"
                                type="date"
                                value={values.date_to}
                                min={values.date_from || undefined}
                                onChange={(event) => change("date_to", event.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <PerPageSelect
                                value={Number(values.per_page) || 20}
                                options={[10, 20, 30, 50]}
                                onChange={(value) => change("per_page", value)}
                                ariaLabel="Jumlah booking per halaman"
                            />
                            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
                        </div>
                    </div>
                    {hasFilter && (
                        <button
                            type="button"
                            onClick={reset}
                            className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                        >
                            <IconX size={16} aria-hidden="true" /> Atur Ulang Saringan
                        </button>
                    )}
                </div>

                {items.length === 0 ? (
                    <EmptyList
                        filtered={hasFilter}
                        title="Belum ada booking"
                        filteredText="Tidak ada booking yang cocok dengan saringan ini. Atur ulang saringan untuk melihat semua booking."
                        emptyText="Booking pertama akan tampil di sini. Buat booking untuk mencatat janji kedatangan pelanggan."
                        onReset={reset}
                        createHref={can("appointments-create") ? route("appointments.create") : null}
                        createLabel="Buat Booking Pertama"
                    />
                ) : viewMode === "card" ? (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {items.map((appointment) => (
                            <article
                                key={appointment.id}
                                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">{customerCell(appointment)}</div>
                                    <div className="flex-none text-right">{scheduleCell(appointment)}</div>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                                    <div>{vehicleCell(appointment)}</div>
                                    <div>{serviceCell(appointment)}</div>
                                </div>
                                <div className="mt-3 flex items-end justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                    <BookingStatus appointment={appointment} />
                                    <span className="text-sm">{orderCell(appointment)}</span>
                                </div>
                                <div className="mt-3">
                                    <RowActions
                                        primary={primaryFor(appointment)}
                                        actions={actionsFor(appointment)}
                                        label={`booking ${bookingName(appointment)}`}
                                    />
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <Table.Card title="Data Booking">
                        <div className="overflow-x-auto">
                            <Table>
                                <Table.Thead>
                                    <tr>
                                        <Table.Th>Jadwal</Table.Th>
                                        <Table.Th>Pelanggan</Table.Th>
                                        <Table.Th className="hidden md:table-cell">Kendaraan</Table.Th>
                                        <Table.Th className="hidden lg:table-cell">Jasa dan Keluhan</Table.Th>
                                        <Table.Th>Status</Table.Th>
                                        <Table.Th className="hidden xl:table-cell">Order Servis</Table.Th>
                                        <Table.Th align="right" className="w-44">Aksi</Table.Th>
                                    </tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {items.map((appointment) => (
                                        <tr key={appointment.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <Table.Td>{scheduleCell(appointment)}</Table.Td>
                                            <Table.Td>
                                                {customerCell(appointment)}
                                                <span className="mt-0.5 block text-xs tabular-nums text-slate-500 dark:text-slate-400 md:hidden">
                                                    {bookingPlate(appointment)}
                                                </span>
                                            </Table.Td>
                                            <Table.Td className="hidden md:table-cell">{vehicleCell(appointment)}</Table.Td>
                                            <Table.Td className="hidden lg:table-cell">{serviceCell(appointment)}</Table.Td>
                                            <Table.Td>
                                                <BookingStatus appointment={appointment} />
                                            </Table.Td>
                                            <Table.Td className="hidden xl:table-cell">{orderCell(appointment)}</Table.Td>
                                            <Table.Td>
                                                <RowActions
                                                    primary={primaryFor(appointment)}
                                                    actions={actionsFor(appointment)}
                                                    label={`booking ${bookingName(appointment)}`}
                                                />
                                            </Table.Td>
                                        </tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        </div>
                    </Table.Card>
                )}

                {appointments?.last_page > 1 && <Pagination links={appointments.links} />}
            </div>
        </>
    );
}
