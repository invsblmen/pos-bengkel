import React, { useId } from 'react';

export default function Select({ label, value, onChange, errors, children, required = false, id, ...props }) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const describedBy = [props['aria-describedby'], errors ? errorId : null]
        .filter(Boolean)
        .join(' ') || undefined;

    return (
        <div>
            {label && (
                <label htmlFor={inputId} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                    {label}
                    {required && <span className="text-danger-600 dark:text-danger-400 ml-1">*</span>}
                </label>
            )}
            <select
                {...props}
                id={inputId}
                value={value}
                onChange={onChange}
                required={required}
                aria-invalid={errors ? true : undefined}
                aria-describedby={describedBy}
                className={`w-full h-11 rounded-lg border px-3 py-2 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-50 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors ${
                    errors ? 'border-danger-500 focus:ring-danger-500/25' : 'border-slate-300 dark:border-slate-700'
                }`}
            >
                {children}
            </select>
            {errors && (
                <p id={errorId} className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors}</p>
            )}
        </div>
    );
}
