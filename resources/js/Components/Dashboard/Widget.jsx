import { useTheme } from '@/Context/ThemeSwitcherContext'
import React from 'react'

export default function Widget({ title, icon, subtitle, className, total, color }) {
    return (
        <div className={`${className} border border-slate-200 p-4 rounded-lg bg-white shadow-sm dark:bg-slate-900 dark:border-slate-800`}>
            <div className='flex justify-between items-center gap-4'>
                <div className='flex items-center gap-3'>
                    <div className={`p-2 rounded-lg ${color}`}>
                        {icon}
                    </div>
                    <div className='flex flex-col'>
                        <div className='font-medium text-slate-900 dark:text-slate-50'>{title}</div>
                        <div className='text-xs text-slate-500 dark:text-slate-400'>{subtitle}</div>
                    </div>
                </div>
                <div className='font-semibold text-base tabular-nums p-2 text-slate-900 dark:text-slate-50'>
                    {total}
                </div>
            </div>
        </div>
    )
}
