import { useId } from 'react';

export default function Checkbox({ label, errors, id, ...props }) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;

    return (
        <div>
            <div className="flex flex-row items-center gap-2">
                <input
                    {...props}
                    id={inputId}
                    type="checkbox"
                    aria-invalid={errors ? true : undefined}
                    aria-describedby={errors ? errorId : props['aria-describedby']}
                    className={'h-4 w-4 rounded-sm border-slate-400 bg-white text-slate-900 focus:ring-primary-500/25 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-50 dark:checked:bg-slate-50'}
                />
                <label htmlFor={inputId} className="text-sm text-slate-700 dark:text-slate-200">{label}</label>
            </div>
            {errors && (
                <small id={errorId} className='text-xs text-danger-600 dark:text-danger-400'>{errors}</small>
            )}
        </div>
    );
}
