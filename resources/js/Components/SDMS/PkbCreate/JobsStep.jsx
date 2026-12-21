import { useEffect, useRef, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { formatRupiah } from '@/Utils/format';
import { Field, Input, Select, inputClass } from './shared';
import { getJson } from './parsers';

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
