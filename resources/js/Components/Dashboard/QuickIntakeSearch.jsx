import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { IconAlertTriangle, IconLoader2, IconSearch, IconX } from "@tabler/icons-react";
import { compactPlate, formatPlate } from "@/Utils/plate";
import {
    intakeStatusText,
    mergeEnrichedCandidate,
    readSdmsCache,
    sdmsCacheKey,
    writeSdmsCache,
} from "@/Utils/quickIntakeSearch";

// Pencarian penerimaan hibrida: satu kolom untuk nomor polisi, telepon,
// atau nama. Data lokal dicari lewat endpoint pencarian lokal, SDMS hanya
// lewat endpoint baca proxy yang sudah terbuka untuk wizard PKB
// (vehicleidentification untuk nomor polisi, LOV/customername untuk nama,
// customertab1 untuk melengkapi pemilik/telepon). Tidak ada penulisan ke
// SDMS dari sini, dan kegagalan SDMS tidak pernah memblokir isi manual.

const LOCAL_SEARCH_ROUTE = "service-orders.local-search";
const LOCAL_SEARCH_TIMEOUT_MS = 4000;
// Pencarian kasir tidak boleh menunggu SDMS: hasil lokal tampil
// duluan dan bisa langsung dipilih, SDMS menyusul dengan batas total
// 6 detik termasuk pengambilan pemilik, sesudah itu ditinggalkan.
const SDMS_SEARCH_TIMEOUT_MS = 6000;
const DEBOUNCE_MS = 250;
const MAX_RESULTS_PER_SOURCE = 5;
const MAX_OWNER_LOOKUPS = 3;

const phoneDigits = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.startsWith("62") ? `0${digits.slice(2)}` : digits;
};
const cleanText = (value) => String(value ?? "").trim();

// Jenis kunci menentukan jalur SDMS yang terbukti mendukungnya. Telepon
// tidak punya endpoint pencarian SDMS yang terbuka, jadi hanya lokal.
const classifyQuery = (query) => {
    const compact = compactPlate(query);
    const digits = phoneDigits(query);
    if (/^08\d{7,}$/.test(digits) && !/[A-Za-z]/.test(query)) return "phone";
    if (/^[A-Z]{1,2}\d{1,4}[A-Z]{0,3}$/.test(compact)) return "plate";
    return "name";
};

// --- Normalisasi kandidat lokal -------------------------------------------
// Kontrak endpoint lokal: { success, message, data: [...] } dengan field
// nama/telepon/plat/merek/model/odometer/id. Nama field diterima dalam
// beberapa varian agar UI tidak rapuh selama kontrak backend difinalkan.
const normalizeLocalCandidate = (item, index) => {
    const name = cleanText(item?.customer_name ?? item?.name);
    const phone = cleanText(item?.customer_phone ?? item?.phone);
    const plate = cleanText(item?.plate_number ?? item?.plate);
    const brand = cleanText(item?.vehicle_brand ?? item?.brand);
    const model = cleanText(item?.vehicle_model ?? item?.model);
    const odometer = item?.odometer_km ?? item?.odometer ?? item?.last_odometer_km;
    const contextParts = [];
    if (item?.service_count) contextParts.push(`${item.service_count} kali servis tercatat`);
    if (item?.last_service_at) contextParts.push(`terakhir ${cleanText(item.last_service_at)}`);
    if (item?.last_order_number) contextParts.push(`order ${cleanText(item.last_order_number)}`);

    return {
        key: `local-${item?.vehicle_id ?? item?.id ?? item?.customer_id ?? index}-${compactPlate(plate) || index}`,
        source: "local",
        customer_id: item?.customer_id ?? null,
        vehicle_id: item?.vehicle_id ?? null,
        name,
        phone,
        plate,
        brand,
        model,
        // Kilometer catatan terakhir adalah kilometer sebelumnya,
        // bukan kilometer saat ini; field odometer diisi manual.
        previous_odometer: odometer === null || odometer === undefined || odometer === "" ? "" : String(odometer),
        active_order_id: item?.active_order_id ?? null,
        active_order_number: item?.active_order_number ?? null,
        active_order_status: item?.active_order_status ?? null,
        context: contextParts.join(" · "),
    };
};

const extractLocalList = (payload) => {
    const data = payload?.data ?? payload;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.candidates)) return data.candidates;
    return [];
};

