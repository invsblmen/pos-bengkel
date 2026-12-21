import React, { Fragment, useEffect, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Menu, Transition } from '@headlessui/react';
import { IconDatabaseOff, IconDotsVertical, IconLayoutGrid, IconList, IconSearch } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import EmptyState from '@/Components/Dashboard/EmptyState';
import { StatTileChip } from '@/Components/Dashboard/PageHeader';
import { handleSpotlightMove } from '@/Utils/veloraSpotlight';

export function useStoredView(key) {
    const [viewMode, setViewModeState] = useState(() => {
        if (typeof window === 'undefined') return 'table';
        return window.localStorage.getItem(key) === 'card' ? 'card' : 'table';
    });
    const setViewMode = (mode) => {
        setViewModeState(mode);
        window.localStorage.setItem(key, mode);
    };
    return [viewMode, setViewMode];
}

export function useDirectFilters(routeName, filters, defaults) {
    const [values, setValues] = useState({ ...defaults, ...Object.fromEntries(Object.entries(filters || {}).filter(([, v]) => v !== null && v !== undefined)) });
    const [searching, setSearching] = useState(false);
    const timer = useRef(null);
    const first = useRef(true);
    const searchKey = 'search' in defaults ? 'search' : 'q';

    useEffect(() => {
        setValues({ ...defaults, ...Object.fromEntries(Object.entries(filters || {}).filter(([, v]) => v !== null && v !== undefined)) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(filters)]);

    const visit = (next) => {
        const params = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== null && v !== undefined));
        setSearching(true);
        router.get(route(routeName), params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onFinish: () => setSearching(false),
        });
    };

    const change = (field, value, immediate = false) => {
        const next = { ...values, [field]: value };
        setValues(next);
        clearTimeout(timer.current);
        if (immediate || field !== searchKey) {
            visit(next);
        } else {
            timer.current = setTimeout(() => visit(next), 400);
        }
    };

    useEffect(() => {
        if (first.current) first.current = false;
        return () => clearTimeout(timer.current);
    }, []);

    const reset = () => {
        setValues(defaults);
        visit(defaults);
    };

    return { values, setValues, change, reset, searching, visit };
}

export function ViewToggle({ viewMode, setViewMode }) {
    const button = (mode, label, Icon) => (
        <button
            type="button"
            onClick={() => setViewMode(mode)}
            aria-pressed={viewMode === mode}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${viewMode === mode ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}
        >
            <Icon size={17} aria-hidden="true" /> {label}
        </button>
    );
    return (
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900" aria-label="Pilihan tampilan daftar">
            {button('table', 'Tabel', IconList)}
            {button('card', 'Kartu', IconLayoutGrid)}
        </div>
    );
}

const toneClasses = {
    warning: 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    primary: 'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    accent: 'border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300',
    success: 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    danger: 'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
    slate: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
};

