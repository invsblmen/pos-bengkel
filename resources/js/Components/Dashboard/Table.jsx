import React from 'react'
import EmptyState from '@/Components/Dashboard/EmptyState';

// Pola tabel kanonis daftar utama (DESIGN.md): satu skala header/sel,
// angka rata kanan tabular, aksi rata kanan. Halaman yang menulis tabel
// manual memakai konstanta ini, bukan string kelas sendiri.
const headAlign = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export const tableHeadRowClass = 'border-b border-primary-100 bg-linear-to-r from-primary-50/80 via-slate-50 to-accent-50/70 dark:border-slate-800 dark:from-primary-950/40 dark:via-slate-800/60 dark:to-accent-950/30';
export const tableBodyClass = 'divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900';
export const tableRowClass = 'transition-colors duration-150 hover:bg-primary-50/50 dark:hover:bg-primary-950/25';
export const tableHeadClass = (align = 'left') =>
    `px-4 py-3 ${headAlign[align] || headAlign.left} text-xs font-semibold text-slate-600 dark:text-slate-300`;
export const tableCellClass = (align = 'left') =>
    `px-4 py-3 ${headAlign[align] || headAlign.left} text-sm text-slate-700 dark:text-slate-300`;
export const tableNumericCellClass = 'px-4 py-3 text-right text-sm tabular-nums text-slate-700 dark:text-slate-300';
export const tableSortButtonClass = (align = 'left') =>
    `inline-flex items-center gap-1.5 rounded-sm transition-colors duration-150 hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:text-slate-50 ${align === 'center' ? 'w-full justify-center' : align === 'right' ? 'w-full justify-end' : ''}`;

const Card = ({ icon, title, className, children }) => {
    return (
        <>
            <div className={`velora-layered p-4 rounded-t-xl border border-slate-200 ${className} bg-white dark:bg-slate-900 dark:border-slate-800 `}>
                <div className='flex items-center gap-2 font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-50'>
                    {title}
                </div>
            </div>
            <div className='velora-layered bg-white dark:bg-slate-900 rounded-b-xl border border-t-0 border-slate-200 dark:border-slate-800'>
                {children}
            </div>
        </>

    )
}

const Table = ({ children, className = '' }) => {
    return (
        <div className="w-full overflow-x-auto">
            <table className={`w-full text-sm ${className}`}>
                {children}
            </table>
        </div>
    );
};

const Thead = ({ className = '', children }) => {
    return (
        <thead className={`${tableHeadRowClass} ${className}`}>{children}</thead>
    );
};

const Tbody = ({ className = '', children }) => {
    return (
        <tbody className={`${tableBodyClass} ${className}`}>
            {children}
        </tbody>
    );
};

const Td = ({ className = '', align = 'left', children }) => {
    return (
        <td className={`${tableCellClass(align)} align-middle ${className}`}>
            {children}
        </td>
    );
};

const Th = ({ className = '', align = 'left', ariaSort, children }) => {
    return (
        <th scope="col" aria-sort={ariaSort} className={`${tableHeadClass(align)} align-middle ${className}`}>
            {children}
        </th>
    );
};

const Empty = ({ colSpan, message, children }) => {
    return (
        <tr>
            <td colSpan={colSpan}>
                <EmptyState
                    title={message || 'Tidak ada data'}
                    action={children}
                    className="py-16"
                />
            </td>
        </tr>
    )
}

Table.Card = Card;
Table.Thead = Thead;
Table.Tbody = Tbody;
Table.Td = Td;
Table.Th = Th;
Table.Empty = Empty;

export default Table;
