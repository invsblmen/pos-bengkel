import React, { useEffect, useRef, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { IconMotorbike, IconSearch, IconX } from '@tabler/icons-react';

// Pemilih tipe motor pencarian server terbatas hasil. Mode banyak untuk
// kesesuaian part/jasa (chip bisa dihapus), mode satu untuk kendaraan.
export default function VehicleTypePicker({
    selected = [],
    onChange,
    multiple = true,
    label = 'Tipe motor yang cocok',
    hint = 'Kosong berarti universal atau belum tercatat, tetap tampil untuk semua motor.',
    error = null,
    placeholder = 'Cari merek, model, atau varian...',
}) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const http = useHttp({});
    const requestRef = useRef(0);
    const selectedIds = new Set(selected.map((type) => Number(type.id)));

    useEffect(() => {
        if (!open) return undefined;
        const requestId = ++requestRef.current;
        setLoading(true);
        setFailed(false);
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ q: query.trim(), limit: '20' });
            http.get(`${route('catalog.search.vehicle-types')}?${params}`)
                .then((response) => {
                    if (requestRef.current !== requestId) return;
                    setResults(response?.data || []);
                })
                .catch(() => {
                    if (requestRef.current !== requestId) return;
                    setResults([]);
                    setFailed(true);
                })
                .finally(() => {
                    if (requestRef.current === requestId) setLoading(false);
                });
        }, 250);
        return () => clearTimeout(timer);
    }, [open, query]);

    const choose = (type) => {
        if (multiple) {
            if (!selectedIds.has(Number(type.id))) onChange([...selected, type]);
            setQuery('');
        } else {
            onChange([type]);
            setOpen(false);
            setQuery('');
        }
    };

    const remove = (id) => onChange(selected.filter((type) => Number(type.id) !== Number(id)));

    return (
        <div>
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
            {selected.length > 0 && (
                <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Tipe motor terpilih">
                    {selected.map((type) => (
                        <li key={type.id} className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300">
                            <IconMotorbike size={14} aria-hidden="true" />
                            {type.label || `${type.brand} ${type.model}${type.variant ? ` ${type.variant}` : ''}`}
                            <button
                                type="button"
                                onClick={() => remove(type.id)}
                                aria-label={`Hapus tipe ${type.label || type.model}`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:hover:bg-primary-900/40"
                            >
                                <IconX size={14} aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="relative">
                <IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                    type="search"
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    placeholder={placeholder}
                    aria-label={label}
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
                />
                {open && (
                    <div className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        {loading ? (
                            <p className="px-3 py-3 text-sm text-slate-500 dark:text-slate-400">Mencari tipe motor...</p>
                        ) : failed ? (
                            <p className="px-3 py-3 text-sm text-danger-700 dark:text-danger-300">Pencarian tipe motor gagal. Coba lagi.</p>
                        ) : results.length === 0 ? (
                            <p className="px-3 py-3 text-sm text-slate-500 dark:text-slate-400">
                                Tidak ada tipe motor yang cocok. Tambahkan dulu di menu Tipe Motor.
                            </p>
                        ) : results.map((type) => {
                            const already = selectedIds.has(Number(type.id));
                            return (
                                <button
                                    key={type.id}
                                    type="button"
                                    disabled={already}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => choose(type)}
                                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-800 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/30 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                    <span>{type.label}</span>
                                    {already && <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Sudah dipilih</span>}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
            {hint && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
            {error && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{error}</p>}
        </div>
    );
}
