import React from 'react';
import { IconTools } from '@tabler/icons-react';

// Logo bersama landing, Login/Register, dan dashboard agar tidak berbeda lagi.
// variant chip: kotak gradien Velora; solid: kotak netral slate.
export default function AppLogo({
    variant = 'chip',
    boxClass = 'h-8 w-8 rounded-lg',
    iconSize = 18,
    textClass = 'text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50',
    showText = true,
    className = 'gap-2',
}) {
    const box = variant === 'solid'
        ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
        : 'velora-icon-chip';
    return (
        <span className={`inline-flex items-center ${className}`} {...(showText ? {} : { role: 'img', 'aria-label': 'pos-bengkel' })}>
            <span className={`${box} ${boxClass} flex items-center justify-center`}>
                <IconTools size={iconSize} aria-hidden="true" />
            </span>
            {showText && <span className={textClass}>pos-bengkel</span>}
        </span>
    );
}