// --- Parser respons SDMS ---------------------------------------------------
// Bentuk respons mengikuti yang sudah terbukti di wizard PKB
// (Components/SDMS/PkbCreateForm.jsx): JSON atau XML, field camelCase
// atau PascalCase. Parser disalin ringkas di sini agar komponen
// penerimaan tidak terikat file wizard.
const pickField = (item, ...names) => {
    for (const name of names) {
        if (item?.[name] !== undefined && item?.[name] !== null) return item[name];
    }
    return "";
};

const parseMaybeJson = (payload) => {
    if (typeof payload !== "string") return payload;
    const text = payload.trim();
    if (text.startsWith("{") || text.startsWith("[")) {
        try {
            return JSON.parse(text);
        } catch {
            return null;
        }
    }
    return payload;
};

const xmlItems = (payload, localName) => {
    if (typeof payload !== "string" || !payload.trim().startsWith("<")) return null;
    const doc = new DOMParser().parseFromString(payload, "text/xml");
    return [...doc.getElementsByTagName("*")]
        .filter((el) => el.localName === localName || el.localName.startsWith(localName))
        .map((el) => {
            const item = {};
            [...el.children].forEach((child) => {
                item[child.localName] = child.textContent;
            });
            return item;
        });
};

const normalizeSdmsVehicle = (item) => ({
    plate: cleanText(pickField(item, "noPolice", "NoPolice")),
    model: cleanText(pickField(item, "marketName", "MarketName"))
        || cleanText(pickField(item, "description", "Description"))
        || cleanText(pickField(item, "nameVehicleType", "NameVehicleType")),
    typeLabel: cleanText(pickField(item, "marketName", "MarketName"))
        || cleanText(pickField(item, "nameVehicleType", "NameVehicleType"))
        || cleanText(pickField(item, "description", "Description")),
    year: cleanText(pickField(item, "yearManufactured", "YearManufactured")),
    color: cleanText(pickField(item, "nameColor", "NameColor")),
    chassisNumber: cleanText(pickField(item, "noChasis", "NoChasis")),
    engineNumber: cleanText(pickField(item, "noMachine", "NoMachine")),
    lastKilometer: pickField(item, "lastKilometer", "LastKilometer"),
    idCustomer: cleanText(pickField(item, "idcustomer", "IdCustomer")),
    nik: cleanText(pickField(item, "personalidnumber", "PersonalIdNumber")),
});

const parseSdmsVehicles = (payload) => {
    const fromXml = xmlItems(payload, "VehicleFiterVM");
    if (fromXml) return fromXml.map(normalizeSdmsVehicle).filter((item) => item.plate);
    const parsed = parseMaybeJson(payload);
    const result = parsed?.Result ?? parsed?.result ?? parsed?.data ?? parsed;
    const list = Array.isArray(result) ? result : result ? [result] : [];
    return list.map(normalizeSdmsVehicle).filter((item) => item.plate);
};

// LOV/customername membalas daftar { Key: idCustomer, Value: pasangan
// name1/name2/fullname }.
const parseSdmsCustomerNames = (payload) => {
    const fromXml = xmlItems(payload, "LovModelOf");
    if (fromXml && typeof payload === "string") {
        const doc = new DOMParser().parseFromString(payload, "text/xml");
        return [...doc.getElementsByTagName("*")]
            .filter((el) => el.localName.startsWith("LovModelOf"))
            .map((el) => {
                const pairs = {};
                [...el.getElementsByTagName("*")]
                    .filter((pair) => pair.localName.startsWith("KeyValueOf"))
                    .forEach((pair) => {
                        const k = [...pair.children].find((c) => c.localName === "Key")?.textContent;
                        const v = [...pair.children].find((c) => c.localName === "Value")?.textContent;
                        if (k) pairs[k] = v || "";
                    });
                return {
                    idCustomer: [...el.children].find((c) => c.localName === "Key")?.textContent || "",
                    name: pairs.fullname || [pairs.name1, pairs.name2].filter(Boolean).join(" "),
                };
            })
            .filter((item) => item.idCustomer && item.name);
    }
    const parsed = parseMaybeJson(payload);
    const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return list
        .map((entry) => {
            const value = entry?.Value ?? entry?.value ?? {};
            const pairs = {};
            if (Array.isArray(value)) {
                value.forEach((pair) => {
                    if (pair?.Key) pairs[pair.Key] = pair.Value || "";
                });
            } else if (value && typeof value === "object") {
                Object.assign(pairs, value);
            }
            return {
                idCustomer: cleanText(entry?.Key ?? entry?.key),
                name: cleanText(pairs.fullname || [pairs.name1, pairs.name2].filter(Boolean).join(" ")),
            };
        })
        .filter((item) => item.idCustomer && item.name);
};

