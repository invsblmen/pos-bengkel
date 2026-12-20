import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconArrowLeft, IconArrowRight, IconCalendarEvent, IconCheck, IconChevronRight, IconDeviceFloppy, IconPlus, IconPrinter, IconTrash } from '@tabler/icons-react';
import { formatRupiah } from '@/Utils/format';


const requiredFields = {
    0: [
        ['vehicle.plateNumber', 'Nomor Polisi'],
        ['vehicle.engineNumber', 'Nomor Mesin'],
        ['vehicle.chassisNumber', 'Nomor Rangka'],
        ['vehicle.vehicleType', 'Tipe Kendaraan'],
        ['vehicle.assemblyYear', 'Tahun Rakit'],
        ['vehicle.color', 'Warna'],
        ['vehicle.purchaseDealer', 'Dealer Pembelian'],
        ['vehicle.purchaseDate', 'Tanggal Pembelian'],
        ['vehicle.odometer', 'Kilometer'],
    ],
    1: [
        ['owner.name', 'Nama STNK'],
        ['owner.address', 'Alamat Pemilik'],
        ['owner.nik', 'NIK'],
        ['owner.province', 'Provinsi'],
        ['owner.birthDate', 'Tanggal Lahir'],
        ['owner.city', 'Kota/Kabupaten'],
        ['owner.consumerCategory', 'Kategori Konsumen'],
        ['owner.district', 'Kecamatan'],
        ['owner.phone1', 'No Handphone 1'],
        ['owner.village', 'Kelurahan/Desa'],
        ['owner.email', 'Email'],
        ['carrier.name', 'Nama Pembawa'],
        ['carrier.address', 'Alamat Pembawa'],
        ['carrier.phone1', 'No Handphone Pembawa'],
        ['carrier.province', 'Provinsi Pembawa'],
        ['carrier.city', 'Kota/Kabupaten Pembawa'],
        ['carrier.relationship', 'Hubungan Pembawa & Pemilik'],
        ['carrier.district', 'Kecamatan Pembawa'],
        ['carrier.visitReason', 'Alasan ke AHASS'],
        ['carrier.village', 'Kelurahan/Desa Pembawa'],
    ],
};

const getPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);

const initialData = (initialValue = {}) => ({
    vehicle: {
        plateNumber: '', engineNumber: '', chassisNumber: '', vehicleType: '', vehicleTypeId: '', assemblyYear: '',
        color: '', colorId: '', purchaseDealer: '', purchaseDate: '', odometer: '', qrCode: '', serviceBookNumber: '',
        previousOdometer: 0, fuelIndicator: '1/2', idVehicle: '', idCustomer: '', customerNik: '',
        twoDigitMotor: '', typeDescription: '', typeMarketName: '', idVehide: '', customerType: '', ...initialValue.vehicle,
    },
    owner: {
        idCustomer: '', name: '', address: '', nik: '', province: '', birthDate: '', city: '', consumerCategory: '',
        district: '', phone1: '', phone2: '', village: '', npwp: '', socialMedia: 'Instagram',
        socialMediaInput: '', top: '', email: '', ...initialValue.owner,
    },
    carrier: {
        sameAsOwner: false, idParty: '', name: '', address: '', phone1: '', phone2: '', province: '', city: '',
        relationship: '', district: '', visitReason: '', village: '', ...initialValue.carrier,
    },
    lcr: {
        customerAvailability: '', rejectionReason: '', inspectionResult: '', bookingDate: '', ...initialValue.lcr,
    },
    serviceHistory: initialValue.serviceHistory || [],
    suggestions: initialValue.suggestions || [],
    cad: initialValue.cad || [
        'OLI MESIN', 'KABEL KOPLING DAN GAS', 'BUSI', 'KAMPAS REM DEPAN', 'KAMPAS REM BELAKANG',
        'BAN', 'SEAL FORK DEPAN', 'KELISTRIKAN DAN LAMPU', 'AKI DAN BATERAI', 'MINYAK DAN SISTEM REM',
    ].map((part) => ({ part, condition: 'Warning', partCode: '' })),
    jobs: initialValue.jobs || [],
    estimate: {
        queueType: '', queueTypeId: '', promotion: 'Non Promotion', actProCode: '', actProDesc: '', serviceDiscount: 0, serviceDiscountPercent: 0,
        partDiscount: 0, partDiscountPercent: 0, depositBalance: 0, totalDownPayment: 0,
        waitingMode: 'ditunggu', estimatedMinutes: 30, registrationTime: '', startTime: '',
        ...initialValue.estimate,
    },
    booking: {
        found: false, bookingNumber: '', customerName: '', phone: '', date: '', notes: '',
        ...initialValue.booking,
    },
    jobSuggest: initialValue.jobSuggest || '',
    saRecommendation: initialValue.saRecommendation || '',
    aiRecommendation: initialValue.aiRecommendation || '',
    complaint: initialValue.complaint || '',
    promoInfo: initialValue.promoInfo || '',
});

// Kode dealer SDMS (PELITA MOTOR) + titik lokasi bengkel. Payload
// reception/pkb/create menolak dengan HTTP 400 bila objek qrCode tidak
// dikirim; SPA SDMS selalu mengirimnya berisi kode dealer sesi dan
// geolokasi browser, jadi geolokasi dicoba dulu dan titik bengkel
// menjadi cadangan.
const SDMS_DEALER_CODE = 'C1002';
const SDMS_DEALER_GEO = { lat: -7.818133125, lng: 111.9868225 };
const resolveSdmsGeo = () => new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(SDMS_DEALER_GEO); return; }
    const timer = setTimeout(() => resolve(SDMS_DEALER_GEO), 1500);
    navigator.geolocation.getCurrentPosition(
        (position) => { clearTimeout(timer); resolve({ lat: position.coords.latitude, lng: position.coords.longitude }); },
        () => { clearTimeout(timer); resolve(SDMS_DEALER_GEO); },
        { timeout: 1500 }
    );
});
// Cadangan pemetaan promo -> kode bila daftar promo SDMS gagal dimuat.
const PROMO_CODE_FALLBACK = { 'Non Promotion': 'NP', 'AHASS Event yang di Develop oleh MD': 'AE02' };

export function Field({ label, required, error, className = '', children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {label} {required && <b className="text-danger-600 dark:text-danger-400">*</b>}
            </span>
            {children}
            {error && <span className="mt-1 block text-xs text-danger-600 dark:text-danger-400">{error}</span>}
        </label>
    );
}

const inputClass = 'mt-0 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-success-400 focus:ring-2 focus:ring-success-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

const Input = ({ className = '', ...props }) => <input className={`${inputClass} ${className}`} {...props} />;
const Select = ({ className = '', children, ...props }) => <select className={`${inputClass} ${className}`} {...props}>{children}</select>;

export function StepNavigation({ step, total, onBack, onNext }) {
    return (
        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button type="button" onClick={onBack} disabled={step === 0}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200">
                <IconArrowLeft size={17} /> Kembali
            </button>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{step + 1} / {total}</span>
            <button type="button" onClick={onNext}
                className="inline-flex items-center gap-2 rounded-xl bg-success-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-success-700">
                {step === total - 1 ? 'Selesai' : 'Lanjut'} <IconArrowRight size={17} />
            </button>
        </div>
    );
}

// Respons vehicleidentification SDMS bisa datang sebagai JSON
// (PagingResult: { Result: [...], Total, ... }) atau sebagai XML
// (PagingResultOfVehicleFiterVM) tergantung header Accept. Keduanya
// dinormalkan ke daftar item dengan nama field SDMS apa adanya.
// Nama field SDMS bisa datang camelCase (noPolice) atau PascalCase
// (NoPolice) tergantung serializer endpoint-nya; keduanya diterima.
const pickField = (item, ...names) => {
    for (const name of names) {
        if (item?.[name] !== undefined && item?.[name] !== null) return item[name];
    }
    return '';
};

const normalizeVehicleItem = (item) => ({
    noPolice: pickField(item, 'noPolice', 'NoPolice'),
    noMachine: pickField(item, 'noMachine', 'NoMachine'),
    noChasis: pickField(item, 'noChasis', 'NoChasis'),
    nameVehicleType: pickField(item, 'nameVehicleType', 'NameVehicleType'),
    idVehicleType: pickField(item, 'idVehicleType', 'IdVehicleType'),
    description: pickField(item, 'description', 'Description'),
    marketName: pickField(item, 'marketName', 'MarketName'),
    yearManufactured: pickField(item, 'yearManufactured', 'YearManufactured'),
    nameColor: pickField(item, 'nameColor', 'NameColor'),
    idColor: pickField(item, 'idColor', 'IdColor'),
    dealer: pickField(item, 'dealer', 'Dealer'),
    dateBuy: pickField(item, 'dateBuy', 'DateBuy'),
    lastKilometer: pickField(item, 'lastKilometer', 'LastKilometer') || null,
    noServiceBook: pickField(item, 'noServiceBook', 'NoServiceBook'),
    QRCode: pickField(item, 'QRCode', 'QrCode', 'qrCode'),
    idcustomer: pickField(item, 'idcustomer', 'IdCustomer'),
    idVehicle: pickField(item, 'idVehicle', 'IdVehicle'),
    IdTwoDigitMotor: pickField(item, 'IdTwoDigitMotor'),
    idVehide: pickField(item, 'idVehide', 'IdVehide'),
    customerType: pickField(item, 'customerType', 'CustomerType'),
    personalidnumber: pickField(item, 'personalidnumber', 'PersonalIdNumber'),
});

const vehicleTypeLabel = (item) => item.nameVehicleType
    || [item.idVehicleType, item.description, item.marketName].filter(Boolean).join(' - ');

const parseVehicleFilterResults = (payload) => {
    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text.startsWith('{') || text.startsWith('[')) {
            try {
                return parseVehicleFilterResults(JSON.parse(text));
            } catch {
                return [];
            }
        }
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            return [...doc.getElementsByTagName('*')]
                .filter((el) => el.localName === 'VehicleFiterVM')
                .map((el) => {
                    const item = {};
                    [...el.children].forEach((child) => {
                        item[child.localName] = child.textContent;
                    });
                    return normalizeVehicleItem(item);
                })
                .filter((item) => item.noPolice || item.noMachine || item.noChasis || item.idVehicleType);
        }
        return [];
    }

    const result = payload?.Result ?? payload?.result ?? payload?.data ?? payload;
    const list = Array.isArray(result) ? result : (result ? [result] : []);
    return list.map(normalizeVehicleItem)
        .filter((item) => item.noPolice || item.noMachine || item.noChasis || item.idVehicleType);
};

// Respons checkQrCode yang sebenarnya (terbaca lewat SDMS Proxy Lab,
// Des 2026): BUKAN data kendaraan lengkap, melainkan identitas kendaraan
// hasil resolve QR - status + num_engine/num_frame + info tipe dasar.
// Data lengkapnya (nopol, dealer, tanggal beli, km terakhir) diambil
// SDMS dari vehicleidentification memakai nomor mesin/rangka itu.
const parseQrResponse = (payload) => {
    let obj = payload;
    if (typeof obj === 'string') {
        try {
            obj = JSON.parse(obj);
        } catch {
            return null;
        }
    }
    if (!obj || typeof obj !== 'object') return null;
    const root = obj.Data ?? obj.data ?? obj;
    const engine = root.num_engine ?? '';
    const frame = root.num_frame ?? '';
    const typeLabel = [root.vehicle_type_code, root.vehicle_type_name, root.vehicle_type_commercial_name]
        .filter(Boolean)
        .join(' - ');
    return {
        status: root.responsestatus ?? '',
        message: root.responsemessage ?? '',
        engine,
        frame,
        fallbackItem: normalizeVehicleItem({
            noMachine: engine,
            noChasis: frame,
            idVehicleType: root.vehicle_type_code ?? '',
            nameVehicleType: typeLabel,
            yearManufactured: root.vehicle_type_manufacture_year ?? '',
            nameColor: root.vehicle_color_name ?? '',
            QRCode: root.qrcode ?? root.code ?? '',
        }),
    };
};

// Respons lov/color: daftar { Key: idColor, Value: nama warna },
// sebagai JSON atau XML ArrayOfLovModelOfintstring.
const parseLovColors = (payload) => {
    const normalize = (item) => ({
        id: item?.Key ?? item?.key ?? '',
        name: item?.Value ?? item?.value ?? '',
    });

    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text.startsWith('{') || text.startsWith('[')) {
            try {
                return parseLovColors(JSON.parse(text));
            } catch {
                return [];
            }
        }
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            return [...doc.getElementsByTagName('*')]
                .filter((el) => el.localName.startsWith('LovModelOf'))
                .map((el) => {
                    const item = {};
                    [...el.children].forEach((child) => {
                        item[child.localName] = child.textContent;
                    });
                    return normalize(item);
                })
                .filter((item) => item.name);
        }
        return [];
    }

    const list = Array.isArray(payload) ? payload : (payload ? [payload] : []);
    return list.map(normalize).filter((item) => item.name);
};


// LOV wilayah / tipe konsumen / relasi / alasan memakai format yang sama
// dengan lov/color ({ Key, Value } sebagai JSON atau XML), jadi parser-nya
// bisa memakai ulang parseLovColors.
const parseLovList = parseLovColors;

// GET JSON lewat useHttp untuk baca identitas (LOV wilayah/tipe,
// pencarian konsumen/kendaraan, warna, karyawan, NIK auto-load) dan
// langkah riwayat/saran/pekerjaan serta muat ulang kelompok jasa.
// useHttp dan axios sama-sama meminta JSON lebih dulu lewat header
// Accept (diteruskan proxy ke SDMS), jadi negosiasi JSON-nya sama dan
// cabang JSON parser di atas yang dipakai. Respons 422 useHttp
// resolve undefined (lewat onError), jadi diubah kembali menjadi
// penolakan agar catch lama tetap menjalankan fallback-nya, sama
// seperti axios yang menolak pada non-2xx. Panggilan yang hasilnya
// string/XML mentah atau toast errornya memakai message server dari
// body error tetap axios; pengecualiannya tertulis di tempatnya.
const getJson = async (http, url) => {
    const data = await http.get(url);
    if (data === undefined) throw new Error('Gagal memuat data SDMS.');
    return data;
};

// Cache respons LOV per sesi halaman: daftar wilayah/tipe bersifat
// statis dan sering diminta berulang (pemilik + pembawa, masuk ulang
// langkah, rantai yang sama), tanpa cache tiap permintaan adalah
// perjalanan baru browser -> proxy -> SDMS yang terasa sebagai delay.
const lovCache = new Map();
const fetchLov = (level, idparent = '', http) => {
    const cacheKey = `${level}|${idparent}`;
    if (lovCache.has(cacheKey)) return lovCache.get(cacheKey);
    const query = idparent ? `?${new URLSearchParams({ idparent })}` : '';
    const promise = getJson(http, `/api/docs-proxy/LOV/${level}${query}`)
        .then((payload) => parseLovList(payload))
        .catch((error) => {
            lovCache.delete(cacheKey);
            throw error;
        });
    lovCache.set(cacheKey, promise);
    return promise;
};

// Respons LOV/customername: daftar { Key: idCustomer, Value: pasangan
// name1/name2/fullname }, Value-nya objek bersarang, bukan string polos.
// Bentuknya terverifikasi dari SDMS pada Des 2026.
const parseCustomerNameResults = (payload) => {
    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text.startsWith('{') || text.startsWith('[')) {
            try {
                return parseCustomerNameResults(JSON.parse(text));
            } catch {
                return [];
            }
        }
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            return [...doc.getElementsByTagName('*')]
                .filter((el) => el.localName.startsWith('LovModelOf'))
                .map((el) => {
                    const item = { idCustomer: '', fullname: '' };
                    [...el.children].forEach((child) => {
                        if (child.localName === 'Key') item.idCustomer = child.textContent;
                        if (child.localName === 'Value') {
                            const pairs = {};
                            [...child.getElementsByTagName('*')]
                                .filter((pair) => pair.localName.startsWith('KeyValueOf'))
                                .forEach((pair) => {
                                    const k = [...pair.children].find((c) => c.localName === 'Key')?.textContent;
                                    const v = [...pair.children].find((c) => c.localName === 'Value')?.textContent;
                                    if (k) pairs[k] = v || '';
                                });
                            item.fullname = pairs.fullname || [pairs.name1, pairs.name2].filter(Boolean).join(' ');
                        }
                    });
                    return item;
                })
                .filter((item) => item.idCustomer && item.fullname);
        }
        return [];
    }

    const list = Array.isArray(payload) ? payload : (payload ? [payload] : []);
    return list.map((entry) => {
        const value = entry?.Value ?? entry?.value ?? {};
        const pairs = {};
        if (Array.isArray(value)) {
            value.forEach((pair) => { if (pair?.Key) pairs[pair.Key] = pair.Value || ''; });
        } else if (value && typeof value === 'object') {
            Object.assign(pairs, value);
        }
        return {
            idCustomer: entry?.Key ?? entry?.key ?? '',
            fullname: pairs.fullname || [pairs.name1, pairs.name2].filter(Boolean).join(' '),
        };
    }).filter((item) => item.idCustomer && item.fullname);
};

// Respons customertab1 (CustomerTab1VM): satu record konsumen lengkap,
// nama, alamat, NIK, tanggal lahir, HP, email, CustType, GUID
// province/city/district/village, plus record pembawa di dalamnya.
// Email placeholder SDMS ("null"/"0"/"S") dianggap kosong.
const parseCustomerTab1 = (payload) => {
    const normalize = (raw) => {
        if (!raw || typeof raw !== 'object') return null;
        const record = { ...raw };
        record.name1 = record.name1 || record.fname || '';
        record.name2 = record.name2 || record.lname || '';
        const personal = record.privatemail && !['null', '0', 'S'].includes(String(record.privatemail).trim().toUpperCase())
            ? record.privatemail
            : '';
        record.email = personal || record.businessemail || '';
        return record;
    };

    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text.startsWith('{')) {
            try {
                return normalize(JSON.parse(text));
            } catch {
                return null;
            }
        }
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            const readElement = (el) => {
                const obj = {};
                [...el.children].forEach((child) => {
                    obj[child.localName] = child.localName === 'pembawa' ? readElement(child) : child.textContent;
                });
                return obj;
            };
            return normalize(readElement(doc.documentElement));
        }
        return null;
    }

    return normalize(payload);
};

// Respons validateNik: daftar KeyValue dengan Key "status" boolean.
// Cek NIK pemilik terhadap idCustomer-nya sendiri membalas false, jadi
// true ditafsirkan sebagai "NIK terdaftar untuk konsumen lain".
const parseValidateNikStatus = (payload) => {
    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            const entries = [...doc.getElementsByTagName('*')].filter((el) => el.localName.startsWith('KeyValueOf'));
            for (const entry of entries) {
                const k = [...entry.children].find((c) => c.localName === 'Key')?.textContent;
                const v = [...entry.children].find((c) => c.localName === 'Value')?.textContent;
                if (k === 'status') return v === 'true';
            }
            return null;
        }
        try {
            return parseValidateNikStatus(JSON.parse(text));
        } catch {
            return null;
        }
    }
    const list = Array.isArray(payload) ? payload : [];
    const entry = list.find((item) => (item?.Key ?? item?.key) === 'status');
    if (!entry) return null;
    const value = entry.Value ?? entry.value;
    return value === true || value === 'true';
};

// Respons check-is-employee: boolean polos (XML <boolean> atau JSON).
const parseBooleanResponse = (payload) => {
    if (typeof payload === 'boolean') return payload;
    if (typeof payload === 'string') {
        const text = payload.trim();
        if (text === 'true' || text === 'false') return text === 'true';
        if (text.startsWith('<')) {
            const doc = new DOMParser().parseFromString(text, 'text/xml');
            return doc.documentElement.textContent.trim() === 'true';
        }
    }
    return null;
};

// Respons loyalty/check-tier (JSON): { status, message, data: [...] }.
// Untuk nomor yang belum terdaftar Brompit, mobile_phone kosong dan
// customer_name berisi pesan belum terdaftar; poin dan tier tetap ada.
const parseLoyaltyResponse = (payload) => {
    let obj = payload;
    if (typeof obj === 'string') {
        try {
            obj = JSON.parse(obj);
        } catch {
            return null;
        }
    }
    const item = Array.isArray(obj?.data) ? obj.data[0] : null;
    if (!item) return null;
    return {
        name: item.customer_name || '',
        registered: Boolean(item.mobile_phone),
        points: item.loyalty_point_balance ?? 0,
        tier: item.tier_name || '',
        nextTier: item.tier_progression?.next_tier || '',
        isMaxTier: item.tier_progression?.is_max_tier === 1,
    };
};

