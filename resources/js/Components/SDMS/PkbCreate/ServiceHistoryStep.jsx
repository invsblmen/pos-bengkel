import { useEffect, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { IconChevronRight } from '@tabler/icons-react';
import { getJson, mapServiceHistoryRow } from './parsers';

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
