export default function Checkbox({ label, errors, ...props }) {
    return (
        <div>
            <div className="flex flex-row items-center gap-2">
                <input
                    {...props}
                    type="checkbox"
                    className={'rounded-md bg-white border-slate-200 dark:bg-slate-950 dark:border-slate-800 checked:bg-teal-500'}
                />
                <label className="text-sm text-slate-700 dark:text-slate-400">{label}</label>

                {errors && (
                    <small className='text-xs text-red-500'>{errors}</small>
                )}
            </div>
        </div>

    );
}
