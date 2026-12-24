import React, { useEffect, useRef, useState } from "react";
import { Head, Link, useForm, useHttp, usePage } from "@inertiajs/react";
import { IconAlertTriangle, IconBolt, IconDeviceFloppy, IconInfoCircle } from "@tabler/icons-react";
import toast from "react-hot-toast";
import QuickIntakeSearch from "@/Components/Dashboard/QuickIntakeSearch";
import { compactPlate, formatPlate } from "@/Utils/plate";
import { resolveSdmsWilayah } from "@/Utils/sdmsWilayah";
import { toDisplayDateLong, toDisplayTime } from "@/Utils/datetime";

const DEFAULT_FORM = {
    customer_name: "",
    customer_phone: "",
    plate_number: "",
    vehicle_brand: "",
    vehicle_model: "",
    odometer_km: "",
    complaint: "",
    mechanic_id: "",
    appointment_id: null,
    deliverer_name: "",
    deliverer_phone: "",
};

// Prefill dari booking check-in: pemilik tercatat atau tamu, kendaraan,
// jasa awal dan keluhan, pengantar terpisah. Mekanik tetap belum
// ditentukan dan odometer tetap kosong untuk diisi manual.
function appointmentForm(appointment) {
    if (!appointment) return DEFAULT_FORM;
    return {
        ...DEFAULT_FORM,
        customer_name: appointment.customer?.name || appointment.guest_name || "",
        customer_phone: appointment.customer?.phone || appointment.guest_phone || "",
        plate_number: formatPlate(appointment.vehicle?.plate_number || appointment.plate_number || ""),
        vehicle_brand: appointment.vehicle?.brand || "",
        vehicle_model: appointment.vehicle?.model || "",
        complaint: [
            appointment.service?.title ? `Jasa awal: ${appointment.service.title}` : null,
            appointment.complaint || null,
            appointment.notes ? `Catatan booking: ${appointment.notes}` : null,
        ]
            .filter(Boolean)
            .join("\n"),
        appointment_id: appointment.id,
        deliverer_name: appointment.deliverer_name || "",
        deliverer_phone: appointment.deliverer_phone || "",
    };
}

const normalizePlateInput = (value) => compactPlate(value).slice(0, 9);

// Samakan cara banding dengan server: nama tanpa beda huruf/spasi,
// telepon Indonesia +62/62/8... menjadi 08...
const normalizeName = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
const normalizePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("62")) return `0${digits.slice(2)}`;
    if (digits.startsWith("8")) return `0${digits}`;
    return digits;
};

