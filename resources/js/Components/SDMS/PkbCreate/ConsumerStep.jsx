import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { Field, Input, Select, SuggestionList } from './shared';
import { fetchLov, getJson, parseBooleanResponse, parseCustomerTab1, parseLovList, parseLoyaltyResponse, parseValidateNikStatus } from './parsers';
import { useCustomerSearch, useRegionChain } from './hooks';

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
