import React, { useEffect, useMemo, useRef, useState } from "react";
import { router, useHttp } from "@inertiajs/react";
import {
    IconCar,
    IconFileDescription,
    IconLayout2,
    IconLoader2,
    IconPackage,
    IconSearch,
    IconUsersPlus,
} from "@tabler/icons-react";
import Modal from "@/Components/Dashboard/Modal";
import Menu from "@/Utils/Menu";

const GROUP_ICONS = {
    orders: IconFileDescription,
    vehicles: IconCar,
    customers: IconUsersPlus,
    parts: IconPackage,
    menu: IconLayout2,
};

// Palet Cmd+K: satu kolom untuk nopol, nama pelanggan, nomor order,
// kode part, dan menu. Hasil entitas dari endpoint global-search yang
// menggerbang tiap kelompok dengan permission modulnya; menu memakai
// definisi Utils/Menu yang sama dengan sidebar agar tidak drift.
export default function CommandPalette({ open, onClose }) {
    const menuNavigation = Menu();
    const [query, setQuery] = useState("");
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);
    const listRef = useRef(null);
    const sequenceRef = useRef(0);
    const http = useHttp({});

    const menuGroup = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (q.length < 2) return null;
        const items = [];
        menuNavigation.forEach((section) => {
            section.details.forEach((detail) => {
                if (detail.permissions && detail.href && detail.title.toLowerCase().includes(q)) {
                    items.push({
                        id: `menu-${detail.href}`,
                        label: detail.title,
                        subtitle: section.title,
                        url: detail.href,
                        target: detail.target,
                    });
                }
                (detail.subdetails || []).forEach((sub) => {
                    if (sub.permissions && sub.href && sub.title.toLowerCase().includes(q)) {
                        items.push({
                            id: `menu-${sub.href}`,
                            label: sub.title,
                            subtitle: section.title,
                            url: sub.href,
                            target: sub.target,
                        });
                    }
                });
            });
        });
        return items.length
            ? { key: "menu", label: "Menu", items: items.slice(0, 5) }
            : null;
    }, [menuNavigation, query]);

    const allGroups = useMemo(
        () => (menuGroup ? [...groups, menuGroup] : groups),
        [groups, menuGroup]
    );
    const flatItems = useMemo(
        () => allGroups.flatMap((group) => group.items.map((item) => ({ ...item, groupKey: group.key }))),
        [allGroups]
    );

    useEffect(() => {
        if (!open) return;
        setQuery("");
        setGroups([]);
        setFailed(false);
        setActiveIndex(0);
        const timer = setTimeout(() => inputRef.current?.focus(), 50);
        return () => clearTimeout(timer);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const q = query.trim();
        if (q.length < 2) {
            setGroups([]);
            setLoading(false);
            return;
        }
        let cancelled = false;
        const sequence = ++sequenceRef.current;
        setLoading(true);
        const timer = setTimeout(() => {
            const params = new URLSearchParams({ q });
            http
                .get(`${route("global-search")}?${params}`)
                .then((response) => {
                    if (cancelled || sequence !== sequenceRef.current) return;
                    setGroups(response?.data?.groups || []);
                    setFailed(false);
                    setActiveIndex(0);
                })
                .catch(() => {
                    if (cancelled || sequence !== sequenceRef.current) return;
                    setGroups([]);
                    setFailed(true);
                })
                .finally(() => {
                    if (!cancelled && sequence === sequenceRef.current) setLoading(false);
                });
        }, 300);
        return () => {
            cancelled = true;
            clearTimeout(timer);
            http.cancel();
        };
    }, [open, query]);

    useEffect(() => {
        listRef.current
            ?.querySelector(`[data-palette-index="${activeIndex}"]`)
            ?.scrollIntoView({ block: "nearest" });
    }, [activeIndex]);

    const go = (item) => {
        if (!item) return;
        onClose();
        if (item.target === "_blank" || item.url.includes("/api-docs/")) {
            window.open(item.url, "_blank", "noopener");
            return;
        }
        router.visit(item.url);
    };

    const handleKeyDown = (event) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => Math.min(index + 1, flatItems.length - 1));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
        } else if (event.key === "Enter") {
            event.preventDefault();
            go(flatItems[activeIndex]);
        }
    };

    let flatIndex = -1;
    const showHint = query.trim().length < 2;
    const showEmpty = !showHint && !loading && !failed && flatItems.length === 0;

    return (
        <Modal show={open} onClose={onClose} maxWidth="2xl" scrollable={false} panelClassName="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
            <div className="group flex items-center gap-3 border-b border-primary-100 bg-linear-to-r from-primary-50/80 to-accent-50/60 px-4 transition-colors duration-200 focus-within:border-primary-300 dark:border-slate-800 dark:from-primary-950/50 dark:to-accent-950/30 dark:focus-within:border-primary-700">
                <IconSearch size={20} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-slate-500 transition-colors duration-150 group-focus-within:text-primary-600 dark:text-slate-400 dark:group-focus-within:text-primary-400" />
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Cari nopol, nama, nomor order, kode part, atau menu"
                    aria-label="Pencarian global"
                    role="combobox"
                    aria-expanded={flatItems.length > 0}
                    aria-controls="command-palette-results"
                    aria-activedescendant={
                        flatItems[activeIndex] ? `command-palette-item-${activeIndex}` : undefined
                    }
                    className="h-14 w-full border-0 bg-transparent text-base text-slate-900 shadow-none outline-hidden ring-0 placeholder:text-slate-500 focus:border-0 focus:outline-hidden focus:ring-0 dark:text-slate-50 dark:placeholder:text-slate-400"
                />
                {loading ? (
                    <IconLoader2 size={18} className="shrink-0 animate-spin text-slate-400" />
                ) : (
                    <kbd className="shrink-0 rounded-sm border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Esc
                    </kbd>
                )}
            </div>

            <div
                ref={listRef}
                id="command-palette-results"
                role="listbox"
                aria-label="Hasil pencarian"
                className="max-h-[55vh] overflow-y-auto p-2"
            >
                {showHint && (
                    <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Ketik nopol, nama, nomor order, kode part, atau menu.
                    </p>
                )}
                {failed && (
                    <p className="px-3 py-8 text-center text-sm text-danger-600 dark:text-danger-400">
                        Pencarian gagal. Periksa koneksi lalu coba lagi.
                    </p>
                )}
                {showEmpty && (
                    <p className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Tidak ada hasil untuk "{query.trim()}". Coba kata kunci lain.
                    </p>
                )}
                {allGroups.map((group) => {
                    const GroupIcon = GROUP_ICONS[group.key] || IconSearch;
                    return (
                        <div key={group.key} className="py-1">
                            <p className="px-3 pb-1 pt-2 text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                                {group.label}
                            </p>
                            {group.items.map((item) => {
                                flatIndex += 1;
                                const index = flatIndex;
                                const active = index === activeIndex;
                                return (
                                    <button
                                        key={`${group.key}-${item.id}`}
                                        id={`command-palette-item-${index}`}
                                        data-palette-index={index}
                                        role="option"
                                        aria-selected={active}
                                        onMouseEnter={() => setActiveIndex(index)}
                                        onClick={() => go(item)}
                                        className={`relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-150 ${
                                            active
                                                ? "velora-active-pill"
                                                : "bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        }`}
                                    >
                                        {active && (
                                            <span
                                                aria-hidden="true"
                                                className="velora-accent-bar absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full"
                                            />
                                        )}
                                        <GroupIcon
                                            size={18}
                                            strokeWidth={1.5}
                                            aria-hidden="true"
                                            className={`shrink-0 ${active ? "text-primary-600 dark:text-primary-400" : "text-slate-500 dark:text-slate-400"}`}
                                        />
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                {item.label}
                                            </span>
                                            {item.subtitle && (
                                                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {item.subtitle}
                                                </span>
                                            )}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    );
                })}
            </div>

            <div className="flex items-center gap-4 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>Panah atas/bawah untuk memilih</span>
                <span>Enter untuk membuka</span>
                <span>Esc untuk menutup</span>
            </div>
        </Modal>
    );
}
