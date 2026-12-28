import React, { useEffect, useRef, useState } from "react";
import { Head, router, useHttp } from "@inertiajs/react";
import PageHeader from "@/Components/WhatsApp/PageHeader";
import {
    IconBellRinging,
    IconBrandWhatsapp,
    IconCalendar,
    IconGift,
    IconPhone,
    IconSearch,
    IconSend,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import { toDisplayDateTime } from "@/Utils/datetime";

const getErrorMessage = (value, fallback) => {
    if (Array.isArray(value)) {
        return value[0] || fallback;
    }

    return value || fallback;
};

export default function Manage({ summary = {}, customers = [], appointments = [] }) {
    const [recipientMode, setRecipientMode] = useState("selected");
    const [headline, setHeadline] = useState("Promo servis berkala");
    const [body, setBody] = useState("Kami sedang ada promo servis dan pengecekan berkala untuk pelanggan setia.");
    const [note, setNote] = useState("");
    const [customerFilter, setCustomerFilter] = useState("");
    const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
    const [broadcasting, setBroadcasting] = useState(false);
    const [sendingReminderId, setSendingReminderId] = useState(null);

    // Penerima dicari ke server berbatas; props tidak lagi memuat
    // semua pelanggan. Pelanggan terpilih dipertahankan di peta ini
    // agar tetap tampil saat kata pencarian berubah.
    const http = useHttp({});
    const searchSeq = useRef(0);
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [searchFailed, setSearchFailed] = useState(false);
    const [knownCustomers, setKnownCustomers] = useState({});

    useEffect(() => {
        const term = customerFilter.trim();
        const seq = ++searchSeq.current;
        http.cancel();
        if (term.length < 2) {
            setSearchResults([]);
            setSearching(false);
            setSearchFailed(false);
            return undefined;
        }
        const timer = window.setTimeout(() => {
            setSearching(true);
            setSearchFailed(false);
            http.get(`${route("customers.search")}?${new URLSearchParams({ q: term, limit: "20" })}`)
                .then((response) => {
                    if (seq !== searchSeq.current) return;
                    const rows = (response?.data || []).filter((customer) => customer.phone);
                    setSearchResults(rows);
                    setKnownCustomers((current) => {
                        const next = { ...current };
                        rows.forEach((customer) => { next[customer.id] = customer; });
                        return next;
                    });
                })
                .catch(() => {
                    if (seq !== searchSeq.current) return;
                    setSearchResults([]);
                    setSearchFailed(true);
                })
                .finally(() => {
                    if (seq === searchSeq.current) setSearching(false);
                });
        }, 300);
        return () => window.clearTimeout(timer);
    }, [customerFilter]);

    const selectedCustomers = selectedCustomerIds
        .map((id) => knownCustomers[id])
        .filter(Boolean);
    const filteredCustomers = [
        ...selectedCustomers,
        ...searchResults.filter((customer) => !selectedCustomerIds.includes(Number(customer.id))),
    ];

    const toggleCustomer = (customerId) => {
        const numericId = Number(customerId);

        setSelectedCustomerIds((current) => {
            if (current.includes(numericId)) {
                return current.filter((id) => id !== numericId);
            }

            return [...current, numericId];
        });
    };

    const sendReminder = (appointmentId) => {
        setSendingReminderId(appointmentId);

        router.post(
            route("whatsapp.messages.reminder", appointmentId),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success("Pengingat servis masuk antrean kirim.");
                },
                onError: (errors) => {
                    toast.error(getErrorMessage(errors?.phone, getErrorMessage(errors?.error, "Gagal mengirim reminder servis.")));
                },
                onFinish: () => {
                    setSendingReminderId(null);
                },
            }
        );
    };

    const submitBroadcast = (event) => {
        event.preventDefault();

        setBroadcasting(true);

        router.post(
            route("whatsapp.messages.broadcast"),
            {
                recipient_mode: recipientMode,
                customer_ids: recipientMode === "selected" ? selectedCustomerIds : [],
                headline,
                body,
                note,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success("Broadcast promo masuk antrean kirim.");
                    setSelectedCustomerIds([]);
                },
                onError: (errors) => {
                    toast.error(
                        getErrorMessage(
                            errors?.customer_ids,
                            getErrorMessage(errors?.body, getErrorMessage(errors?.headline, "Gagal mengirim broadcast promo."))
                        )
                    );
                },
                onFinish: () => {
                    setBroadcasting(false);
                },
            }
        );
    };

    return (
        <>
            <Head title="Kirim Pesan WhatsApp" />

            <div className="space-y-6">
                <PageHeader
                    title="Kirim Pesan"
                    description="Kirim pengingat servis dan broadcast promo ke pelanggan lewat WhatsApp."
                    icon={<IconBrandWhatsapp size={26} className="text-success-600" />}
                />

                <div className="grid gap-6 xl:grid-cols-5">
                    <div className="xl:col-span-3 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pengingat Servis Mendatang</h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Kirim pengingat ke pelanggan yang sudah punya jadwal servis.</p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                        <th scope="col" className="py-3 pr-4">Pelanggan</th>
                                        <th scope="col" className="py-3 pr-4">Jadwal</th>
                                        <th scope="col" className="py-3 pr-4">Kendaraan</th>
                                        <th scope="col" className="py-3 pr-4">Status</th>
                                        <th scope="col" className="py-3 pr-4">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {appointments.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="py-8 text-center text-slate-500">
                                                Belum ada jadwal servis mendatang. Pengingat bisa dikirim setelah pelanggan membuat janji servis.
                                            </td>
                                        </tr>
                                    ) : (
                                        appointments.map((appointment) => (
                                            <tr key={appointment.id} className="border-b border-slate-100 dark:border-slate-800">
                                                <td className="py-3 pr-4">
                                                    <div className="font-medium text-slate-900 dark:text-slate-50">{appointment.customer?.name || "-"}</div>
                                                    <div className="text-xs text-slate-500">{appointment.customer?.phone || "Nomor belum diisi"}</div>
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <IconCalendar size={14} aria-hidden="true" className="text-slate-500 dark:text-slate-400" />
                                                        {toDisplayDateTime(appointment.scheduled_at)}
                                                    </span>
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                    {appointment.vehicle?.plate_number || "-"}
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                                                    {appointment.status || "-"}
                                                </td>
                                                <td className="py-3 pr-4">
                                                    <button
                                                        type="button"
                                                        onClick={() => sendReminder(appointment.id)}
                                                        disabled={sendingReminderId === appointment.id}
                                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        <IconBellRinging size={14} aria-hidden="true" />
                                                        {sendingReminderId === appointment.id ? "Mengirim..." : "Kirim Pengingat"}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex items-center gap-2">
                            <IconGift size={20} aria-hidden="true" className="text-success-600 dark:text-success-400" />
                            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Broadcast Promo</h2>
                        </div>

                        <form className="space-y-4" onSubmit={submitBroadcast}>
                            <div>
                                <span id="recipient-mode-label" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Mode penerima</span>
                                <div role="group" aria-labelledby="recipient-mode-label" className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        aria-pressed={recipientMode === "selected"}
                                        onClick={() => setRecipientMode("selected")}
                                        className={`min-h-10 rounded-lg border px-3 py-2 text-sm font-medium shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${recipientMode === "selected" ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"}`}
                                    >
                                        Pilih Pelanggan
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={recipientMode === "all"}
                                        onClick={() => setRecipientMode("all")}
                                        className={`min-h-10 rounded-lg border px-3 py-2 text-sm font-medium shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${recipientMode === "all" ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"}`}
                                    >
                                        Semua Pelanggan
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label htmlFor="broadcast-headline" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Judul promo</label>
                                <input
                                    id="broadcast-headline"
                                    type="text"
                                    value={headline}
                                    onChange={(event) => setHeadline(event.target.value)}
                                    className="w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-500 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                                />
                            </div>

                            <div>
                                <label htmlFor="broadcast-body" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Isi pesan</label>
                                <textarea
                                    id="broadcast-body"
                                    rows={6}
                                    value={body}
                                    onChange={(event) => setBody(event.target.value)}
                                    className="w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-500 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                                />
                            </div>

                            <div>
                                <label htmlFor="broadcast-note" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Catatan tambahan <span className="font-normal text-slate-500 dark:text-slate-400">(opsional)</span></label>
                                <textarea
                                    id="broadcast-note"
                                    rows={3}
                                    value={note}
                                    onChange={(event) => setNote(event.target.value)}
                                    className="w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-500 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                                    placeholder="Catatan untuk tim, bila ada"
                                />
                            </div>

                            {recipientMode === "selected" && (
                                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                                    <label htmlFor="customer-filter" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Pilih pelanggan <span className="font-normal text-slate-500 dark:text-slate-400">({selectedCustomerIds.length} terpilih)</span>
                                    </label>
                                    <div className="mb-3 flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 shadow-xs focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950">
                                        <IconSearch size={16} aria-hidden="true" className="shrink-0 text-slate-500 dark:text-slate-400" />
                                        <input
                                            id="customer-filter"
                                            type="search"
                                            value={customerFilter}
                                            onChange={(event) => setCustomerFilter(event.target.value)}
                                            placeholder="Ketik minimal 2 karakter: nama atau nomor"
                                            className="w-full border-0 bg-transparent p-0 text-sm text-slate-900 outline-hidden placeholder:text-slate-500 focus:ring-0 dark:text-slate-50 dark:placeholder:text-slate-400"
                                        />
                                    </div>

                                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                                        {filteredCustomers.length === 0 ? (
                                            <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">{searching ? "Mencari pelanggan..." : searchFailed ? "Pencarian gagal. Coba ketik lagi." : customerFilter.trim().length < 2 ? "Ketik minimal 2 karakter untuk mencari pelanggan." : "Tidak ada pelanggan yang cocok dengan pencarian ini. Coba kata kunci lain."}</p>
                                        ) : (
                                            filteredCustomers.map((customer) => (
                                                <label key={customer.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedCustomerIds.includes(Number(customer.id))}
                                                        onChange={() => toggleCustomer(customer.id)}
                                                        className="mt-0.5 h-4 w-4 rounded-sm border-slate-400 text-slate-900 focus:ring-primary-500/25 dark:border-slate-600 dark:text-slate-50"
                                                    />
                                                    <div>
                                                        <div className="font-medium text-slate-900 dark:text-slate-50">{customer.name}</div>
                                                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                                                            <IconPhone size={12} aria-hidden="true" />
                                                            {customer.phone}
                                                        </div>
                                                    </div>
                                                </label>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={broadcasting}
                                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                            >
                                <IconSend size={16} aria-hidden="true" />
                                {broadcasting ? "Mengantrekan..." : "Antrekan Broadcast Promo"}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </>
    );
}
