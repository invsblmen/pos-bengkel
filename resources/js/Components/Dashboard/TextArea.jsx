import React, { useId } from "react";

export default function Textarea({
    label,
    className,
    errors,
    rows = 4,
    id,
    ...props
}) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const describedBy = [props["aria-describedby"], errors ? errorId : null]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
        <div className="flex flex-col gap-2">
            {label && (
                <label htmlFor={inputId} className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {label}
                </label>
            )}
            <textarea
                {...props}
                id={inputId}
                rows={rows}
                aria-invalid={errors ? true : undefined}
                aria-describedby={describedBy}
                className={`
                    w-full px-3.5 py-3 text-sm rounded-lg shadow-xs
                    border border-slate-300 dark:border-slate-700
                    bg-white dark:bg-slate-950
                    text-slate-900 dark:text-slate-50
                    placeholder-slate-500 dark:placeholder-slate-400
                    focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500
                    transition-colors duration-150 resize-none
                    ${
                        errors
                            ? "border-danger-500 focus:border-danger-500 focus:ring-danger-500/20"
                            : ""
                    }
                    ${className || ""}
                `}
            />
            {errors && (
                <small id={errorId} className="text-xs text-danger-600 dark:text-danger-400">
                    {errors}
                </small>
            )}
        </div>
    );
}