export function QueueCards({ items, activeKey, onSelect }) {
    return (
        <section aria-label="Antrean yang perlu tindakan">
            <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-50">Perlu Tindakan</h2>
            <div className={`grid gap-3 ${items.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
                {items.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        onClick={() => onSelect(item)}
                        onPointerMove={handleSpotlightMove}
                        aria-pressed={activeKey === item.key}
                        className={`velora-layered velora-card-hover velora-spotlight min-h-10 rounded-xl border bg-white p-4 text-left focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-900 ${activeKey === item.key ? 'velora-active-pill border-primary-300 ring-1 ring-primary-500/40 dark:border-primary-700' : 'border-slate-200 dark:border-slate-800'}`}
                    >
                        <span className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2.5">
                                <StatTileChip tone={item.tone} count={Number(item.count) || 0} />
                                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{item.label}</span>
                            </span>
                            <span className={`inline-flex min-w-7 items-center justify-center rounded-md border px-2 py-0.5 text-sm font-semibold tabular-nums ${Number(item.count) > 0 ? (toneClasses[item.tone] || toneClasses.slate) : toneClasses.slate}`}>{item.count}</span>
                        </span>
                        <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{item.hint}</span>
                        {item.amount !== undefined && (
                            <span className="mt-2 block text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(item.amount)}</span>
                        )}
                    </button>
                ))}
            </div>
        </section>
    );
}

export function StatusBadge({ label, tone = 'slate' }) {
    return <span title={label} className={`motion-status inline-block max-w-full truncate align-middle whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold ${toneClasses[tone] || toneClasses.slate}`}>{label}</span>;
}

export function PaymentBadge({ status }) {
    const map = {
        paid: ['Lunas', 'success'],
        partial: ['Sebagian', 'primary'],
        unpaid: ['Belum Bayar', 'slate'],
    };
    const [label, tone] = map[status] || map.unpaid;
    return <StatusBadge label={label} tone={tone} />;
}

// Menu anchored dirender Headless UI di portal, jadi tidak terpotong
// overflow tabel/kartu. Gulir halaman atau ubah ukuran jendela menutupnya
// agar menu tidak melayang jauh dari tombol pemicunya.
export function CloseMenuOnViewportChange({ open, close }) {
    useEffect(() => {
        if (!open) return undefined;
        const onScroll = (event) => {
            if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
            close();
        };
        const onResize = () => close();
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onResize);
        };
    }, [open, close]);
    return null;
}

export function RowActions({ primary, actions = [], label }) {
    const visible = actions.filter(Boolean);
    // primary.variant 'outline' untuk Detail master; aksi berikutnya
    // transaksi tetap hitam sebagai aksi utama baris.
    const primaryClass = primary?.variant === 'outline'
        ? 'inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
        : 'inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';
    return (
        <div className="flex items-center justify-end gap-2">
            {primary?.href ? (
                <Link href={primary.href} className={primaryClass}>
                    {primary.label}
                </Link>
            ) : primary ? (
                <button type="button" onClick={primary.onClick} disabled={primary.disabled} title={primary.title} className={primaryClass}>
                    {primary.disabled ? (primary.disabledLabel || 'Memproses...') : primary.label}
                </button>
            ) : null}
            {visible.length > 0 && (
                <Menu as="div" className="relative">
                    {({ open, close }) => (
                        <>
                            <CloseMenuOnViewportChange open={open} close={close} />
                            <Menu.Button aria-label={`Aksi lain ${label}`} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                                <IconDotsVertical size={18} aria-hidden="true" />
                            </Menu.Button>
                            <Transition as={Fragment} enter="motion-menu-enter" enterFrom="opacity-0 scale-[0.97]" enterTo="opacity-100 scale-100" leave="motion-menu-leave" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-[0.99]">
                                <Menu.Items anchor={{ to: 'bottom end', gap: 8, padding: 8 }} className="z-50 max-h-[calc(100vh-1rem)] w-56 origin-top-right overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg focus:outline-hidden data-[anchor~=top]:origin-bottom-right dark:border-slate-700 dark:bg-slate-900">
                                    {visible.map((action) => (
                                        <Menu.Item key={action.label}>
                                            {({ active }) => action.href ? (
                                                <Link href={action.href} className={`flex min-h-10 items-center rounded-lg px-3 py-2 text-sm ${action.danger ? 'text-danger-700 dark:text-danger-300' : 'text-slate-700 dark:text-slate-200'} ${active ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>{action.label}</Link>
                                            ) : (
                                                <button type="button" onClick={action.onClick} disabled={action.disabled} className={`flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50 ${action.danger ? 'text-danger-700 dark:text-danger-300' : 'text-slate-700 dark:text-slate-200'} ${active ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>{action.label}</button>
                                            )}
                                        </Menu.Item>
                                    ))}
                                </Menu.Items>
                            </Transition>
                        </>
                    )}
                </Menu>
            )}
        </div>
    );
}

export function SearchField({ id, label, value, onChange, placeholder, searching }) {
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
            <div className="group relative">
                <IconSearch size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 transition-colors duration-150 group-focus-within:text-primary-600 dark:text-slate-400 dark:group-focus-within:text-primary-400" />
                <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400" />
            </div>
            {searching && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">Mencari...</p>}
        </div>
    );
}

export function FilterSelect({ id, label, value, onChange, children }) {
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
            <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                {children}
            </select>
        </div>
    );
}

export function EmptyList({ filtered, title, filteredText, emptyText, onReset, createHref, createLabel }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <EmptyState
                icon={IconDatabaseOff}
                title={filtered ? 'Tidak ada yang cocok' : title}
                description={filtered ? filteredText : emptyText}
                className="py-10"
                action={
                    filtered ? (
                        <button type="button" onClick={onReset} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Atur Ulang Saringan</button>
                    ) : createHref ? (
                        <Link href={createHref} className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">{createLabel}</Link>
                    ) : null
                }
            />
        </div>
    );
}