// customertab1: satu record konsumen lengkap. Semua field yang punya
// padanan kolom lokal dibawa (nama, telepon, email, alamat, wilayah,
// tanggal lahir, NIK) agar simpan lokal tidak kehilangan data SDMS.
// Email placeholder SDMS ("null"/"0"/"S") dianggap kosong, sama
// seperti parser wizard PKB.
const parseSdmsCustomerDetail = (payload) => {
    let record = parseMaybeJson(payload);
    if (typeof record === "string" && record.trim().startsWith("<")) {
        const doc = new DOMParser().parseFromString(record, "text/xml");
        record = {};
        [...doc.documentElement.children].forEach((child) => {
            record[child.localName] = child.textContent;
        });
    }
    if (!record || typeof record !== "object") return null;
    const name = [record.name1 || record.fname, record.name2 || record.lname]
        .filter(Boolean)
        .join(" ")
        .trim();
    const personalEmail = record.privatemail
        && !["null", "0", "S"].includes(String(record.privatemail).trim().toUpperCase())
        ? cleanText(record.privatemail)
        : "";
    return {
        name,
        phone: cleanText(record.cellphone1 || record.cellphone2),
        email: personalEmail || cleanText(record.businessemail),
        address: [record.address1, record.address2].map(cleanText).filter(Boolean).join(", "),
        birth_date: record.dtob ? String(record.dtob).slice(0, 10) : "",
        identity_number: cleanText(record.personalidnumber),
        wilayah: {
            province: cleanText(record.province),
            city: cleanText(record.city),
            district: cleanText(record.district),
            village: cleanText(record.village),
        },
    };
};

const parseLovIdByNik = (payload) => {
    const fromXml = xmlItems(payload, "LovModelOf");
    if (fromXml?.length) return cleanText(fromXml[0].Key);
    const parsed = parseMaybeJson(payload);
    const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    return cleanText(list[0]?.Key ?? list[0]?.key);
};

// Melengkapi nama/telepon pemilik dari customertab1. Hasil pencarian
// nomor polisi kadang tidak membawa idcustomer, jadi NIK dipakai sebagai
// cadangan lewat LOV/nik, pola yang sama dengan wizard PKB.
const fetchSdmsOwner = async ({ idCustomer, nik }, signal, deadline) => {
    const remaining = () => Math.max(0, deadline - Date.now());
    let resolvedId = idCustomer;
    if (!resolvedId && nik) {
        if (remaining() <= 0) return null;
        const nikResponse = await axios.get("/api/docs-proxy/LOV/nik", {
            params: { nik },
            signal,
            timeout: remaining(),
        });
        resolvedId = parseLovIdByNik(nikResponse.data);
    }
    if (!resolvedId || remaining() <= 0) return null;
    const response = await axios.get("/api/docs-proxy/reception/customertab1", {
        params: { idCustomer: resolvedId },
        signal,
        timeout: remaining(),
    });
    return parseSdmsCustomerDetail(response.data);
};

const sdmsVehicleCandidate = (vehicle, owner, index) => {
    const contextParts = [];
    if (vehicle.year) contextParts.push(`tahun ${vehicle.year}`);
    if (vehicle.color) contextParts.push(vehicle.color);
    if (vehicle.lastKilometer !== "" && vehicle.lastKilometer !== null && vehicle.lastKilometer !== undefined) {
        contextParts.push(`KM terakhir di SDMS ${Number(vehicle.lastKilometer).toLocaleString("id-ID")}`);
    }
    return {
        key: `sdms-vehicle-${compactPlate(vehicle.plate)}-${index}`,
        source: "sdms",
        enriching: false,
        name: owner?.name || "",
        phone: owner?.phone || "",
        plate: vehicle.plate,
        // SDMS adalah sistem dealer Honda, jadi mereknya Honda;
        // tipe/modelnya dari respons kendaraan SDMS.
        brand: "Honda",
        model: vehicle.model,
        previous_odometer: vehicle.lastKilometer === "" || vehicle.lastKilometer == null
            ? ""
            : String(Math.round(Number(vehicle.lastKilometer))),
        context: contextParts.join(" · "),
        customer: owner ? { ...owner } : null,
        vehicle: {
            plate_number: vehicle.plate,
            brand: "Honda",
            model: vehicle.model,
            year: vehicle.year ? Number(vehicle.year) || null : null,
            color: vehicle.color,
            chassis_number: vehicle.chassisNumber,
            engine_number: vehicle.engineNumber,
            type_label: vehicle.typeLabel,
        },
    };
};

