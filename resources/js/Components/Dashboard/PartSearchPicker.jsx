import React, { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import { IconSearch, IconX } from '@tabler/icons-react';
import { formatCurrency, formatNumber } from '@/Utils/format';

// Pencarian sparepart server terbatas 20 hasil. Dipakai formulir
// penjualan, pembelian, stok, dan saringan riwayat/laporan agar
// katalog ratusan ribu part tidak pernah dimuat seluruhnya.
export default function PartSearchPicker({
    label = 'Cari Sparepart',
    selectedPart = null,
    onSelect,
    context = null,
    placeholder = 'Kode, nama, alias, atau barcode...',
    errors = null,
    autoFocus = false,
    inputId: inputIdProp = null,
}) {
    const generatedId = useId();
    const inputId = inputIdProp || generatedId;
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
        if (selectedPart) {
            const code = selectedPart.code || selectedPart.part_number || selectedPart.local_code || '';
            setQuery(code ? `${selectedPart.name} (${code})` : selectedPart.name || '');
            setOpen(false);
        } else {
            setQuery((current) => (current.includes(' (') ? '' : current));
        }
    }, [selectedPart?.id]);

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
            axios.get(route('catalog.search.parts'), {
                params: { q: term, limit: 20, ...(context ? { context } : {}) },
                signal: controller.signal,
            }).then((response) => {
                if (sequence !== sequenceRef.current) return;
                setResults(response.data?.data || []);
                setSearched(true);
                setActiveIndex(-1);
            }).catch((error) => {
                if (axios.isCancel(error) || sequence !== sequenceRef.current) return;
                setResults([]);
                setSearched(true);
                setFailed(true);
            }).finally(() => {
                if (sequence === sequenceRef.current) setLoading(false);
            });
        }, 300);
        controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    };

    const choose = (part) => {
        onSelect?.(part);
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

    const price = (part) => context === 'purchase'
        ? part.buy_price ?? part.sell_price ?? 0
        : part.sell_price ?? 0;

    return (
        <div className="relative">
            {label && (
                <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {label}
                </label>
            )}
            <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-[42px] -translate-y-1/2 text-slate-500" />
            <input
                id={inputId}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                aria-invalid={errors ? true : undefined}
                autoComplete="off"
                autoFocus={autoFocus}
                value={query}
                onChange={(event) => {
                    setQuery(event.target.value);
                    if (selectedPart) onSelect?.(null);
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
                    aria-label="Hapus pencarian sparepart"
                    className="absolute right-1 top-[42px] inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                    <IconX size={16} />
                </button>
            )}
            {errors && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors}</p>}
            {open && query.trim() && (
                <div id={listId} role="listbox" aria-label="Hasil pencarian sparepart" className={`absolute left-0 right-0 z-30 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 ${openUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
                    {loading ? (
                        <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">Mencari sparepart...</p>
                    ) : failed ? (
                        <p className="px-4 py-3 text-sm text-danger-600 dark:text-danger-300">Pencarian gagal. Coba ketik lagi.</p>
                    ) : !query.trim() ? (
                        <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Ketik kode, nama resmi, nama pasaran, kode lokal, atau barcode.</p>
                    ) : searched && results.length === 0 ? (
                        <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Tidak ada sparepart yang cocok.</p>
                    ) : results.map((part, index) => (
                        <button
                            key={part.id}
                            id={`${listId}-${index}`}
                            type="button"
                            role="option"
                            aria-selected={index === activeIndex}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => choose(part)}
                            className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm ${index === activeIndex ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
                        >
                            <span className="min-w-0">
                                <span className="block truncate font-medium text-slate-900 dark:text-slate-50">{part.name}</span>
                                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                                    {[part.code, part.matched_alias ? `alias: ${part.matched_alias}` : null, part.category, part.rack_location ? `rak ${part.rack_location}` : null].filter(Boolean).join(' · ')}
                                </span>
                            </span>
                            <span className="shrink-0 text-right">
                                <span className="block font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(price(part))}</span>
                                <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">Stok {formatNumber(part.stock ?? 0)}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
