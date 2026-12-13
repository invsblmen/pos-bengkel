import React, { useId } from "react";

export default function Input({ label, type, className, errors, id, ...props }) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const describedBy = [props["aria-describedby"], errors ? errorId : null]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
        <div className="flex flex-col gap-2">
            {label && (
                <label htmlFor={inputId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {label}
                </label>
            )}
            <input
                {...props}
                id={inputId}
                type={type}
                aria-invalid={errors ? true : undefined}
                aria-describedby={describedBy}
                className={`
                    w-full h-11 px-4 text-sm rounded-xl
                    border border-slate-200 dark:border-slate-700
                    bg-slate-50 dark:bg-slate-800
                    text-slate-800 dark:text-slate-200
                    placeholder-slate-400 dark:placeholder-slate-500
                    focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500
                    transition-all duration-200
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
