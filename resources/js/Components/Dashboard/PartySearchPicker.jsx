import React, { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import { IconPlus, IconSearch, IconX } from '@tabler/icons-react';

// Pencarian pelanggan/supplier server terbatas 20 hasil untuk formulir
// transaksi sparepart. Data awal edit datang sebagai snapshot terpilih,
// bukan seluruh master.
export default function PartySearchPicker({
    label,
    routeName,
    selected = null,
    onSelect,
    placeholder,
    error = null,
    onAddNew = null,
    addLabel = 'Tambah baru',
}) {
    const inputId = useId();
    const listId = useId();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [failed, setFailed] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [openUp, setOpenUp] = useState(false);
    const abortRef = useRef(null);
    const sequenceRef = useRef(0);

    useEffect(() => {
        setQuery(selected ? selected.name || '' : '');
        if (selected) setOpen(false);
    }, [selected?.id]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const search = (value) => {
        const term = value.trim();
        abortRef.current?.abort();
        if (!term) {
            setResults([]);
            setLoading(false);
            setSearched(false);
            setFailed(false);
            return;
        }
        const controller = new AbortController();
        abortRef.current = controller;
        const sequence = ++sequenceRef.current;
        setLoading(true);
        setFailed(false);
        const timer = setTimeout(() => {
            axios.get(route(routeName), {
                params: { q: term, limit: 20 },
                signal: controller.signal,
            }).then((response) => {
                if (sequence !== sequenceRef.current) return;
                setResults(response.data?.data || []);
                setSearched(true);
                setActiveIndex(-1);
            }).catch((requestError) => {
                if (axios.isCancel(requestError) || sequence !== sequenceRef.current) return;
                setResults([]);
                setSearched(true);
                setFailed(true);
            }).finally(() => {
                if (sequence === sequenceRef.current) setLoading(false);
            });
        }, 300);
        controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    };

    const choose = (party) => {
        onSelect?.(party);
        setQuery(party.name || '');
        setOpen(false);
        setResults([]);
        setSearched(false);
    };

    const clear = () => {
        abortRef.current?.abort();
        sequenceRef.current += 1;
        setQuery('');
        setResults([]);
        setSearched(false);
        setFailed(false);
        setLoading(false);
        onSelect?.(null);
    };

    const detail = (party) => [party.contact_person, party.phone, party.email].filter(Boolean).join(' · ');

    return (
        <div>
            <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {label}
            </label>
            <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                    <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                        id={inputId}
                        type="text"
                        role="combobox"
                        aria-expanded={open}
                        aria-controls={listId}
                        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                        aria-invalid={error ? true : undefined}
                        autoComplete="off"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            if (selected) onSelect?.(null);
                            setOpen(true);
                            search(event.target.value);
                        }}
                        onFocus={(event) => { setOpenUp(event.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 340); setOpen(true); }}
                        onBlur={() => setTimeout(() => setOpen(false), 150)}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') setOpen(false);
                            if (event.key === 'ArrowDown' && results.length) {
                                event.preventDefault();
                                setOpen(true);
                                setActiveIndex((index) => Math.min(results.length - 1, index + 1));
                            }
                            if (event.key === 'ArrowUp' && results.length) {
                                event.preventDefault();
                                setActiveIndex((index) => Math.max(0, index - 1));
                            }
                            if (event.key === 'Enter' && open && results.length) {
                                event.preventDefault();
                                choose(results[activeIndex >= 0 ? activeIndex : 0]);
                            }
                        }}
                        placeholder={placeholder}
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-10 text-sm font-medium text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                    />
                    {query && (
                        <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={clear}
                            aria-label={`Hapus pilihan ${label.toLowerCase()}`}
                            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                            <IconX size={16} />
                        </button>
                    )}
                    {open && (
                        <div id={listId} role="listbox" aria-label={`Hasil pencarian ${label.toLowerCase()}`} className={`absolute left-0 right-0 z-30 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 ${openUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
                            {loading ? (
                                <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">Mencari...</p>
                            ) : failed ? (
                                <p className="px-4 py-3 text-sm text-danger-600 dark:text-danger-300">Pencarian gagal. Coba ketik lagi.</p>
                            ) : !query.trim() ? (
                                <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Ketik nama, telepon, atau email.</p>
                            ) : searched && results.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Tidak ada yang cocok.</p>
                            ) : results.map((party, index) => (
                                <button
                                    key={party.id}
                                    id={`${listId}-${index}`}
                                    type="button"
                                    role="option"
                                    aria-selected={index === activeIndex}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onMouseEnter={() => setActiveIndex(index)}
                                    onClick={() => choose(party)}
                                    className={`flex min-h-11 w-full flex-col justify-center px-4 py-2 text-left text-sm ${index === activeIndex ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
                                >
                                    <span className="truncate font-medium text-slate-900 dark:text-slate-50">{party.name}</span>
                                    {detail(party) && <span className="truncate text-xs text-slate-500 dark:text-slate-400">{detail(party)}</span>}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {onAddNew && (
                    <button
                        type="button"
                        onClick={onAddNew}
                        aria-label={addLabel}
                        title={addLabel}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <IconPlus size={18} aria-hidden="true" />
                    </button>
                )}
            </div>
            {selected && detail(selected) && (
                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{detail(selected)}</p>
            )}
            {error && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{error}</p>}
        </div>
    );
}
