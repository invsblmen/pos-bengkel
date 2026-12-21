import React, { useState } from 'react';
import { Head, useForm, Link } from '@inertiajs/react';
import { IconArrowLeft, IconPlus, IconX } from '@tabler/icons-react';
import { todayLocalDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

export default function Create({ customers, parts }) {
    const { data, setData, post, errors, processing } = useForm({
        customer_id: '',
        order_date: todayLocalDate(),
        expected_delivery_date: '',
        notes: '',
        items: [{ part_id: '', quantity: 1, unit_price: 0, discount_type: 'none', discount_value: 0 }],
        discount_type: 'none',
        discount_value: 0,
        tax_type: 'none',
        tax_value: 0,
    });

    const [itemErrors, setItemErrors] = useState({});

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
                newItem[index].unit_price = selectedPart.sell_price || 0;
            }
        }

        setData('items', newItem);
    };

    const addItem = () => {
        setData('items', [...data.items, { part_id: '', quantity: 1, unit_price: 0, discount_type: 'none', discount_value: 0 }]);
    };

    const removeItem = (index) => {
        if (data.items.length > 1) {
            setData('items', data.items.filter((_, i) => i !== index));
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        post(route('part-sales-orders.store'));
    };

    const calculateItemSubtotal = (item) => {
        return item.quantity * item.unit_price;
    };

    const calculateItemDiscount = (item) => {
        const subtotal = calculateItemSubtotal(item);
        if (item.discount_type === 'percent') {
            return subtotal * (item.discount_value / 100);
        } else if (item.discount_type === 'fixed') {
            return item.discount_value;
        }
        return 0;
    };

    const calculateItemTotal = (item) => {
        return calculateItemSubtotal(item) - calculateItemDiscount(item);
    };

    const itemsSubtotal = data.items.reduce((acc, item) => acc + calculateItemTotal(item), 0);

    const transactionDiscount = (() => {
        if (data.discount_type === 'percent') {
            return itemsSubtotal * (data.discount_value / 100);
        } else if (data.discount_type === 'fixed') {
            return data.discount_value;
        }
        return 0;
    })();

    const afterDiscount = itemsSubtotal - transactionDiscount;

    const taxAmount = (() => {
        if (data.tax_type === 'percent') {
            return afterDiscount * (data.tax_value / 100);
        } else if (data.tax_type === 'fixed') {
            return data.tax_value;
        }
        return 0;
    })();

    const grandTotal = afterDiscount + taxAmount;


    return (
        <>
            <Head title="Buat Sales Order" />
            <div className="p-6">
                <div className="flex items-center gap-4 mb-6">
                    <Link href={route('part-sales-orders.index')} aria-label="Kembali" title="Kembali" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                        <IconArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Buat Sales Order</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Tambah sales order baru</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <div>
                            <label htmlFor="field-create-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Pelanggan *</label>
                            <select id="field-create-1"
                                value={data.customer_id}
                                onChange={(e) => handleChange('customer_id', e.target.value)}
                                className={`w-full h-11 px-4 rounded-lg border bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-950 dark:text-slate-50 ${errors.customer_id ? 'border-danger-500 dark:border-danger-500' : 'border-slate-300 dark:border-slate-700'}`}
                            >
                                <option value="">Pilih pelanggan</option>
                                {customers.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                            {errors.customer_id && <p className="text-xs text-danger-700 dark:text-danger-300 mt-1">{errors.customer_id}</p>}
                        </div>

                        <div>
                            <label htmlFor="field-create-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Tanggal Pesanan *</label>
                            <input id="field-create-2"
                                type="date"
                                value={data.order_date}
                                onChange={(e) => handleChange('order_date', e.target.value)}
                                className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                            {errors.order_date && <p className="text-xs text-danger-700 dark:text-danger-300 mt-1">{errors.order_date}</p>}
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
                                <div key={idx} className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                                    <div className="flex gap-4 items-end">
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

                                    {/* Item Discount */}
                                    <div className="flex gap-4 items-end border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <div className="flex-1">
                                            <label htmlFor={`field-create-8-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tipe Diskon</label>
                                            <select id={`field-create-8-${idx}`}
                                                value={item.discount_type}
                                                onChange={(e) => handleItemChange(idx, 'discount_type', e.target.value)}
                                                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            >
                                                <option value="none">Tidak Ada</option>
                                                <option value="percent">Persen (%)</option>
                                                <option value="fixed">Nilai Tetap</option>
                                            </select>
                                        </div>
                                        {item.discount_type !== 'none' && (
                                            <div className="flex-1">
                                                <label htmlFor={`field-create-9-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                                    {item.discount_type === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}
                                                </label>
                                                <input id={`field-create-9-${idx}`}
                                                    type="number"
                                                    min="0"
                                                    value={item.discount_value}
                                                    onChange={(e) => handleItemChange(idx, 'discount_value', e.target.value)}
                                                    placeholder={item.discount_type === 'percent' ? '0-100' : '0'}
                                                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                />
                                            </div>
                                        )}
                                        <div className="text-right">
                                            <div className="text-xs text-slate-500 dark:text-slate-400">Subtotal: {formatCurrency(calculateItemSubtotal(item))}</div>
                                            {calculateItemDiscount(item) > 0 && (
                                                <div className="text-xs text-danger-700 dark:text-danger-300">Diskon: -{formatCurrency(calculateItemDiscount(item))}</div>
                                            )}
                                            <div className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">Total: {formatCurrency(calculateItemTotal(item))}</div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                        {errors.items && <p className="text-xs text-danger-700 dark:text-danger-300 mt-2">{errors.items}</p>}

                        {/* Transaction Summary */}
                        {data.items.length > 0 && (
                            <div className="mt-6 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4">
                                <h3 className="font-semibold text-slate-900 dark:text-slate-50 mb-3">Ringkasan Transaksi</h3>

                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-600 dark:text-slate-400">Subtotal Item:</span>
                                        <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(itemsSubtotal)}</span>
                                    </div>

                                    {/* Transaction Discount */}
                                    <div className="border-t border-slate-200 dark:border-slate-700 pt-2">
                                        <div className="flex gap-3 items-end mb-2">
                                            <div className="flex-1">
                                                <label htmlFor="field-create-10" className="block text-sm font-medium text-slate-700 mb-2">Diskon Transaksi</label>
                                                <select id="field-create-10" value={data.discount_type} onChange={(e) => handleChange('discount_type', e.target.value)} className="w-full h-10 rounded-lg border px-3 text-sm">
                                                    <option value="none">Tidak Ada</option>
                                                    <option value="percent">Persen (%)</option>
                                                    <option value="fixed">Nilai Tetap</option>
                                                </select>
                                            </div>
                                            {data.discount_type !== 'none' && (
                                                <div className="flex-1">
                                                    <label htmlFor="field-create-11" className="block text-sm font-medium text-slate-700 mb-2">
                                                        {data.discount_type === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}
                                                    </label>
                                                    <input id="field-create-11"
                                                        type="number"
                                                        value={data.discount_value}
                                                        onChange={(e) => handleChange('discount_value', e.target.value)}
                                                        placeholder={data.discount_type === 'percent' ? '0-100' : '0'}
                                                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                    />
                                                </div>
                                            )}
                                            <div className="text-right">
                                                {transactionDiscount > 0 && (
                                                    <span className="text-sm text-danger-600 font-medium">-{formatCurrency(transactionDiscount)}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-600 dark:text-slate-400">Setelah Diskon:</span>
                                        <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(afterDiscount)}</span>
                                    </div>

                                    {/* Tax */}
                                    <div className="border-t border-slate-200 dark:border-slate-700 pt-2">
                                        <div className="flex gap-3 items-end mb-2">
                                            <div className="flex-1">
                                                <label htmlFor="field-create-12" className="block text-sm font-medium text-slate-700 mb-2">Pajak</label>
                                                <select id="field-create-12" value={data.tax_type} onChange={(e) => handleChange('tax_type', e.target.value)} className="w-full h-10 rounded-lg border px-3 text-sm">
                                                    <option value="none">Tidak Ada</option>
                                                    <option value="percent">Persen (%)</option>
                                                    <option value="fixed">Nilai Tetap</option>
                                                </select>
                                            </div>
                                            {data.tax_type !== 'none' && (
                                                <div className="flex-1">
                                                    <label htmlFor="field-create-13" className="block text-sm font-medium text-slate-700 mb-2">
                                                        {data.tax_type === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}
                                                    </label>
                                                    <input id="field-create-13"
                                                        type="number"
                                                        value={data.tax_value}
                                                        onChange={(e) => handleChange('tax_value', e.target.value)}
                                                        placeholder={data.tax_type === 'percent' ? '0-100' : '0'}
                                                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                    />
                                                </div>
                                            )}
                                            <div className="text-right">
                                                {taxAmount > 0 && (
                                                    <span className="text-sm text-success-700 font-medium">+{formatCurrency(taxAmount)}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex justify-between text-lg font-semibold tabular-nums border-t border-slate-300 pt-2">
                                        <span className="text-slate-900">Total Akhir:</span>
                                        <span className="text-slate-600 dark:text-slate-300">{formatCurrency(grandTotal)}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Aksi form */}
                    <div className="flex gap-2 justify-end">
                        <Link
                            href={route('part-sales-orders.index')}
                            className="inline-flex min-h-10 items-center px-6 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                        >
                            Batal
                        </Link>
                        <button
                            type="submit"
                            disabled={processing}
                            className="px-6 py-2.5 rounded-lg text-white transition-colors disabled:opacity-50 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            {processing ? 'Menyimpan...' : 'Create Order'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