const sdmsCustomerCandidate = (customer, owner, index) => ({
    key: `sdms-customer-${customer.idCustomer}-${index}`,
    source: "sdms",
    enriching: false,
    name: owner?.name || customer.name,
    phone: owner?.phone || "",
    plate: "",
    brand: "Honda",
    model: "",
    previous_odometer: "",
    context: "Kendaraan belum diketahui dari pencarian nama, lengkapi di formulir",
    customer: owner ? { ...owner } : null,
    vehicle: null,
});

// --- Penanda perbedaan lokal vs SDMS ---------------------------------------
const sameCandidate = (a, b) => {
    const plateA = compactPlate(a.plate);
    const plateB = compactPlate(b.plate);
    if (plateA && plateB && plateA === plateB) return true;
    const phoneA = phoneDigits(a.phone);
    const phoneB = phoneDigits(b.phone);
    return Boolean(phoneA && phoneB && phoneA.length >= 9 && phoneA === phoneB);
};

const differingFields = (candidate, counterpart) => {
    const checks = [
        ["nama", cleanText(candidate.name).toLowerCase(), cleanText(counterpart.name).toLowerCase()],
        ["telepon", phoneDigits(candidate.phone), phoneDigits(counterpart.phone)],
        ["nomor polisi", compactPlate(candidate.plate), compactPlate(counterpart.plate)],
        ["model", cleanText(candidate.model).toLowerCase(), cleanText(counterpart.model).toLowerCase()],
    ];
    return checks.filter(([, a, b]) => a && b && a !== b).map(([label]) => label);
};

const withDifferences = (localResults, sdmsResults) => {
    const annotate = (candidate, others, otherLabel) => {
        const counterpart = others.find((other) => sameCandidate(candidate, other));
        if (!counterpart) return candidate;
        const fields = differingFields(candidate, counterpart);
        const active = counterpart.active_order_number && !candidate.active_order_number
            ? {
                active_order_id: counterpart.active_order_id,
                active_order_number: counterpart.active_order_number,
                active_order_status: counterpart.active_order_status,
            }
            : {};
        return fields.length || Object.keys(active).length
            ? { ...candidate, ...active, ...(fields.length ? { difference: { otherLabel, fields } } : {}) }
            : candidate;
    };
    return {
        local: localResults.map((item) => annotate(item, sdmsResults, "SDMS")),
        sdms: sdmsResults.map((item) => annotate(item, localResults, "data lokal")),
    };
};

const localSearchUrl = () => {
    try {
        if (typeof route !== "function") return null;
        const router = route();
        if (router?.has && !router.has(LOCAL_SEARCH_ROUTE)) return null;
        return route(LOCAL_SEARCH_ROUTE);
    } catch {
        return null;
    }
};

