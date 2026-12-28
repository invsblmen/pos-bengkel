import React from 'react'
import { Listbox } from '@headlessui/react'
import { IconChevronDown, IconCircle, IconCircleFilled } from '@tabler/icons-react'
export default function ListBox({ selected, data, setSelected, label, errors }) {

    const preview = selected.length ?
        selected.length >= 4 ? `jumlah hak akses terpilih ${selected.length}` :
            selected.map((item) => item.name).join(', ')
        :
        'Pilih Hak Akses'

    return (
        <div className='flex flex-col gap-2'>
            <label className='text-slate-600 text-sm'>{label}</label>
            <Listbox value={selected} onChange={setSelected} multiple by="id">
                <Listbox.Button className={'w-full px-3 py-1.5 border text-sm rounded-md focus:outline-hidden focus:ring-0 flex justify-between items-center gap-8 bg-white text-slate-700 focus:border-slate-200 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:focus:border-slate-700 dark:border-slate-800'}>
                    {preview}
                    <IconChevronDown size={20} strokeWidth={1.5} />
                </Listbox.Button>
                <Listbox.Options className={' p-4 border rounded-lg flex flex-wrap gap-2 bg-slate-100 dark:border-slate-900 dark:bg-slate-950'}>
                    {data.map((item) => (
                        <Listbox.Option key={item.id} value={item}>
                            {({ selected }) => (
                                <div
                                    className='text-sm cursor-pointer px-3 py-1.5 rounded-lg flex items-center gap-2 bg-white text-slate-700 hover:bg-slate-200 border dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 '>
                                    {selected ? <IconCircleFilled size={15} strokeWidth={1.5} className='text-accent-500' /> : <IconCircle size={15} strokeWidth={1.5} />}
                                    {item.name}
                                </div>
                            )}
                        </Listbox.Option>
                    ))}
                </Listbox.Options>
            </Listbox>
            {errors && (
                <small className='text-xs text-danger-500'>{errors}</small>
            )}
        </div>
    )
}
