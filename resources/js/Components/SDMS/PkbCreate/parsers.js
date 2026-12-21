

// Cadangan pemetaan promo -> kode bila daftar promo SDMS gagal dimuat.
export const PROMO_CODE_FALLBACK = { 'Non Promotion': 'NP', 'AHASS Event yang di Develop oleh MD': 'AE02' };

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

export const vehicleTypeLabel = (item) => item.nameVehicleType
    || [item.idVehicleType, item.description, item.marketName].filter(Boolean).join(' - ');

export const parseVehicleFilterResults = (payload) => {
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
export const parseQrResponse = (payload) => {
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
export const parseLovColors = (payload) => {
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
export const parseLovList = parseLovColors;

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
export const getJson = async (http, url) => {
    const data = await http.get(url);
    if (data === undefined) throw new Error('Gagal memuat data SDMS.');
    return data;
};

// Cache respons LOV per sesi halaman: daftar wilayah/tipe bersifat
// statis dan sering diminta berulang (pemilik + pembawa, masuk ulang
// langkah, rantai yang sama), tanpa cache tiap permintaan adalah
// perjalanan baru browser -> proxy -> SDMS yang terasa sebagai delay.
const lovCache = new Map();
export const fetchLov = (level, idparent = '', http) => {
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
export const parseCustomerNameResults = (payload) => {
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
export const parseCustomerTab1 = (payload) => {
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
export const parseValidateNikStatus = (payload) => {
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
export const parseBooleanResponse = (payload) => {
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
export const parseLoyaltyResponse = (payload) => {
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

// Opsi langkah LCR dari lov/stepslcr (tertangkap langsung 2026-12-07);
// dipakai sebagai opsi Hasil Pengecekan.
export const LCR_STEP_SEED = [
    { value: '01', label: 'Check' },
    { value: '02', label: 'Treatment 1' },
    { value: '03', label: 'Treatment 2' },
    { value: '04', label: 'Ganti Rangka' },
];

export const parseLcrSteps = (payload) => {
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
export const parseBookingSlots = (payload) => {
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

// Satu baris riwayat servis SDMS -> kartu seperti tab Riwayat Service
// SDMS: judul dari DescService, detail parts diratakan dari semua
// service dalam kunjungan itu untuk popup Detail Service & Parts.
export const mapServiceHistoryRow = (row) => {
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

// Satu baris JobSuggestService -> baris tabel saran. Bentuk respons
// non-kosong belum pernah tertangkap (di dealer ini endpoint selalu
// membalas [] pada semua kilometer yang dicoba), jadi pemetaan dibuat
// toleran terhadap nama field yang umum.
export const mapSuggestionRow = (row, index) => ({
    id: row?.Id ?? row?.id ?? row?.IdJobSuggest ?? index,
    name: row?.DescService ?? row?.JobName ?? row?.Name ?? row?.Description ?? row?.NamaPekerjaan ?? '-',
    price: Number(row?.Price ?? row?.Harga ?? row?.Amount ?? row?.TotalPrice ?? 0) || 0,
    selected: false,
});

// Satu baris getdatatemplate -> baris checklist CAD. Template yang
// berlaku di dealer ini "HSCS 2025"; endpoint mengembalikan subset
// item yang berlaku untuk tipe kendaraan yang diminta (mis. HA1 ->
// 10 item, tanpa RANTAI). idpart/partdescription berisi nama item.
export const mapCadRow = (row, previous) => {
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

export const minutesToTime = (time, minutes) => {
    if (!time) return '';
    const [hours, mins] = time.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(mins)) return '';
    const total = (hours * 60 + mins + Number(minutes || 0)) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