function CandidateCard({ candidate, onSelect, cardRef, onArrowKey, disabled = false }) {
    const isLocal = candidate.source === "local";
    const title = candidate.name || formatPlate(candidate.plate) || "Tanpa nama";
    const vehicleLine = [candidate.brand, candidate.model].filter(Boolean).join(" ");
    return (
        <li>
            <button
                type="button"
                ref={cardRef}
                disabled={disabled}
                aria-disabled={disabled}
                onClick={() => onSelect(candidate)}
                onKeyDown={onArrowKey}
                className={`block min-h-11 w-full rounded-lg border px-3.5 py-3 text-left shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${candidate.enriching
                    ? "cursor-wait border-slate-200 bg-slate-50 opacity-80 dark:border-slate-800 dark:bg-slate-800/60"
                    : disabled
                        ? "cursor-not-allowed border-warning-200 bg-warning-50 opacity-80 dark:border-warning-800 dark:bg-warning-950/30"
                        : "border-slate-200 bg-white hover:border-primary-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-500/50 dark:hover:bg-slate-800"}`}
            >
                <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</span>
                    <span
                        className={
                            isLocal
                                ? "inline-flex items-center rounded-md border border-success-200 bg-success-50 px-1.5 py-0.5 text-xs font-medium text-success-700 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-400"
                                : "inline-flex items-center rounded-md border border-primary-200 bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700 dark:border-primary-500/30 dark:bg-primary-500/10 dark:text-primary-300"
                        }
                    >
                        {isLocal ? "Data lokal" : "Dari SDMS"}
                    </span>
                    {candidate.plate && (
                        <span className="text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">
                            {formatPlate(candidate.plate)}
                        </span>
                    )}
                </span>
                <span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">
                    {[candidate.phone, vehicleLine].filter(Boolean).join(" · ") || "Detail belum lengkap, lengkapi di formulir"}
                </span>
                {candidate.enriching && (
                    <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <IconLoader2 size={14} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                        Memuat pemilik dari SDMS...
                    </span>
                )}
                {candidate.active_order_number && (
                    <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-warning-700 dark:text-warning-400">
                        <IconAlertTriangle size={14} className="mt-px shrink-0" aria-hidden="true" />
                        Motor sedang dikerjakan, order aktif {candidate.active_order_number}{" "}
                        ({candidate.active_order_status === "pending" ? "Menunggu" : candidate.active_order_status === "ready_to_pickup" ? "Siap Diambil" : "Dikerjakan"}), tidak bisa dipilih untuk order baru.
                    </span>
                )}
                {candidate.context && (
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{candidate.context}</span>
                )}
                {candidate.difference && (
                    <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-warning-700 dark:text-warning-400">
                        <IconAlertTriangle size={14} className="mt-px shrink-0" aria-hidden="true" />
                        Berbeda dengan {candidate.difference.otherLabel}: {candidate.difference.fields.join(", ")}.
                        Periksa mana yang benar sebelum memilih.
                    </span>
                )}
            </button>
        </li>
    );
}

