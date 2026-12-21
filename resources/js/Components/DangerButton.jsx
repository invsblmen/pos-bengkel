export default function DangerButton({ className = '', disabled, children, ...props }) {
    return (
        <button
            {...props}
            className={
                `inline-flex items-center justify-center min-h-10 px-4 py-2.5 bg-danger-600 border border-transparent rounded-lg font-medium text-sm text-white shadow-xs hover:bg-danger-700 active:bg-danger-800 focus:outline-hidden focus:ring-2 focus:ring-danger-500/25 focus:ring-offset-2 dark:focus:ring-offset-slate-950 transition ease-in-out duration-150 ${
                    disabled && 'opacity-50'
                } ` + className
            }
            disabled={disabled}
        >
            {children}
        </button>
    );
}