export default function QuickIntake({ mechanics = [], appointment = null, active_order = null, registered_owner = null }) {
    const { data, setData, post, processing, errors } = useForm(appointmentForm(appointment));
    const { auth } = usePage().props;
    // Gerbang yang sama dengan middleware proxy SDMS di server, jadi UI
    // tidak menawarkan pencarian yang pasti ditolak 403.
    const canSearchSdms = Boolean(auth?.permissions?.["sdms-pkb-manage"]);
    const canViewVehicle = Boolean(auth?.super || auth?.permissions?.["vehicles-access"]);
    // Pemilik tercatat plat yang sedang diisi. Order memang menempel
    // ke pemilik ini (dedup), jadi perbedaan nama/telepon diperingatkan
    // sebelum simpan, tanpa menghalangi kasir yang sudah sadar.
    const [registeredOwner, setRegisteredOwner] = useState(registered_owner);
    const ownerHttp = useHttp({});
    const ownerSequenceRef = useRef(0);
    const [selectedSource, setSelectedSource] = useState(null);
    const [activeOrder, setActiveOrder] = useState(
        active_order
            ? { id: active_order.id, number: active_order.order_number, status: active_order.status }
            : null,
    );
    const [searchResetKey, setSearchResetKey] = useState(0);
    // Kilometer sebelumnya dari kandidat (SDMS/lokal) hanya acuan;
    // odometer saat ini diisi manual. Data pelengkap SDMS ikut
    // disimpan lokal lewat payload identity.
    const [previousOdometer, setPreviousOdometer] = useState("");
    const [identityExtras, setIdentityExtras] = useState(null);
    const [editedFields, setEditedFields] = useState([]);

    useEffect(() => {
        const plate = normalizePlateInput(data.plate_number);
        const sequence = ++ownerSequenceRef.current;
        ownerHttp.cancel();
        if (plate.length < 4) {
            setRegisteredOwner(null);
            return undefined;
        }
        if (registeredOwner && normalizePlateInput(registeredOwner.plate_number) !== plate) {
            setRegisteredOwner(null);
        }
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ plate });
            ownerHttp.get(`${route("service-orders.plate-owner")}?${params}`)
                .then((response) => {
                    if (sequence !== ownerSequenceRef.current) return;
                    setRegisteredOwner(response?.data || null);
                })
                .catch(() => {
                    // Gagal cek pemilik tidak menghalangi penerimaan;
                    // peringatan hanya tidak tampil kali ini.
                    if (sequence === ownerSequenceRef.current) setRegisteredOwner(null);
                });
        }, 350);
        return () => clearTimeout(timer);
        // ownerHttp dan registeredOwner sengaja tidak jadi dependensi:
        // pemicunya hanya perubahan plat.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.plate_number]);

    const ownerMismatch = Boolean(registeredOwner) && (
        (normalizeName(data.customer_name) !== ""
            && normalizeName(registeredOwner.owner_name) !== ""
            && normalizeName(data.customer_name) !== normalizeName(registeredOwner.owner_name))
        || (normalizePhone(data.customer_phone) !== ""
            && normalizePhone(registeredOwner.owner_phone) !== ""
            && normalizePhone(data.customer_phone) !== normalizePhone(registeredOwner.owner_phone))
    );

    // Hasil pencarian hanya mengisi awal formulir. Field yang tidak ada
    // datanya di kandidat tidak dikosongkan, supaya isian manual yang
    // sudah diketik tidak hilang, dan semua field tetap bisa dikoreksi.
    // Penyimpanan tetap lewat storeQuick dan tersimpan sebagai data lokal.
    const handleSelectCandidate = (candidate) => {
        const next = { ...data };
        if (candidate.name) next.customer_name = candidate.name;
        if (candidate.phone) next.customer_phone = candidate.phone;
        if (candidate.plate) next.plate_number = formatPlate(candidate.plate);
        if (candidate.brand) next.vehicle_brand = candidate.brand;
        if (candidate.model) next.vehicle_model = candidate.model;
        next.odometer_km = "";
        setPreviousOdometer(candidate.previous_odometer || "");
        setIdentityExtras(candidate.source === "sdms"
            ? { customer: candidate.customer || null, vehicle: candidate.vehicle || null }
            : null);
        setEditedFields([]);
        setData(next);
        setSelectedSource(candidate.source);
        setActiveOrder(candidate.active_order_number
            ? { id: candidate.active_order_id, number: candidate.active_order_number, status: candidate.active_order_status }
            : null);

        const firstEmptyRequired = [
            ["customer_name", "quick-customer-name"],
            ["customer_phone", "quick-customer-phone"],
            ["plate_number", "quick-plate-number"],
            ["odometer_km", "quick-odometer"],
        ].find(([field]) => !next[field]);
        const focusId = firstEmptyRequired ? firstEmptyRequired[1] : "quick-complaint";
        window.requestAnimationFrame(() => document.getElementById(focusId)?.focus());
    };

    const markEdited = (field) => setEditedFields((prev) => (prev.includes(field) ? prev : [...prev, field]));

    const handleSubmit = async (e, mode = "view_detail") => {
        e.preventDefault();
        if (activeOrder) {
            toast.error(`Motor ini masih punya order aktif ${activeOrder.number}`);
            return;
        }

        const savedMechanicId = data.mechanic_id;
        let identity = null;
        if (identityExtras) {
            const wilayah = await resolveSdmsWilayah(identityExtras.customer || {});
            identity = {
                customer: {
                    email: identityExtras.customer?.email || null,
                    address: wilayah.address || null,
                    city: wilayah.city || null,
                    birth_date: identityExtras.customer?.birth_date || null,
                    identity_number: identityExtras.customer?.identity_number || null,
                },
                vehicle: {
                    year: identityExtras.vehicle?.year || null,
                    color: identityExtras.vehicle?.color || null,
                    chassis_number: identityExtras.vehicle?.chassis_number || null,
                    engine_number: identityExtras.vehicle?.engine_number || null,
                    type_label: identityExtras.vehicle?.type_label || data.vehicle_model || null,
                },
            };
        }

        post(route("service-orders.quick-intake.store"), {
            data: {
                ...data,
                plate_number: normalizePlateInput(data.plate_number),
                submit_mode: mode,
                identity,
                edited_fields: identityExtras ? editedFields : undefined,
            },
            preserveScroll: true,
            onSuccess: () => {
                if (mode === "create_again") {
                    toast.success("Penerimaan konsumen berhasil dibuat");
                    setData({
                        ...DEFAULT_FORM,
                        mechanic_id: savedMechanicId,
                    });
                    setSelectedSource(null);
                    setActiveOrder(null);
                    setRegisteredOwner(null);
                    setPreviousOdometer("");
                    setIdentityExtras(null);
                    setEditedFields([]);
                    setSearchResetKey((key) => key + 1);
                }
            },
            onError: () => {
                toast.error("Gagal menyimpan penerimaan cepat");
            },
        });
    };

    return (
        <>
            <Head title="Penerimaan Cepat" />

            <div className="max-w-4xl space-y-5">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        <IconBolt size={20} aria-hidden="true" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Penerimaan Cepat</h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Isi data inti pelanggan dan kendaraan, simpan, lalu lengkapi detail servis dari halaman order.
                        </p>
                    </div>
                </div>

                <QuickIntakeSearch
                    key={searchResetKey}
                    canSearchSdms={canSearchSdms}
                    onSelect={handleSelectCandidate}
                />

                <form onSubmit={(e) => handleSubmit(e, "view_detail")} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    {appointment && (
                        <p className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3.5 py-2.5 text-sm text-primary-900 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-100">
                            <IconInfoCircle size={17} className="mt-px shrink-0" aria-hidden="true" />
                            <span>
                                Menerima booking {toDisplayDateLong(appointment.scheduled_at)} pukul{" "}
                                {toDisplayTime(appointment.scheduled_at).replace(":", ".")}
                                {appointment.service?.title ? `, jasa awal ${appointment.service.title}` : ""}.
                                Data di bawah terisi dari booking, periksa dan koreksi bila perlu.
                                Odometer tetap diisi manual dan mekanik ditentukan saat mulai dikerjakan.
                                {errors.appointment_id && (
                                    <span className="mt-1 block font-medium text-danger-700 dark:text-danger-300">
                                        {errors.appointment_id}
                                    </span>
                                )}
                            </span>
                        </p>
                    )}
                    {selectedSource && (
                        <p className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                            <IconInfoCircle size={17} className="mt-px shrink-0" aria-hidden="true" />
                            <span>
                                Data awal dari {selectedSource === "sdms" ? "SDMS" : "data lokal"}.
                                Periksa dan koreksi bila perlu sebelum disimpan. Kilometer dari catatan
                                terakhir hanya acuan kilometer sebelumnya, odometer saat ini diisi manual.
                                Yang tersimpan adalah data lokal hasil koreksi ini.
                            </span>
                        </p>
                    )}
                    {activeOrder && (
                        <p role="alert" className="rounded-lg border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                            Motor ini masih punya order aktif {activeOrder.number}
                            ({activeOrder.status === "pending" ? "Menunggu" : activeOrder.status === "ready_to_pickup" ? "Siap Diambil" : "Dikerjakan"}),
                            order baru tidak bisa dibuat.{" "}
                            <Link href={route("service-orders.show", activeOrder.id)} className="font-semibold underline underline-offset-2 focus:outline-hidden focus:ring-2 focus:ring-warning-500/40">
                                Buka order aktif
                            </Link>
                        </p>
                    )}
                    {ownerMismatch && (
                        <p id="quick-owner-mismatch" role="alert" className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                            <IconAlertTriangle size={17} className="mt-px shrink-0" aria-hidden="true" />
                            <span>
                                Plat {formatPlate(registeredOwner.plate_number)} terdaftar atas nama{" "}
                                <strong>{registeredOwner.owner_name}</strong>
                                {registeredOwner.owner_phone ? ` (${registeredOwner.owner_phone})` : ""}.
                                Nama atau telepon yang diisi berbeda, jadi order akan tercatat atas
                                pemilik terdaftar itu, bukan nama yang diisi. Periksa lagi sebelum
                                disimpan: bila motor sudah pindah tangan,{" "}
                                {canViewVehicle ? (
                                    <Link href={route("vehicles.show", registeredOwner.vehicle_id)} className="font-semibold underline underline-offset-2 focus:outline-hidden focus:ring-2 focus:ring-warning-500/40">
                                        gunakan Pindah Pemilik di detail kendaraan
                                    </Link>
                                ) : (
                                    "pindah pemilik lewat detail kendaraan oleh yang berhak"
                                )}
                                ; bila hanya diantar orang lain, isi nama pengantar di bawah.
                                Tetap bisa disimpan bila memang benar.
                            </span>
                        </p>
                    )}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 md:col-span-2">Pelanggan dan Kendaraan</h2>
                        <div>
                            <label htmlFor="quick-customer-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nama Pelanggan</label>
                            <input
                                type="text"
                                id="quick-customer-name"
                                value={data.customer_name}
                                onChange={(e) => { setData("customer_name", e.target.value); markEdited("name"); }}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Nama lengkap"
                                autoComplete="name"
                                aria-invalid={Boolean(errors.customer_name)}
                                aria-describedby={[errors.customer_name ? "quick-customer-name-error" : null, ownerMismatch ? "quick-owner-mismatch" : null].filter(Boolean).join(" ") || undefined}
                                required
                            />
                            {errors.customer_name && <p id="quick-customer-name-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.customer_name}</p>}
                        </div>

                        <div>
                            <label htmlFor="quick-customer-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">No. Telepon</label>
                            <input
                                id="quick-customer-phone"
                                value={data.customer_phone}
                                onChange={(e) => { setData("customer_phone", e.target.value); markEdited("phone"); }}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="08xxxxxxxxxx"
                                type="tel"
                                autoComplete="tel"
                                inputMode="tel"
                                aria-invalid={Boolean(errors.customer_phone)}
                                aria-describedby={[errors.customer_phone ? "quick-customer-phone-error" : null, ownerMismatch ? "quick-owner-mismatch" : null].filter(Boolean).join(" ") || undefined}
                                required
                            />
                            {errors.customer_phone && <p id="quick-customer-phone-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.customer_phone}</p>}
                        </div>

                        <div>
                            <label htmlFor="quick-plate-number" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">No. Polisi</label>
                            <input
                                type="text"
                                id="quick-plate-number"
                                value={data.plate_number}
                                onChange={(e) => { setData("plate_number", normalizePlateInput(e.target.value)); setActiveOrder(null); }}
                                onBlur={(e) => setData("plate_number", formatPlate(e.target.value))}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="B 1234 XYZ"
                                autoComplete="off"
                                aria-invalid={Boolean(errors.plate_number)}
                                aria-describedby={[errors.plate_number ? "quick-plate-number-error" : null, ownerMismatch ? "quick-owner-mismatch" : null].filter(Boolean).join(" ") || undefined}
                                required
                            />
                            {errors.plate_number && <p id="quick-plate-number-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.plate_number}</p>}
                        </div>

                        <div>
                            <label htmlFor="quick-odometer" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Odometer (KM)</label>
                            <input
                                type="number"
                                min={previousOdometer || 0}
                                id="quick-odometer"
                                value={data.odometer_km}
                                onChange={(e) => setData("odometer_km", e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Contoh: 12500"
                                inputMode="numeric"
                                aria-invalid={Boolean(errors.odometer_km)}
                                aria-describedby={`quick-odometer-hint${errors.odometer_km ? " quick-odometer-error" : ""}`}
                                required
                            />
                            <p id="quick-odometer-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {previousOdometer
                                    ? `Kilometer sebelumnya: ${Number(previousOdometer).toLocaleString("id-ID")} km. Isi kilometer saat ini dari odometer motor.`
                                    : "Isi kilometer saat ini dari odometer motor."}
                            </p>
                            {errors.odometer_km && <p id="quick-odometer-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.odometer_km}</p>}
                        </div>

                        <div>
                            <label htmlFor="quick-vehicle-brand" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Merek Kendaraan</label>
                            <input
                                type="text"
                                id="quick-vehicle-brand"
                                value={data.vehicle_brand}
                                onChange={(e) => { setData("vehicle_brand", e.target.value); markEdited("brand"); }}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Honda / Yamaha / ..."
                            />
                        </div>

                        <div>
                            <label htmlFor="quick-vehicle-model" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Model Kendaraan</label>
                            <input
                                type="text"
                                id="quick-vehicle-model"
                                value={data.vehicle_model}
                                onChange={(e) => { setData("vehicle_model", e.target.value); markEdited("model"); }}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Beat / Vario / ..."
                            />
                        </div>

                        <h2 className="pt-2 text-sm font-semibold text-slate-900 dark:text-slate-50 md:col-span-2">
                            Pengantar / Kontak yang Dikabari
                            <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">Opsional, isi bila motor diantar bukan pemiliknya</span>
                        </h2>
                        <div>
                            <label htmlFor="quick-deliverer-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nama Pengantar</label>
                            <input
                                type="text"
                                id="quick-deliverer-name"
                                value={data.deliverer_name}
                                onChange={(e) => setData("deliverer_name", e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Nama pengantar"
                                autoComplete="off"
                                aria-invalid={Boolean(errors.deliverer_name)}
                            />
                            {errors.deliverer_name && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.deliverer_name}</p>}
                        </div>
                        <div>
                            <label htmlFor="quick-deliverer-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">No. Telepon Pengantar</label>
                            <input
                                type="tel"
                                id="quick-deliverer-phone"
                                value={data.deliverer_phone}
                                onChange={(e) => setData("deliverer_phone", e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="08xxxxxxxxxx"
                                autoComplete="off"
                                inputMode="tel"
                                aria-invalid={Boolean(errors.deliverer_phone)}
                            />
                            {errors.deliverer_phone && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.deliverer_phone}</p>}
                        </div>

                        <h2 className="pt-2 text-sm font-semibold text-slate-900 dark:text-slate-50 md:col-span-2">Penugasan dan Keluhan</h2>
                        <div className="md:col-span-2">
                            <label htmlFor="quick-mechanic" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Mekanik Tujuan (opsional)</label>
                            <select
                                id="quick-mechanic"
                                value={data.mechanic_id}
                                onChange={(e) => setData("mechanic_id", e.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            >
                                <option value="">Belum ditentukan</option>
                                {mechanics.map((mechanic) => (
                                    <option key={mechanic.id} value={mechanic.id}>
                                        {mechanic.name}
                                    </option>
                                ))}
                            </select>
                            {errors.mechanic_id && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.mechanic_id}</p>}
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="quick-complaint" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Keluhan / Catatan Awal</label>
                            <textarea
                                id="quick-complaint"
                                rows={4}
                                value={data.complaint}
                                onChange={(e) => setData("complaint", e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                placeholder="Contoh: mesin bergetar saat idle, rem berbunyi, dll"
                            />
                            {errors.complaint && <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.complaint}</p>}
                        </div>
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 md:flex-row md:justify-end">
                        {!appointment && (
                        <button
                            type="button"
                            onClick={(e) => handleSubmit(e, "create_again")}
                            disabled={processing || Boolean(activeOrder)}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconDeviceFloppy size={16} />
                            {processing ? "Menyimpan..." : "Simpan & Buat Lagi"}
                        </button>
                        )}
                        <button
                            type="submit"
                            disabled={processing || Boolean(activeOrder)}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconDeviceFloppy size={16} />
                            {processing ? "Menyimpan..." : appointment ? "Terima, Buat Order Servis" : "Simpan & Lihat Detail"}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
