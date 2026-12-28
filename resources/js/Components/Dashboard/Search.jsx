import { useForm } from '@inertiajs/react';
import { IconSearch } from '@tabler/icons-react';
import React from 'react';

export default function Search({ route: routeUrl, url, placeholder = 'Cari...', initialValue = '' }) {
    const target = routeUrl || url || '';

    const { data, setData, get } = useForm({
        search: initialValue,
    });

    const searchData = (e) => {
        e.preventDefault();
        if (!target) return;
        get(target, { preserveState: true });
    };

    return (
        <form onSubmit={searchData}>
            <div className="relative">
                <input
                    type="text"
                    value={data.search}
                    onChange={(e) => setData('search', e.target.value)}
                    className="h-10 px-3.5 pr-11 block w-full rounded-lg text-sm border shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 text-slate-900 placeholder-slate-500 bg-white border-slate-300 dark:text-slate-50 dark:bg-slate-950 dark:border-slate-700 transition-colors"
                    placeholder={placeholder}
                />
                <div className="absolute inset-y-0 right-0 flex items-center pointer-events-none pr-4">
                    <IconSearch className="text-slate-500 w-5 h-5" />
                </div>
            </div>
        </form>
    );
}
