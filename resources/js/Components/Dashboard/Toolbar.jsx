import React, { Fragment, useEffect, useRef } from 'react';
import { Menu, Transition } from '@headlessui/react';
import { IconDotsVertical, IconSearch } from '@tabler/icons-react';

// Pola toolbar daftar (Paket C): pencarian otomatis ter-debounce
// dengan ikon di kiri, pemilih jumlah per halaman satu gaya, dan
// menu overflow untuk aksi sekunder. Parameter query tetap milik
// halaman; komponen ini hanya tampilan dan jeda ketik.

export function useDebouncedSearch(value, appliedValue, onSearch, delay = 400) {
    const first = useRef(true);
    const callback = useRef(onSearch);
    callback.current = onSearch;

    useEffect(() => {
        if (first.current) {
            first.current = false;
            return undefined;
        }
        if (value === (appliedValue || '')) return undefined;
        const timer = setTimeout(() => callback.current(value), delay);
        return () => clearTimeout(timer);
    }, [value, appliedValue, delay]);
}

export function SearchInput({ id, value, onChange, onEnter, placeholder, ariaLabel, hint, className = '' }) {
    return (
        <div className={className}>
            <div className="group relative">
                <IconSearch size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 transition-colors duration-150 group-focus-within:text-primary-600 dark:text-slate-400 dark:group-focus-within:text-primary-400" />
                <input
                    id={id}
                    type="search"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            onEnter?.();
                        }
                    }}
                    placeholder={placeholder}
                    aria-label={ariaLabel || placeholder}
                    aria-describedby={hint ? `${id}-hint` : undefined}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 focus:border-primary-500 focus:outline-hidden focus:ring-4 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                />
            </div>
            {hint && (
                <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
                    {hint}
                </p>
            )}
        </div>
    );
}

export function PerPageSelect({ value, options, onChange, ariaLabel = 'Jumlah data per halaman' }) {
    return (
        <select
            value={value}
            onChange={(e) => onChange(parseInt(e.target.value, 10))}
            aria-label={ariaLabel}
            className="h-11 min-w-39 flex-none rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-sm text-slate-700 shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-primary-300 focus:border-primary-500 focus:outline-hidden focus:ring-4 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-primary-700"
        >
            {options.map((option) => (
                <option key={option} value={option}>
                    {option} per halaman
                </option>
            ))}
        </select>
    );
}

export function ToolbarOverflow({ items, label = 'Aksi lainnya' }) {
    return (
        <Menu as="div" className="relative">
            <Menu.Button
                aria-label={label}
                title={label}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs transition-colors hover:border-primary-300 hover:bg-primary-50 focus:outline-hidden focus:ring-4 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary-700 dark:hover:bg-primary-950/40"
            >
                <IconDotsVertical size={18} aria-hidden="true" />
            </Menu.Button>
            <Transition
                as={Fragment}
                enter="motion-menu-enter"
                enterFrom="opacity-0"
                enterTo="opacity-100"
                leave="motion-menu-leave"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
            >
                <Menu.Items className="velora-layered absolute right-0 top-full z-30 mt-2 w-56 origin-top-right rounded-xl border border-slate-200 bg-white p-1.5 focus:outline-hidden dark:border-slate-700 dark:bg-slate-900">
                    {items.filter(Boolean).map((item) => (
                        <Menu.Item key={item.label}>
                            {({ active }) => (
                                <button
                                    type="button"
                                    onClick={item.onClick}
                                    className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 dark:text-slate-200 ${active ? 'velora-active-pill' : ''}`}
                                >
                                    {item.icon}
                                    {item.label}
                                </button>
                            )}
                        </Menu.Item>
                    ))}
                </Menu.Items>
            </Transition>
        </Menu>
    );
}
