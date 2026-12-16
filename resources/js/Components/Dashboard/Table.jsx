import React from 'react'

// Pola tabel kanonis daftar utama (DESIGN.md): satu skala header/sel,
// angka rata kanan tabular, aksi rata kanan. Halaman yang menulis tabel
// manual memakai konstanta ini, bukan string kelas sendiri.
const headAlign = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export const tableHeadRowClass = 'border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60';
export const tableBodyClass = 'divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900';
export const tableRowClass = 'transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40';
export const tableHeadClass = (align = 'left') =>
    `px-4 py-3 ${headAlign[align] || headAlign.left} text-xs font-medium text-slate-500 dark:text-slate-400`;
export const tableCellClass = (align = 'left') =>
    `px-4 py-3 ${headAlign[align] || headAlign.left} text-sm text-slate-700 dark:text-slate-300`;
export const tableNumericCellClass = 'px-4 py-3 text-right text-sm tabular-nums text-slate-700 dark:text-slate-300';
export const tableSortButtonClass = (align = 'left') =>
    `inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-slate-50 ${align === 'center' ? 'w-full justify-center' : align === 'right' ? 'w-full justify-end' : ''}`;

const Card = ({ icon, title, className, children }) => {
    return (
        <>
            <div className={`p-4 rounded-t-lg border border-slate-200 ${className} bg-white dark:bg-slate-900 dark:border-slate-800 `}>
                <div className='flex items-center gap-2 font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-50'>
                    {title}
                </div>
            </div>
            <div className='bg-white dark:bg-slate-900 rounded-b-lg border border-t-0 border-slate-200 dark:border-slate-800'>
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
                <div className="flex items-center justify-center h-96">
                    <div className="text-center text-sm text-slate-500 dark:text-slate-400">
                        {children}
                        <div className="mt-5">
                            {message}
                        </div>
                    </div>
                </div>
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
