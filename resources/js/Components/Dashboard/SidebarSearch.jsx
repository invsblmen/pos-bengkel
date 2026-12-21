import React, { useMemo } from 'react';
import { useSidebar } from '@/Context/SidebarContext';
import { IconSearch, IconX } from '@tabler/icons-react';
import { Link } from '@inertiajs/react';

export default function SidebarSearch({ sidebarOpen, menuItems, onItemClick }) {
    const { searchQuery, setSearchQuery } = useSidebar();

    const searchResults = useMemo(() => {
        if (!searchQuery.trim()) return [];

        const query = searchQuery.toLowerCase();
        const results = [];

        menuItems.forEach(section => {
            section.details.forEach(detail => {
                if (detail.permissions && detail.title.toLowerCase().includes(query)) {
                    results.push({
                        type: 'item',
                        title: detail.title,
                        href: detail.href,
                        section: section.title,
                        target: detail.target,
                        rel: detail.rel,
                    });
                }

                if (detail.subdetails) {
                    detail.subdetails.forEach(sub => {
                        if (sub.permissions && sub.title.toLowerCase().includes(query)) {
                            results.push({
                                type: 'subitem',
                                title: sub.title,
                                href: sub.href,
                                section: section.title,
                                target: sub.target,
                                rel: sub.rel,
                            });
                        }
                    });
                }
            });
        });

        return results;
    }, [searchQuery, menuItems]);

    if (!sidebarOpen) return null;

    return (
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
                <IconSearch
                    size={16}
                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500 dark:text-slate-400"
                />
                <input
                    data-keyboard-search
                    type="text"
                    placeholder="Alt+S untuk cari menu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 text-sm h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs placeholder-slate-500 focus:outline-hidden focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25"
                />
                {searchQuery && (
                    <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                        <IconX size={16} />
                    </button>
                )}
            </div>

            {/* Search Results */}
            {searchQuery && (
                <div className="absolute top-16 left-3 right-3 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg p-1 z-50">
                    {searchResults.length > 0 ? (
                        <div className="py-1">
                            {searchResults.map((result, idx) => (
                                result.target === '_blank' ? (
                                    <a
                                        key={idx}
                                        href={result.href}
                                        target={result.target}
                                        rel={result.rel}
                                        onClick={onItemClick}
                                        className="flex flex-col px-3 py-2 text-sm rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-50 transition-colors"
                                    >
                                        <span className="font-medium">{result.title}</span>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {result.section}
                                        </span>
                                    </a>
                                ) : (
                                    <Link
                                        key={idx}
                                        href={result.href}
                                        onClick={onItemClick}
                                        className="flex flex-col px-3 py-2 text-sm rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-50 transition-colors"
                                    >
                                        <span className="font-medium">{result.title}</span>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {result.section}
                                        </span>
                                    </Link>
                                )
                            ))}
                        </div>
                    ) : (
                        <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                            Tidak ada hasil untuk "{searchQuery}"
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
