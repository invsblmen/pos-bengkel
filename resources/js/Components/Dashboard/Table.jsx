import React from 'react'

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

const Table = ({ children }) => {
    return (
        <div className="w-full overflow-hidden overflow-x-auto border-collapse rounded-b-lg border border-t-0 border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-sm">
                {children}
            </table>
        </div>
    );
};

const Thead = ({ className, children }) => {
    return (
        <thead className={`${className} border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60`}>{children}</thead>
    );
};

const Tbody = ({ className, children }) => {
    return (
        <tbody className={`${className} divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900`}>
            {children}
        </tbody>
    );
};

const Td = ({ className, children }) => {
    return (
        <td
            className={`${className} whitespace-nowrap p-4 align-middle text-slate-700 dark:text-slate-300`}
        >
            {children}
        </td>
    );
};

const Th = ({ className, children }) => {
    return (
        <th
            scope="col"
            className={`${className} h-11 px-4 text-left align-middle text-xs font-medium text-slate-500 dark:text-slate-400`}
        >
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
