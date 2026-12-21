export default function Checkbox({ className = '', ...props }) {
    return (
        <input
            {...props}
            type="checkbox"
            className={
                'rounded-sm border-slate-300 dark:border-slate-700 dark:bg-slate-900 text-primary-600 shadow-xs focus:ring-primary-500 ' +
                className
            }
        />
    );
}
