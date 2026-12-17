import React from 'react'
import { Link } from '@inertiajs/react';
import { IconChevronRight, IconChevronLeft } from '@tabler/icons-react';

export default function Pagination({ links }) {
    if (!links || links.length <= 3) return null;

    return (
        <div className="flex items-center justify-center gap-2 mt-6 px-4 py-4">
            <ul className="flex items-center gap-1.5">
                {links.map((item, i) => {
                    if (item.url === null) {
                        // Disabled item
                        return (
                            <li key={i}>
                                <span className="inline-flex min-h-10 min-w-10 items-center justify-center px-2.5 text-sm rounded-lg text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-50">
                                    {item.label.includes('Previous') ? (
                                        <IconChevronLeft size={18} strokeWidth={1.5} />
                                    ) : item.label.includes('Next') ? (
                                        <IconChevronRight size={18} strokeWidth={1.5} />
                                    ) : (
                                        item.label
                                    )}
                                </span>
                            </li>
                        );
                    }

                    // Previous button
                    if (item.label.includes('Previous')) {
                        return (
                            <li key={i}>
                                <Link
                                    href={item.url}
                                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50 transition-colors duration-150"
                                    title="Halaman sebelumnya"
                                    aria-label="Halaman sebelumnya"
                                >
                                    <IconChevronLeft size={18} strokeWidth={1.5} />
                                </Link>
                            </li>
                        );
                    }

                    // Next button
                    if (item.label.includes('Next')) {
                        return (
                            <li key={i}>
                                <Link
                                    href={item.url}
                                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50 transition-colors duration-150"
                                    title="Halaman berikutnya"
                                    aria-label="Halaman berikutnya"
                                >
                                    <IconChevronRight size={18} strokeWidth={1.5} />
                                </Link>
                            </li>
                        );
                    }

                    // Page number
                    return (
                        <li key={i}>
                            <Link
                                href={item.url}
                                className={`inline-flex items-center justify-center min-h-10 min-w-10 px-2.5 rounded-lg text-sm font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary-500/40 ${
                                    item.active
                                        ? 'bg-slate-900 text-white shadow-sm font-medium dark:bg-slate-50 dark:text-slate-900'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-slate-300 hover:bg-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                                }`}
                                aria-label={`Halaman ${item.label}`}
                                aria-current={item.active ? 'page' : undefined}
                                dangerouslySetInnerHTML={{ __html: item.label }}
                            />
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
