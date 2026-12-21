import { useEffect, useRef, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { formatRupiah } from '@/Utils/format';
import { getJson, mapSuggestionRow } from './parsers';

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
