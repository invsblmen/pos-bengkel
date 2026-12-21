import React from 'react';
import { IconPercentage } from '@tabler/icons-react';

export default function DiscountModeToggle({
    mode = 'nominal',
    onChange,
    className = ''
}) {
    const isNominal = mode === 'nominal';

    return (
        <div className={`inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 ${className}`} role="group" aria-label="Mode diskon">
            <button
                type="button"
                aria-label="Diskon nominal rupiah"
                aria-pressed={isNominal}
                onClick={() => onChange('nominal')}
                className={`inline-flex h-10 w-10 items-center justify-center leading-none transition-colors focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-primary-500/40 ${
                    isNominal
                        ? 'bg-white dark:bg-slate-600 text-primary-600 dark:text-primary-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                title="Diskon Nominal (Rp)"
            >
                <span aria-hidden="true" className="text-xs font-semibold">Rp</span>
            </button>
            <button
                type="button"
                aria-label="Diskon persen"
                aria-pressed={!isNominal}
                onClick={() => onChange('percent')}
                className={`inline-flex h-10 w-10 items-center justify-center leading-none transition-colors focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-primary-500/40 ${
                    !isNominal
                        ? 'bg-white dark:bg-slate-600 text-primary-600 dark:text-primary-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                title="Diskon Persen (%)"
            >
                <IconPercentage size={16} aria-hidden="true" />
            </button>
        </div>
    );
}
