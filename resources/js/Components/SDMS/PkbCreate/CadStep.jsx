import { IconPrinter } from '@tabler/icons-react';
import { Input } from './shared';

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
