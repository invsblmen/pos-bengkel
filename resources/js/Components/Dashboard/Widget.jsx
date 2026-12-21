import React from 'react'
import { StatTileChip } from '@/Components/Dashboard/PageHeader'

// Kartu statistik lama; kini mengikuti pola resmi titik status.
// Prop icon/color pemanggil lama diterima agar tidak pecah, tetapi
// glyph ikon tidak lagi digambar. Tile KPI baru memakai StatTile.
export default function Widget({ title, subtitle, className, total }) {
    const count = Number(total) || 0
    return (
        <div className={`${className} velora-layered border border-slate-200 p-4 rounded-xl bg-white dark:bg-slate-900 dark:border-slate-800`}>
            <div className='flex justify-between items-center gap-4'>
                <div className='flex items-center gap-3'>
                    <StatTileChip tone="slate" count={count} />
                    <div className='flex flex-col'>
                        <div className='font-medium text-slate-900 dark:text-slate-50'>{title}</div>
                        <div className='text-xs text-slate-600 dark:text-slate-300'>{subtitle}</div>
                    </div>
                </div>
                <div className={`font-semibold text-base tabular-nums p-2 ${count === 0 ? 'text-slate-600 dark:text-slate-300' : 'text-slate-900 dark:text-slate-50'}`}>
                    {total}
                </div>
            </div>
        </div>
    )
}