export default function QuickIntakeSearch({ canSearchSdms = false, onSelect, compact = false, onOutcome, excludeOrderId = null }) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState({ local: [], sdms: [] });
    const [localSearching, setLocalSearching] = useState(false);
    const [sdmsSearching, setSdmsSearching] = useState(false);
    const searching = localSearching || sdmsSearching;
    const [searched, setSearched] = useState(false);
    const [open, setOpen] = useState(false);
    const [localError, setLocalError] = useState("");
    const [sdmsNote, setSdmsNote] = useState("");
    const inputRef = useRef(null);
    const cardRefs = useRef([]);
    const abortRef = useRef(null);
    const timerRef = useRef(null);
    const seqRef = useRef(0);
    // Cache hasil SDMS yang sudah diperkaya, hidup selama komponen
    // terpasang; hasil lokal tidak pernah masuk cache.
    const sdmsCacheRef = useRef(new Map());

    useEffect(() => () => {
        window.clearTimeout(timerRef.current);
        abortRef.current?.abort();
    }, []);

    const runSearch = async (rawQuery) => {
        const trimmed = rawQuery.trim();
        const seq = ++seqRef.current;
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        const { signal } = controller;
        const kind = classifyQuery(trimmed);
        const cacheKey = canSearchSdms ? sdmsCacheKey(kind, trimmed) : null;
        const cachedSdms = readSdmsCache(sdmsCacheRef.current, cacheKey);

        setLocalSearching(true);
        setSdmsSearching(canSearchSdms && kind !== "phone" && !cachedSdms);
        setSearched(false);
        setLocalError("");
        setSdmsNote(cachedSdms?.note || "");
        setOpen(true);
        // Hasil query sebelumnya tidak ditampilkan lagi; cache SDMS yang
        // masih segar langsung tampil sementara lokal diambil ulang.
        setResults({ local: [], sdms: cachedSdms ? cachedSdms.results : [] });

        const publishSdms = (sdmsResults) => {
            if (seq !== seqRef.current) return;
            setResults((prev) => withDifferences(prev.local, sdmsResults));
        };
        const publishEnriched = (index, candidate) => {
            if (seq !== seqRef.current) return;
            setResults((prev) => withDifferences(prev.local, mergeEnrichedCandidate(prev.sdms, index, candidate)));
        };

        const searchLocal = async () => {
            const url = localSearchUrl();
            if (!url) throw new Error("local-search-unavailable");
            const response = await axios.get(url, {
                params: { q: trimmed },
                signal,
                timeout: LOCAL_SEARCH_TIMEOUT_MS,
            });
            if (response.data?.success === false) throw new Error("local-search-failed");
            return extractLocalList(response.data)
                .slice(0, MAX_RESULTS_PER_SOURCE)
                .map(normalizeLocalCandidate);
        };

        const sdmsDeadline = Date.now() + SDMS_SEARCH_TIMEOUT_MS;
        const remainingSdms = () => Math.max(1, sdmsDeadline - Date.now());
        // Kandidat diterbitkan begitu respons pencarian pertama tiba,
        // lalu kartu yang sama diperkaya pemiliknya begitu lookup-nya
        // selesai. Selama diperkaya kartu belum bisa dipilih, supaya
        // formulir tidak terisi pemilik kosong dan data pelengkap SDMS
        // tidak hilang; kegagalan lookup tetap menyisakan kandidat.
        const enrichCandidates = async (items, buildCandidate, canEnrich, fetchOwner) => {
            publishSdms(items.map((item, index) => ({
                ...buildCandidate(item, null, index),
                enriching: canEnrich(item, index),
            })));
            return Promise.all(items.map(async (item, index) => {
                if (!canEnrich(item, index)) return buildCandidate(item, null, index);
                let owner = null;
                try {
                    owner = await fetchOwner(item);
                } catch {
                    owner = null;
                }
                const candidate = { ...buildCandidate(item, owner, index), enriching: false };
                publishEnriched(index, candidate);
                return candidate;
            }));
        };
        const searchSdms = async () => {
            if (kind === "phone") {
                return { results: [], note: "Pencarian SDMS untuk nomor telepon belum tersedia, hasil di atas hanya dari data lokal." };
            }
            if (kind === "plate") {
                const response = await axios.get("/api/docs-proxy/reception/vehicleidentification", {
                    params: {
                        page: 1,
                        size: MAX_RESULTS_PER_SOURCE,
                        filterData: JSON.stringify({
                            vehiclenumber: formatPlate(trimmed),
                            SearchType: "Old",
                            IdTypePkb: 1,
                        }),
                    },
                    signal,
                    timeout: remainingSdms(),
                });
                const vehicles = parseSdmsVehicles(response.data).slice(0, MAX_RESULTS_PER_SOURCE);
                return {
                    results: await enrichCandidates(
                        vehicles,
                        sdmsVehicleCandidate,
                        (vehicle, index) => index < MAX_OWNER_LOOKUPS && Boolean(vehicle.idCustomer || vehicle.nik),
                        (vehicle) => fetchSdmsOwner(vehicle, signal, sdmsDeadline),
                    ),
                    note: "",
                };
            }
            const response = await axios.get("/api/docs-proxy/LOV/customername", {
                params: { name: trimmed },
                signal,
                timeout: remainingSdms(),
            });
            const customers = parseSdmsCustomerNames(response.data).slice(0, MAX_RESULTS_PER_SOURCE);
            return {
                results: await enrichCandidates(
                    customers,
                    sdmsCustomerCandidate,
                    (customer, index) => index < MAX_OWNER_LOOKUPS,
                    (customer) => fetchSdmsOwner({ idCustomer: customer.idCustomer }, signal, sdmsDeadline),
                ),
                note: "",
            };
        };

        // Hasil lokal tampil begitu tiba, tidak menunggu SDMS yang lambat.
        const localPromise = searchLocal();
        localPromise.then((localResults) => {
            if (seq !== seqRef.current) return;
            setLocalSearching(false);
            setResults((prev) => withDifferences(localResults, prev.sdms));
            setSearched(true);
        }, (error) => {
            if (seq !== seqRef.current) return;
            setLocalSearching(false);
            if (!axios.isCancel(error)) {
                setLocalError("Pencarian data lokal belum bisa dipakai, lanjut isi manual di bawah.");
            }
        });

        const sdmsPromise = !canSearchSdms
            ? Promise.resolve({ results: [], note: "" })
            : cachedSdms
                ? Promise.resolve(cachedSdms)
                : searchSdms().then((outcome) => {
                    // Hanya hasil akhir yang sudah diperkaya yang di-cache;
                    // kegagalan SDMS tidak di-cache agar bisa dicoba lagi.
                    if (seq === seqRef.current && !signal.aborted) {
                        writeSdmsCache(sdmsCacheRef.current, cacheKey, outcome);
                    }
                    return outcome;
                });
        sdmsPromise.then(() => {
            if (seq === seqRef.current) setSdmsSearching(false);
        }, (error) => {
            if (seq !== seqRef.current) return;
            setSdmsSearching(false);
            if (!axios.isCancel(error)) {
                setSdmsNote("SDMS tidak terjangkau atau terlalu lambat, lanjut dengan data lokal atau isi manual.");
            }
        });

        const [localOutcome, sdmsOutcome] = await Promise.allSettled([localPromise, sdmsPromise]);
        if (seq !== seqRef.current) return;

        const localResults = localOutcome.status === "fulfilled" ? localOutcome.value : [];
        const sdmsResults = sdmsOutcome.status === "fulfilled" ? sdmsOutcome.value.results : [];

        if (localOutcome.status === "rejected" && !axios.isCancel(localOutcome.reason)) {
            setLocalError("Pencarian data lokal belum bisa dipakai, lanjut isi manual di bawah.");
        }
        if (sdmsOutcome.status === "rejected" && !axios.isCancel(sdmsOutcome.reason)) {
            setSdmsNote("SDMS tidak terjangkau atau terlalu lambat, lanjut dengan data lokal atau isi manual.");
        } else if (sdmsOutcome.status === "fulfilled" && sdmsOutcome.value.note) {
            setSdmsNote(sdmsOutcome.value.note);
        }

        setResults(withDifferences(localResults, sdmsResults));
        setLocalSearching(false);
        setSdmsSearching(false);
        setSearched(true);
        onOutcome?.({
            count: localResults.length + sdmsResults.length,
            sdmsUnreachable: sdmsOutcome.status === "rejected" && !axios.isCancel(sdmsOutcome.reason),
            localFailed: localOutcome.status === "rejected" && !axios.isCancel(localOutcome.reason),
        });
    };

    const handleChange = (value) => {
        // Ketikan yang berpola nomor polisi langsung huruf besar;
        // pencarian nama/telepon tidak diubah.
        const displayValue = /^[A-Za-z]{1,2}\d/.test(value.trim())
            ? value.toUpperCase()
            : value;
        setQuery(displayValue);
        value = displayValue;
        window.clearTimeout(timerRef.current);
        if (value.trim().length < 3) {
            seqRef.current += 1;
            abortRef.current?.abort();
            setLocalSearching(false);
            setSdmsSearching(false);
            setSearched(false);
            setOpen(false);
            setResults({ local: [], sdms: [] });
            setLocalError("");
            setSdmsNote("");
            return;
        }
        // Hasil query lama dibersihkan begitu ketikan berubah, bukan
        // sesudah debounce: kasir tidak memilih kandidat basi.
        seqRef.current += 1;
        abortRef.current?.abort();
        setResults({ local: [], sdms: [] });
        setSearched(false);
        setLocalError("");
        setSdmsNote("");
        setLocalSearching(true);
        setOpen(true);
        timerRef.current = window.setTimeout(() => runSearch(value), DEBOUNCE_MS);
    };

    const clearSearch = () => {
        handleChange("");
        inputRef.current?.focus();
    };

    const handleSelect = (candidate) => {
        setOpen(false);
        onSelect(candidate);
    };

    const allCandidates = [...results.local, ...results.sdms];
    const showResults = open && (searching || searched);
    const statusText = intakeStatusText({
        localSearching,
        sdmsSearching,
        searched,
        totalCount: allCandidates.length,
        localCount: results.local.length,
        localFailed: Boolean(localError),
        hasError: Boolean(localError || sdmsNote),
    });

    const isBlocked = (candidate) => Boolean(
        candidate.active_order_number && Number(candidate.active_order_id) !== Number(excludeOrderId),
    );
    // Kartu yang pemiliknya masih dimuat belum bisa dipilih dan dilewati
    // navigasi panah, sama seperti kartu order aktif.
    const isUnavailable = (candidate) => isBlocked(candidate) || Boolean(candidate.enriching);
    const focusCard = (index, direction = 1) => {
        let next = index;
        while (next >= 0 && next < allCandidates.length && isUnavailable(allCandidates[next])) {
            next += direction;
        }
        if (next < 0) inputRef.current?.focus();
        else cardRefs.current[next]?.focus();
    };

    const handleCardArrow = (index) => (event) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            focusCard(index + 1, 1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (index === 0) inputRef.current?.focus();
            else focusCard(index - 1, -1);
        } else if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            inputRef.current?.focus();
        }
    };

    return (
        <section
            aria-label="Cari pelanggan atau kendaraan"
            className={compact ? "" : "rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"}
        >
            <label htmlFor="quick-intake-search" className="block text-sm font-semibold text-slate-900 dark:text-slate-50">
                {compact ? "Cari pelanggan atau kendaraan" : "Cari dulu sebelum isi manual"}
            </label>
            <p id="quick-intake-search-hint" className={`mt-0.5 text-slate-500 dark:text-slate-400 ${compact ? "text-xs" : "text-sm"}`}>
                {compact
                    ? "Plat, telepon, atau nama. Lokal dan SDMS dicari sekaligus; SDMS bermasalah tidak menghalangi."
                    : "Ketik nomor polisi, nomor telepon, atau nama pelanggan. Data lokal dan SDMS dicari sekaligus, hasil pilihan tetap bisa dikoreksi sebelum disimpan."}
            </p>
            <div className={`relative ${compact ? "mt-2" : "mt-3"}`}>
                <IconSearch
                    size={18}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                    ref={inputRef}
                    type="search"
                    id="quick-intake-search"
                    value={query}
                    autoComplete="off"
                    aria-describedby="quick-intake-search-hint quick-intake-search-status"
                    onChange={(event) => handleChange(event.target.value)}
                    onFocus={() => {
                        if (searched || searching) setOpen(true);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            window.clearTimeout(timerRef.current);
                            if (query.trim().length >= 3) runSearch(query);
                        } else if (event.key === "ArrowDown" && allCandidates.length) {
                            event.preventDefault();
                            setOpen(true);
                            focusCard(0);
                        } else if (event.key === "Escape") {
                            event.preventDefault();
                            if (open) setOpen(false);
                            else clearSearch();
                        }
                    }}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-11 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                    placeholder={compact ? "Plat, telepon, atau nama" : "Contoh: AG 1234 XY, 081234567890, atau nama pelanggan"}
                />
                {searching ? (
                    <IconLoader2
                        size={18}
                        aria-hidden="true"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 motion-safe:animate-spin"
                    />
                ) : query ? (
                    <button
                        type="button"
                        onClick={clearSearch}
                        aria-label="Bersihkan pencarian"
                        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                        <IconX size={18} aria-hidden="true" />
                    </button>
                ) : null}
            </div>

            {!canSearchSdms && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Pencarian SDMS tidak tersedia untuk akun ini. Data lokal dan isi manual tetap bisa dipakai.
                </p>
            )}

            <p id="quick-intake-search-status" aria-live="polite" className={`text-sm text-slate-600 dark:text-slate-300 ${compact ? (showResults ? "mt-2" : "sr-only") : "mt-2 min-h-5"}`}>
                {showResults ? statusText : ""}
            </p>

            {showResults && (localError || sdmsNote) && (
                <div className="space-y-1">
                    {localError && <p className="text-sm text-warning-700 dark:text-warning-400">{localError}</p>}
                    {sdmsNote && <p className="text-sm text-warning-700 dark:text-warning-400">{sdmsNote}</p>}
                </div>
            )}

            {showResults && searching && allCandidates.length === 0 && (
                <div aria-hidden="true" className="mt-2 space-y-2">
                    {[0, 1].map((item) => (
                        <div
                            key={item}
                            className="h-[76px] rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60 motion-safe:animate-pulse"
                        />
                    ))}
                </div>
            )}

            {showResults && allCandidates.length > 0 && (
                <ul aria-label="Hasil pencarian" className="mt-2 space-y-2">
                    {allCandidates.map((candidate, index) => (
                        <CandidateCard
                            key={candidate.key}
                            candidate={candidate}
                            disabled={isUnavailable(candidate)}
                            onSelect={handleSelect}
                            cardRef={(element) => {
                                cardRefs.current[index] = element;
                            }}
                            onArrowKey={handleCardArrow(index)}
                        />
                    ))}
                </ul>
            )}
        </section>
    );
}
