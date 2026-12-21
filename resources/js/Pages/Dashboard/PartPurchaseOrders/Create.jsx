import React from 'react';
import { Head, useForm, Link } from '@inertiajs/react';
import { IconArrowLeft, IconPlus, IconX } from '@tabler/icons-react';
import { todayLocalDate } from '@/Utils/datetime';

export default function Create({ suppliers, parts }) {
    const { data, setData, post, errors, processing } = useForm({
        supplier_id: '',
        po_date: todayLocalDate(),
        expected_delivery_date: '',
        notes: '',
        items: [{ part_id: '', quantity: 1, unit_price: 0 }],
    });

    const handleChange = (field, value) => {
        setData(field, value);
    };

    const handleItemChange = (index, field, value) => {
        const newItem = [...data.items];
        newItem[index] = { ...newItem[index], [field]: field === 'quantity' || field === 'unit_price' ? parseInt(value) || 0 : value };

        // Auto-fill unit_price when part is selected
        if (field === 'part_id' && value) {
            const selectedPart = parts.find(p => p.id == value);
            if (selectedPart) {
                newItem[index].unit_price = selectedPart.buy_price || 0;
            }
        }

        setData('items', newItem);
    };

    const addItem = () => {
        setData('items', [...data.items, { part_id: '', quantity: 1, unit_price: 0 }]);
    };

    const removeItem = (index) => {
        if (data.items.length > 1) {
            setData('items', data.items.filter((_, i) => i !== index));
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        post(route('part-purchase-orders.store'));
    };

    return (
        <>
            <Head title="Buat Purchase Order" />
            <div className="p-6">
                <div className="flex items-center gap-4 mb-6">
                    <Link href={route('part-purchase-orders.index')} aria-label="Kembali" title="Kembali" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                        <IconArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Buat Purchase Order</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Buat PO baru ke supplier</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <div>
                            <label htmlFor="field-create-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Supplier *</label>
                            <select id="field-create-1"
                                value={data.supplier_id}
                                onChange={(e) => handleChange('supplier_id', e.target.value)}
                                className={`w-full h-11 px-4 rounded-lg border bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 ${errors.supplier_id ? 'border-danger-500 dark:border-danger-500' : 'border-slate-300 dark:border-slate-700'}`}
                            >
                                <option value="">Pilih supplier</option>
                                {suppliers.map(s => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </select>
                            {errors.supplier_id && <p className="text-xs text-danger-700 dark:text-danger-300 mt-1">{errors.supplier_id}</p>}
                        </div>

                        <div>
                            <label htmlFor="field-create-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Tanggal PO *</label>
                            <input id="field-create-2"
                                type="date"
                                value={data.po_date}
                                onChange={(e) => handleChange('po_date', e.target.value)}
                                className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            {errors.po_date && <p className="text-xs text-danger-700 dark:text-danger-300 mt-1">{errors.po_date}</p>}
                        </div>

                        <div>
                            <label htmlFor="field-create-3" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Perkiraan Tanggal Pengiriman</label>
                            <input id="field-create-3"
                                type="date"
                                value={data.expected_delivery_date}
                                onChange={(e) => handleChange('expected_delivery_date', e.target.value)}
                                className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label htmlFor="field-create-4" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Catatan</label>
                            <textarea id="field-create-4"
                                value={data.notes}
                                onChange={(e) => handleChange('notes', e.target.value)}
                                placeholder="Tambahkan catatan..."
                                rows="3"
                                className="w-full px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                    </div>

                    {/* Item */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 mb-6">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Item</h3>
                            <button
                                type="button"
                                onClick={addItem}
                                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-white transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconPlus size={16} />
                                <span>Tambah Item</span>
                            </button>
                        </div>

                        <div className="space-y-4">
                            {data.items.map((item, idx) => (
                                <div key={idx} className="flex gap-4 items-end">
                                    <div className="flex-1">
                                        <label htmlFor={`field-create-5-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Sparepart</label>
                                        <select id={`field-create-5-${idx}`}
                                            value={item.part_id}
                                            onChange={(e) => handleItemChange(idx, 'part_id', e.target.value)}
                                            className={`w-full h-11 px-3 rounded-lg border bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 ${errors[`items.${idx}.part_id`] ? 'border-danger-500 dark:border-danger-500' : 'border-slate-300 dark:border-slate-700'}`}
                                        >
                                            <option value="">Pilih sparepart</option>
                                            {parts.map(p => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor={`field-create-6-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Jumlah</label>
                                        <input id={`field-create-6-${idx}`}
                                            type="number"
                                            min="1"
                                            value={item.quantity}
                                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                                            className="w-24 h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor={`field-create-7-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Harga</label>
                                        <input id={`field-create-7-${idx}`}
                                            type="number"
                                            min="0"
                                            value={item.unit_price}
                                            onChange={(e) => handleItemChange(idx, 'unit_price', e.target.value)}
                                            className="w-32 h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeItem(idx)}
                                        disabled={data.items.length === 1} aria-label={`Hapus item ${idx + 1}`} title="Hapus item"
                                        className="h-11 w-11 flex items-center justify-center rounded-lg text-danger-700 hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/40 transition-colors disabled:opacity-50"
                                    >
                                        <IconX size={18} className="text-danger-600" />
                                    </button>
                                </div>
                            ))}
                        </div>
                        {errors.items && <p className="text-xs text-danger-700 dark:text-danger-300 mt-2">{errors.items}</p>}
                    </div>

                    {/* Aksi form */}
                    <div className="flex gap-2 justify-end">
                        <Link
                            href={route('part-purchase-orders.index')}
                            className="inline-flex min-h-10 items-center px-6 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                        >
                            Batal
                        </Link>
                        <button
                            type="submit"
                            disabled={processing}
                            className="px-6 py-2.5 rounded-lg text-white transition-colors disabled:opacity-50 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            {processing ? 'Menyimpan...' : 'Buat PO'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
