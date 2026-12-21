import { useEffect, useMemo, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { formatRupiah } from '@/Utils/format';
import { Field, Input, Select } from './shared';
import { PROMO_CODE_FALLBACK, minutesToTime } from './parsers';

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
