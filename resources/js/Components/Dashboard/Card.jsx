import React from "react";

export default function Card({
    icon,
    title,
    children,
    footer,
    className,
    form,
}) {
    const CardWrapper = form ? "form" : "div";
    const wrapperProps = form ? { onSubmit: form } : {};

    return (
        <CardWrapper {...wrapperProps}>
            {/* Header */}
            <div
                className={`px-5 py-4 rounded-t-xl border border-b-0 ${className} bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800`}
            >
                <div className="flex items-center gap-2.5">
                    {icon && (
                        <div className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-300">
                            {icon}
                        </div>
                    )}
                    <h3 className="font-semibold text-base tracking-tight text-slate-900 dark:text-slate-50">
                        {title}
                    </h3>
                </div>
            </div>

            {/* Content */}
            <div className="bg-white dark:bg-slate-900 px-5 py-5 border-x border-slate-200 dark:border-slate-800">
                {children}
            </div>

            {/* Footer */}
            {footer && (
                <div
                    className={`px-5 py-4 rounded-b-xl border border-t-0 ${className} bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800`}
                >
                    {footer}
                </div>
            )}
        </CardWrapper>
    );
}
