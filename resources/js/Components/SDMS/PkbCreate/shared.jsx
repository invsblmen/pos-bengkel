import { IconArrowLeft, IconArrowRight } from '@tabler/icons-react';

export function Field({ label, required, error, className = '', children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {label} {required && <b className="text-danger-600 dark:text-danger-400">*</b>}
            </span>
            {children}
            {error && <span className="mt-1 block text-xs text-danger-600 dark:text-danger-400">{error}</span>}
        </label>
    );
}

export const inputClass = 'mt-0 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-hidden transition focus:border-success-400 focus:ring-2 focus:ring-success-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

export const Input = ({ className = '', ...props }) => <input className={`${inputClass} ${className}`} {...props} />;
export const Select = ({ className = '', children, ...props }) => <select className={`${inputClass} ${className}`} {...props}>{children}</select>;

export function StepNavigation({ step, total, onBack, onNext }) {
    return (
        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button type="button" onClick={onBack} disabled={step === 0}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200">
                <IconArrowLeft size={17} /> Kembali
            </button>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{step + 1} / {total}</span>
            <button type="button" onClick={onNext}
                className="inline-flex items-center gap-2 rounded-xl bg-success-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-success-700">
                {step === total - 1 ? 'Selesai' : 'Lanjut'} <IconArrowRight size={17} />
            </button>
        </div>
    );
}


export function SuggestionList({ search, onSelect, renderLabel }) {
    if (!search.open || search.results.length === 0) return null;
    return (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {search.results.map((item, index) => {
                const label = renderLabel(item);
                return (
                    <li key={`${label.title}-${item.noMachine}-${index}`}>
                        <button
                            type="button"
                            className="block w-full px-3 py-2 text-left hover:bg-success-50 dark:hover:bg-slate-800"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onSelect(item)}
                        >
                            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{label.title}</span>
                            {label.subtitle && <span className="block truncate text-xs text-slate-500">{label.subtitle}</span>}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
