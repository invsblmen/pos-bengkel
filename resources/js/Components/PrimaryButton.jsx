export default function PrimaryButton({ className = '', disabled, children, ...props }) {
    return (
        <button
            {...props}
            className={
                `inline-flex items-center justify-center min-h-10 px-4 py-2.5 bg-slate-900 border border-transparent rounded-lg font-medium text-sm text-white shadow-xs hover:bg-slate-800 focus:bg-slate-800 active:bg-slate-950 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:bg-white dark:active:bg-slate-100 dark:focus:ring-offset-slate-950 transition duration-150 motion-safe:hover:-translate-y-px ${
                    disabled && 'opacity-50'
                } ` + className
            }
            disabled={disabled}
        >
            {children}
        </button>
    );
}
