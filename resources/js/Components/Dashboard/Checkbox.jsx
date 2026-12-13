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
                    className={'rounded-md bg-white border-slate-200 dark:bg-slate-950 dark:border-slate-800 checked:bg-primary-500'}
                />
                <label htmlFor={inputId} className="text-sm text-slate-700 dark:text-slate-400">{label}</label>
            </div>
            {errors && (
                <small id={errorId} className='text-xs text-danger-600 dark:text-danger-400'>{errors}</small>
            )}
        </div>
    );
}
