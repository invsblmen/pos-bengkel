import React, { useId, useState } from 'react'
import { Listbox } from '@headlessui/react'
import { IconChevronDown, IconCircle, IconCircleFilled } from '@tabler/icons-react'

export default function InputSelect({ selected, data, setSelected, label, errors, placeholder, multiple = false, searchable = false, displayKey = 'name' }) {
    const [search, setSearch] = useState('')
    const errorId = `${useId()}-error`

    const filteredData = data.filter(item =>
        item[displayKey]?.toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div className='flex flex-col gap-2'>
            <Listbox value={selected} onChange={setSelected} multiple={multiple} by="id">
                {label && <Listbox.Label className='text-slate-600 dark:text-slate-300 text-sm'>{label}</Listbox.Label>}
                <Listbox.Button aria-invalid={errors ? true : undefined} aria-describedby={errors ? errorId : undefined} className={'w-full px-3 py-1.5 border text-sm rounded-md focus:outline-hidden focus:ring-0 flex justify-between items-center gap-8 bg-white text-slate-700 focus:border-slate-200 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:focus:border-slate-700 dark:border-slate-800'}>
                    {multiple ? (
                        selected.length > 0 ? selected.map(item => item[displayKey]).join(', ') : placeholder
                    ) : (
                        selected ? selected[displayKey] : placeholder
                    )}
                    <IconChevronDown size={20} strokeWidth={1.5} />
                </Listbox.Button>
                <Listbox.Options className={'p-4 border rounded-lg flex flex-col gap-2 bg-slate-100 dark:border-slate-900 dark:bg-slate-950'}>
                    {searchable && (
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cari..." aria-label="Cari pilihan"
                            className="w-full px-3 py-1.5 mb-2 text-sm border rounded-md bg-white text-slate-700 border-slate-200 focus:outline-hidden focus:border-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:focus:border-slate-700"
                        />
                    )}
                    {filteredData.map((item) => (
                        <Listbox.Option key={item.id} value={item}>
                            {({ selected }) => (
                                <div
                                    className='text-sm cursor-pointer px-3 py-1.5 rounded-lg flex items-center gap-2 bg-white text-slate-700 hover:bg-slate-200 border dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 '>
                                    {selected ? <IconCircleFilled size={15} strokeWidth={1.5} className='text-accent-500' /> : <IconCircle size={15} strokeWidth={1.5} />}
                                    {item[displayKey]}
                                </div>
                            )}
                        </Listbox.Option>
                    ))}
                </Listbox.Options>
            </Listbox>
            {errors && (
                <small id={errorId} className='text-xs text-danger-600 dark:text-danger-400'>{errors}</small>
            )}
        </div>
    )
}