// Pencarian nama konsumen ke LOV/customername SDMS (typeahead Data
// Pemilik), pola yang sama dengan useVehicleSearch.
function useCustomerSearch() {
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [open, setOpen] = useState(false);
    const timer = useRef(null);
    const seq = useRef(0);
    const customerHttp = useHttp({});

    const search = (value) => {
        const query = (value || '').trim();
        window.clearTimeout(timer.current);
        if (query.length < 3) {
            setResults([]);
            setOpen(false);
            setSearching(false);
            return;
        }
        setSearching(true);
        timer.current = window.setTimeout(async () => {
            const currentSeq = ++seq.current;
            try {
                const payload = await getJson(customerHttp, `/api/docs-proxy/LOV/customername?${new URLSearchParams({ name: query })}`);
                if (currentSeq !== seq.current) return;
                setResults(parseCustomerNameResults(payload));
                setOpen(true);
            } catch {
                if (currentSeq !== seq.current) return;
                setResults([]);
                setOpen(false);
            } finally {
                if (currentSeq === seq.current) setSearching(false);
            }
        }, 600);
    };

    const close = () => {
        setOpen(false);
        setResults([]);
    };

    return { results, searching, open, setOpen, search, close };
}

// Rantai wilayah SDMS: province -> city -> district -> village; tiap level
// diambil dari LOV dengan idparent = Key level di atasnya. Nilai yang
// disimpan di form adalah Key (GUID), sama seperti payload Create PKB SDMS.
function useRegionChain() {
    const [lists, setLists] = useState({ province: [], city: [], district: [], village: [] });
    const regionHttp = useHttp({});

    const load = async (level, idparent = '') => {
        try {
            const items = await fetchLov(level, idparent, regionHttp);
            setLists((current) => ({ ...current, [level]: items }));
            return items;
        } catch {
            setLists((current) => ({ ...current, [level]: [] }));
            return [];
        }
    };

    const clearFrom = (level) => {
        const order = ['province', 'city', 'district', 'village'];
        setLists((current) => {
            const next = { ...current };
            order.slice(order.indexOf(level)).forEach((key) => { next[key] = []; });
            return next;
        });
    };

    return { lists, load, clearFrom };
}

// Pencarian typeahead ke vehicleidentification SDMS, sama seperti perilaku
// SDMS: mengetik di field memicu pencarian, memilih hasil mengisi data.
// buildFilter menerima teks ketikan dan mengembalikan objek filterData.
function useVehicleSearch(buildFilter) {
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [open, setOpen] = useState(false);
    const timer = useRef(null);
    const seq = useRef(0);
    const vehicleHttp = useHttp({});

    const search = (value) => {
        const query = (value || '').trim();
        window.clearTimeout(timer.current);
        if (query.length < 3) {
            setResults([]);
            setOpen(false);
            setSearching(false);
            return;
        }
        setSearching(true);
        timer.current = window.setTimeout(async () => {
            const currentSeq = ++seq.current;
            try {
                const payload = await getJson(vehicleHttp, `/api/docs-proxy/reception/vehicleidentification?${new URLSearchParams({
                    page: 1,
                    size: 10,
                    filterData: JSON.stringify(buildFilter(query)),
                })}`);
                if (currentSeq !== seq.current) return;
                setResults(parseVehicleFilterResults(payload));
                setOpen(true);
            } catch {
                if (currentSeq !== seq.current) return;
                setResults([]);
                setOpen(false);
            } finally {
                if (currentSeq === seq.current) setSearching(false);
            }
        }, 600);
    };

    const close = () => {
        setOpen(false);
        setResults([]);
    };

    return { results, searching, open, setOpen, search, close };
}

