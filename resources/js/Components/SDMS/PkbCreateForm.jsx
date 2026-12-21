import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconArrowLeft, IconCheck, IconPrinter } from '@tabler/icons-react';
import { formatRupiah } from '@/Utils/format';
import { StepNavigation } from './PkbCreate/shared';
import { PROMO_CODE_FALLBACK, getJson, mapCadRow } from './PkbCreate/parsers';
import { VehicleStep } from './PkbCreate/VehicleStep';
import { ConsumerStep } from './PkbCreate/ConsumerStep';
import { LcrStep } from './PkbCreate/LcrStep';
import { ServiceHistoryStep } from './PkbCreate/ServiceHistoryStep';
import { SuggestionStep } from './PkbCreate/SuggestionStep';
import { CadStep } from './PkbCreate/CadStep';
import { JobsStep } from './PkbCreate/JobsStep';
import { EstimateStep } from './PkbCreate/EstimateStep';
import { BookingStep } from './PkbCreate/BookingStep';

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
                                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${index === activeStep ? 'bg-success-600 text-white shadow-xs' : index < activeStep ? 'bg-success-50 text-success-700 dark:bg-success-950/30 dark:text-success-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900'}`}>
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

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-950">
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
