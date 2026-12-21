import { useEffect, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { Field, Input, Select, SuggestionList } from './shared';
import { getJson, parseLovColors, parseQrResponse, parseVehicleFilterResults, vehicleTypeLabel } from './parsers';
import { useVehicleSearch } from './hooks';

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