function SuggestionList({ search, onSelect, renderLabel }) {
    if (!search.open || search.results.length === 0) return null;
    return (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {search.results.map((item, index) => {
                const label = renderLabel(item);
                return (
                    <li key={`${label.title}-${item.noMachine}-${index}`}>
                        <button
                            type="button"
                            className="block w-full px-3 py-2 text-left hover:bg-success-50 dark:hover:bg-slate-800"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onSelect(item)}
                        >
                            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{label.title}</span>
                            {label.subtitle && <span className="block truncate text-xs text-slate-500">{label.subtitle}</span>}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

export function VehicleStep({ data, setData, errors, qrAgent = {} }) {
    const [lookupLoading, setLookupLoading] = useState(false);
    const [qrLoading, setQrLoading] = useState(false);
    const [fakturLoading, setFakturLoading] = useState(false);
    const [vehicleLocked, setVehicleLocked] = useState(false);
    const [colorOptions, setColorOptions] = useState([]);
    const vehicleHttp = useHttp({});
    const setVehicle = (key, value) => setData((current) => ({ ...current, vehicle: { ...current.vehicle, [key]: value } }));

    const plateSearch = useVehicleSearch((q) => ({ vehiclenumber: q, SearchType: 'Old', IdTypePkb: 1 }));
    const engineSearch = useVehicleSearch((q) => ({ 'vehicle.idmachine': q, SearchType: 'SSU', IdTypePkb: 1 }));
    const chassisSearch = useVehicleSearch((q) => ({ 'vehicle.idframe': q, SearchType: 'SSU', IdTypePkb: 1 }));
    const typeSearch = useVehicleSearch((q) => ({ 'vehicle.good.product.name': q, SearchType: 'New', IdTypePkb: 1 }));

    // Warna di SDMS adalah dropdown yang isinya tergantung tipe kendaraan:
    // daftarnya diambil dari lov/color begitu id tipe kendaraan diketahui.
    useEffect(() => {
        const idVehicleType = data.vehicle.vehicleTypeId;
        if (!idVehicleType) {
            setColorOptions([]);
            return;
        }
        let cancelled = false;
        getJson(vehicleHttp, `/api/docs-proxy/lov/color?${new URLSearchParams({ idVehicleType })}`)
            .then((payload) => {
                if (!cancelled) setColorOptions(parseLovColors(payload));
            })
            .catch(() => {
                if (!cancelled) setColorOptions([]);
            });
        return () => { cancelled = true; };
    }, [data.vehicle.vehicleTypeId]);

    // Sama seperti SDMS: setelah kendaraan dipilih, tanggal faktur dicek
    // ke main dealer (GetDateBuy) dan Tanggal Pembelian disamakan.
    // Tetap axios (pengecualian tertulis): hasilnya dipakai sebagai
    // string tanggal mentah dan toast error menampilkan message server
    // dari body error; useHttp selalu JSON.parse body respons sehingga
    // string tanggal gagal parse dan message pada 422 hilang.
    const checkFakturDate = async (engineNumber, chassisNumber, { silent = false, knownPurchaseDate = null } = {}) => {
        if (!engineNumber || !chassisNumber) {
            if (!silent) toast.error('Nomor Mesin dan Nomor Rangka harus terisi dulu untuk mengambil Tanggal Faktur');
            return;
        }
        setFakturLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/reception/vehicleidentification/GetDateBuy', {
                params: { idmachine: engineNumber, idframe: chassisNumber },
            });
            const raw = typeof response.data === 'string' ? response.data : (response.data?.TGLCETAKFAK ?? '');
            const fakturDate = String(raw).trim().slice(0, 10);
            if (!fakturDate) {
                if (!silent) toast.error('Tanggal Faktur tidak ditemukan di main dealer');
                return;
            }
            if (fakturDate === (knownPurchaseDate ?? data.vehicle.purchaseDate)) {
                toast.success('Tanggal Pembelian Sudah sama Seperti Tanggal Faktur');
            } else {
                setVehicle('purchaseDate', fakturDate);
                toast.success(`Tanggal Pembelian disamakan dengan Tanggal Faktur (${fakturDate})`);
            }
        } catch (error) {
            if (!silent) toast.error(error.response?.data?.message || 'Gagal mengambil Tanggal Faktur dari main dealer');
        } finally {
            setFakturLoading(false);
        }
    };

    // Mengisi seluruh data kendaraan dari satu item SDMS (dipakai pilihan
    // nopol/mesin/rangka dan hasil QR Code), lalu mengunci field isian
    // seperti di SDMS sampai "Edit Informasi" ditekan.
    const fillVehicle = (item, { checkFaktur = true } = {}) => {
        setData((current) => {
            // Kendaraan yang dipilih membawa identitas pemiliknya
            // (idcustomer / NIK dari vehicleidentification). Bila Data
            // Konsumen yang sedang tampil berasal dari kendaraan
            // sebelumnya dan kendaraan baru ini pemiliknya berbeda,
            // kosongkan agar Step 2 memuat pemilik kendaraan baru.
            const ownerFromPreviousVehicle = current.owner.idCustomer
                ? current.owner.idCustomer === current.vehicle.idCustomer
                : Boolean(current.vehicle.customerNik) && current.owner.nik === current.vehicle.customerNik;
            const ownerBelongsToNewVehicle = item.idcustomer
                ? item.idcustomer === current.owner.idCustomer
                : Boolean(item.personalidnumber) && item.personalidnumber === current.owner.nik;
            const owner = ownerFromPreviousVehicle && !ownerBelongsToNewVehicle
                ? {
                    idCustomer: '', name: '', address: '', nik: '', province: '', birthDate: '', city: '', consumerCategory: '',
                    district: '', phone1: '', phone2: '', village: '', npwp: '', socialMedia: 'Instagram',
                    socialMediaInput: '', top: '', email: '',
                }
                : current.owner;
            return {
                ...current,
                owner,
                vehicle: {
                    ...current.vehicle,
                    plateNumber: item.noPolice || current.vehicle.plateNumber,
                    engineNumber: item.noMachine || current.vehicle.engineNumber,
                    chassisNumber: item.noChasis || current.vehicle.chassisNumber,
                    vehicleType: vehicleTypeLabel(item) || current.vehicle.vehicleType,
                    vehicleTypeId: item.idVehicleType || current.vehicle.vehicleTypeId,
                    assemblyYear: item.yearManufactured ? String(item.yearManufactured) : current.vehicle.assemblyYear,
                    color: item.nameColor || current.vehicle.color,
                    colorId: item.idColor ? String(item.idColor) : current.vehicle.colorId,
                    purchaseDealer: item.dealer || current.vehicle.purchaseDealer,
                    purchaseDate: item.dateBuy ? String(item.dateBuy).slice(0, 10) : current.vehicle.purchaseDate,
                    previousOdometer: item.lastKilometer != null && item.lastKilometer !== '' ? Math.round(Number(item.lastKilometer)) : current.vehicle.previousOdometer,
                    serviceBookNumber: item.noServiceBook || current.vehicle.serviceBookNumber,
                    qrCode: item.QRCode || current.vehicle.qrCode,
                    idCustomer: item.idcustomer || '',
                    idVehicle: item.idVehicle || current.vehicle.idVehicle,
                    twoDigitMotor: item.IdTwoDigitMotor || current.vehicle.twoDigitMotor,
                    typeDescription: item.description || current.vehicle.typeDescription,
                    typeMarketName: item.marketName || current.vehicle.typeMarketName,
                    idVehide: item.idVehide || current.vehicle.idVehide,
                    customerType: item.customerType || current.vehicle.customerType,
                    customerNik: item.personalidnumber || '',
                },
            };
        });
        setVehicleLocked(true);
        plateSearch.close();
        engineSearch.close();
        chassisSearch.close();
        typeSearch.close();
        if (checkFaktur && item.noMachine && item.noChasis) {
            const filledPurchaseDate = item.dateBuy ? String(item.dateBuy).slice(0, 10) : data.vehicle.purchaseDate;
            window.setTimeout(() => checkFakturDate(item.noMachine, item.noChasis, { silent: true, knownPurchaseDate: filledPurchaseDate }), 300);
        }
    };

    const selectVehicleType = (item) => {
        setVehicle('vehicleType', vehicleTypeLabel(item));
        setVehicle('vehicleTypeId', item.idVehicleType || '');
        typeSearch.close();
    };

    // QR Code di SDMS: kode dikirim ke checkQrCode (POST) yang membalas
    // nomor mesin + rangka kendaraan; data lengkapnya kemudian diambil
    // dari vehicleidentification seperti yang dilakukan SDMS sendiri.
    // Body mengikuti koleksi Postman project; kode dealer + koordinat
    // berasal dari konfigurasi server (prop qrAgent), bukan ditebak.
    // Tetap axios (pengecualian tertulis): POST-nya form-urlencoded
    // (useHttp selalu mengirim JSON untuk non-GET) dan toast error
    // menampilkan message/detail dari body respons SDMS.
    const lookupQrCode = async () => {
        const code = (data.vehicle.qrCode || '').trim();
        if (!code) return;
        if (!qrAgent.code) {
            toast.error('Kode dealer untuk QR Code belum dikonfigurasi di server');
            return;
        }
        setQrLoading(true);
        try {
            const body = new URLSearchParams({
                activitydescription: 'PKB',
                agentfrom: qrAgent.code,
                agentto: qrAgent.code,
                code,
                datetime: new Date().toISOString(),
                documentno: 'PKB',
                flag: 'IN',
                funloccode: qrAgent.code,
                funloccodeto: qrAgent.code,
                lat: qrAgent.lat || '',
                lng: qrAgent.lng || '',
                usertype: '"Front Desk PKB"',
            });
            const response = await axios.post('/api/docs-proxy/reception/qrcode/checkQrCode', body);
            const qr = parseQrResponse(response.data);
            if (!qr || (qr.status && qr.status !== 'success') || (!qr.engine && !qr.frame)) {
                const detail = qr?.message || (typeof response.data === 'string' ? response.data : JSON.stringify(response.data));
                toast.error(`Data kendaraan untuk QR Code ini tidak ditemukan. Respons SDMS: ${String(detail || '').slice(0, 140)}`, { duration: 10000 });
                return;
            }

            // Langkah kedua ala SDMS: ambil data kendaraan lengkap dari
            // vehicleidentification berdasarkan nomor mesin hasil QR.
            try {
                const searchPayload = await getJson(vehicleHttp, `/api/docs-proxy/reception/vehicleidentification?${new URLSearchParams({
                    page: 1,
                    size: 10,
                    filterData: JSON.stringify({ 'vehicle.idmachine': qr.engine, SearchType: 'SSU', IdTypePkb: 1 }),
                })}`);
                const results = parseVehicleFilterResults(searchPayload);
                if (results.length > 0) {
                    fillVehicle(results[0]);
                    return;
                }
            } catch {
                // Jatuh ke data dasar dari respons QR di bawah.
            }

            fillVehicle(qr.fallbackItem);
            toast.success('Data lengkap kendaraan tidak ditemukan; formulir diisi dari data dasar QR Code');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal mengambil data kendaraan dari QR Code');
        } finally {
            setQrLoading(false);
        }
    };

    // Tetap axios (pengecualian tertulis): toast error menampilkan
    // message server dari body error untuk semua non-2xx, sedangkan
    // respons 422 useHttp membuang message tingkat atasnya.
    const lookupVehicle = async () => {
        if (!data.vehicle.plateNumber && !data.vehicle.engineNumber && !data.vehicle.chassisNumber && !data.vehicle.qrCode) return;
        setLookupLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/reception/VehicleLookup', {
                params: {
                    plateNumber: data.vehicle.plateNumber,
                    engineNumber: data.vehicle.engineNumber,
                    chassisNumber: data.vehicle.chassisNumber,
                    qrCode: data.vehicle.qrCode,
                },
            });
            const payload = response.data?.data ?? response.data?.result ?? response.data ?? {};
            setData((current) => ({
                ...current,
                vehicle: {
                    ...current.vehicle,
                    plateNumber: payload.plateNumber ?? payload.vehicleNumber ?? payload.nomorPolisi ?? current.vehicle.plateNumber,
                    engineNumber: payload.engineNumber ?? payload.nomorMesin ?? current.vehicle.engineNumber,
                    chassisNumber: payload.chassisNumber ?? payload.nomorRangka ?? current.vehicle.chassisNumber,
                    vehicleType: payload.vehicleType ?? payload.marketName ?? payload.tipeKendaraan ?? current.vehicle.vehicleType,
                    assemblyYear: payload.assemblyYear ?? payload.year ?? payload.tahunRakit ?? current.vehicle.assemblyYear,
                    color: payload.color ?? payload.warna ?? current.vehicle.color,
                    odometer: payload.odometer ?? payload.kilometer ?? current.vehicle.odometer,
                },
            }));
        } catch (error) {
            // Temuan 9.5, lookup yang gagal (mis. sesi SDMS kedaluwarsa)
            // sebelumnya diam saja karena hanya ada try/finally tanpa catch.
            toast.error(error.response?.data?.message || 'Gagal mengambil data kendaraan dari SDMS');
        } finally {
            setLookupLoading(false);
        }
    };

    const unlockIfNeeded = () => { if (vehicleLocked) setVehicleLocked(false); };

    return (
        <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Field label="Nomor Polisi" required error={errors['vehicle.plateNumber']}>
                    <div className="relative">
                        <Input
                            value={data.vehicle.plateNumber}
                            autoComplete="off"
                            onChange={(e) => {
                                const value = e.target.value.toUpperCase();
                                unlockIfNeeded();
                                setVehicle('plateNumber', value);
                                plateSearch.search(value);
                            }}
                            onFocus={() => { if (plateSearch.results.length > 0) plateSearch.setOpen(true); }}
                            onBlur={() => window.setTimeout(() => plateSearch.setOpen(false), 150)}
                        />
                        {plateSearch.searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Mencari...</span>}
                        <SuggestionList search={plateSearch} onSelect={(item) => fillVehicle(item)} renderLabel={(item) => ({ title: item.noPolice, subtitle: `${vehicleTypeLabel(item)}${item.yearManufactured ? ` • ${item.yearManufactured}` : ''}` })} />
                    </div>
                </Field>
                <Field label="Nomor Mesin" required error={errors['vehicle.engineNumber']}>
                    <div className="relative">
                        <Input
                            value={data.vehicle.engineNumber}
                            autoComplete="off"
                            disabled={vehicleLocked}
                            onChange={(e) => {
                                const value = e.target.value.toUpperCase();
                                setVehicle('engineNumber', value);
                                engineSearch.search(value);
                            }}
                            onFocus={() => { if (engineSearch.results.length > 0) engineSearch.setOpen(true); }}
                            onBlur={() => window.setTimeout(() => engineSearch.setOpen(false), 150)}
                        />
                        {engineSearch.searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Mencari...</span>}
                        <SuggestionList search={engineSearch} onSelect={(item) => fillVehicle(item)} renderLabel={(item) => ({ title: item.noMachine, subtitle: item.noPolice || vehicleTypeLabel(item) })} />
                    </div>
                </Field>
                <Field label="Nomor Rangka" required error={errors['vehicle.chassisNumber']}>
                    <div className="relative">
                        <Input
                            value={data.vehicle.chassisNumber}
                            autoComplete="off"
                            disabled={vehicleLocked}
                            onChange={(e) => {
                                const value = e.target.value.toUpperCase();
                                setVehicle('chassisNumber', value);
                                chassisSearch.search(value);
                            }}
                            onFocus={() => { if (chassisSearch.results.length > 0) chassisSearch.setOpen(true); }}
                            onBlur={() => window.setTimeout(() => chassisSearch.setOpen(false), 150)}
                        />
                        {chassisSearch.searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Mencari...</span>}
                        <SuggestionList search={chassisSearch} onSelect={(item) => fillVehicle(item)} renderLabel={(item) => ({ title: item.noChasis, subtitle: item.noPolice || vehicleTypeLabel(item) })} />
                    </div>
                </Field>
                <Field label="Tipe Kendaraan" required error={errors['vehicle.vehicleType']}>
                    <div className="relative">
                        <Input
                            value={data.vehicle.vehicleType}
                            autoComplete="off"
                            disabled={vehicleLocked}
                            onChange={(e) => {
                                const value = e.target.value.toUpperCase();
                                setVehicle('vehicleType', value);
                                typeSearch.search(value);
                            }}
                            onFocus={() => { if (typeSearch.results.length > 0) typeSearch.setOpen(true); }}
                            onBlur={() => window.setTimeout(() => typeSearch.setOpen(false), 150)}
                        />
                        {typeSearch.searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Mencari...</span>}
                        <SuggestionList search={typeSearch} onSelect={selectVehicleType} renderLabel={(item) => ({ title: vehicleTypeLabel(item), subtitle: '' })} />
                    </div>
                </Field>
                <Field label="Tahun Rakit" required error={errors['vehicle.assemblyYear']}><Input type="number" value={data.vehicle.assemblyYear} disabled={vehicleLocked} onChange={(e) => setVehicle('assemblyYear', e.target.value)} /></Field>
                <Field label="Warna" required error={errors['vehicle.color']}>
                    <Select
                        value={data.vehicle.color}
                        disabled={vehicleLocked || colorOptions.length === 0}
                        onChange={(e) => {
                            const selected = colorOptions.find((option) => option.name === e.target.value);
                            setVehicle('color', e.target.value);
                            setVehicle('colorId', selected ? String(selected.id) : '');
                        }}
                    >
                        <option value="">{colorOptions.length === 0 ? 'Pilih tipe kendaraan dulu' : 'Pilih warna'}</option>
                        {colorOptions.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
                        {data.vehicle.color && !colorOptions.some((option) => option.name === data.vehicle.color) && <option value={data.vehicle.color}>{data.vehicle.color}</option>}
                    </Select>
                </Field>
                <Field label="Dealer Pembelian" required error={errors['vehicle.purchaseDealer']}><Input value={data.vehicle.purchaseDealer} disabled={vehicleLocked} onChange={(e) => setVehicle('purchaseDealer', e.target.value)} /></Field>
                <Field label="Tanggal Pembelian" required error={errors['vehicle.purchaseDate']}>
                    <div className="flex gap-2">
                        <Input type="date" value={data.vehicle.purchaseDate} disabled={vehicleLocked} onChange={(e) => setVehicle('purchaseDate', e.target.value)} />
                        <button type="button" onClick={() => checkFakturDate(data.vehicle.engineNumber, data.vehicle.chassisNumber)} disabled={fakturLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200">
                            {fakturLoading ? 'Memuat...' : 'Get Tgl Faktur'}
                        </button>
                    </div>
                </Field>
                <Field label="Kilometer" required error={errors['vehicle.odometer']}>
                    <div className="flex gap-2">
                        <Input type="number" min="0" value={data.vehicle.odometer} onChange={(e) => setVehicle('odometer', e.target.value)} />
                        {vehicleLocked && (
                            <button type="button" onClick={() => setVehicleLocked(false)} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Edit Informasi</button>
                        )}
                    </div>
                </Field>
                <Field label="QR Code">
                    <div className="flex gap-2">
                        <Input value={data.vehicle.qrCode} disabled={vehicleLocked} onChange={(e) => setVehicle('qrCode', e.target.value)} placeholder="QR Code" />
                        {!vehicleLocked && (
                            <button type="button" onClick={lookupQrCode} disabled={qrLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200">
                                {qrLoading ? 'Memuat...' : 'QR Code'}
                            </button>
                        )}
                        <button type="button" onClick={lookupVehicle} disabled={lookupLoading} className="shrink-0 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-60 dark:bg-slate-700">
                            {lookupLoading ? 'Memuat...' : '+ dari API'}
                        </button>
                    </div>
                </Field>
                <Field label="Nomor Buku Service"><Input value={data.vehicle.serviceBookNumber} onChange={(e) => setVehicle('serviceBookNumber', e.target.value)} /></Field>
                <Field label="Kilometer Sebelumnya"><Input type="number" value={data.vehicle.previousOdometer} readOnly /></Field>
                <Field label="Indikator Bahan Bakar">
                    <Select value={data.vehicle.fuelIndicator} onChange={(e) => setVehicle('fuelIndicator', e.target.value)}>
                        {['0', '1/4', '1/2', '3/4', 'Full'].map((option) => <option key={option}>{option}</option>)}
                    </Select>
                </Field>
            </div>
        </div>
    );
}

export function ConsumerStep({ data, setData, errors }) {
    const setOwner = (key, value) => setData((current) => ({ ...current, owner: { ...current.owner, [key]: value } }));
    const setCarrier = (key, value) => setData((current) => ({ ...current, carrier: { ...current.carrier, [key]: value } }));
    const carrierSame = (checked) => {
        // Sama seperti SDMS: melepas centang "sama dengan pemilik"
        // menghapus nilai pembawa yang tersalin, bukan mempertahankannya.
        if (!checked) carrierRegions.clearFrom('city');
        setData((current) => ({
            ...current,
            carrier: checked ? {
                ...current.carrier, sameAsOwner: true, name: current.owner.name, address: current.owner.address,
                phone1: current.owner.phone1, phone2: current.owner.phone2, province: current.owner.province,
                city: current.owner.city, district: current.owner.district, village: current.owner.village,
            } : {
                ...current.carrier, sameAsOwner: false, name: '', address: '', phone1: '', phone2: '',
                province: '', city: '', district: '', village: '',
            },
        }));
    };

    const nameSearch = useCustomerSearch();
    const ownerRegions = useRegionChain();
    const carrierRegions = useRegionChain();
    const consumerHttp = useHttp({});
    // Nilai awal = hasil tangkapan LOV SDMS (Des 2026); daftar asli tetap
    // dimuat ulang dari SDMS saat langkah ini dibuka.
    const [custTypes, setCustTypes] = useState([
        { id: '1', name: 'Retail' }, { id: '18', name: 'AHASS/Partshop' }, { id: '13', name: 'Karyawan' },
        { id: '17', name: 'Group Customer' }, { id: '19', name: 'Intern' },
    ]);
    const [relations, setRelations] = useState([
        { id: '1', name: 'Rekan kerja' }, { id: '2', name: 'Saudara' }, { id: '3', name: 'Teman' }, { id: '4', name: 'Keluarga' },
    ]);
    const [reasons, setReasons] = useState([
        { id: '1', name: 'Inisiatif sendiri' }, { id: '2', name: 'WA Reminder' }, { id: '3', name: 'Lainnya' },
        { id: '4', name: 'Telp Reminder' }, { id: '6', name: 'Sticker Reminder' },
    ]);
    const [customerLoading, setCustomerLoading] = useState(false);
    const [nikLoading, setNikLoading] = useState(false);
    const [isEmployee, setIsEmployee] = useState(false);
    const [loyaltyLoading, setLoyaltyLoading] = useState(false);
    const [loyaltyInfo, setLoyaltyInfo] = useState(null);
    const chainsLoaded = useRef(false);

    const loadChainFor = async (chain, region) => {
        if (!region?.province) return;
        // Semua idparent sudah diketahui dari record, jadi ketiga level
        // dimuat sejajar, tidak menunggu berurutan satu per satu.
        const jobs = [chain.load('city', region.province)];
        if (region.city) jobs.push(chain.load('district', region.city));
        if (region.district) jobs.push(chain.load('village', region.district));
        await Promise.all(jobs);
    };

    // Muat daftar referensi Step 2 dari SDMS saat langkah dibuka: wilayah
    // untuk pemilik dan pembawa, tipe konsumen, relasi, alasan kunjungan.
    useEffect(() => {
        ownerRegions.load('province');
        carrierRegions.load('province');
        fetchLov('custtype', '', consumerHttp).then((items) => { if (items.length) setCustTypes(items); }).catch(() => {});
        fetchLov('relation', '', consumerHttp).then((items) => { if (items.length) setRelations(items); }).catch(() => {});
        fetchLov('reason', '', consumerHttp).then((items) => { if (items.length) setReasons(items); }).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Bila form dibuka dengan wilayah sudah terisi (mode edit / kembali ke
    // langkah ini), muat rantai wilayahnya sekali agar pilihan tampil.
    useEffect(() => {
        if (chainsLoaded.current) return;
        chainsLoaded.current = true;
        if (data.owner.province) loadChainFor(ownerRegions, data.owner);
        if (data.carrier.province) loadChainFor(carrierRegions, data.carrier);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Nilai wilayah pembawa bisa terisi tanpa interaksi dropdown
    // pembawa, dari centang "sama dengan pemilik" atau dari record
    // pembawa konsumen. Daftar opsi kota/kecamatan/desanya harus ikut
    // dimuat, kalau tidak dropdown tampil kosong walau nilainya ada.
    const carrierChainKey = useRef('');
    useEffect(() => {
        const { province, city, district } = data.carrier;
        if (!province) {
            // Wilayah dikosongkan (mis. centang "sama dengan pemilik"
            // dilepas): lupakan tanda rantai sebelumnya, agar saat
            // terisi lagi rantainya dimuat ulang dari awal.
            carrierChainKey.current = '';
            return;
        }
        const key = `${province}|${city}|${district}`;
        if (carrierChainKey.current === key) return;
        carrierChainKey.current = key;
        loadChainFor(carrierRegions, data.carrier);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.carrier.province, data.carrier.city, data.carrier.district]);

    const pickRegion = (who, chain, level, value) => {
        const setter = who === 'owner' ? setOwner : setCarrier;
        const next = { province: 'city', city: 'district', district: 'village' }[level];
        setter(level, value);
        if (level === 'province') { setter('city', ''); setter('district', ''); setter('village', ''); }
        if (level === 'city') { setter('district', ''); setter('village', ''); }
        if (level === 'district') { setter('village', ''); }
        if (next) {
            chain.clearFrom(next);
            if (value) chain.load(next, value);
            // Rantai pembawa mengikuti pemilik selama "sama dengan pemilik".
            if (who === 'owner' && data.carrier.sameAsOwner) {
                carrierRegions.clearFrom(next);
                if (value) carrierRegions.load(next, value);
            }
        }
    };

    // SDMS menandai konsumen karyawan dari pasangan nomor mesin + NIK.
    const checkEmployee = async (nik) => {
        const engineNumber = data.vehicle.engineNumber;
        if (!nik || !engineNumber) return;
        try {
            const payload = await getJson(consumerHttp, `/api/docs-proxy/lov/MasterKaryawan/check-is-employee/${encodeURIComponent(engineNumber)}/${encodeURIComponent(nik)}`);
            setIsEmployee(parseBooleanResponse(payload) === true);
        } catch {
            setIsEmployee(false);
        }
    };

    // Mengisi Data Pemilik dari satu record customertab1 SDMS; record
    // pembawa di dalamnya ikut mengisi Data Pembawa bila ada.
    const fillCustomer = (record) => {
        if (!record) return;
        const fullname = [record.name1, record.name2].filter(Boolean).join(' ').trim();
        setData((current) => ({
            ...current,
            owner: {
                ...current.owner,
                idCustomer: record.idCustomer || current.owner.idCustomer,
                name: fullname || current.owner.name,
                address: record.address1 || current.owner.address,
                nik: record.personalidnumber || current.owner.nik,
                birthDate: record.dtob ? String(record.dtob).slice(0, 10) : current.owner.birthDate,
                phone1: record.cellphone1 || current.owner.phone1,
                phone2: record.cellphone2 || current.owner.phone2,
                email: record.email || current.owner.email,
                consumerCategory: record.CustType ? String(record.CustType) : current.owner.consumerCategory,
                npwp: record.npwp || record.taxIdNumber || current.owner.npwp,
                province: record.province || current.owner.province,
                city: record.city || current.owner.city,
                district: record.district || current.owner.district,
                village: record.village || current.owner.village,
            },
        }));
        nameSearch.close();
        loadChainFor(ownerRegions, record);

        const sameCarrier = record.isCarrierEqualsCustomer === true || record.isCarrierEqualsCustomer === 'true';
        const pembawa = record.pembawa;
        if (sameCarrier) {
            setData((current) => ({
                ...current,
                carrier: {
                    ...current.carrier, sameAsOwner: true, name: current.owner.name, address: current.owner.address,
                    phone1: current.owner.phone1, phone2: current.owner.phone2, province: current.owner.province,
                    city: current.owner.city, district: current.owner.district, village: current.owner.village,
                },
            }));
            loadChainFor(carrierRegions, record);
        } else if (pembawa && (pembawa.carrierName1 || pembawa.idParty)) {
            setData((current) => ({
                ...current,
                carrier: {
                    ...current.carrier,
                    sameAsOwner: false,
                    idParty: pembawa.idParty || current.carrier.idParty,
                    name: [pembawa.carrierName1, pembawa.carrierName2].filter(Boolean).join(' ').trim() || current.carrier.name,
                    address: pembawa.address1 || current.carrier.address,
                    phone1: pembawa.cellphone1 || current.carrier.phone1,
                    phone2: pembawa.cellphone2 || current.carrier.phone2,
                    province: pembawa.province || current.carrier.province,
                    city: pembawa.city || current.carrier.city,
                    district: pembawa.district || current.carrier.district,
                    village: pembawa.village || current.carrier.village,
                    relationship: pembawa.idreltyp ? String(pembawa.idreltyp) : current.carrier.relationship,
                    visitReason: pembawa.idreason ? String(pembawa.idreason) : current.carrier.visitReason,
                },
            }));
            loadChainFor(carrierRegions, pembawa);
        }
        toast.success(`Data konsumen ${fullname || record.idCustomer} dimuat dari SDMS`);
        checkEmployee(record.personalidnumber);
    };

    // Tetap axios (pengecualian tertulis): toast error menampilkan
    // message server dari body error untuk semua non-2xx, sedangkan
    // respons 422 useHttp membuang message tingkat atasnya.
    const fetchCustomer = async (idCustomer) => {
        if (!idCustomer) return;
        setCustomerLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/reception/customertab1', { params: { idCustomer } });
            const record = parseCustomerTab1(response.data);
            if (!record) {
                toast.error('Data konsumen tidak terbaca dari SDMS');
                return;
            }
            fillCustomer(record);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal mengambil data konsumen dari SDMS');
        } finally {
            setCustomerLoading(false);
        }
    };

    // Tombol Cek NIK: bila konsumen sudah dipilih, validasi NIK terhadap
    // konsumen itu (validateNik); bila belum, cari pemilik NIK (LOV/nik)
    // lalu muat datanya. Tetap axios (pengecualian tertulis): toast
    // error menampilkan message server dari body error untuk semua
    // non-2xx, sedangkan respons 422 useHttp membuang message tingkat
    // atasnya. LOV/nik pada auto-load senyap di bawah sudah useHttp
    // karena catch-nya generik tanpa message server.
    const checkNik = async () => {
        const nik = (data.owner.nik || '').trim();
        if (!nik) {
            toast.error('Isi NIK dulu untuk memeriksa ke SDMS');
            return;
        }
        setNikLoading(true);
        try {
            if (data.owner.idCustomer) {
                const response = await axios.get('/api/docs-proxy/reception/pkb/validateNik', {
                    params: { nik, idcustomer: data.owner.idCustomer },
                });
                const status = parseValidateNikStatus(response.data);
                if (status === true) toast.error('NIK ini sudah terdaftar untuk konsumen lain di SDMS');
                else if (status === false) toast.success('NIK sesuai dengan konsumen yang dipilih');
                else toast.error('Hasil validasi NIK tidak terbaca dari SDMS');
            } else {
                const response = await axios.get('/api/docs-proxy/LOV/nik', { params: { nik } });
                const found = parseLovList(response.data);
                if (found.length) {
                    await fetchCustomer(found[0].id);
                } else {
                    toast.error('NIK tidak ditemukan di SDMS');
                }
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal memeriksa NIK ke SDMS');
        } finally {
            setNikLoading(false);
        }
    };

    // Sama seperti SDMS: bila kendaraan di Step 1 dipilih dari
    // saran/QR, identitas pemiliknya ikut terbawa dan Data Konsumen di
    // langkah ini langsung dimuat dari customertab1, lewat idcustomer
    // bila ada, atau lewat NIK (LOV/nik) sebagai cadangan untuk hasil
    // pencarian nopol yang idcustomer-nya kosong. Hanya berjalan bila
    // Data Pemilik masih kosong, jadi pilihan manual tidak ditimpa.
    const autoLoadStarted = useRef(false);
    useEffect(() => {
        if (autoLoadStarted.current) return;
        const idCustomer = data.vehicle?.idCustomer;
        const nik = data.vehicle?.customerNik;
        if (idCustomer && idCustomer !== data.owner.idCustomer && !data.owner.name) {
            autoLoadStarted.current = true;
            fetchCustomer(idCustomer);
        } else if (!idCustomer && nik && !data.owner.idCustomer && !data.owner.name) {
            autoLoadStarted.current = true;
            (async () => {
                try {
                    const payload = await getJson(consumerHttp, `/api/docs-proxy/LOV/nik?${new URLSearchParams({ nik })}`);
                    const found = parseLovList(payload);
                    if (found.length) await fetchCustomer(found[0].id);
                } catch {
                    // Diam saja: pencarian manual tetap tersedia.
                }
            })();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Tombol Cek Loyalitas di Data Pembawa: cek tier Brompit/Hepigo
    // dari nomor HP 1 pembawa, sama seperti SDMS (panel INFO LOYALTY).
    // Tetap axios (pengecualian tertulis): toast error menampilkan
    // message server dari body error untuk semua non-2xx. Pesan
    // non-422 memang bisa dipertahankan lewat onHttpException, tapi
    // respons 422 useHttp hanya meneruskan errors lewat onError dan
    // membuang message tingkat atas, jadi pesan server pada 422 akan
    // hilang; proxy meneruskan status/body SDMS apa adanya sehingga
    // 422 dari SDMS tidak bisa dikesampingkan.
    const checkLoyalty = async () => {
        const phone = (data.carrier.phone1 || '').trim();
        if (!phone) {
            toast.error('Isi No Handphone 1 pembawa dulu untuk cek loyalitas');
            return;
        }
        setLoyaltyLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/loyalty/check-tier', { params: { phonenumber: phone } });
            const info = parseLoyaltyResponse(response.data);
            if (!info) {
                toast.error('Hasil cek loyalitas tidak terbaca dari SDMS');
                return;
            }
            setLoyaltyInfo(info);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal memeriksa loyalitas ke SDMS');
        } finally {
            setLoyaltyLoading(false);
        }
    };

    const resetOwner = () => {
        setData((current) => ({
            ...current,
            owner: {
                idCustomer: '', name: '', address: '', nik: '', province: '', birthDate: '', city: '', consumerCategory: '',
                district: '', phone1: '', phone2: '', village: '', npwp: '', socialMedia: 'Instagram',
                socialMediaInput: '', top: '', email: '',
            },
        }));
        setIsEmployee(false);
        ownerRegions.clearFrom('city');
    };

    const regionSelect = (who, chain, level, label, error) => {
        const values = who === 'owner' ? data.owner : data.carrier;
        const parent = { city: values.province, district: values.city, village: values.district }[level];
        return (
            <Field label={label} required error={error}>
                <Select value={values[level]} disabled={level !== 'province' && !parent} onChange={(e) => pickRegion(who, chain, level, e.target.value)}>
                    <option value="">{`Pilih ${label}`}</option>
                    {chain.lists[level].map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
            </Field>
        );
    };

    return (
        <div className="space-y-6">
            <section>
                <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-slate-900 dark:text-white">Data Pemilik</h3><button type="button" onClick={resetOwner} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700">Ganti Pemilik</button></div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <Field label="Nama STNK" required error={errors['owner.name']}>
                        <div className="relative">
                            <Input value={data.owner.name} onChange={(e) => { setOwner('name', e.target.value); setOwner('idCustomer', ''); nameSearch.search(e.target.value); }} placeholder="Ketik nama untuk mencari di SDMS" />
                            <SuggestionList search={nameSearch} onSelect={(item) => fetchCustomer(item.idCustomer)} renderLabel={(item) => ({ title: item.fullname, subtitle: item.idCustomer })} />
                        </div>
                        {customerLoading && <p className="mt-1 text-xs text-slate-500">Mengambil data konsumen dari SDMS...</p>}
                        {isEmployee && <p className="mt-1 text-xs font-semibold text-success-600">Terdeteksi sebagai karyawan (NIK + nomor mesin)</p>}
                    </Field>
                    <Field label="Alamat" required error={errors['owner.address']}><Input value={data.owner.address} onChange={(e) => setOwner('address', e.target.value)} /></Field>
                    <Field label="NIK" required error={errors['owner.nik']}>
                        <div className="flex gap-2">
                            <Input value={data.owner.nik} onChange={(e) => setOwner('nik', e.target.value)} />
                            <button type="button" onClick={checkNik} disabled={nikLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold disabled:opacity-60 dark:border-slate-700">{nikLoading ? 'Memeriksa...' : 'Cek NIK'}</button>
                        </div>
                    </Field>
                    {regionSelect('owner', ownerRegions, 'province', 'Provinsi', errors['owner.province'])}
                    <Field label="Tanggal Lahir" required error={errors['owner.birthDate']}><Input type="date" value={data.owner.birthDate} onChange={(e) => setOwner('birthDate', e.target.value)} /></Field>
                    {regionSelect('owner', ownerRegions, 'city', 'Kota/Kabupaten', errors['owner.city'])}
                    <Field label="Kategori Konsumen" required error={errors['owner.consumerCategory']}>
                        <Select value={data.owner.consumerCategory} onChange={(e) => setOwner('consumerCategory', e.target.value)}>
                            <option value="">Pilih Kategori Konsumen</option>
                            {custTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                    </Field>
                    {regionSelect('owner', ownerRegions, 'district', 'Kecamatan', errors['owner.district'])}
                    <Field label="No Handphone 1" required error={errors['owner.phone1']}><Input value={data.owner.phone1} onChange={(e) => setOwner('phone1', e.target.value)} /></Field>
                    {regionSelect('owner', ownerRegions, 'village', 'Kelurahan/Desa', errors['owner.village'])}
                    <Field label="No Handphone 2"><Input value={data.owner.phone2} onChange={(e) => setOwner('phone2', e.target.value)} /></Field>
                    <Field label="NPWP"><Input value={data.owner.npwp} onChange={(e) => setOwner('npwp', e.target.value)} /></Field>
                    <Field label="Media Sosial">
                        <div className="flex flex-wrap items-center gap-3 pt-2 text-sm">
                            {['Facebook', 'Instagram', 'Twitter', 'Youtube'].map((item) => <label key={item} className="flex items-center gap-1.5"><input type="radio" name="owner-social-media" checked={data.owner.socialMedia === item} onChange={() => setOwner('socialMedia', item)} />{item}</label>)}
                        </div>
                        <Input className="mt-2" value={data.owner.socialMediaInput} onChange={(e) => setOwner('socialMediaInput', e.target.value)} />
                    </Field>
                    <Field label="TOP"><Input value={data.owner.top} onChange={(e) => setOwner('top', e.target.value)} /></Field>
                    <Field label="Email" required error={errors['owner.email']}><Input type="email" value={data.owner.email} onChange={(e) => setOwner('email', e.target.value)} /></Field>
                </div>
            </section>

            <section>
                <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-slate-900 dark:text-white">Data Pembawa</h3><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.carrier.sameAsOwner} onChange={(e) => carrierSame(e.target.checked)} /> Pembawa sama dengan pemilik</label></div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <Field label="Nama Pembawa" required error={errors['carrier.name']}><Input value={data.carrier.name} onChange={(e) => setCarrier('name', e.target.value)} /></Field>
                    <Field label="Alamat" required error={errors['carrier.address']}><Input value={data.carrier.address} onChange={(e) => setCarrier('address', e.target.value)} /></Field>
                    <Field label="No Handphone 1" required error={errors['carrier.phone1']}>
                        <div className="flex gap-2"><Input value={data.carrier.phone1} onChange={(e) => { setCarrier('phone1', e.target.value); setLoyaltyInfo(null); }} /><button type="button" onClick={checkLoyalty} disabled={loyaltyLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold disabled:opacity-60 dark:border-slate-700">{loyaltyLoading ? 'Sedang memeriksa...' : 'Cek Loyalitas'}</button></div>
                        {loyaltyInfo && (
                            <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                                <p className="font-semibold tracking-wide text-slate-500">INFO LOYALTY</p>
                                <p>Nama Customer: <span className="font-semibold">{loyaltyInfo.name}</span></p>
                                <p>Hepigo Point: <span className="font-semibold">{new Intl.NumberFormat('id-ID').format(loyaltyInfo.points)}</span></p>
                                <p>Tier Loyalitas: <span className="font-semibold">{loyaltyInfo.tier}</span>{!loyaltyInfo.isMaxTier && loyaltyInfo.nextTier ? <span className="text-slate-500"> (berikutnya: {loyaltyInfo.nextTier})</span> : null}</p>
                            </div>
                        )}
                    </Field>
                    {regionSelect('carrier', carrierRegions, 'province', 'Provinsi', errors['carrier.province'])}
                    <Field label="No Handphone 2"><Input value={data.carrier.phone2} onChange={(e) => setCarrier('phone2', e.target.value)} /></Field>
                    {regionSelect('carrier', carrierRegions, 'city', 'Kota/Kabupaten', errors['carrier.city'])}
                    <Field label="Hubungan Pembawa & Pemilik" required error={errors['carrier.relationship']}>
                        <Select value={data.carrier.relationship} onChange={(e) => setCarrier('relationship', e.target.value)}>
                            <option value="">Pilih Hubungan</option>
                            {relations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                    </Field>
                    {regionSelect('carrier', carrierRegions, 'district', 'Kecamatan', errors['carrier.district'])}
                    <Field label="Alasan ke AHASS" required error={errors['carrier.visitReason']}>
                        <Select value={data.carrier.visitReason} onChange={(e) => setCarrier('visitReason', e.target.value)}>
                            <option value="">Pilih Alasan</option>
                            {reasons.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Select>
                    </Field>
                    {regionSelect('carrier', carrierRegions, 'village', 'Kelurahan/Desa', errors['carrier.village'])}
                </div>
            </section>
        </div>
    );
}

// Opsi langkah LCR dari lov/stepslcr (tertangkap langsung 2026-12-07);
// dipakai sebagai opsi Hasil Pengecekan.
const LCR_STEP_SEED = [
    { value: '01', label: 'Check' },
    { value: '02', label: 'Treatment 1' },
    { value: '03', label: 'Treatment 2' },
    { value: '04', label: 'Ganti Rangka' },
];

const parseLcrSteps = (payload) => {
    let obj = payload;
    if (typeof obj === 'string') {
        try {
            obj = JSON.parse(obj);
        } catch {
            return [];
        }
    }
    if (!Array.isArray(obj?.data)) return [];
    return obj.data
        .filter((item) => item && item.value !== undefined && item.label)
        .map((item) => ({ value: String(item.value), label: item.label }));
};

// Respons master/BookingSlot/ReadSlots berupa XML
// ArrayOfBookingSlotStandardVM: blok per jam berisi slot-slot dengan
// penanda Available; diringkas jadi ketersediaan per jam.
const parseBookingSlots = (payload) => {
    if (typeof payload !== 'string') return [];
    // XML ReadSlots memakai namespace (elemen bersarang berawalan
    // d3p1:) dan pencarian DOM berbasis namespace tidak dapat
    // diandalkan di browser, jadi awalan namespace dibuang dulu dari
    // string XML sebelum di-parse dengan pencarian tag biasa.
    const clean = payload.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1');
    const doc = new DOMParser().parseFromString(clean, 'text/xml');
    const pad = (n) => String(n).padStart(2, '0');
    return [...doc.getElementsByTagName('BookingSlotStandardVM')]
        .map((block) => {
            const text = (tag) => block.getElementsByTagName(tag)[0]?.textContent ?? '';
            const slots = [...block.getElementsByTagName('BookingSlotVM')];
            const available = slots.filter((slot) => slot.getElementsByTagName('Available')[0]?.textContent === '1').length;
            return {
                start: `${pad(text('StartHour'))}.${pad(text('StartMinute'))}`,
                end: `${pad(text('EndHour'))}.${pad(text('EndMinute'))}`,
                capacity: Number(text('Capacity')) || slots.length,
                available,
            };
        })
        .filter((block) => block.start !== '.');
};

export function LcrStep({ data, setData, errors }) {
    const setLcr = (key, value) => setData((current) => ({ ...current, lcr: { ...current.lcr, [key]: value } }));
    const [stepOptions, setStepOptions] = useState(LCR_STEP_SEED);
    const [lcrNotice, setLcrNotice] = useState('');
    const [slotLoading, setSlotLoading] = useState(false);
    const [slotInfo, setSlotInfo] = useState(null);
    const lcrInitRef = useRef(false);
    const lcrHttp = useHttp({});

    // Baca LCR lewat useHttp. Respons 422 useHttp resolve lewat
    // onError, jadi diubah kembali menjadi penolakan agar catch lama
    // tetap mempertahankan fallback opsi tertangkap/pemberitahuan.
    const getLcr = async (url) => {
        const payload = await lcrHttp.get(url);
        if (payload === undefined) throw new Error('Gagal memuat data LCR SDMS.');
        return payload;
    };

    // Muat opsi langkah LCR dan cek apakah kendaraan sudah punya PKB
    // (LCR/reguler) hari ini - pemberitahuan saja, tidak memblokir.
    useEffect(() => {
        if (lcrInitRef.current) return;
        lcrInitRef.current = true;
        (async () => {
            try {
                const payload = await getLcr('/api/docs-proxy/lov/stepslcr');
                const options = parseLcrSteps(payload);
                if (options.length) setStepOptions(options);
            } catch {
                // Nilai tertangkap tetap dipakai.
            }
            const frame = String(data.vehicle?.chassisNumber || '').replace(/^MH1/i, '');
            if (frame) {
                try {
                    const payload = await getLcr(`/api/docs-proxy/reception/pkb/checkLCR?${new URLSearchParams({ norangka: frame })}`);
                    const result = typeof payload === 'string' ? JSON.parse(payload) : payload;
                    if (result?.pkblcrtoday) setLcrNotice('Kendaraan ini sudah memiliki PKB LCR hari ini.');
                    else if (result?.pkbregulartoday) setLcrNotice('Kendaraan ini sudah memiliki PKB reguler hari ini.');
                } catch {
                    // Hanya pemberitahuan; abaikan bila gagal.
                }
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Pilihan Kesediaan mengatur field lain persis seperti SDMS: Alasan
    // hanya aktif untuk Tidak Bersedia, Tanggal Booking hanya muncul
    // untuk Di Cek di Lain Waktu, Hasil hanya aktif untuk Bersedia
    // Langsung; nilai yang tidak relevan dibersihkan.
    const setAvailability = (value) => {
        setSlotInfo(null);
        setData((current) => ({
            ...current,
            lcr: {
                ...current.lcr,
                customerAvailability: value,
                rejectionReason: value === 'Tidak Bersedia' ? current.lcr.rejectionReason : '',
                bookingDate: value === 'Bersedia Di Cek di Lain Waktu' ? current.lcr.bookingDate : '',
                inspectionResult: value === 'Bersedia Langsung dilakukan Pengecekan' ? current.lcr.inspectionResult : '',
            },
        }));
    };

    // Tombol Cek Alokasi: baca slot booking pada Tanggal Booking lewat
    // master/BookingSlot/ReadSlots dan tampilkan ringkasannya per jam.
    // Tetap axios: responsnya XML string, sedangkan useHttp selalu
    // JSON.parse body respons sehingga XML gagal parse sebelum sampai
    // ke parseBookingSlots.
    const checkAllocation = async () => {
        if (!data.lcr.bookingDate) {
            toast.error('Pilih Tanggal Booking dulu untuk cek alokasi');
            return;
        }
        setSlotLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/master/BookingSlot/ReadSlots', { params: { tanggal: data.lcr.bookingDate } });
            setSlotInfo(parseBookingSlots(response.data));
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal memeriksa alokasi slot ke SDMS');
        } finally {
            setSlotLoading(false);
        }
    };

    const availability = data.lcr.customerAvailability;
    return (
        <div className="space-y-5">
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                        <tr>{['No', 'Steps', 'Kode Dealer', 'Tanggal PKB', 'Kesediaan Konsumen', 'Alasan Penolakan Konsumen', 'Hasil Pengecekan', 'Batal PKB?'].map((header) => <th scope="col" key={header} className="px-3 py-3">{header}</th>)}</tr>
                    </thead>
                    <tbody><tr><td colSpan="8" className="px-4 py-10 text-center text-slate-500">No records found</td></tr></tbody>
                </table>
            </div>
            {lcrNotice && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">{lcrNotice}</p>}
            <div className="grid gap-4 md:grid-cols-3">
                <Field label="Kesediaan Customer Check" required error={errors['lcr.customerAvailability']}><Select value={availability} onChange={(e) => setAvailability(e.target.value)}><option value="">Pilih</option><option>Bersedia Langsung dilakukan Pengecekan</option><option>Bersedia Di Cek di Lain Waktu</option><option>Tidak Bersedia</option></Select></Field>
                <Field label="Alasan Tidak Bersedia" required={availability === 'Tidak Bersedia'} error={errors['lcr.rejectionReason']}><Select value={data.lcr.rejectionReason} disabled={availability !== 'Tidak Bersedia'} onChange={(e) => setLcr('rejectionReason', e.target.value)}><option value="">Pilih alasan</option><option>Tidak memiliki waktu dan terdapat urusan lain</option><option>Motor di rasa masih dalam kondisi baik</option><option>Bukan Pemilik Motor, dan tidak bisa memberikan Keputusan</option><option>Hanya mau service</option></Select></Field>
                <Field label="Hasil Pengecekan" error={errors['lcr.inspectionResult']}><Select value={data.lcr.inspectionResult} disabled={availability !== 'Bersedia Langsung dilakukan Pengecekan'} onChange={(e) => setLcr('inspectionResult', e.target.value)}><option value="">Pilih hasil</option>{stepOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></Field>
            </div>
            {availability === 'Bersedia Di Cek di Lain Waktu' && (
                <div className="space-y-2">
                    <div className="grid gap-4 md:grid-cols-3">
                        <Field label="Tanggal Booking" required error={errors['lcr.bookingDate']}>
                            <div className="flex gap-2"><Input type="date" value={data.lcr.bookingDate} onChange={(e) => { setLcr('bookingDate', e.target.value); setSlotInfo(null); }} /><button type="button" onClick={checkAllocation} disabled={slotLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold disabled:opacity-60 dark:border-slate-700">{slotLoading ? 'Sedang memeriksa...' : 'Cek Alokasi'}</button></div>
                        </Field>
                    </div>
                    {slotInfo && (
                        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                            <p className="font-semibold tracking-wide text-slate-500">ALOKASI SLOT {data.lcr.bookingDate}</p>
                            {slotInfo.length === 0 && <p>Tidak ada slot pada tanggal ini.</p>}
                            {slotInfo.map((slot) => <p key={slot.start}>{slot.start} - {slot.end}: <span className="font-semibold">{slot.available > 0 ? `${slot.available} dari ${slot.capacity} slot tersedia` : 'Penuh'}</span></p>)}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// Satu baris riwayat servis SDMS -> kartu seperti tab Riwayat Service
// SDMS: judul dari DescService, detail parts diratakan dari semua
// service dalam kunjungan itu untuk popup Detail Service & Parts.
const mapServiceHistoryRow = (row) => {
    const services = row?.Detail?.Services || [];
    return {
        id: row?.IdVehicleServiceHistory,
        title: services.map((service) => service.DescService).filter(Boolean).join(', ') || '-',
        location: row?.Location || '',
        km: row?.Km ?? 0,
        date: formatServiceDate(row?.ServiceDate),
        mechanic: row?.MechanicName || '',
        jobSuggest: row?.JobSuggest || '',
        parts: services.flatMap((service) => (service.Parts || []).map((part) => ({
            name: part.DescPart || '-',
            qty: part.Qty ?? 0,
            unit: part.Satuan || '',
        }))),
    };
};

// '2026-11-19T00:00:00' -> '19-11-2026' seperti tampilan SDMS.
const formatServiceDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
};

export function ServiceHistoryStep({ data }) {
    const [histories, setHistories] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [openIndex, setOpenIndex] = useState(null);
    const frame = String(data.vehicle?.chassisNumber || '').replace(/^MH1/i, '');
    const historyHttp = useHttp({});

    // Riwayat dimuat dari GET VehicleServiceHistory dengan filter
    // NoRangka (nomor rangka tanpa awalan MH1), persis panggilan tab
    // Riwayat Service SDMS. Perhatian: endpoint ini hanya menjawab
    // benar lewat panggilan JSON - jalur XML-nya rusak di server
    // SDMS. useHttp mengirim Accept: application/json (diteruskan
    // proxy ke SDMS), jadi negosiasi JSON-nya sama seperti axios.
    useEffect(() => {
        if (!frame) {
            setHistories([]);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const result = await getJson(historyHttp, `/api/docs-proxy/reception/VehicleServiceHistory?${new URLSearchParams({ page: 1, size: 1000, filterData: JSON.stringify({ NoRangka: frame }) })}`);
                const payload = typeof result === 'string' ? JSON.parse(result) : result;
                const rows = Array.isArray(payload?.Result) ? payload.Result : [];
                if (!cancelled) setHistories(rows.map(mapServiceHistoryRow));
            } catch {
                if (!cancelled) {
                    setHistories([]);
                    setLoadError(true);
                }
            }
        })();
        return () => { cancelled = true; };
    }, [frame]);

    if (histories === null) return <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">Memuat riwayat servis...</div>;
    if (!histories.length) return <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">{loadError ? 'Riwayat servis tidak dapat dimuat dari SDMS.' : 'Belum ada riwayat servis untuk kendaraan ini.'}</div>;
    return (
        <div className="grid gap-3">
            {histories.map((item, index) => (
                <article key={item.id || index} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-3">
                        <div><h3 className="font-semibold text-slate-900 dark:text-white">{item.title}</h3><p className="mt-1 text-xs text-slate-500">Lokasi Servis: {item.location || '-'} • {item.km || 0} KM • {item.date || '-'}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Mekanik: {item.mechanic || '-'} • Job Suggest: {item.jobSuggest || '-'}</p></div>
                        <button type="button" onClick={() => setOpenIndex(openIndex === index ? null : index)} className="rounded-xl border border-slate-200 p-2" aria-label="Detail Service & Parts"><IconChevronRight size={18} /></button>
                    </div>
                    {openIndex === index && (
                        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Detail Service & Parts</p>
                            {item.parts.length ? (
                                <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500"><th scope="col" className="py-1 pr-3">Parts</th><th scope="col" className="py-1 pr-3">Qty</th><th scope="col" className="py-1">Satuan</th></tr></thead>
                                    <tbody>{item.parts.map((part, partIndex) => <tr key={partIndex} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5 pr-3">{part.name}</td><td className="py-1.5 pr-3">{part.qty}</td><td className="py-1.5">{part.unit}</td></tr>)}</tbody>
                                </table>
                            ) : <p className="text-sm text-slate-500">No records found</p>}
                        </div>
                    )}
                </article>
            ))}
        </div>
    );
}

// Satu baris JobSuggestService -> baris tabel saran. Bentuk respons
// non-kosong belum pernah tertangkap (di dealer ini endpoint selalu
// membalas [] pada semua kilometer yang dicoba), jadi pemetaan dibuat
// toleran terhadap nama field yang umum.
const mapSuggestionRow = (row, index) => ({
    id: row?.Id ?? row?.id ?? row?.IdJobSuggest ?? index,
    name: row?.DescService ?? row?.JobName ?? row?.Name ?? row?.Description ?? row?.NamaPekerjaan ?? '-',
    price: Number(row?.Price ?? row?.Harga ?? row?.Amount ?? row?.TotalPrice ?? 0) || 0,
    selected: false,
});

export function SuggestionStep({ data, setData }) {
    const suggestions = data.suggestions || [];
    const [loadingSuggestions, setLoadingSuggestions] = useState(false);
    const suggestKeyRef = useRef('');
    const typeCode = data.vehicle?.vehicleTypeId || '';
    const odometer = data.vehicle?.odometer || '';
    const suggestHttp = useHttp({});

    // Saran pekerjaan dimuat dari JobSuggestService berdasarkan kode
    // tipe kendaraan + kilometer berjalan, persis tab Suggest
    // Pekerjaan SDMS. Dimuat ulang bila kendaraan/kilometer berubah.
    useEffect(() => {
        const key = `${typeCode}|${odometer}`;
        if (!typeCode || suggestKeyRef.current === key) return;
        suggestKeyRef.current = key;
        let cancelled = false;
        (async () => {
            setLoadingSuggestions(true);
            try {
                const result = await getJson(suggestHttp, `/api/docs-proxy/reception/service/JobSuggestService?${new URLSearchParams({ idVehicle: typeCode, kilometer: Number(odometer) || 0 })}`);
                const payload = typeof result === 'string' ? JSON.parse(result) : result;
                const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.Result) ? payload.Result : []);
                if (!cancelled) setData((current) => ({ ...current, suggestions: rows.map(mapSuggestionRow) }));
            } catch {
                if (!cancelled) setData((current) => ({ ...current, suggestions: [] }));
            } finally {
                if (!cancelled) setLoadingSuggestions(false);
            }
        })();
        return () => { cancelled = true; };
    }, [typeCode, odometer, setData]);

    const allSelected = suggestions.length > 0 && suggestions.every((item) => item.selected);
    const toggleAll = (checked) => setData((current) => ({ ...current, suggestions: current.suggestions.map((item) => ({ ...item, selected: checked })) }));
    const toggle = (index, checked) => setData((current) => ({ ...current, suggestions: current.suggestions.map((item, itemIndex) => itemIndex === index ? { ...item, selected: checked } : item) }));
    if (loadingSuggestions && !suggestions.length) return <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">Memuat saran pekerjaan...</div>;
    if (!suggestions.length) return <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">Tidak ada saran pekerjaan.</div>;
    return (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900"><tr><th scope="col" className="px-4 py-3"><input type="checkbox" checked={allSelected} onChange={(e) => toggleAll(e.target.checked)} /></th><th scope="col" className="px-4 py-3">Pekerjaan / Parts</th><th scope="col" className="px-4 py-3 text-right">Harga</th></tr></thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">{suggestions.map((item, index) => <tr key={item.id || index}><td className="px-4 py-3"><input type="checkbox" checked={Boolean(item.selected)} onChange={(e) => toggle(index, e.target.checked)} /></td><td className="px-4 py-3 font-medium">{item.name}</td><td className="px-4 py-3 text-right">{formatRupiah(item.price)}</td></tr>)}</tbody>
            </table>
        </div>
    );
}

// Satu baris getdatatemplate -> baris checklist CAD. Template yang
// berlaku di dealer ini "HSCS 2025"; endpoint mengembalikan subset
// item yang berlaku untuk tipe kendaraan yang diminta (mis. HA1 ->
// 10 item, tanpa RANTAI). idpart/partdescription berisi nama item.
const mapCadRow = (row, previous) => {
    const part = row?.partdescription || row?.idpart || row?.idcadproduct || '';
    const prev = previous?.get(part);
    return {
        part,
        condition: prev?.condition || 'Warning',
        partCode: prev?.partCode || '',
        idtemplatedet: row?.idtemplatedet || '',
        iddocument: row?.iddocument || '',
        category: row?.category || '',
    };
};

// Combobox kode part CAD: opsi dimuat sekali per baris dari
// GET lov/RemPartAvailable (param kosong, vehicleType=kode tipe,
// idcategory=kategori baris), persis panggilan tab CAD SDMS, yang
// responsnya berisi daftar part tersedia per kategori (Key = kode
// part, Value = "KODE - NAMA"). Opsi datalist memakai Key sebagai
// value sehingga pilihan mengisi kode part saja; ketik bebas tetap
// bisa untuk part di luar daftar. Kolom terkunci (disabled) bila
// kondisi baris OK, seperti di SDMS.
function CadPartCodeInput({ row, options, onChange, disabled = false, loading = false }) {
    const listId = `cad-part-options-${(row.part || '').replace(/[^a-z0-9]+/gi, '-')}`;
    return (
        <div>
            <Input
                value={row.partCode}
                onChange={(e) => onChange(e.target.value)}
                placeholder="Insert part name"
                list={options.length ? listId : undefined}
                disabled={disabled}
            />
            {options.length > 0 && (
                <datalist id={listId}>
                    {options.map((option) => (
                        <option key={option.code} value={option.code}>{option.name}</option>
                    ))}
                </datalist>
            )}
            {loading && !options.length && !disabled && (
                <p className="mt-1 text-[11px] text-slate-400">Memuat daftar part...</p>
            )}
        </div>
    );
}

export function CadStep({ data, setData, onSavePrint, saving = false, lovByPart = {}, cadLoading = false, lovLoading = false }) {
    // Checklist + opsi picker dimuat oleh komponen induk sejak tipe
    // kendaraan terpilih di Step 1 (lihat effect CAD di PkbCreateForm),
    // jadi langkah ini tinggal menampilkan. Baris mentah template
    // (cadRawRows di induk) dipakai menyusun payload Save and Print.
    const setCad = (index, key, value) => setData((current) => ({
        ...current,
        cad: current.cad.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row),
    }));
    return (
        <div className="space-y-4">
            {cadLoading && <p className="text-sm text-slate-500">Memuat checklist CAD...</p>}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900"><tr><th scope="col" className="px-4 py-3 text-left">Part</th><th scope="col" className="px-4 py-3 text-left">Condition</th><th scope="col" className="px-4 py-3 text-left">Kode Part</th></tr></thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">{data.cad.map((row, index) => (
                        <tr key={row.part}><td className="px-4 py-3 font-medium">{row.part}</td><td className="px-4 py-3"><div className="flex gap-4">{['OK', 'Warning', 'Not OK'].map((condition) => <label key={condition} className="inline-flex items-center gap-1.5"><input type="radio" name={`cad-${index}`} checked={row.condition === condition} onChange={() => setCad(index, 'condition', condition)} /> {condition}</label>)}</div></td><td className="px-4 py-3"><CadPartCodeInput row={row} options={lovByPart[row.part] || []} loading={lovLoading} disabled={row.condition === 'OK'} onChange={(value) => setCad(index, 'partCode', value)} /></td></tr>
                    ))}</tbody>
                </table>
            </div>
            <button type="button" onClick={onSavePrint} disabled={saving} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-60 dark:border-slate-700"><IconPrinter size={17} /> {saving ? 'Menyimpan...' : 'Simpan & Cetak CAD'}</button>
        </div>
    );
}

export function JobsStep({ data, setData }) {
    const vehicle = data.vehicle || {};
    const engineNumber = vehicle.engineNumber || '';
    const plateNumber = vehicle.plateNumber || '';
    const odometer = vehicle.odometer || '';
    const vehicleTypeId = vehicle.vehicleTypeId || '';
    const purchaseDate = vehicle.purchaseDate || '';

    const [groups, setGroups] = useState([]);
    const [groupsLoading, setGroupsLoading] = useState(false);
    const [sdmsSuggestions, setSdmsSuggestions] = useState(null);
    const [complaintIdeas, setComplaintIdeas] = useState([]);
    const [serviceOptions, setServiceOptions] = useState({});
    const [partOptions, setPartOptions] = useState({});
    const [stepLoading, setStepLoading] = useState(true);
    const [detailLoadingJobs, setDetailLoadingJobs] = useState({});
    const [serviceSearching, setServiceSearching] = useState({});
    const [serviceListOpen, setServiceListOpen] = useState({});
    const [partSearching, setPartSearching] = useState({});
    const [partDetailLoading, setPartDetailLoading] = useState({});
    const [partListOpen, setPartListOpen] = useState({});
    const partSearchTokens = useRef({});
    const serviceTimers = useRef({});
    const partTimers = useRef({});
    const jobsHttp = useHttp({});

    // Muat kelompok jasa, saran pekerjaan SDMS, keluhan konsumen & layanan KPB Digital
    // dari SDMS saat langkah ini dibuka. SDMS bisa lambat, jadi status memuat
    // ditampilkan sampai semua panggilan awal selesai.
    useEffect(() => {
        let cancelled = false;
        const initialLoads = [];
        if (odometer) {
            setGroupsLoading(true);
            const purchase = purchaseDate ? new Date(`${purchaseDate}T00:00:00`).toString() : '';
            initialLoads.push(getJson(jobsHttp, `/api/docs-proxy/reception/GroupService?km=${encodeURIComponent(odometer)}$dtpurchase=${encodeURIComponent(purchase)}&typepkb=1`)
                .then((result) => { if (!cancelled) setGroups(result?.Result || result?.result || []); })
                .catch(() => { if (!cancelled) setGroups([]); })
                .finally(() => { if (!cancelled) setGroupsLoading(false); }));
        }
        if (engineNumber) {
            initialLoads.push(getJson(jobsHttp, `/api/docs-proxy/reception/pkb/jobsuggest/${encodeURIComponent(engineNumber)}?${new URLSearchParams({ kmSekarang: odometer })}`)
                .then((result) => { if (!cancelled) setSdmsSuggestions(result || null); })
                .catch(() => {}));
            initialLoads.push(getJson(jobsHttp, `/api/docs-proxy/reception/keluhanai/pull?${new URLSearchParams({ noengine: engineNumber })}`)
                .then((result) => {
                    if (cancelled) return;
                    const payload = result;
                    const list = Array.isArray(payload) ? payload : (payload?.Result || payload?.result || []);
                    setComplaintIdeas(list.map((item) => (typeof item === 'string' ? item : item?.keluhan || item?.complaint || item?.Keluhan || item?.name || '')).filter(Boolean));
                })
                .catch(() => {}));
        }
        if (initialLoads.length) {
            Promise.allSettled(initialLoads).then(() => { if (!cancelled) setStepLoading(false); });
        } else {
            setStepLoading(false);
        }
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const addJob = () => setData((current) => ({ ...current, jobs: [...current.jobs, { id: crypto.randomUUID?.() || Date.now(), group: '', groupId: '', idproduct: '', name: '', discount: 0, price: 0, flatRate: 0, chargeTo: 'Customer', recommended: false, parts: [] }] }));
    const updateJob = (index, key, value) => setData((current) => ({ ...current, jobs: current.jobs.map((job, jobIndex) => jobIndex === index ? { ...job, [key]: value } : job) }));
    const removeJob = (index) => setData((current) => ({ ...current, jobs: current.jobs.filter((_, jobIndex) => jobIndex !== index) }));
    const addPart = (jobIndex) => setData((current) => ({ ...current, jobs: current.jobs.map((job, index) => index === jobIndex ? { ...job, parts: [...(job.parts || []), { id: Date.now(), selected: true, idproduct: '', name: '', qty: 1, available: 0, het: 0, discount: 0 }] } : job) }));
    const updatePart = (jobIndex, partIndex, patch) => setData((current) => ({ ...current, jobs: current.jobs.map((job, index) => index === jobIndex ? { ...job, parts: job.parts.map((part, pIndex) => pIndex === partIndex ? { ...part, ...patch } : part) } : job) }));
    const removePart = (jobIndex, partIndex) => setData((current) => ({ ...current, jobs: current.jobs.map((job, index) => index === jobIndex ? { ...job, parts: job.parts.filter((_, pIndex) => pIndex !== partIndex) } : job) }));

    const effectiveGroupId = (job) => job.groupId || groups.find((group) => group.name === job.group)?.id || '';

    // Isi harga/flat rate/charge to sebuah pekerjaan dari Services/Detail SDMS,
    // lalu muat part bawaan jasa itu (reception/part) lengkap dengan harga & stoknya.
    // Baca katalog jasa/part lewat useHttp (getJson): body suksesnya JSON
    // objek/array dan catch-nya generik, jadi paritasnya penuh. Parameter
    // bernilai undefined dulu dihilangkan axios, jadi tidak ikut dikirim.
    const enrichJobFromDetail = async (index, groupId, idproduct, jobId) => {
        if (jobId) setDetailLoadingJobs((current) => ({ ...current, [jobId]: true }));
        try {
            const detail = await getJson(jobsHttp, `/api/docs-proxy/reception/ProductCategory/Services/Detail?${new URLSearchParams({
                idGroupService: groupId, idproduct, nopol: plateNumber, nosin: engineNumber, stsbrompit: true,
            })}`) || {};
            setData((current) => ({
                ...current,
                jobs: current.jobs.map((job, jobIndex) => jobIndex === index ? {
                    ...job,
                    name: detail.name || job.name,
                    price: Number(detail.price || 0),
                    flatRate: Number(detail.flatRate || 0),
                    chargeTo: detail.chargeTo || job.chargeTo,
                    discount: Number(detail.discount || 0),
                    recommended: Boolean(detail.isSuggestedByMechanic),
                } : job),
            }));
            const partsResult = await getJson(jobsHttp, `/api/docs-proxy/reception/part/?${new URLSearchParams({ idService: idproduct, nosin: engineNumber })}`);
            const defaults = partsResult?.data || [];
            for (const item of defaults) {
                const partCode = String(item.idproduct || item.IdProduct || item.partNumber || item.Key || '').trim();
                if (!partCode) continue;
                try {
                    const detailPart = await fetchPartDetail(partCode);
                    setData((current) => ({
                        ...current,
                        jobs: current.jobs.map((job, jobIndex) => jobIndex === index ? {
                            ...job,
                            parts: [...(job.parts || []), { id: Date.now() + Math.random(), selected: true, idproduct: partCode, name: detailPart.name, qty: Number(item.qty || 1), available: detailPart.available, het: detailPart.het, discount: 0, qtyMax: detailPart.qtyMax ?? null, blackList: Boolean(detailPart.blackList) }],
                        } : job),
                    }));
                } catch (error) { /* part bawaan yang gagal dimuat dilewati */ }
            }
        } catch (error) {
            toast.error('Gagal memuat detail jasa dari SDMS');
        } finally {
            if (jobId) setDetailLoadingJobs((current) => ({ ...current, [jobId]: false }));
        }
    };

    const searchServices = (job, index, term) => {
        updateJob(index, 'name', term);
        const jobKey = job.id || index;
        const groupId = effectiveGroupId(job);
        if (!groupId || term.trim().length < 3) {
            setServiceOptions((current) => ({ ...current, [jobKey]: [] }));
            return;
        }
        window.clearTimeout(serviceTimers.current[jobKey]);
        serviceTimers.current[jobKey] = window.setTimeout(() => {
            setServiceSearching((current) => ({ ...current, [jobKey]: true }));
            const filterData = JSON.stringify({ 'product.name': term.trim(), vehicleType: vehicleTypeId });
            getJson(jobsHttp, `/api/docs-proxy/reception/ProductCategory/Services/Lov/${groupId}?filterData=${encodeURIComponent(filterData)}&idtypepkb=1`)
                .then((data) => { const results = Array.isArray(data) ? data : []; setServiceOptions((current) => ({ ...current, [jobKey]: results })); if (results.length) setServiceListOpen((current) => ({ ...current, [jobKey]: true })); })
                .catch(() => setServiceOptions((current) => ({ ...current, [jobKey]: [] })))
                .finally(() => setServiceSearching((current) => ({ ...current, [jobKey]: false })));
        }, 350);
    };

    const pickService = (job, index, chosen) => {
        const jobKey = job.id || index;
        const options = serviceOptions[jobKey] || [];
        const term = (job.name || '').trim();
        const match = chosen || options.find((option) => option.Value === term) || options.find((option) => option.Key === term);
        if (!match) return;
        setServiceListOpen((current) => ({ ...current, [jobKey]: false }));
        const groupId = effectiveGroupId(job);
        const displayName = (match.Value || '').includes(' - ') ? match.Value.split(' - ').slice(1).join(' - ') : (match.Value || match.Key);
        updateJob(index, 'name', displayName);
        const serviceCode = String(match.Key || '').trim();
        updateJob(index, 'idproduct', serviceCode);
        enrichJobFromDetail(index, groupId, serviceCode, job.id);
    };

    const fetchPartDetail = async (partCode) => {
        const code = String(partCode || '').trim();
        const detail = await getJson(jobsHttp, `/api/docs-proxy/reception/part/detail?${new URLSearchParams({ idproduct: code, nosin: engineNumber, stsbrompitpart: true })}`) || {};
        return {
            name: detail.nameProduct || detail.name || code,
            het: Number(detail.price || 0),
            available: Number(detail.avs || 0),
            qtyMax: detail.hotline?.qtyMax ?? null,
            blackList: Boolean(detail.hotline?.blackList),
        };
    };

    const searchParts = (jobIndex, partIndex, part, term) => {
        updatePart(jobIndex, partIndex, { name: term });
        const partKey = `${jobIndex}:${partIndex}`;
        if (term.trim().length < 2) {
            setPartOptions((current) => ({ ...current, [partKey]: [] }));
            return;
        }
        window.clearTimeout(partTimers.current[partKey]);
        partTimers.current[partKey] = window.setTimeout(async () => {
            setPartSearching((current) => ({ ...current, [partKey]: true }));
            const token = Date.now();
            partSearchTokens.current[partKey] = token;
            try {
                const data = await getJson(jobsHttp, `/api/docs-proxy/lov/rempart?${new URLSearchParams({ param: term.trim() })}`);
                const results = (Array.isArray(data) ? data : []).slice(0, 10).map((option) => ({ ...option, detailLoading: true }));
                if (partSearchTokens.current[partKey] !== token) return;
                setPartOptions((current) => ({ ...current, [partKey]: results }));
                setPartListOpen((current) => ({ ...current, [partKey]: true }));
                // Perkaya tiap saran dengan stok (Avs) + HET dari part/detail,
                // supaya ketersediaan sudah terlihat saat memilih, bukan sesudahnya.
                await Promise.allSettled(results.map(async (option) => {
                    try {
                        const detail = await fetchPartDetail(option.Key);
                        if (partSearchTokens.current[partKey] !== token) return;
                        setPartOptions((current) => ({
                            ...current,
                            [partKey]: (current[partKey] || []).map((item) => item.Key === option.Key ? { ...item, ...detail, detailLoading: false } : item),
                        }));
                    } catch (error) {
                        if (partSearchTokens.current[partKey] !== token) return;
                        setPartOptions((current) => ({
                            ...current,
                            [partKey]: (current[partKey] || []).map((item) => item.Key === option.Key ? { ...item, detailLoading: false } : item),
                        }));
                    }
                }));
            } catch (error) {
                if (partSearchTokens.current[partKey] === token) setPartOptions((current) => ({ ...current, [partKey]: [] }));
            } finally {
                if (partSearchTokens.current[partKey] === token) setPartSearching((current) => ({ ...current, [partKey]: false }));
            }
        }, 350);
    };

    const pickPart = async (jobIndex, partIndex, part, chosen) => {
        const partKey = `${jobIndex}:${partIndex}`;
        const options = partOptions[partKey] || [];
        const term = (part.name || '').trim();
        const match = chosen || options.find((option) => option.Key === term) || options.find((option) => option.Value === term);
        if (!match) return;
        setPartListOpen((current) => ({ ...current, [partKey]: false }));
        const partCode = String(match.Key || '').trim();
        if (match.het !== undefined && match.available !== undefined && !match.detailLoading) {
            updatePart(jobIndex, partIndex, { idproduct: partCode, name: match.name || partCode, het: match.het, available: match.available, qtyMax: match.qtyMax ?? null, blackList: Boolean(match.blackList) });
            if (match.blackList) toast.error(`Part ${partCode} masuk daftar blacklist SDMS`);
            return;
        }
        setPartDetailLoading((current) => ({ ...current, [partKey]: true }));
        try {
            const detail = await fetchPartDetail(partCode);
            updatePart(jobIndex, partIndex, { idproduct: partCode, name: detail.name, het: detail.het, available: detail.available, qtyMax: detail.qtyMax ?? null, blackList: Boolean(detail.blackList) });
            if (detail.blackList) {
                toast.error(`Part ${partCode} masuk daftar blacklist SDMS`);
            } else {
                const blacklist = await getJson(jobsHttp, `/api/docs-proxy/reception/part/checkItemBlacklist?${new URLSearchParams({ idproduct: partCode })}`);
                const flagged = (blacklist?.data || []).find((item) => item.blackList);
                if (flagged) toast.error(`Part ${match.Key} masuk daftar blacklist SDMS`);
            }
        } catch (error) {
            toast.error('Gagal memuat detail part dari SDMS');
        } finally {
            setPartDetailLoading((current) => ({ ...current, [partKey]: false }));
        }
    };

    const addSuggestedJob = (item) => {
        const name = item.name || item.Name || item.Value || '';
        const idproduct = String(item.idproduct || item.IdProduct || item.Key || '').trim();
        if (!name && !idproduct) return;
        setData((current) => ({
            ...current,
            jobs: [...current.jobs, { id: crypto.randomUUID?.() || Date.now(), group: item.group || item.Group || '', groupId: item.idGroupService || item.IdGroupService || '', idproduct, name, discount: 0, price: Number(item.price || 0), flatRate: Number(item.flatRate || 0), chargeTo: 'Customer', recommended: true, parts: [] }],
        }));
    };

    const suggestedServices = sdmsSuggestions?.service || [];
    const suggestedParts = sdmsSuggestions?.parts || [];

    return (
        <div className="space-y-5">
            {stepLoading && <p className="animate-pulse text-sm text-slate-500">Memuat data SDMS (kelompok jasa & saran pekerjaan)...</p>}
            <div className="grid gap-4 md:grid-cols-2">
                <Field label="Job Suggest (Rekomendasi SA/Mekanik)"><textarea className={inputClass} value={data.jobSuggest} onChange={(e) => setData((current) => ({ ...current, jobSuggest: e.target.value }))} /></Field>
                <Field label="Rekomendasi AI Service"><textarea className={inputClass} value={data.aiRecommendation} onChange={(e) => setData((current) => ({ ...current, aiRecommendation: e.target.value }))} /></Field>
                <Field label="Keluhan"><textarea className={inputClass} value={data.complaint} onChange={(e) => setData((current) => ({ ...current, complaint: e.target.value }))} /></Field>
                <Field label="Informasi Promo"><textarea className={inputClass} value={data.promoInfo} onChange={(e) => setData((current) => ({ ...current, promoInfo: e.target.value }))} /></Field>
            </div>
            {complaintIdeas.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-500">Keluhan dari SDMS:</span>
                    {complaintIdeas.map((idea, ideaIndex) => (
                        <button key={ideaIndex} type="button" onClick={() => setData((current) => ({ ...current, complaint: current.complaint ? `${current.complaint}\n${idea}` : idea }))} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold dark:border-slate-700">{idea}</button>
                    ))}
                </div>
            )}
            {(suggestedServices.length > 0 || suggestedParts.length > 0) && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/40">
                    <p className="text-sm font-semibold text-sky-900 dark:text-sky-200">Saran Pekerjaan</p>
                    {suggestedServices.map((item, itemIndex) => (
                        <div key={itemIndex} className="mt-2 flex items-center justify-between gap-3 text-sm">
                            <span>{item.name || item.Name || item.Value || item.idproduct || item.Key}</span>
                            <button type="button" onClick={() => addSuggestedJob(item)} className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white">+ Tambah</button>
                        </div>
                    ))}
                    {suggestedParts.length > 0 && <p className="mt-2 text-xs text-sky-800 dark:text-sky-300">Part disarankan: {suggestedParts.map((item) => item.name || item.Name || item.Value || item.idproduct || item.Key).filter(Boolean).join(', ')}</p>}
                </div>
            )}
            <div className="flex flex-wrap gap-2"><button type="button" onClick={addJob} className="inline-flex items-center gap-2 rounded-xl bg-success-600 px-3 py-2 text-sm font-semibold text-white"><IconPlus size={16} /> Pekerjaan</button></div>
            {data.jobs.map((job, index) => {
                const jobKey = job.id || index;
                const groupId = effectiveGroupId(job);
                return (
                <div key={job.id || index} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                        <Field label="Kelompok Jasa"><Select value={groupId} onChange={(e) => { const selected = groups.find((group) => String(group.id) === e.target.value); updateJob(index, 'groupId', selected ? selected.id : ''); updateJob(index, 'group', selected ? selected.name : ''); }}><option value="">{groupsLoading ? 'Memuat kelompok...' : 'Pilih kelompok'}</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</Select></Field>
                        <Field label="Nama Jasa">
                            <div className="relative">
                                <Input value={job.name} onChange={(e) => searchServices(job, index, e.target.value)} onFocus={() => { if ((serviceOptions[jobKey] || []).length) setServiceListOpen((current) => ({ ...current, [jobKey]: true })); }} onBlur={() => pickService(job, index)} placeholder={groupId ? 'Cari minimal 3 karakter' : 'Pilih kelompok dulu'} />
                                {serviceSearching[jobKey] && <span className="mt-1 block animate-pulse text-xs text-slate-500">Mencari jasa di SDMS...</span>}
                                {serviceListOpen[jobKey] && (serviceOptions[jobKey] || []).length > 0 && <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">{(serviceOptions[jobKey] || []).map((option) => <li key={option.Key}><button type="button" className="block w-full px-3 py-2 text-left hover:bg-success-50 dark:hover:bg-slate-800" onMouseDown={(e) => e.preventDefault()} onClick={() => pickService(job, index, option)}><span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{(option.Value || '').includes(' - ') ? option.Value.split(' - ').slice(1).join(' - ') : option.Value}</span><span className="block text-xs text-slate-500">{option.Key}</span></button></li>)}</ul>}
                            </div>
                        </Field>
                        <Field label="Disc"><Input type="number" min="0" value={job.discount} onChange={(e) => updateJob(index, 'discount', e.target.value)} /></Field>
                        <Field label="Charge to"><Select value={job.chargeTo} onChange={(e) => updateJob(index, 'chargeTo', e.target.value)}><option>Customer</option><option>Warranty</option><option>Promo</option></Select></Field>
                        <div className="flex items-end justify-between gap-2"><label className="mb-2 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={job.recommended} onChange={(e) => updateJob(index, 'recommended', e.target.checked)} /> Disarankan Mekanik</label><button type="button" onClick={() => removeJob(index)} className="mb-1 rounded-xl p-2 text-red-600"><IconTrash size={18} /></button></div>
                    </div>
                    {detailLoadingJobs[job.id] ? <p className="mt-3 animate-pulse text-xs font-semibold text-slate-500">Memuat harga & flat rate dari SDMS...</p> : <div className="mt-3 grid grid-cols-3 gap-3 text-xs text-slate-500"><span>Harga: <b>{formatRupiah(job.price)}</b></span><span>Diskon: <b>{formatRupiah(job.discount)}</b></span><span>Flat Rate: <b>{job.flatRate || 0}</b></span></div>}
                    <button type="button" onClick={() => addPart(index)} className="mt-4 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold dark:border-slate-700">+ Part</button>
                    {job.parts?.length > 0 && <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="text-xs text-slate-500"><tr><th scope="col"></th><th scope="col" className="text-left">Parts</th><th scope="col">Qty</th><th scope="col">Avs</th><th scope="col">HET</th><th scope="col">Disc</th><th scope="col">Total</th><th scope="col"></th></tr></thead><tbody>{job.parts.map((part, partIndex) => {
                        const total = Math.max(0, Number(part.qty || 0) * Number(part.het || 0) - Number(part.discount || 0));
                        const partKey = `${index}:${partIndex}`;
                        return <tr key={part.id || partIndex}><td><input type="checkbox" checked={part.selected} onChange={(e) => updatePart(index, partIndex, { selected: e.target.checked })} /></td><td><div className="min-w-52"><Input value={part.name} onChange={(e) => searchParts(index, partIndex, part, e.target.value)} onFocus={() => { if ((partOptions[partKey] || []).length) setPartListOpen((current) => ({ ...current, [partKey]: true })); }} onBlur={() => pickPart(index, partIndex, part)} placeholder="Cari kode/nama part" />{partSearching[partKey] && <span className="mt-1 block animate-pulse text-xs text-slate-500">Mencari part di SDMS...</span>}{partListOpen[partKey] && (partOptions[partKey] || []).length > 0 && <ul className="mt-1 max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">{(partOptions[partKey] || []).map((option) => { const namePart = (option.Value || '').includes(' - ') ? option.Value.split(' - ').slice(1).join(' - ') : (option.name || option.Value || ''); return <li key={option.Key}><button type="button" className="block w-full px-3 py-2 text-left hover:bg-success-50 dark:hover:bg-slate-800" onMouseDown={(e) => e.preventDefault()} onClick={() => pickPart(index, partIndex, part, option)}><span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{option.Key} : {namePart}</span><span className="block text-xs text-slate-500">{option.detailLoading ? 'Memuat stok & harga...' : option.het !== undefined ? `Stok: ${option.available ?? 0} \u2022 HET ${formatRupiah(option.het)}${option.blackList ? ' \u2022 BLACKLIST' : ''}` : 'Stok: -'}</span></button></li>; })}</ul>}</div></td><td><Input type="number" min="1" className="w-16 text-center" value={part.qty} onChange={(e) => updatePart(index, partIndex, { qty: e.target.value })} /></td><td className="text-center">{partDetailLoading[partKey] ? <span className="animate-pulse text-xs text-slate-500">Memuat...</span> : part.available}</td><td className="text-right">{partDetailLoading[partKey] ? <span className="animate-pulse text-xs text-slate-500">Memuat...</span> : formatRupiah(part.het)}</td><td><Input type="number" min="0" className="w-24 text-right" value={part.discount} onChange={(e) => updatePart(index, partIndex, { discount: e.target.value })} /></td><td className="text-right">{formatRupiah(total)}</td><td><button type="button" onClick={() => removePart(index, partIndex)} className="p-1 text-red-600"><IconTrash size={16} /></button></td></tr>;
                    })}</tbody></table></div>}
                </div>
                );
            })}
            {!data.jobs.length && <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">Belum ada pekerjaan yang ditambahkan.</div>}
        </div>
    );
}

const minutesToTime = (time, minutes) => {
    if (!time) return '';
    const [hours, mins] = time.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(mins)) return '';
    const total = (hours * 60 + mins + Number(minutes || 0)) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export function EstimateStep({ data, setData }) {
    const setEstimate = (key, value) => setData((current) => ({ ...current, estimate: { ...current.estimate, [key]: value } }));
    const [queueTypes, setQueueTypes] = useState([]);
    const [queueLoading, setQueueLoading] = useState(true);
    const [promotions, setPromotions] = useState([]);
    const estimateHttp = useHttp({});

    // Muatan awal estimasi lewat useHttp. Respons 422 useHttp resolve
    // lewat onError, jadi diubah kembali menjadi penolakan agar catch
    // lama tetap mempertahankan fallback antrean/promo/deposit.
    const getEstimate = async (url) => {
        const data = await estimateHttp.get(url);
        if (data === undefined) throw new Error('Gagal memuat data estimasi SDMS.');
        return data;
    };

    // Jenis antrian asli SDMS + saldo deposit konsumen (bila dealer memakai deposit).
    useEffect(() => {
        let cancelled = false;
        getEstimate('/api/docs-proxy/lov/queueType')
            .then((data) => { if (!cancelled && Array.isArray(data)) setQueueTypes(data); })
            .catch(() => {})
            .finally(() => { if (!cancelled) setQueueLoading(false); });
        // Activity Promotion: daftar asli SDMS + default dealer untuk PKB.
        // SPA SDMS selalu mengirim promo default ini di TabEstimasi;
        // tanpanya reception/pkb/create membalas HTTP 400.
        getEstimate('/api/docs-proxy/master/ActPromotion/getActProm')
            .then((data) => { if (!cancelled && Array.isArray(data)) setPromotions(data); })
            .catch(() => {});
        getEstimate(`/api/docs-proxy/master/ActPromotion/getActPromDefault?${new URLSearchParams({ setting1: 'activity_promotion', setting2: 'PKB' })}`)
            .then((data) => {
                const row = Array.isArray(data?.data) ? data.data[0] : null;
                if (cancelled || !row?.value1code) return;
                setEstimate('actProCode', row.value1code);
                setEstimate('actProDesc', row.value1desc || '');
                if (row.value1desc) setEstimate('promotion', row.value1desc);
            })
            .catch(() => {});
        const idCustomer = data.vehicle?.idCustomer || '';
        if (idCustomer) {
            getEstimate('/api/docs-proxy/part/deposit/GetIsDeposit')
                .then((data) => {
                    if (cancelled || data !== true) return null;
                    return getEstimate(`/api/docs-proxy/part/deposit?${new URLSearchParams({ idcustomer: idCustomer })}`);
                })
                .then((data) => {
                    if (!data || cancelled) return;
                    const rows = Array.isArray(data) ? data : [];
                    const balance = rows.reduce((sum, row) => sum + Number(row.balance ?? row.saldo ?? row.amount ?? row.deposit ?? 0), 0);
                    if (balance > 0) setEstimate('depositBalance', balance);
                })
                .catch(() => {});
        }
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const totalFlatRate = useMemo(() => data.jobs.reduce((sum, job) => sum + Number(job.flatRate || 0), 0), [data.jobs]);

    const serviceRows = useMemo(() => data.jobs.map((job) => ({
        name: job.name || job.group || 'Pekerjaan',
        price: Number(job.price || 0),
        discount: Number(job.discount || 0),
    })), [data.jobs]);
    const partRows = useMemo(() => data.jobs.flatMap((job) => (job.parts || []).filter((part) => part.selected).map((part) => ({
        name: part.name || 'Parts',
        qty: Number(part.qty || 0),
        price: Number(part.het || 0),
        discount: Number(part.discount || 0),
        description: '',
    }))), [data.jobs]);

    const serviceSubtotal = serviceRows.reduce((total, row) => total + Math.max(0, row.price - row.discount), 0);
    const partSubtotal = partRows.reduce((total, row) => total + Math.max(0, row.qty * row.price - row.discount), 0);

    const serviceDiscountPercent = Number(data.estimate.serviceDiscountPercent || 0);
    const partDiscountPercent = Number(data.estimate.partDiscountPercent || 0);
    const estimatedServiceDiscount = Number(data.estimate.serviceDiscount || 0);
    const estimatedPartDiscount = Number(data.estimate.partDiscount || 0);
    const total = Math.max(0, serviceSubtotal - estimatedServiceDiscount + partSubtotal - estimatedPartDiscount);
    const startTime = data.estimate.startTime || data.estimate.registrationTime || '';
    const estimatedFinish = minutesToTime(startTime, data.estimate.estimatedMinutes);

    const updateServiceAmount = (value) => {
        const amount = Number(value || 0);
        setData((current) => ({
            ...current,
            estimate: { ...current.estimate, serviceDiscount: amount, serviceDiscountPercent: serviceSubtotal ? (amount / serviceSubtotal) * 100 : 0 },
        }));
    };
    const updateServicePercent = (value) => {
        const percent = Number(value || 0);
        setData((current) => ({
            ...current,
            estimate: { ...current.estimate, serviceDiscountPercent: percent, serviceDiscount: serviceSubtotal * percent / 100 },
        }));
    };
    const updatePartAmount = (value) => {
        const amount = Number(value || 0);
        setData((current) => ({
            ...current,
            estimate: { ...current.estimate, partDiscount: amount, partDiscountPercent: partSubtotal ? (amount / partSubtotal) * 100 : 0 },
        }));
    };
    const updatePartPercent = (value) => {
        const percent = Number(value || 0);
        setData((current) => ({
            ...current,
            estimate: { ...current.estimate, partDiscountPercent: percent, partDiscount: partSubtotal * percent / 100 },
        }));
    };

    return (
        <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
                <Field label="Jenis Antrian"><Select value={data.estimate.queueTypeId || ''} onChange={(e) => { const selected = queueTypes.find((item) => String(item.Key) === e.target.value); setEstimate('queueTypeId', selected ? selected.Key : ''); setEstimate('queueType', selected ? selected.Value : ''); }}><option value="">{queueLoading ? 'Memuat jenis antrian...' : 'Pilih jenis antrian'}</option>{queueTypes.map((item) => <option key={item.Key} value={item.Key}>{item.Value}</option>)}</Select></Field>
                <Field label="Activity Promotion"><Select value={data.estimate.promotion} onChange={(e) => { const picked = promotions.find((item) => item.description === e.target.value); setEstimate('promotion', e.target.value); setEstimate('actProCode', picked ? picked.id_act_pro : (PROMO_CODE_FALLBACK[e.target.value] || '')); setEstimate('actProDesc', picked ? picked.description : e.target.value); }}>{(promotions.length ? promotions.map((item) => item.description) : ['Non Promotion', 'AHASS Event yang di Develop oleh MD', 'Pit Express', 'Reminder (WA Reminder)', 'Inisiatif Sendiri']).map((desc) => <option key={desc}>{desc}</option>)}</Select></Field>
            </div>
            <section>
                <h3 className="mb-2 font-semibold">Ringkasan Service</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"><table className="w-full text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900"><tr><th scope="col" className="px-3 py-3 text-left">Service</th><th scope="col" className="px-3 py-3 text-right">Harga</th><th scope="col" className="px-3 py-3 text-right">Diskon</th><th scope="col" className="px-3 py-3 text-right">Subtotal</th></tr></thead><tbody className="divide-y divide-slate-200 dark:divide-slate-800">{serviceRows.map((row, index) => <tr key={index}><td className="px-3 py-3">{row.name}</td><td className="px-3 py-3 text-right">{formatRupiah(row.price)}</td><td className="px-3 py-3 text-right">{formatRupiah(row.discount)}</td><td className="px-3 py-3 text-right">{formatRupiah(row.price - row.discount)}</td></tr>)}</tbody></table></div>
                <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 md:grid-cols-3 dark:bg-slate-900"><div className="font-semibold">Subtotal: {formatRupiah(serviceSubtotal)}</div><Field label="Diskon"><Input type="number" min="0" value={estimatedServiceDiscount} onChange={(e) => updateServiceAmount(e.target.value)} /></Field><Field label="Diskon (%)"><Input type="number" min="0" max="100" value={serviceDiscountPercent} onChange={(e) => updateServicePercent(e.target.value)} /></Field></div>
            </section>
            <section>
                <h3 className="mb-2 font-semibold">Ringkasan Parts</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"><table className="w-full text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900"><tr><th scope="col" className="px-3 py-3 text-left">Parts</th><th scope="col" className="px-3 py-3 text-right">Jumlah</th><th scope="col" className="px-3 py-3 text-right">Harga</th><th scope="col" className="px-3 py-3 text-right">Diskon</th><th scope="col" className="px-3 py-3 text-right">Subtotal</th><th scope="col" className="px-3 py-3 text-left">Keterangan</th></tr></thead><tbody className="divide-y divide-slate-200 dark:divide-slate-800">{partRows.map((row, index) => <tr key={index}><td className="px-3 py-3">{row.name}</td><td className="px-3 py-3 text-right">{row.qty}</td><td className="px-3 py-3 text-right">{formatRupiah(row.price)}</td><td className="px-3 py-3 text-right">{formatRupiah(row.discount)}</td><td className="px-3 py-3 text-right">{formatRupiah(row.qty * row.price - row.discount)}</td><td className="px-3 py-3">{row.description || '-'}</td></tr>)}</tbody></table></div>
                <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 md:grid-cols-3 dark:bg-slate-900"><div className="font-semibold">Subtotal: {formatRupiah(partSubtotal)}</div><Field label="Diskon"><Input type="number" min="0" value={estimatedPartDiscount} onChange={(e) => updatePartAmount(e.target.value)} /></Field><Field label="Diskon (%)"><Input type="number" min="0" max="100" value={partDiscountPercent} onChange={(e) => updatePartPercent(e.target.value)} /></Field></div>
            </section>
            <div className="grid gap-4 rounded-xl border border-success-200 bg-success-50 p-4 md:grid-cols-2 dark:border-success-900/40 dark:bg-success-950/20">
                <div><p className="text-sm text-success-800 dark:text-success-300">Estimasi Total Biaya</p><p className="mt-1 text-2xl font-bold text-success-700">{formatRupiah(total)}</p></div>
                <div className="grid grid-cols-2 gap-3"><Field label="Saldo Deposit"><Input type="number" min="0" value={data.estimate.depositBalance} onChange={(e) => setEstimate('depositBalance', e.target.value)} /></Field><Field label="Total DP"><Input type="number" min="0" value={data.estimate.totalDownPayment} onChange={(e) => setEstimate('totalDownPayment', e.target.value)} /></Field></div>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div><Field label="Estimasi Lama Pengerjaan (Menit)"><Input type="number" min="0" value={data.estimate.estimatedMinutes} onChange={(e) => setEstimate('estimatedMinutes', e.target.value)} /></Field>{totalFlatRate > 0 && Number(data.estimate.estimatedMinutes || 0) !== totalFlatRate && <button type="button" onClick={() => setEstimate('estimatedMinutes', totalFlatRate)} className="mt-1 text-xs font-semibold text-success-700">Pakai total flat rate pekerjaan: {totalFlatRate} menit</button>}</div>
                <Field label="Jam Pendaftaran"><Input type="time" value={data.estimate.registrationTime} onChange={(e) => setEstimate('registrationTime', e.target.value)} /></Field>
                <Field label="Estimasi Jam Pengerjaan"><Input type="time" value={startTime} onChange={(e) => setEstimate('startTime', e.target.value)} /></Field>
                <Field label="Estimasi Jam Selesai"><Input type="time" value={estimatedFinish} readOnly /></Field>
                <div className="md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Status Tunggu</span><div className="flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">{['ditunggu', 'ditinggal'].map((mode) => <button type="button" key={mode} onClick={() => setEstimate('waitingMode', mode)} className={`flex-1 rounded-lg px-3 py-2 text-sm capitalize ${data.estimate.waitingMode === mode ? 'bg-slate-900 text-white dark:bg-slate-700' : 'text-slate-600'}`}>{mode}</button>)}</div></div>
                <button type="button" className="mt-6 rounded-xl border border-slate-200 px-3 text-sm font-semibold dark:border-slate-700">+ Transfer Deposit</button>
            </div>
        </div>
    );
}

export function BookingStep({ data, setData }) {
    const setBooking = (key, value) => setData((current) => ({ ...current, booking: { ...current.booking, [key]: value } }));
    const vehicle = data.vehicle || {};
    const [checking, setChecking] = useState(true);
    const [bookingRows, setBookingRows] = useState([]);
    const [bookingComplaint, setBookingComplaint] = useState('');
    const [bookingAmount, setBookingAmount] = useState(null);
    const bookingHttp = useHttp({});

    // Baca booking JSON lewat useHttp. Respons 422 useHttp resolve
    // lewat onError, jadi diubah kembali menjadi penolakan agar catch
    // senyap lama tetap menjalankan fallback-nya. Hanya panggilan
    // berbody JSON yang dimigrasi di bawah; InfoFromBook dan
    // GetReason tetap axios karena hasilnya dipakai sebagai string
    // mentah (GUID booking dan catatan alasan) yang bisa berupa body
    // teks/XML, sedangkan useHttp selalu JSON.parse body respons
    // sehingga string mentah gagal parse dan booking/catatan hilang.
    const getBooking = async (url) => {
        const payload = await bookingHttp.get(url);
        if (payload === undefined) throw new Error('Gagal memuat data booking SDMS.');
        return payload;
    };

    // Cek booking yang menempel pada kendaraan ini di SDMS (Info Booking):
    // InfoFromBook mencari booking dari nomor polisi, sisanya melengkapi
    // alasan, keluhan saat booking, dan status booking brompit.
    useEffect(() => {
        let cancelled = false;
        const plateNumber = vehicle.plateNumber || '';
        const engineNumber = vehicle.engineNumber || '';
        const idVehicle = vehicle.idVehicle || '';
        const finish = () => { if (!cancelled) setChecking(false); };
        if (!plateNumber && !engineNumber) { setChecking(false); return undefined; }

        const jobs = [];
        if (plateNumber) {
            jobs.push(axios.get('/api/docs-proxy/booking/BookingSlot/InfoFromBook', { params: { vehiclenumber: plateNumber } })
                .then(async (response) => {
                    if (cancelled) return;
                    const bookingId = typeof response.data === 'string' ? response.data : '';
                    if (!bookingId || bookingId === '00000000-0000-0000-0000-000000000000') return;
                    setData((current) => ({ ...current, booking: { ...current.booking, found: true, bookingNumber: bookingId } }));
                    try {
                        const detail = await getBooking(`/api/docs-proxy/booking/BookingSlot/InfoBookEst?${new URLSearchParams({ idbooking: bookingId })}`);
                        if (!cancelled && Array.isArray(detail)) setBookingRows(detail);
                    } catch (error) { /* detail booking gagal dimuat, nomor booking tetap tampil */ }
                })
                .catch(() => {}));
        }
        if (idVehicle) {
            jobs.push(axios.get('/api/docs-proxy/booking/BookingSlot/GetReason', { params: { idvehicle: idVehicle } })
                .then((response) => {
                    if (cancelled || typeof response.data !== 'string' || !response.data) return;
                    setData((current) => ({ ...current, booking: { ...current.booking, notes: current.booking.notes || response.data } }));
                })
                .catch(() => {}));
        }
        if (engineNumber) {
            jobs.push(getBooking(`/api/docs-proxy/booking/brompit/lamentation?${new URLSearchParams({ idmachine: engineNumber })}`)
                .then((result) => {
                    if (cancelled) return;
                    const payload = result?.Data ?? result?.data ?? null;
                    if (!payload) return;
                    const text = typeof payload === 'string' ? payload : (payload.Lamentation || payload.lamentation || payload.complaint || payload.Keluhan || '');
                    if (text) setBookingComplaint(text);
                })
                .catch(() => {}));
            jobs.push(getBooking(`/api/docs-proxy/booking/brompit/GetDataBookingAmount/${encodeURIComponent(engineNumber)}`)
                .then((result) => {
                    if (cancelled) return;
                    const amount = result?.Data ?? result?.data ?? result;
                    if (typeof amount === 'number') setBookingAmount(amount);
                })
                .catch(() => {}));
        }
        Promise.allSettled(jobs).then(finish);
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="space-y-4">
            {checking && <p className="text-sm text-slate-500">Memeriksa booking di SDMS...</p>}
            {bookingComplaint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900 dark:bg-amber-950/40"><p className="font-semibold text-amber-900 dark:text-amber-200">Keluhan saat booking</p><p className="mt-1 whitespace-pre-line">{bookingComplaint}</p></div>}
            {typeof bookingAmount === 'number' && bookingAmount > 0 && <p className="text-sm text-slate-500">Jumlah booking tercatat di SDMS: <b>{formatRupiah(bookingAmount)}</b></p>}
            {bookingRows.length > 0 && <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><p className="text-sm font-semibold">Detail estimasi booking dari SDMS</p><ul className="mt-2 space-y-1 text-sm">{bookingRows.map((row, rowIndex) => <li key={rowIndex} className="flex items-center justify-between gap-3"><span>{row.name || row.Name || row.serviceName || row.ServiceName || row.description || row.Description || 'Item booking'}</span><span>{formatRupiah(Number(row.price ?? row.Price ?? row.amount ?? row.Amount ?? 0))}</span></li>)}</ul></div>}
            {data.booking.found ? <div className="grid gap-4 rounded-xl border border-slate-200 p-5 md:grid-cols-2 dark:border-slate-800"><Field label="Nomor Booking"><Input value={data.booking.bookingNumber} onChange={(e) => setBooking('bookingNumber', e.target.value)} /></Field><Field label="Tanggal Booking"><Input type="date" value={data.booking.date} onChange={(e) => setBooking('date', e.target.value)} /></Field><Field label="Nama Pelanggan"><Input value={data.booking.customerName} onChange={(e) => setBooking('customerName', e.target.value)} /></Field><Field label="No Handphone"><Input value={data.booking.phone} onChange={(e) => setBooking('phone', e.target.value)} /></Field><Field label="Catatan" className="md:col-span-2"><textarea className={inputClass} value={data.booking.notes} onChange={(e) => setBooking('notes', e.target.value)} /></Field></div> : !checking && <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700"><p className="font-semibold text-slate-700 dark:text-slate-200">Tidak ada informasi booking</p><p className="mt-1 text-sm text-slate-500">PKB tetap dapat diselesaikan tanpa booking.</p></div>}
        </div>
    );
}

export default function PkbCreateForm({
    initialValue = {},
    mode = 'create',
    saving = false,
    qrAgent = {},
    onSave,
    onSaveAndPrint,
    onPrint,
}) {
    const [activeStep, setActiveStep] = useState(0);
    const [data, setData] = useState(() => initialData(initialValue));
    const [errors, setErrors] = useState({});

    useEffect(() => {
        setData(initialData(initialValue));
    }, [initialValue]);

    useEffect(() => {
        setData((current) => {
            if (!current.carrier.sameAsOwner) return current;
            return {
                ...current,
                carrier: {
                    ...current.carrier,
                    name: current.owner.name,
                    address: current.owner.address,
                    phone1: current.owner.phone1,
                    phone2: current.owner.phone2,
                    province: current.owner.province,
                    city: current.owner.city,
                    district: current.owner.district,
                    village: current.owner.village,
                },
            };
        });
    }, [data.owner, data.carrier.sameAsOwner]);

    // --- Step 6 (CAD): checklist + opsi picker dimuat lebih awal ---
    // Begitu tipe kendaraan terpilih di Step 1, template CAD
    // (getdatatemplate) dan opsi part per baris (lov/RemPartAvailable)
    // dimuat di latar selama pengguna mengisi langkah lain, supaya
    // Step 6 langsung siap. Baris mentah template disimpan untuk
    // menyusun payload Save and Print persis model SDMS.
    const [lovByPart, setLovByPart] = useState({});
    const [cadRawRows, setCadRawRows] = useState([]);
    const [cadLoading, setCadLoading] = useState(false);
    const [lovLoading, setLovLoading] = useState(false);
    const [cadMpmId, setCadMpmId] = useState('');
    const [cadSaving, setCadSaving] = useState(false);
    const [finalSaving, setFinalSaving] = useState(false);
    const [createdPkb, setCreatedPkb] = useState(null);
    const [finalError, setFinalError] = useState(null);
    const [cancellingPkb, setCancellingPkb] = useState(false);
    const cadLoadKeyRef = useRef('');
    const cadTypeCode = data.vehicle?.vehicleTypeId || '';
    const cadHttp = useHttp({});
    const finalHttp = useHttp({});

    // Baca CAD lewat useHttp. Respons 422 useHttp resolve lewat
    // onError, jadi diubah kembali menjadi penolakan agar catch lama
    // tetap mempertahankan baris bawaan/opsi kosong. Cabang string
    // JSON di bawah dipertahankan: useHttp mem-parse body sekali,
    // jadi body JSON ter-encode ganda tiba sebagai string persis
    // seperti jalur Axios lama; body XML/non-JSON gagal parse di
    // useHttp dan masuk catch yang sama.
    const getCad = async (url) => {
        const data = await cadHttp.get(url);
        if (data === undefined) throw new Error('Gagal memuat data CAD SDMS.');
        return data;
    };

    useEffect(() => {
        if (!cadTypeCode || cadLoadKeyRef.current === cadTypeCode) return;
        cadLoadKeyRef.current = cadTypeCode;
        let cancelled = false;
        (async () => {
            setCadLoading(true);
            setLovByPart({});
            setCadRawRows([]);
            setCadMpmId('');
            try {
                const responseData = await getCad(`/api/docs-proxy/reception/Cad/getdatatemplate?${new URLSearchParams({ idvehicle: cadTypeCode })}`);
                const payload = typeof responseData === 'string' ? JSON.parse(responseData) : responseData;
                const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.Result) ? payload.Result : []);
                if (!cancelled && rows.length) {
                    setCadRawRows(rows);
                    setData((current) => {
                        const previous = new Map((current.cad || []).map((row) => [row.part, row]));
                        return { ...current, cad: rows.map((row) => mapCadRow(row, previous)) };
                    });
                    setLovLoading(true);
                    const entries = await Promise.all(rows.filter((row) => row.category).map(async (row) => {
                        const partName = row.partdescription || row.idpart || row.idcadproduct || '';
                        try {
                            const resData = await getCad(`/api/docs-proxy/lov/RemPartAvailable?${new URLSearchParams({ param: '', vehicleType: cadTypeCode, idcategory: row.category })}`);
                            const payloadLov = typeof resData === 'string' ? JSON.parse(resData) : resData;
                            const list = Array.isArray(payloadLov) ? payloadLov : (Array.isArray(payloadLov?.Result) ? payloadLov.Result : []);
                            return [partName, list.map((item) => {
                                const label = String(item?.Value ?? '').trim();
                                const code = String(item?.Key ?? label.split(' - ')[0] ?? '').trim();
                                const splitAt = label.indexOf(' - ');
                                return { code, name: splitAt > 0 ? label.slice(splitAt + 3).trim() : '' };
                            }).filter((option) => option.code)];
                        } catch {
                            return [partName, []];
                        }
                    }));
                    if (!cancelled && entries.length) setLovByPart(Object.fromEntries(entries));
                }
            } catch {
                // Abaikan: baris bawaan formulir tetap tampil.
            } finally {
                if (!cancelled) { setCadLoading(false); setLovLoading(false); }
            }
        })();
        return () => { cancelled = true; };
    }, [cadTypeCode]);

    // Save and Print CAD persis alur SDMS: (1) POST
    // reception/Cad/insertNewCustomer mendaftarkan draf (TabKendaraan +
    // TabDataKonsumen disusun dari Step 1-2), (2) POST
    // reception/Cad/insertCadPrint membuat record CAD dan membalas
    // idmpmcad, (3) PDF print_CAD/CetakCAD dibuka untuk dicetak.
    // Kode part terpilih dikirim sebagai singleValuePart berbentuk
    // OBJEK { Key, Value } seperti model SDMS, string kode polos
    // membuat server SDMS membalas HTTP 500.
    const buildCadDraft = () => {
        const v = data.vehicle || {};
        const o = data.owner || {};
        const c = data.carrier || {};
        const fuelMap = { '0': '0', '1/4': '0.25', '1/2': '0.5', '3/4': '0.75', Full: '1' };
        const numOrNull = (value) => {
            const n = Number(value);
            return value === '' || value == null || Number.isNaN(n) ? null : n;
        };
        return {
            IsDGI: false,
            NoWorkOrderDGI: null,
            IdPkb: null,
            IdTypePkb: 1,
            idcustomer: null,
            idvehicle: v.idVehicle || '',
            TabKendaraan: {
                idVehicle: v.idVehicle || '',
                noPolice: v.plateNumber || '',
                noMachine: v.engineNumber || '',
                noChasis: v.chassisNumber || '',
                idVehicleType: v.vehicleTypeId || '',
                nameVehicleType: v.vehicleType || '',
                idColor: numOrNull(v.colorId),
                nameColor: v.color || '',
                yearManufactured: numOrNull(v.assemblyYear),
                dealer: v.purchaseDealer || '',
                dateBuy: v.purchaseDate || null,
                noServiceBook: v.serviceBookNumber || '',
                lastKilometer: Number(v.previousOdometer) || 0,
                fuel: fuelMap[v.fuelIndicator] || '0.5',
                kilometer: v.odometer === '' || v.odometer == null ? '' : String(v.odometer),
                lastKilometerKpb: 0,
                idPembawa: c.idParty || null,
                customerType: v.customerType || 'Old',
                idcustomer: v.idCustomer || '',
                isFormValid: true,
                IdTwoDigitMotor: v.twoDigitMotor || '',
                name1: o.name || '',
                name2: '',
                personalidnumber: v.customerNik || o.nik || '',
                isMarketTreatment: false,
                isInternalPUD: true,
                isEdit: false,
                isQRCodeInput: Boolean(v.qrCode),
                QRCode: v.qrCode || '',
                idkoreksi: '',
                serialnumber: [],
                idparrol: null,
                dealerObj: { id: null, name: null, Key: null, Value: null },
                description: v.typeDescription || '',
                marketName: v.typeMarketName || '',
                idVehide: v.idVehide || '',
            },
            TabDataKonsumen: {
                idCustomer: o.idCustomer || v.idCustomer || '',
                name1: o.name || '',
                name2: '',
                dtob: o.birthDate || null,
                taxIdNumber: null,
                cellphone1: o.phone1 || '',
                cellphone2: o.phone2 || '',
                privatemail: o.email || '',
                status: 0,
                personalidnumber: o.nik || '',
                CustType: numOrNull(o.consumerCategory),
                address1: o.address || '',
                address2: '',
                province: o.province || '',
                city: o.city || '',
                district: o.district || '',
                village: o.village || '',
                amount: null,
                idSosmed: null,
                typeParty: 0,
                npwp: o.npwp || null,
                username: null,
                Sosmed: null,
                isCarrierEqualsCustomer: Boolean(c.sameAsOwner),
                isEdit: false,
                isPerson: true,
                pembawa: {
                    idCarrier: 1,
                    idParty: c.idParty || null,
                    carrierName1: c.name || '',
                    carrierName2: '',
                    address1: c.address || '',
                    address2: '',
                    cellphone1: c.phone1 || '',
                    cellphone2: c.phone2 || '',
                    personalIdNumber: null,
                    province: c.province || '',
                    city: c.city || '',
                    district: c.district || '',
                    village: c.village || '',
                    idreltyp: numOrNull(c.relationship),
                    idreason: numOrNull(c.visitReason),
                },
                document: [],
                isChangePembawa: false,
                customerType: v.customerType || 'Old',
            },
            TabPekerjaan: { IdBooking: null, Lamentation: null, services: [], idPkbJobReturn: null },
            IdQueue: null,
            TabEstimasi: null,
            qrCode: null,
        };
    };

    // Pengecualian Axios tertulis (Paket C): tulis CAD/PKB di bawah
    // (insertNewCustomer, insertCadPrint, pkb/create) dan cancel tetap
    // axios karena paritas useHttp tidak lengkap. Toast dan panel error
    // final menampilkan message/Message, status, dan body error server
    // untuk semua non-2xx, sedangkan respons 422 useHttp hanya
    // meneruskan errors lewat onError dan membuang message tingkat
    // atas, status, serta body-nya; proxy meneruskan status/body SDMS
    // apa adanya sehingga 422 dari SDMS tidak bisa dikesampingkan.
    // insertCadPrint juga bisa membalas GUID sebagai string mentah,
    // sedangkan useHttp selalu JSON.parse body respons sehingga string
    // mentah gagal parse dan CAD yang tersimpan dilaporkan gagal.
    const saveCadAndPrint = async () => {
        if (cadSaving) return;
        if (!cadRawRows.length) {
            toast.error('Checklist CAD belum termuat dari SDMS, tunggu sebentar lalu coba lagi');
            return;
        }
        setCadSaving(true);
        try {
            await axios.post('/api/docs-proxy/reception/Cad/insertNewCustomer', buildCadDraft());
            const cad = (data.cad || []).map((row, index) => {
                const raw = cadRawRows[index] || {};
                const options = lovByPart[row.part] || [];
                const lov = options.map((option) => ({
                    Key: option.code,
                    Value: option.name ? `${option.code} - ${option.name}` : option.code,
                }));
                const picked = row.partCode
                    ? options.find((option) => option.code === row.partCode)
                    : null;
                return {
                    ...raw,
                    reason: raw.reason ?? '',
                    singleValuePart: row.partCode
                        ? { Key: row.partCode, Value: picked && picked.name ? `${picked.code} - ${picked.name}` : row.partCode }
                        : '',
                    lovParts: lov,
                    noPartsAvailable: lov.length === 0,
                    aiRecommendations: raw.aiRecommendations ?? [],
                    selectedValueOk: row.condition === 'OK' ? 'ok' : row.condition === 'Not OK' ? 'notOk' : 'warning',
                };
            });
            const payload = {
                customer: data.vehicle.idCustomer || '',
                idvehicle: data.vehicle.idVehicle || '',
                cad,
            };
            if (cadMpmId) payload.idmpmcad = cadMpmId;
            const res = await axios.post('/api/docs-proxy/reception/Cad/insertCadPrint', payload);
            const guid = typeof res.data === 'string' ? res.data.replace(/"/g, '') : (res.data?.idmpmcad || '');
            if (!guid) throw new Error('ID CAD tidak diterima dari SDMS');
            setCadMpmId(guid);
            toast.success('CAD tersimpan di SDMS, membuka PDF...');
            window.open(`/api/docs-proxy/print_CAD/CetakCAD?idmpmcad=${encodeURIComponent(guid)}`, '_blank');
        } catch (error) {
            toast.error(error.response?.data?.message || error.response?.data?.Message || 'Gagal menyimpan CAD ke SDMS');
        } finally {
            setCadSaving(false);
        }
    };

    // Simpan final PKB ke SDMS (POST reception/pkb/create): payloadnya
    // amplop yang sama dengan draf CAD, diisi TabPekerjaan dari Step 7,
    // TabEstimasi dari Step 8, TabLcr dari Step 3 dan idmpmcad dari hasil
    // Save and Print CAD. Bentuk payload meniru persis rekaman alur simpan
    // SDMS sendiri (HAR 2026-12-08, PKB terbit C1002-PKB-2026-...).
    const buildFinalPayload = async () => {
        const draft = buildCadDraft();
        let groups = [];
        try {
            // Muat ulang kelompok jasa lewat useHttp, endpoint yang sama
            // dengan muatan awal langkah Pekerjaan. Semua kegagalan
            // (422, non-422, body non-JSON, jaringan) masuk catch diam
            // yang sama seperti axios, jadi fallback-nya identik.
            const result = await getJson(finalHttp, `/api/docs-proxy/reception/GroupService?km=${data.vehicle.odometer || ''}$dtpurchase=${data.vehicle.purchaseDate ? new Date(data.vehicle.purchaseDate).toString() : ''}&typepkb=1`);
            groups = Array.isArray(result?.Result) ? result.Result : [];
        } catch (error) { /* kelompok jasa gagal dimuat: groupId dari job dipakai apa adanya */ }
        const groupIdOf = (job) => {
            if (job.groupId) return Number(job.groupId);
            const found = groups.find((group) => group.name === job.group);
            return found ? Number(found.id) : null;
        };
        const jobs = (data.jobs || []).filter((job) => job.idproduct);
        const services = jobs.map((job) => ({
            idproduct: String(job.idproduct || '').trim(),
            isSuggestedByMechanic: Boolean(job.recommended),
            idGroupService: groupIdOf(job),
            percent: 0,
            idHappyHour: null,
            idMarketTreatment: null,
            parts: (job.parts || []).filter((part) => part.selected && part.idproduct).map((part) => ({
                idproduct: String(part.idproduct || '').trim(),
                idPkbService: null,
                IdPkbPart: null,
                percent: 0,
                qty: Number(part.qty) || 1,
                isClaimHotline: false,
                isMarketTreatment: null,
                isDefaultPart: false,
                discount: Number(part.discount) || null,
                hotline: { itemId: String(part.idproduct || '').trim(), itemName: part.name || '', blackList: Boolean(part.blackList), qtyMax: part.qtyMax ?? null, EtaAwal: null, discontinue: 'No' },
                novoucher: null,
            })),
            discount: Number(job.discount) || null,
            insurancePrice: null,
            idgroupservicepolis: null,
        }));
        const est = data.estimate || {};
        const servicesSubtotal = jobs.reduce((sum, job) => sum + (Number(job.price) || 0) - (Number(job.discount) || 0), 0);
        const partsSubtotal = jobs.reduce((sum, job) => sum + (job.parts || []).filter((part) => part.selected).reduce((partSum, part) => partSum + (Number(part.qty) || 0) * (Number(part.het) || 0) - (Number(part.discount) || 0), 0), 0);
        const serviceDiscountAmount = Number(est.serviceDiscountPercent) > 0 ? Math.round(servicesSubtotal * Number(est.serviceDiscountPercent) / 100) : (Number(est.serviceDiscount) || 0);
        const partDiscountAmount = Number(est.partDiscountPercent) > 0 ? Math.round(partsSubtotal * Number(est.partDiscountPercent) / 100) : (Number(est.partDiscount) || 0);
        const toSeconds = (value) => { const [hours, minutes] = String(value || '').split(':').map(Number); return (hours || 0) * 3600 + (minutes || 0) * 60; };
        const nowDate = new Date();
        const nowSeconds = nowDate.getHours() * 3600 + nowDate.getMinutes() * 60;
        const startSeconds = toSeconds(est.startTime || est.registrationTime) || nowSeconds;
        const registerSeconds = toSeconds(est.registrationTime) || nowSeconds;
        const duration = Number(est.estimatedMinutes) || 30;
        const geo = await resolveSdmsGeo();
        return {
            ...draft,
            idcustomer: data.vehicle.idCustomer || null,
            TabLcr: {
                kesediaankonsumen: '0',
                kesediaankonsumenlabel: data.lcr?.customerAvailability || '',
                alasantidakbersedia: '0',
                alasantidakbersedialabel: data.lcr?.rejectionReason || '',
                hasilpengecekan: '0',
                hasilpengecekanlabel: data.lcr?.inspectionResult || '',
            },
            TabPekerjaan: {
                IdBooking: data.booking?.found ? (data.booking.bookingNumber || null) : null,
                services,
                idPkbJobReturn: null,
            },
            IdQueue: est.queueTypeId ? Number(est.queueTypeId) : null,
            TabEstimasi: {
                DepositCust: Number(est.depositBalance) || 0,
                EstimatedPrice: Math.max(0, servicesSubtotal - serviceDiscountAmount + partsSubtotal - partDiscountAmount),
                IsAwaited: true,
                DurationEstimation: duration,
                RegisterTime: registerSeconds,
                StartTimeEstimation: startSeconds,
                EndTimeEstimation: startSeconds + duration * 60,
                id_act_pro: est.actProCode || PROMO_CODE_FALLBACK[est.promotion] || null,
                act_pro_desc: est.actProDesc || est.promotion || null,
                DiscountHeaderPart: partDiscountAmount,
                DiscountHeaderService: serviceDiscountAmount,
            },
            // Objek qrCode WAJIB selalu dikirim (meniru SPA SDMS): create
            // membalas HTTP 400 bila qrCode null, walau kode QR-nya kosong.
            qrCode: {
                num_frame: data.vehicle.chassisNumber || '',
                num_engine: data.vehicle.engineNumber || '',
                code: data.vehicle.qrCode || '',
                funloccode: SDMS_DEALER_CODE,
                documentno: 'PKB',
                lat: geo.lat,
                lng: geo.lng,
                activitydescription: 'PKB',
                usertype: 'Front Desk PKB',
                flag: 'IN',
                agentfrom: SDMS_DEALER_CODE,
                agentto: SDMS_DEALER_CODE,
                datetime: new Date().toISOString(),
                funloccodeto: SDMS_DEALER_CODE,
            },
            isdigital: 0,
            deposit: [],
            claimcheckin: {},
            idmpmcad: cadMpmId || null,
        };
    };

    const saveFinalPkb = async () => {
        if (finalSaving || createdPkb) return;
        if (!(data.jobs || []).some((job) => job.idproduct)) {
            toast.error('Isi minimal satu pekerjaan di Step 7 dulu sebelum simpan final');
            return;
        }
        setFinalSaving(true);
        setFinalError(null);
        let payload = null;
        try {
            const draftResponse = await axios.post('/api/docs-proxy/reception/Cad/insertNewCustomer', buildCadDraft());
            payload = await buildFinalPayload();
            // Respons insertNewCustomer memuat GUID pembawa terdaftar di
            // SDMS; create membalas HTTP 400 bila idPembawa/idParty kosong,
            // jadi pakai GUID dari respons bila form belum memilikinya.
            const resolvedCarrierId = draftResponse.data?.TabDataKonsumen?.pembawa?.idParty || null;
            if (resolvedCarrierId) {
                if (!payload.TabKendaraan.idPembawa) payload.TabKendaraan.idPembawa = resolvedCarrierId;
                if (!payload.TabDataKonsumen.pembawa.idParty) payload.TabDataKonsumen.pembawa.idParty = resolvedCarrierId;
            }
            const res = await axios.post('/api/docs-proxy/reception/pkb/create', payload);
            const responseData = res.data?.ResponseData || {};
            const idPkb = responseData.IdPkb || responseData.idpkb || null;
            if (!idPkb) {
                setFinalError({ message: res.data?.ResponseMessage || 'SDMS tidak mengembalikan IdPkb', status: res.status, payload, response: res.data });
                toast.error(res.data?.ResponseMessage || 'SDMS tidak mengembalikan IdPkb');
                return;
            }
            const message = res.data?.ResponseMessage || '';
            setCreatedPkb({
                idPkb,
                guid: responseData.guid || '',
                noPkb: responseData.reportHeader?.nopkb || '',
                note: message && !/^Save Data\(s\) Success\.?$/i.test(message.trim()) ? message : '',
                cancelled: false,
            });
            toast.success(`PKB terbit di SDMS${responseData.reportHeader?.nopkb ? `: ${responseData.reportHeader.nopkb}` : ''}`);
        } catch (error) {
            const message = error.response?.data?.message || error.response?.data?.Message || error.message || 'Gagal menyimpan PKB ke SDMS';
            setFinalError({ message, status: error.response?.status || null, payload, response: error.response?.data ?? null });
            toast.error(message);
        } finally {
            setFinalSaving(false);
        }
    };

    // Tetap axios: pengecualian tertulis yang sama dengan tulis
    // CAD/PKB di atas (message server pada 422 hilang di useHttp).
    const cancelFinalPkb = async () => {
        if (!createdPkb || createdPkb.cancelled || cancellingPkb) return;
        setCancellingPkb(true);
        try {
            await axios.put('/api/docs-proxy/reception/pkb/cancel', { IdPkb: createdPkb.idPkb, Reason: null });
            setCreatedPkb((current) => ({ ...current, cancelled: true }));
            toast.success('PKB dibatalkan di SDMS');
        } catch (error) {
            toast.error(error.response?.data?.message || error.response?.data?.Message || 'Gagal membatalkan PKB di SDMS');
        } finally {
            setCancellingPkb(false);
        }
    };

    const steps = [
        { title: 'Data Kendaraan', component: VehicleStep },
        { title: 'Data Konsumen', component: ConsumerStep },
        { title: 'LCR', component: LcrStep },
        { title: 'Riwayat Service', component: ServiceHistoryStep },
        { title: 'Suggest Pekerjaan', component: SuggestionStep },
        { title: 'CAD', component: CadStep },
        { title: 'Pekerjaan', component: JobsStep },
        { title: 'Estimasi', component: EstimateStep },
        { title: 'Info Booking', component: BookingStep },
    ];

    const collectErrors = (step) => {
        const nextErrors = {};
        (requiredFields[step] || []).forEach(([path, label]) => {
            if (getPath(data, path) === '' || getPath(data, path) === null || getPath(data, path) === undefined) {
                nextErrors[path] = `${label} wajib diisi`;
            }
        });
        if (step === 2) {
            // Mengikuti SDMS: Kesediaan selalu wajib; Alasan hanya bila
            // Tidak Bersedia; Tanggal Booking hanya bila Di Cek di Lain
            // Waktu; Hasil Pengecekan tidak diwajibkan.
            if (!data.lcr.customerAvailability) nextErrors['lcr.customerAvailability'] = 'Kesediaan Customer Check wajib dipilih';
            if (data.lcr.customerAvailability === 'Tidak Bersedia' && !data.lcr.rejectionReason) nextErrors['lcr.rejectionReason'] = 'Alasan Tidak Bersedia wajib dipilih';
            if (data.lcr.customerAvailability === 'Bersedia Di Cek di Lain Waktu' && !data.lcr.bookingDate) nextErrors['lcr.bookingDate'] = 'Tanggal Booking wajib dipilih';
        }
        return nextErrors;
    };

    const validateStep = (step) => {
        const nextErrors = collectErrors(step);
        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    // Temuan 9.2, saat submit, validasi semua langkah yang punya field
    // wajib (0 kendaraan, 1 pemilik/pembawa, 2 LCR), bukan hanya langkah
    // yang sedang aktif. Kalau ada yang kosong, lompat ke langkah pertama
    // yang bermasalah supaya user langsung melihat field-nya.
    const validateAllSteps = () => {
        const allErrors = {};
        let firstInvalidStep = null;
        [0, 1, 2].forEach((step) => {
            const stepErrors = collectErrors(step);
            if (Object.keys(stepErrors).length > 0 && firstInvalidStep === null) firstInvalidStep = step;
            Object.assign(allErrors, stepErrors);
        });
        setErrors(allErrors);
        if (firstInvalidStep !== null) setActiveStep(firstInvalidStep);
        return Object.keys(allErrors).length === 0;
    };

    const applySuggestionsToJobs = () => {
        const selected = (data.suggestions || []).filter((item) => item.selected);
        if (!selected.length) return;
        setData((current) => ({
            ...current,
            jobs: [
                ...current.jobs,
                ...selected.map((item) => ({
                    id: `suggestion-${item.id || item.name}-${Date.now()}`,
                    group: item.group || 'PAKET LENGKAP',
                    name: item.name,
                    discount: 0,
                    price: Number(item.price || 0),
                    flatRate: Number(item.flatRate || 0),
                    chargeTo: 'Customer',
                    recommended: true,
                    parts: item.parts || [],
                })),
            ],
        }));
    };

    // Pesan error validasi langsung hilang begitu field-nya diperbaiki.
    // Sebelumnya errors hanya dihitung ulang saat Next/submit ditekan,
    // jadi pesan lama tetap tampil walau field sudah benar (perilaku lama
    // di semua step). Hanya berjalan bila sudah ada error, supaya mengetik
    // pertama kali tidak memicu validasi; dan setErrors fungsional dengan
    // penjaga "same" supaya tidak ada render berulang.
    useEffect(() => {
        setErrors((current) => {
            if (Object.keys(current).length === 0) return current;
            const nextErrors = {};
            [0, 1, 2].forEach((step) => Object.assign(nextErrors, collectErrors(step)));
            const same =
                Object.keys(nextErrors).length === Object.keys(current).length &&
                Object.keys(nextErrors).every((key) => current[key] === nextErrors[key]);
            return same ? current : nextErrors;
        });
    }, [data]);

    const goNext = () => {
        if (!validateStep(activeStep)) return;
        if (activeStep === 4) applySuggestionsToJobs();
        setActiveStep((current) => Math.min(steps.length - 1, current + 1));
    };

    // Lompat ke langkah depan hanya bila semua langkah sebelumnya valid;
    // langkah lampau selalu bebas dibuka. Gagal: berhenti di langkah
    // pertama yang bermasalah dengan errornya tampil, bukan diam saja.
    const goToStep = (index) => {
        if (index <= activeStep) { setActiveStep(index); return; }
        const allErrors = {};
        let firstInvalidStep = null;
        for (let step = 0; step < index; step += 1) {
            const stepErrors = collectErrors(step);
            if (Object.keys(stepErrors).length > 0 && firstInvalidStep === null) firstInvalidStep = step;
            Object.assign(allErrors, stepErrors);
        }
        setErrors(allErrors);
        setActiveStep(firstInvalidStep ?? index);
    };

    const submitPkb = () => {
        if (finalSaving) return;
        if (!validateAllSteps()) return;
        if (mode === 'edit') { onSave?.(data, mode); return; }
        saveFinalPkb();
    };

    const ActiveComponent = steps[activeStep].component;

    // Ringkasan langkah terakhir dari data yang sudah diisi, supaya
    // simpan final tidak dilakukan tanpa meninjau ulang. Hanya baca data.
    const summaryJobs = data.jobs || [];
    const summaryServiceTotal = summaryJobs.reduce((sum, job) => sum + Math.max(0, Number(job.price || 0) - Number(job.discount || 0)), 0);
    const summaryPartTotal = summaryJobs.flatMap((job) => (job.parts || []).filter((part) => part.selected))
        .reduce((sum, part) => sum + Math.max(0, Number(part.qty || 0) * Number(part.het || 0) - Number(part.discount || 0)), 0);
    const summaryTotal = Math.max(0, summaryServiceTotal - Number(data.estimate.serviceDiscount || 0)
        + summaryPartTotal - Number(data.estimate.partDiscount || 0));
    const summaryRows = [
        ['Pelanggan', data.owner.name || '-'],
        ['Pembawa', data.carrier.name || '-'],
        ['Kendaraan', [data.vehicle.plateNumber, data.vehicle.vehicleType].filter(Boolean).join(' - ') || '-'],
        ['Kilometer', data.vehicle.odometer === '' || data.vehicle.odometer == null ? '-' : `${Number(data.vehicle.odometer).toLocaleString('id-ID')} km`],
        ['Pekerjaan', summaryJobs.length ? summaryJobs.map((job) => job.name || job.group).filter(Boolean).join(', ') : 'Belum ada pekerjaan dipilih'],
        ['Estimasi total', formatRupiah(summaryTotal)],
    ];

    return (
        <div className="space-y-5">
            <nav className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950" aria-label="Langkah wizard PKB">
                <ol className="flex min-w-max gap-1">
                    {steps.map((step, index) => (
                        <li key={step.title}>
                            <button type="button" onClick={() => goToStep(index)} aria-current={index === activeStep ? 'step' : undefined}
                                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${index === activeStep ? 'bg-success-600 text-white shadow-sm' : index < activeStep ? 'bg-success-50 text-success-700 dark:bg-success-950/30 dark:text-success-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900'}`}>
                                <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${index === activeStep ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'}`}>{index < activeStep ? <IconCheck size={12} /> : index + 1}</span>
                                {step.title}
                            </button>
                        </li>
                    ))}
                </ol>
            </nav>

            {finalError && !createdPkb && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <p className="font-bold">Simpan ke SDMS gagal{finalError.status ? ` (HTTP ${finalError.status})` : ''}</p>
                <p className="mt-0.5 text-xs opacity-90">{finalError.message}</p>
                <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-semibold">Detail teknis (payload yang dikirim & respons SDMS)</summary>
                    <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide opacity-70">Payload</p>
                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white/60 p-2 text-[11px] dark:bg-slate-900/60">{JSON.stringify(finalError.payload, null, 1)}</pre>
                    <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide opacity-70">Respons SDMS</p>
                    <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white/60 p-2 text-[11px] dark:bg-slate-900/60">{typeof finalError.response === 'string' ? finalError.response : JSON.stringify(finalError.response, null, 1)}</pre>
                </details>
            </div>}

            {createdPkb && <div className={`rounded-xl border p-4 text-sm ${createdPkb.cancelled ? 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900' : 'border-success-200 bg-success-50 text-success-900 dark:border-success-900 dark:bg-success-950/40 dark:text-success-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="font-bold">{createdPkb.cancelled ? 'PKB sudah dibatalkan di SDMS' : 'PKB terbit di SDMS'}{createdPkb.noPkb ? `: ${createdPkb.noPkb}` : ''}</p>
                        <p className="mt-0.5 text-xs opacity-80">IdPkb: {createdPkb.idPkb}{createdPkb.note ? ` • Catatan SDMS: ${createdPkb.note}` : ''}</p>
                    </div>
                    {!createdPkb.cancelled && <button type="button" onClick={cancelFinalPkb} disabled={cancellingPkb} className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-60 dark:border-red-900 dark:bg-slate-950">{cancellingPkb ? 'Membatalkan...' : 'Batalkan PKB'}</button>}
                </div>
            </div>}

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-5 flex items-center justify-between">
                    <div><p className="text-xs font-semibold uppercase tracking-wider text-success-600">Langkah {activeStep + 1}</p><h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{mode === 'edit' ? 'Edit' : 'Buat'} PKB - {steps[activeStep].title}</h2></div>
                    {activeStep === 5 && <button type="button" onClick={saveCadAndPrint} disabled={cadSaving} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-60 dark:border-slate-700"><IconPrinter size={16} /> {cadSaving ? 'Menyimpan...' : 'Simpan & Cetak CAD'}</button>}
                </div>

                <ActiveComponent
                    data={data}
                    setData={setData}
                    errors={errors}
                    saving={activeStep === 5 ? cadSaving : saving}
                    qrAgent={qrAgent}
                    lovByPart={lovByPart}
                    cadLoading={cadLoading}
                    lovLoading={lovLoading}
                    onSavePrint={activeStep === 5 ? saveCadAndPrint : () => onSaveAndPrint?.(data, mode)}
                />

                {activeStep === 8 && (
                    <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ringkasan sebelum simpan</h3>
                        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                            {summaryRows.map(([label, value]) => (
                                <div key={label} className="flex items-baseline justify-between gap-3">
                                    <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
                                    <dd className={`text-right font-medium text-slate-800 dark:text-slate-100 ${label === 'Estimasi total' ? 'tabular-nums font-bold' : ''}`}>{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                )}

                {activeStep === 8 ? (
                    <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
                        <button type="button" onClick={() => setActiveStep((current) => Math.max(0, current - 1))} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold dark:border-slate-700"><IconArrowLeft size={17} /> Kembali</button>
                        <button type="button" onClick={submitPkb} disabled={finalSaving || Boolean(createdPkb)} className="inline-flex items-center gap-2 rounded-xl bg-success-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><IconCheck size={17} /> {createdPkb ? 'PKB Sudah Terbit di SDMS' : finalSaving ? 'Menyimpan ke SDMS...' : 'Simpan / Selesai PKB'}</button>
                    </div>
                ) : (
                    <StepNavigation step={activeStep} total={steps.length} onBack={() => setActiveStep((current) => Math.max(0, current - 1))} onNext={goNext} />
                )}
            </div>
        </div>
    );
}
