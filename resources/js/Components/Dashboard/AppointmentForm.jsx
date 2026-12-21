import React, { useEffect, useMemo, useRef, useState } from "react";
import { router, useForm, useHttp } from "@inertiajs/react";
import { IconCalendarPlus, IconDeviceFloppy, IconSearch, IconX } from "@tabler/icons-react";
import toast from "react-hot-toast";
import Input from "@/Components/Dashboard/Input";
import Select from "@/Components/Dashboard/Select";
import TextArea from "@/Components/Dashboard/TextArea";
import PartySearchPicker from "@/Components/Dashboard/PartySearchPicker";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { confirmAction } from "@/Utils/confirm";
import { formatCurrency } from "@/Utils/format";
import { formatPlate } from "@/Utils/plate";
import { toDisplayDateLong, todayLocalDate } from "@/Utils/datetime";

// Formulir bersama buat/edit booking: janji jam kedatangan tanpa
// mekanik (mekanik ditentukan saat mulai dikerjakan). Slot dan
// kapasitas selalu dari server; halaman Create/Edit pembungkus tipis.
export default function AppointmentForm({ mode = "create", appointment = null, settings = null, selectedDate = null }) {
    const isEdit = mode === "edit";
    const initialDate = appointment?.scheduled_at
        ? String(appointment.scheduled_at).slice(0, 10)
        : selectedDate || todayLocalDate();
    const initialTime = appointment?.scheduled_at
        ? String(appointment.scheduled_at).slice(11, 16)
        : "";

    const [identityMode, setIdentityMode] = useState(appointment?.customer ? "registered" : isEdit ? "guest" : "registered");
    const [customer, setCustomer] = useState(appointment?.customer || null);
    const [vehicles, setVehicles] = useState(() =>
        appointment?.vehicle ? [appointment.vehicle] : [],
    );
    const [service, setService] = useState(appointment?.service || null);
    const [date, setDate] = useState(initialDate);
    const [time, setTime] = useState(initialTime);
    const [slotState, setSlotState] = useState({ loading: true, error: "", closed: false, reason: "", slots: [] });
    const [serviceQuery, setServiceQuery] = useState("");
    const [serviceResults, setServiceResults] = useState([]);
    const [serviceState, setServiceState] = useState({ loading: false, searched: false, error: "" });
    const serviceAbort = useRef(null);
    const slotHttp = useHttp({});
    const serviceHttp = useHttp({});
    const slotSeq = useRef(0);
    const serviceSeq = useRef(0);

    const form = useForm({
        customer_id: appointment?.customer?.id || "",
        vehicle_id: appointment?.vehicle?.id || "",
        guest_name: appointment?.guest_name || "",
        guest_phone: appointment?.guest_phone || "",
        plate_number: appointment?.plate_number || "",
        service_id: appointment?.service?.id || "",
        deliverer_name: appointment?.deliverer_name || "",
        deliverer_phone: appointment?.deliverer_phone || "",
        complaint: appointment?.complaint || "",
        notes: appointment?.notes || "",
        scheduled_at: appointment?.scheduled_at ? `${initialDate}T${initialTime}:00` : "",
        ...(isEdit ? { expected_updated_at: appointment?.updated_at || "" } : {}),
    });
    const { data, setData, errors, processing } = form;

    const initialSnapshot = useRef(null);
    const snapshot = JSON.stringify({ data, identityMode, date, time, customerId: customer?.id || "", serviceId: service?.id || "" });
    if (initialSnapshot.current === null) initialSnapshot.current = snapshot;
    const isDirty = snapshot !== initialSnapshot.current;

    // Slot dari server tiap tanggal berubah; edit mengecualikan
    // booking sendiri lewat exclude_id.
    useEffect(() => {
        if (!date) {
            setSlotState({ loading: false, error: "", closed: false, reason: "", slots: [] });
            return undefined;
        }
        const seq = ++slotSeq.current;
        setSlotState((prev) => ({ ...prev, loading: true, error: "" }));
        const params = new URLSearchParams({ date, ...(appointment?.id ? { exclude_id: String(appointment.id) } : {}) });
        slotHttp.get(`${route("appointments.available-slots")}?${params}`)
            .then((data) => {
                if (seq !== slotSeq.current) return;
                const payload = data?.data || {};
                setSlotState({
                    loading: false,
                    error: "",
                    closed: Boolean(payload.closed),
                    reason: payload.reason || "",
                    slots: payload.slots || [],
                });
            })
            .catch(() => {
                if (seq !== slotSeq.current) return;
                setSlotState({
                    loading: false,
                    error: "Slot gagal dimuat. Periksa koneksi lalu coba lagi.",
                    closed: false,
                    reason: "",
                    slots: [],
                });
            });
        return () => { slotSeq.current += 1; slotHttp.cancel(); };
    }, [date, appointment?.id]);

    // Slot lama edit tetap terlihat dan bisa dipilih kembali walau
    // server tidak menawarkannya lagi (penuh atau jam sudah lewat).
    const slots = useMemo(() => {
        const list = [...slotState.slots];
        if (isEdit && date === initialDate && initialTime && !list.some((slot) => slot.time === initialTime)) {
            list.unshift({
                time: initialTime,
                display: initialTime.replace(":", "."),
                remaining: null,
                capacity: null,
                available: true,
                current: true,
            });
        }
        return list;
    }, [slotState.slots, isEdit, date, initialDate, initialTime]);

    useEffect(() => {
        setData("scheduled_at", date && time ? `${date}T${time}:00` : "");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date, time]);

    const chooseCustomer = (party) => {
        setCustomer(party);
        setVehicles(party?.vehicles || []);
        setData((prev) => ({ ...prev, customer_id: party?.id || "", vehicle_id: "" }));
    };

    const searchServices = (value) => {
        setServiceQuery(value);
        serviceAbort.current?.abort();
        serviceSeq.current += 1;
        serviceHttp.cancel();
        const term = value.trim();
        if (!term) {
            setServiceResults([]);
            setServiceState({ loading: false, searched: false, error: "" });
            return;
        }
        const controller = new AbortController();
        serviceAbort.current = controller;
        setServiceState({ loading: true, searched: false, error: "" });
        const vehicle = vehicles.find((item) => String(item.id) === String(data.vehicle_id));
        const seq = ++serviceSeq.current;
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ q: term, limit: "20", ...(vehicle?.vehicle_type_id ? { vehicle_type_id: String(vehicle.vehicle_type_id) } : {}) });
            serviceHttp.get(`${route("catalog.search.services")}?${params}`)
                .then((data) => {
                    if (seq !== serviceSeq.current) return;
                    setServiceResults(data?.data || []);
                    setServiceState({ loading: false, searched: true, error: "" });
                })
                .catch(() => {
                    if (seq !== serviceSeq.current) return;
                    setServiceResults([]);
                    setServiceState({ loading: false, searched: true, error: "Pencarian jasa gagal. Coba ketik lagi." });
                });
        }, 300);
        controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    };

    const chooseService = (item) => {
        setService(item);
        setData("service_id", item?.id || "");
        setServiceQuery("");
        setServiceResults([]);
        setServiceState({ loading: false, searched: false, error: "" });
    };

    const focusFirstError = (fieldErrors) => {
        const firstKey = Object.keys(fieldErrors || {})[0];
        if (!firstKey) return;
        const wrapper = document.getElementById(`booking-field-${firstKey}`);
        const target = wrapper?.querySelector("input, select, textarea, button") || wrapper;
        target?.focus?.();
        wrapper?.scrollIntoView({ block: "center", behavior: "smooth" });
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        if (identityMode === "registered" && !data.customer_id) {
            form.setError("customer_id", "Pilih pelanggan tercatat, atau ganti ke mode pelanggan baru.");
            focusFirstError({ customer_id: true });
            return;
        }
        if (!date || !time) {
            form.setError("scheduled_at", "Pilih tanggal dan jam kedatangan.");
            focusFirstError({ scheduled_at: true });
            return;
        }
        const payload = {
            ...data,
            customer_id: identityMode === "registered" ? data.customer_id : null,
            vehicle_id: identityMode === "registered" ? data.vehicle_id || null : null,
            guest_name: identityMode === "guest" ? data.guest_name : null,
            guest_phone: identityMode === "guest" ? data.guest_phone : null,
            plate_number:
                identityMode === "guest" || !data.vehicle_id ? data.plate_number || null : null,
            service_id: data.service_id || null,
            deliverer_name: data.deliverer_name || null,
            deliverer_phone: data.deliverer_phone || null,
            complaint: data.complaint || null,
            notes: data.notes || null,
        };
        const options = {
            preserveScroll: true,
            onError: (fieldErrors) => {
                toast.error(Object.values(fieldErrors || {}).flat()[0] || "Booking gagal disimpan.");
                focusFirstError(fieldErrors);
            },
        };
        if (isEdit) {
            form.transform(() => payload);
            form.put(route("appointments.update", appointment.id), options);
        } else {
            form.transform(() => payload);
            form.post(route("appointments.store"), options);
        }
    };

    const handleCancel = async () => {
        if (isDirty) {
            const ok = await confirmAction("Isian booking belum disimpan dan akan hilang. Lanjut keluar?", {
                title: "Buang Isian?",
                confirmText: "Ya, Buang",
                danger: true,
            });
            if (!ok) return;
        }
        if (window.history.length > 1) window.history.back();
        else router.get(route("appointments.index"));
    };

    const sectionClass = "space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900";
    const headingClass = "text-sm font-semibold text-slate-900 dark:text-slate-50";
    const modeButton = (value, label) => (
        <button
            key={value}
            type="button"
            aria-pressed={identityMode === value}
            onClick={() => setIdentityMode(value)}
            className={`inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
                identityMode === value
                    ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900"
                    : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="mx-auto w-full max-w-4xl space-y-5">
            <PageHeader
                title={isEdit ? "Edit Booking" : "Buat Booking"}
                description="Booking adalah janji jam kedatangan. Mekanik ditentukan saat motor mulai dikerjakan, bukan saat booking."
            />

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <section className={sectionClass} aria-labelledby="booking-schedule-heading">
                    <h2 id="booking-schedule-heading" className={headingClass}>Jadwal Kedatangan</h2>
                    <div id="booking-field-scheduled_at" className="grid gap-4 sm:grid-cols-[220px_1fr]">
                        <Input
                            id="booking-date"
                            label="Tanggal"
                            type="date"
                            value={date}
                            min={isEdit && initialDate < todayLocalDate() ? initialDate : todayLocalDate()}
                            onChange={(event) => {
                                setDate(event.target.value);
                                setTime("");
                            }}
                            errors={errors.scheduled_at}
                            required
                        />
                        <div>
                            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200" id="booking-slot-label">
                                Jam Kedatangan
                                {settings?.appointment_open_time && settings?.appointment_close_time && (
                                    <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                        Bengkel buka {String(settings.appointment_open_time).slice(0, 5).replace(":", ".")} sampai {String(settings.appointment_close_time).slice(0, 5).replace(":", ".")}
                                    </span>
                                )}
                            </p>
                            {slotState.loading ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">Memuat slot...</p>
                            ) : slotState.error ? (
                                <p className="text-sm text-danger-600 dark:text-danger-300" role="alert">{slotState.error}</p>
                            ) : slotState.closed ? (
                                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                                    {slotState.reason || "Bengkel tutup pada tanggal ini."} Pilih tanggal lain.
                                </p>
                            ) : slots.length === 0 ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Tidak ada slot pada tanggal ini. Pilih tanggal lain.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="booking-slot-label">
                                    {slots.map((slot) => {
                                        const selected = time === slot.time;
                                        const disabled = !slot.available && !selected;
                                        return (
                                            <button
                                                key={slot.time}
                                                type="button"
                                                disabled={disabled}
                                                aria-pressed={selected}
                                                onClick={() => setTime(slot.time)}
                                                className={`min-h-11 rounded-lg border px-3 py-1.5 text-left transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-45 ${
                                                    selected
                                                        ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                }`}
                                            >
                                                <span className="block text-sm font-semibold tabular-nums">{slot.display || slot.time}</span>
                                                <span className={`block text-xs ${selected ? "opacity-80" : "text-slate-500 dark:text-slate-400"}`}>
                                                    {slot.current
                                                        ? "Jadwal saat ini"
                                                        : slot.available
                                                          ? `Sisa ${slot.remaining} dari ${slot.capacity}`
                                                          : slot.is_past
                                                            ? "Sudah lewat"
                                                            : "Penuh"}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            {date && time && (
                                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                    Terpilih: {toDisplayDateLong(date)} pukul {time.replace(":", ".")}
                                </p>
                            )}
                        </div>
                    </div>
                </section>

                <section className={sectionClass} aria-labelledby="booking-identity-heading">
                    <h2 id="booking-identity-heading" className={headingClass}>Pelanggan dan Kendaraan</h2>
                    <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900" aria-label="Jenis pelanggan">
                        {modeButton("registered", "Pelanggan Tercatat")}
                        {modeButton("guest", "Pelanggan Baru")}
                    </div>

                    {identityMode === "registered" ? (
                        <div className="grid gap-4 md:grid-cols-2">
                            <div id="booking-field-customer_id">
                                <PartySearchPicker
                                    label="Pelanggan"
                                    routeName="catalog.search.customers"
                                    selected={customer}
                                    onSelect={chooseCustomer}
                                    placeholder="Ketik nama, telepon, atau plat"
                                    error={errors.customer_id}
                                />
                            </div>
                            <div id="booking-field-vehicle_id">
                                <Select
                                    id="booking-vehicle"
                                    label="Kendaraan"
                                    value={data.vehicle_id}
                                    onChange={(event) => setData("vehicle_id", event.target.value)}
                                    errors={errors.vehicle_id}
                                    disabled={!customer}
                                >
                                    <option value="">{customer ? "Kendaraan belum ditentukan" : "Pilih pelanggan dulu"}</option>
                                    {vehicles.map((vehicle) => (
                                        <option key={vehicle.id} value={vehicle.id}>
                                            {formatPlate(vehicle.plate_number)}
                                            {[vehicle.brand, vehicle.model].filter(Boolean).length
                                                ? ` · ${[vehicle.brand, vehicle.model].filter(Boolean).join(" ")}`
                                                : ""}
                                        </option>
                                    ))}
                                </Select>
                                {customer && vehicles.length === 0 && (
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        Pelanggan ini belum punya kendaraan tercatat. Isi nomor polisi di bawah.
                                    </p>
                                )}
                            </div>
                            {!data.vehicle_id && (
                                <div id="booking-field-plate_number">
                                    <Input
                                        id="booking-plate"
                                        label="Nomor Polisi (opsional)"
                                        type="text"
                                        value={data.plate_number}
                                        onChange={(event) => setData("plate_number", event.target.value.toUpperCase())}
                                        errors={errors.plate_number}
                                        placeholder="B 1234 XYZ"
                                        autoComplete="off"
                                    />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-3">
                            <div id="booking-field-guest_name">
                                <Input
                                    id="booking-guest-name"
                                    label="Nama Pelanggan"
                                    type="text"
                                    value={data.guest_name}
                                    onChange={(event) => setData("guest_name", event.target.value)}
                                    errors={errors.guest_name}
                                    placeholder="Nama lengkap"
                                    autoComplete="name"
                                    required
                                />
                            </div>
                            <div id="booking-field-guest_phone">
                                <Input
                                    id="booking-guest-phone"
                                    label="No. Telepon"
                                    type="tel"
                                    value={data.guest_phone}
                                    onChange={(event) => setData("guest_phone", event.target.value)}
                                    errors={errors.guest_phone}
                                    placeholder="08xxxxxxxxxx"
                                    autoComplete="tel"
                                    inputMode="tel"
                                    required
                                />
                            </div>
                            <div id="booking-field-plate_number">
                                <Input
                                    id="booking-guest-plate"
                                    label="Nomor Polisi"
                                    type="text"
                                    value={data.plate_number}
                                    onChange={(event) => setData("plate_number", event.target.value.toUpperCase())}
                                    errors={errors.plate_number}
                                    placeholder="B 1234 XYZ"
                                    autoComplete="off"
                                    required
                                />
                            </div>
                        </div>
                    )}
                </section>

                <section className={sectionClass} aria-labelledby="booking-deliverer-heading">
                    <h2 id="booking-deliverer-heading" className={headingClass}>
                        Pengantar / Kontak yang Dikabari
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">Opsional, isi bila motor diantar bukan pemiliknya</span>
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2">
                        <div id="booking-field-deliverer_name">
                            <Input
                                id="booking-deliverer-name"
                                label="Nama Pengantar"
                                type="text"
                                value={data.deliverer_name}
                                onChange={(event) => setData("deliverer_name", event.target.value)}
                                errors={errors.deliverer_name}
                                placeholder="Nama pengantar"
                                autoComplete="off"
                            />
                        </div>
                        <div id="booking-field-deliverer_phone">
                            <Input
                                id="booking-deliverer-phone"
                                label="No. Telepon Pengantar"
                                type="tel"
                                value={data.deliverer_phone}
                                onChange={(event) => setData("deliverer_phone", event.target.value)}
                                errors={errors.deliverer_phone}
                                placeholder="08xxxxxxxxxx"
                                autoComplete="off"
                                inputMode="tel"
                            />
                        </div>
                    </div>
                </section>

                <section className={sectionClass} aria-labelledby="booking-service-heading">
                    <h2 id="booking-service-heading" className={headingClass}>Jasa Awal dan Keluhan</h2>
                    <div id="booking-field-service_id">
                        <label htmlFor="booking-service-search" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Jasa Awal (opsional)
                        </label>
                        {service ? (
                            <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2 dark:border-slate-700 dark:bg-slate-950">
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                        {service.title || service.name}
                                    </span>
                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                        {[
                                            service.price != null ? formatCurrency(service.price) : null,
                                            service.est_time_minutes ? `Estimasi ${service.est_time_minutes} menit` : null,
                                        ]
                                            .filter(Boolean)
                                            .join(" · ") || "Harga dan durasi belum tercatat"}
                                    </span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => chooseService(null)}
                                    aria-label="Hapus pilihan jasa"
                                    className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                    <IconX size={16} aria-hidden="true" />
                                </button>
                            </div>
                        ) : (
                            <div className="relative">
                                <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    id="booking-service-search"
                                    type="text"
                                    value={serviceQuery}
                                    onChange={(event) => searchServices(event.target.value)}
                                    placeholder="Ketik nama jasa, contoh: servis berkala"
                                    autoComplete="off"
                                    aria-invalid={errors.service_id ? true : undefined}
                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-4 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                />
                                {serviceQuery.trim() && (
                                    <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900" role="listbox" aria-label="Hasil pencarian jasa">
                                        {serviceState.loading ? (
                                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">Mencari jasa...</p>
                                        ) : serviceState.error ? (
                                            <p className="px-4 py-3 text-sm text-danger-600 dark:text-danger-300">{serviceState.error}</p>
                                        ) : serviceState.searched && serviceResults.length === 0 ? (
                                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Tidak ada jasa yang cocok.</p>
                                        ) : (
                                            serviceResults.map((item) => (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    role="option"
                                                    aria-selected="false"
                                                    onMouseDown={(event) => event.preventDefault()}
                                                    onClick={() => chooseService(item)}
                                                    className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                                >
                                                    <span className="min-w-0 truncate font-medium text-slate-900 dark:text-slate-50">
                                                        {item.title || item.name}
                                                    </span>
                                                    <span className="flex-none text-xs text-slate-500 dark:text-slate-400">
                                                        {[
                                                            item.price != null ? formatCurrency(item.price) : null,
                                                            item.est_time_minutes ? `${item.est_time_minutes} menit` : null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </span>
                                                </button>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        {errors.service_id && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors.service_id}</p>}
                    </div>

                    <div id="booking-field-complaint">
                        <TextArea
                            id="booking-complaint"
                            label="Keluhan"
                            rows={3}
                            value={data.complaint}
                            onChange={(event) => setData("complaint", event.target.value)}
                            errors={errors.complaint}
                            placeholder="Contoh: mesin bergetar saat idle, rem berbunyi"
                        />
                    </div>
                    <div id="booking-field-notes">
                        <TextArea
                            id="booking-notes"
                            label="Catatan Internal (opsional)"
                            rows={2}
                            value={data.notes}
                            onChange={(event) => setData("notes", event.target.value)}
                            errors={errors.notes}
                            placeholder="Contoh: pelanggan minta ditunggu, part perlu disiapkan"
                        />
                    </div>
                    {errors.expected_updated_at && (
                        <p role="alert" className="rounded-lg border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                            {errors.expected_updated_at}
                        </p>
                    )}
                </section>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
                        {isDirty ? "Ada isian yang belum disimpan." : ""}
                    </p>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                        <button
                            type="button"
                            onClick={handleCancel}
                            disabled={processing}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            {isEdit ? <IconDeviceFloppy size={16} aria-hidden="true" /> : <IconCalendarPlus size={16} aria-hidden="true" />}
                            {processing ? "Menyimpan..." : isEdit ? "Simpan Perubahan Booking" : "Simpan Booking"}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
