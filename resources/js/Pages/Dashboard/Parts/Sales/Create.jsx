import React, { useMemo, useState, useEffect } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import Button from '@/Components/Dashboard/Button';
import CustomerSelect from '@/Components/ServiceOrder/CustomerSelect';
import TransactionPaymentSection from '@/Components/TransactionPaymentSection';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import {
    IconArrowLeft, IconTrash, IconX, IconPlus, IconSearch,
    IconShoppingCart, IconReceipt, IconCash, IconCheck,
    IconAlertCircle, IconDiscount, IconPercentage, IconCurrencyDollar
} from '@tabler/icons-react';
import VoucherInput from '@/Components/VoucherInput';
import toast from 'react-hot-toast';
import { todayLocalDate } from '@/Utils/datetime';
import { roundToCashDenomination } from '@/Utils/cashRounding';
import { formatCurrency } from '@/Utils/format';

export default function Create({ parts = [], customers = [], availableVouchers = [], cashDenominations = [] }) {
    const [localCustomers, setLocalCustomers] = useState(customers);
    useEffect(() => { setLocalCustomers(customers || []); }, [customers]);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm({
        customer_id: '',
        sale_date: todayLocalDate(),
        items: [],
        notes: '',
        voucher_code: '',
        discount_type: 'percent',
        discount_value: 0,
        tax_type: 'percent',
        tax_value: 0,
        payment_method: 'cash',
        paid_amount: 0,
        payment_meta: {},
        status: 'confirmed',
        transfer_destination: '',
    });

    const [selectedPart, setSelectedPart] = useState(null);
    const [itemQty, setItemQty] = useState(1);
    const [itemPrice, setItemPrice] = useState(0);
    const [itemDiscountType, setItemDiscountType] = useState('percent');
    const [itemDiscountValue, setItemDiscountValue] = useState(0);
    const [itemWarrantyDays, setItemWarrantyDays] = useState(0);
    const [searchPart, setSearchPart] = useState('');
    const [isPartDropdownOpen, setIsPartDropdownOpen] = useState(false);

    const getPartId = (part) => part?.id ?? part?.part_id ?? part?.value ?? part?.key ?? null;
    const getPartName = (part) => part?.name ?? part?.part_name ?? part?.title ?? '';
    const getPartPrice = (part) => {
        const candidates = [part?.sell_price, part?.selling_price, part?.price, part?.unit_price];
        return Number(candidates.find((value) => Number(value) > 0) ?? 0);
    };
    const getPartNumber = (part) => part?.part_number ?? part?.part_no ?? part?.code ?? '';
    const getPartStock = (part) => part?.stock ?? part?.qty ?? part?.quantity ?? 0;

    const filteredParts = useMemo(() => {
        const term = searchPart.trim().toLowerCase();
        if (!term) return parts;
        return parts.filter((p) =>
            getPartName(p).toLowerCase().includes(term) ||
            getPartNumber(p).toLowerCase().includes(term)
        );
    }, [parts, searchPart]);


    const handlePaymentConfirm = (paymentData) => {
        const paymentReceivedAt = new Date().toISOString();
        setData('payment_method', paymentData.payment_method || 'cash');
        setData('paid_amount', Number(paymentData.paid_amount || 0));
        setData('transfer_destination', paymentData.transfer_destination || '');
        setData('payment_meta', {
            ...(paymentData.payment_meta || {}),
            payment_received_at: paymentReceivedAt,
        });
        setShowPaymentModal(false);
        toast.success('Data pembayaran tersimpan');
    };

    const handleSubmit = (e) => {
        e?.preventDefault?.();
        if (!data.customer_id) {
            toast.error('Pilih pelanggan terlebih dahulu');
            return;
        }
        if (data.items.length === 0) {
            toast.error('Minimal harus ada 1 item');
            return;
        }

        post(route('part-sales.store'), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Penjualan berhasil dibuat');
            },
            onError: (errors) => {
                if (errors.error) {
                    toast.error(errors.error);
                } else if (errors.items) {
                    toast.error('Ada kesalahan pada item penjualan');
                } else {
                    const firstError = Object.values(errors)[0];
                    toast.error(firstError || 'Gagal membuat penjualan');
                }
            },
        });
    };

    const addItem = (inputPart = null) => {
        let part = inputPart || selectedPart;
        let partId = getPartId(part);
        let partName = getPartName(part);
        if (!part) {
            toast.error('Pilih sparepart terlebih dahulu');
            return;
        }
        if (!partId) {
            const term = (partName || searchPart || '').trim().toLowerCase();
            const matchedPart = parts.find((p) => {
                const name = getPartName(p).toLowerCase();
                const number = getPartNumber(p).toLowerCase();
                return term && (name === term || number === term);
            });
            if (matchedPart) {
                part = matchedPart;
                partId = getPartId(matchedPart);
                partName = getPartName(matchedPart);
            }
        }
        if (!partId) {
            toast.error('Sparepart tidak valid');
            return;
        }
        if (itemQty < 1) {
            toast.error('Jumlah minimal 1');
            return;
        }
        if (itemPrice < 0) {
            toast.error('Harga tidak boleh negatif');
            return;
        }

        const exists = data.items.find((i) => i.part_id === partId);
        if (exists) {
            toast.error('Sparepart sudah ditambahkan');
            return;
        }

        const fallbackPrice = getPartPrice(part);
        const partNumber = getPartNumber(part);
        setData('items', [
            ...data.items,
            {
                part_id: partId,
                part_name: partName || `Part #${partId}`,
                part_number: partNumber,
                quantity: itemQty,
                unit_price: itemPrice || fallbackPrice,
                discount_type: itemDiscountType,
                discount_value: itemDiscountValue,
                warranty_period_days: itemWarrantyDays,
            },
        ]);

        // Reset form untuk input berikutnya
        setSelectedPart(null);
        setItemQty(1);
        setItemPrice(0);
        setItemDiscountType('percent');
        setItemDiscountValue(0);
        setItemWarrantyDays(0);
        setSearchPart('');

        toast.success('Item ditambahkan');
    };

    const updateItem = (index, field, value) => {
        const items = [...data.items];
        items[index][field] = value;
        setData('items', items);
    };

    const removeItem = (index) => {
        setData('items', data.items.filter((_, i) => i !== index));
    };

    const calculateSubtotal = (item) => (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
    const calculateItemDiscount = (item) => {
        const subtotal = calculateSubtotal(item);
        const type = item.discount_type || 'none';
        const value = Number(item.discount_value) || 0;
        if (type === 'percent') {
            return Math.min(subtotal, Math.round((subtotal * value) / 100));
        }
        if (type === 'fixed') {
            return Math.min(subtotal, Math.round(value));
        }
        return 0;
    };
    const calculateItemTotal = (item) => calculateSubtotal(item) - calculateItemDiscount(item);

    const itemsSubtotal = data.items.reduce((sum, item) => sum + calculateItemTotal(item), 0);

    const calculateTransactionDiscount = () => {
        const type = data.discount_type || 'none';
        const value = Number(data.discount_value) || 0;
        if (type === 'percent') {
            return Math.min(itemsSubtotal, Math.round((itemsSubtotal * value) / 100));
        }
        if (type === 'fixed') {
            return Math.min(itemsSubtotal, Math.round(value));
        }
        return 0;
    };

    const transactionDiscount = calculateTransactionDiscount();
    const afterDiscount = Math.max(0, itemsSubtotal - transactionDiscount);

    const calculateTax = () => {
        const type = data.tax_type || 'none';
        const value = Number(data.tax_value) || 0;
        if (type === 'percent') {
            return Math.round((afterDiscount * value) / 100);
        }
        if (type === 'fixed') {
            return Math.round(value);
        }
        return 0;
    };

    const taxAmount = calculateTax();
    // Voucher discount (client-side preview when voucher code entered)
    const voucherFromCode = (data.voucher_code || '')
        ? (availableVouchers || []).find(v => (v.code || '').toUpperCase() === (data.voucher_code || '').toString().toUpperCase())
        : null;

    const voucherDiscountAmount = (() => {
        if (!voucherFromCode) return 0;
        const subtotal = Math.max(0, Number(itemsSubtotal || 0));
        const type = voucherFromCode.discount_type || 'percent';
        const val = Number(voucherFromCode.discount_value || 0);
        let discount = 0;
        if (type === 'percent') {
            discount = Math.round((subtotal * val) / 100);
        } else if (type === 'fixed') {
            discount = Math.round(val);
        }
        if (voucherFromCode.max_discount) {
            discount = Math.min(discount, Number(voucherFromCode.max_discount || 0));
        }
        return Math.max(0, Math.min(discount, subtotal - transactionDiscount));
    })();

    const rawTotalAmount = Math.max(0, afterDiscount + taxAmount - voucherDiscountAmount);
    const { roundingAdjustment, grandTotal: totalAmount } = roundToCashDenomination(rawTotalAmount);
    const minimumDownPaymentReminder = Math.ceil(totalAmount * 0.5);
    const remainingAmount = Math.max(0, totalAmount - (Number(data.paid_amount) || 0));
    const paymentStatus = totalAmount === 0
        ? 'unpaid'
        : Number(data.paid_amount) >= totalAmount
            ? 'paid'
            : Number(data.paid_amount) > 0
                ? 'partial'
                : 'unpaid';

    return (
        <>
            <Head title="Buat Penjualan Sparepart" />

            <div className="min-h-screen -m-6 p-4 sm:p-5 lg:p-6 space-y-6">
                {/* Header halaman */}
                <div className="rounded-xl shadow-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                    <div className="px-6 py-5">
                        <div className="flex items-center justify-between gap-6">
                            <div className="flex items-center gap-4">
                                <Link href={route('part-sales.index')}>
                                    <button aria-label="Kembali" title="Kembali" className="flex items-center justify-center w-11 h-11 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-150">
                                        <IconArrowLeft size={20} />
                                    </button>
                                </Link>
                                <div>
                                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-3">
                                        <IconShoppingCart size={24} className="text-slate-500 dark:text-slate-400" />
                                        Penjualan Sparepart Baru
                                    </h1>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Isi pelanggan, item sparepart, lalu pembayaran.</p>
                                </div>
                            </div>
                            <div className="hidden lg:flex items-center gap-4">
                                <div className="text-right">
                                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Total Transaksi</p>
                                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(totalAmount)}</p>
                                    {data.items.length > 0 && (
                                        <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">{data.items.length} item</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div>
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Informasi Penjualan */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
                            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                        <IconReceipt size={20} />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Informasi Penjualan</h2>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Detail transaksi dan pelanggan</p>
                                    </div>
                                </div>
                            </div>
                            <div className="p-6 space-y-4">
                                {/* Pelanggan */}
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800">
                                    <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Pelanggan
                                    </label>
                                    <CustomerSelect
                                        customers={localCustomers}
                                        selected={data.customer_id ? localCustomers.find(c => c.id === data.customer_id) : null}
                                        onSelect={(customer) => setData('customer_id', customer?.id || '')}
                                        placeholder="Pilih pelanggan..."
                                        error={errors?.customer_id}
                                        onCustomerAdded={(newCustomer) => {
                                            setLocalCustomers([...localCustomers, newCustomer]);
                                            setData('customer_id', newCustomer.id);
                                        }}
                                    />
                                    {errors.customer_id && (
                                        <p className="text-xs text-danger-700 dark:text-danger-300 mt-2 flex items-center gap-1">
                                            <IconAlertCircle size={14} /> {errors.customer_id}
                                        </p>
                                    )}
                                </div>

                                {/* Tanggal, status, catatan */}
                                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                    {/* Tanggal */}
                                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800">
                                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Tanggal Penjualan
                                        </label>
                                        <input
                                            type="date"
                                            value={data.sale_date}
                                            onChange={(e) => setData('sale_date', e.target.value)}
                                            className={`w-full h-10 px-3 rounded-lg border text-sm font-semibold ${
                                                errors.sale_date
                                                    ? 'border-danger-500 focus:ring-primary-500/25'
                                                    : 'border-success-300 dark:border-success-700 focus:ring-primary-500/25 focus:border-primary-500'
                                            } dark:bg-success-900/30 dark:text-white transition-colors duration-150`}
                                        />
                                        {errors.sale_date && (
                                            <p className="text-xs text-danger-700 dark:text-danger-300 mt-1 flex items-center gap-1">
                                                <IconAlertCircle size={12} /> {errors.sale_date}
                                            </p>
                                        )}
                                    </div>

                                    {/* Status */}
                                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800">
                                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Status Penjualan
                                        </label>
                                        <select
                                            value={data.status}
                                            onChange={(e) => setData('status', e.target.value)}
                                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 text-sm font-semibold focus:ring-primary-500/25 focus:border-primary-500 transition-colors duration-150"
                                        >
                                            <option value="draft">Draf</option>
                                            <option value="confirmed">Dikonfirmasi</option>
                                            <option value="waiting_stock">Pemesanan</option>
                                        </select>
                                        <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            {data.status === 'draft'
                                                ? 'Draft tidak mengurangi stok'
                                                : data.status === 'waiting_stock'
                                                    ? 'Pengingat: untuk pemesanan, DP disarankan minimal 50% dari total.'
                                                    : 'Konfirmasi akan mengurangi stok'}
                                        </p>
                                    </div>

                                    {/* Catatan */}
                                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800">
                                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Catatan
                                        </label>
                                        <input
                                            type="text"
                                            value={data.notes}
                                            onChange={(e) => setData('notes', e.target.value)}
                                            placeholder="Tambahkan catatan..."
                                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 text-sm font-medium focus:ring-primary-500/25 focus:border-primary-500 transition-colors duration-150"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Item */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-visible">
                            <div className="px-6 py-4 border-b bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                        <IconShoppingCart size={20} />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Item Penjualan</h2>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">
                                            {data.items.length} item dipilih
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Tambah item */}
                            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                <div className="flex flex-col gap-3 lg:flex-row lg:flex-nowrap lg:items-end">
                                    <div className="flex-1 min-w-[320px]">
                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Cari Sparepart</label>
                                        <div className="relative">
                                            <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                            <input
                                                type="text"
                                                value={searchPart}
                                                onChange={(e) => {
                                                    setSearchPart(e.target.value);
                                                    setIsPartDropdownOpen(true);
                                                }}
                                                onFocus={() => setIsPartDropdownOpen(true)}
                                                onBlur={() => setTimeout(() => setIsPartDropdownOpen(false), 150)}
                                                placeholder="Cari nama atau kode part..."
                                                className="w-full h-10 pl-9 pr-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm font-medium text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                            />
                                            {searchPart && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSearchPart('');
                                                        setIsPartDropdownOpen(true);
                                                    }}
                                                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                                    aria-label="Hapus pencarian" title="Hapus pencarian"
                                                >
                                                    <IconX size={16} />
                                                </button>
                                            )}
                                            {isPartDropdownOpen && (
                                                <div className="absolute z-20 mt-2 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
                                                    {filteredParts.length > 0 ? (
                                                        <div className="divide-y divide-slate-200 dark:divide-slate-700">
                                                            {filteredParts.map((part, index) => (
                                                                <button
                                                                    key={getPartId(part) ?? `part-${index}`}
                                                                    type="button"
                                                                    onMouseDown={(e) => {
                                                                        e.preventDefault();
                                                                        const partId = getPartId(part);
                                                                        const partName = getPartName(part);
                                                                        setSelectedPart({ ...part, id: partId, name: partName });
                                                                        setItemPrice(getPartPrice(part));
                                                                        setSearchPart(partName || '');
                                                                        setIsPartDropdownOpen(false);
                                                                    }}
                                                                    className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                                >
                                                                    <div className="flex items-center justify-between gap-3">
                                                                        <div className="min-w-0">
                                                                            <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                                                {getPartName(part) || 'Tanpa nama'}
                                                                            </div>
                                                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                                {getPartNumber(part) ? `Kode: ${getPartNumber(part)}` : 'Tanpa kode'} · Stok: {getPartStock(part)}
                                                                            </div>
                                                                        </div>
                                                                        <div className="whitespace-nowrap text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                                            {formatCurrency(getPartPrice(part))}
                                                                        </div>
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                                                            Sparepart tidak ditemukan
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="w-20">
                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Jumlah</label>
                                        <input
                                            type="number"
                                            min="1"
                                            value={itemQty}
                                            onChange={(e) => setItemQty(parseInt(e.target.value) || 1)}
                                            className="w-full h-10 px-2 text-center text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                        />
                                    </div>
                                    <div className="w-36">
                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Harga</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={itemPrice}
                                            onChange={(e) => setItemPrice(parseInt(e.target.value) || 0)}
                                            className="w-full h-10 px-3 text-right text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                        />
                                    </div>
                                    <div className="w-52">
                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Diskon</label>
                                        <div className="flex items-center gap-2">
                                            <div className="inline-flex h-10 rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
                                                <button
                                                    type="button"
                                                    onClick={() => setItemDiscountType('percent')}
                                                    className={`px-2 text-[11px] font-semibold transition-colors ${
                                                        itemDiscountType === 'percent'
                                                            ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                            : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    %
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setItemDiscountType('fixed')}
                                                    className={`px-2 text-[11px] font-semibold transition-colors ${
                                                        itemDiscountType === 'fixed'
                                                            ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                            : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    Rp
                                                </button>
                                            </div>
                                            <div className="relative flex-1">
                                                {itemDiscountType === 'fixed' && (
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">Rp</span>
                                                )}
                                                {itemDiscountType === 'percent' && (
                                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">%</span>
                                                )}
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={itemDiscountValue}
                                                    onChange={(e) => setItemDiscountValue(parseFloat(e.target.value) || 0)}
                                                    className={`w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold text-sm focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 disabled:opacity-50 ${
                                                        itemDiscountType === 'fixed' ? 'pl-9 pr-3 text-right' : 'px-3 text-right'
                                                    } ${itemDiscountType === 'percent' ? 'pr-7' : ''}`}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="w-32">
                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Garansi (hari)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={itemWarrantyDays}
                                            onChange={(e) => setItemWarrantyDays(parseInt(e.target.value) || 0)}
                                            className="w-full h-10 px-3 text-right text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={addItem}
                                        disabled={!selectedPart}
                                        className="inline-flex h-11 min-w-[104px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-white shadow-sm transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 shrink-0 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconPlus size={16} /> Tambah
                                    </button>
                                </div>
                            </div>

                            {data.items.length > 0 ? (
                                <div className="space-y-2 p-2">
                                    <div className="hidden lg:block overflow-x-auto">
                                        <table className="w-full text-sm border-separate border-spacing-y-1">
                                            <thead>
                                                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                                                    <th scope="col" className="px-3 py-2 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Sparepart</th>
                                                    <th scope="col" className="px-3 py-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 w-24">Jumlah</th>
                                                    <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 w-36">Harga</th>
                                                    <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 w-44">Diskon</th>
                                                    <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 w-32">Garansi</th>
                                                    <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 w-32">Total</th>
                                                    <th scope="col" className="px-3 py-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 w-14">Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {data.items.map((item, index) => {
                                                    const discountAmount = calculateItemDiscount(item);
                                                    return (
                                                    <tr key={index} className="bg-white dark:bg-slate-900/70 shadow-sm ring-1 ring-slate-200/60 dark:ring-slate-800/60">
                                                        <td className="px-2 py-1.5 first:rounded-l-lg">
                                                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{item.part_name}</div>
                                                            {item.part_number && (
                                                                <div className="text-xs text-slate-500 dark:text-slate-400">Kode: {item.part_number}</div>
                                                            )}
                                                            {discountAmount > 0 && (
                                                                <div className="text-[11px] text-danger-700 dark:text-danger-300 mt-0.5 font-medium">
                                                                    -{formatCurrency(discountAmount)}
                                                                </div>
                                                            )}
                                                            {errors[`items.${index}.part_id`] && <p className="text-xs text-danger-700 mt-1">{errors[`items.${index}.part_id`]}</p>}
                                                        </td>
                                                        <td className="px-2 py-1.5 text-center">
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                aria-label={`Jumlah ${item.part_name || 'item'}`} value={item.quantity}
                                                                onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 0)}
                                                                className="w-16 h-10 px-2 text-center text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                            />
                                                        </td>
                                                        <td className="px-2 py-1.5 text-right">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                aria-label={`Harga ${item.part_name || 'item'}`} value={item.unit_price}
                                                                onChange={(e) => updateItem(index, 'unit_price', parseInt(e.target.value) || 0)}
                                                                className="w-32 h-10 px-2 text-right text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                            />
                                                        </td>
                                                        <td className="px-2 py-1.5">
                                                            <div className="flex items-center justify-end gap-2">
                                                                <div className="inline-flex h-10 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateItem(index, 'discount_type', 'percent')}
                                                                        className={`px-2 text-[11px] font-semibold transition-colors ${
                                                                            (item.discount_type || 'percent') === 'percent'
                                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                                        }`}
                                                                    >
                                                                        %
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateItem(index, 'discount_type', 'fixed')}
                                                                        className={`px-2 text-[11px] font-semibold transition-colors ${
                                                                            item.discount_type === 'fixed'
                                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                                        }`}
                                                                    >
                                                                        Rp
                                                                    </button>
                                                                </div>
                                                                <div className="relative">
                                                                    {item.discount_type === 'fixed' && (
                                                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">Rp</span>
                                                                    )}
                                                                    {item.discount_type !== 'fixed' && (
                                                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">%</span>
                                                                    )}
                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        aria-label={`Diskon ${item.part_name || 'item'}`} value={item.discount_value || 0}
                                                                        onChange={(e) => updateItem(index, 'discount_value', parseFloat(e.target.value) || 0)}
                                                                        className={`w-28 h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white text-[11px] font-semibold text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 text-right ${
                                                                            item.discount_type === 'fixed' ? 'pl-6 pr-2' : 'px-2 pr-6'
                                                                        }`}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-2 py-1.5 text-right">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                aria-label={`Garansi (hari) ${item.part_name || 'item'}`} value={item.warranty_period_days || 0}
                                                                onChange={(e) => updateItem(index, 'warranty_period_days', parseInt(e.target.value) || 0)}
                                                                className="w-24 h-10 px-2 text-right text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                            />
                                                        </td>
                                                        <td className="px-2 py-1.5 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                            {formatCurrency(calculateItemTotal(item))}
                                                        </td>
                                                        <td className="px-2 py-1.5 text-center last:rounded-r-lg">
                                                            <button
                                                                type="button"
                                                                onClick={() => removeItem(index)}
                                                                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-danger-700 transition-colors duration-150 hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/40"
                                                                title="Hapus item"
                                                                aria-label={`Hapus item ${item.part_name || `ke-${index + 1}`}`}
                                                            >
                                                                <IconTrash size={16} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Item tampilan kartu */}
                                    <div className="lg:hidden space-y-2">
                                        {data.items.map((item, index) => {
                                            const discountAmount = calculateItemDiscount(item);
                                            return (
                                            <div key={index} className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex-1">
                                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{item.part_name}</p>
                                                        {item.part_number && (
                                                            <p className="text-xs text-slate-500 dark:text-slate-400">Kode: {item.part_number}</p>
                                                        )}
                                                        {discountAmount > 0 && (
                                                            <p className="text-[11px] text-danger-700 dark:text-danger-300 mt-0.5 font-medium">
                                                                -{formatCurrency(discountAmount)}
                                                            </p>
                                                        )}
                                                        {errors[`items.${index}.part_id`] && <p className="text-xs text-danger-700 mt-1">{errors[`items.${index}.part_id`]}</p>}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeItem(index)}
                                                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-danger-700 transition-colors hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/40"
                                                        title="Hapus item"
                                                        aria-label={`Hapus item ${item.part_name || `ke-${index + 1}`}`}
                                                    >
                                                        <IconTrash size={16} />
                                                    </button>
                                                </div>

                                                <div className="grid grid-cols-3 gap-2">
                                                    <div>
                                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Jumlah</label>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            aria-label={`Jumlah ${item.part_name || 'item'}`} value={item.quantity}
                                                            onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 0)}
                                                            className="w-full h-10 px-2 text-center text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Harga</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            aria-label={`Harga ${item.part_name || 'item'}`} value={item.unit_price}
                                                            onChange={(e) => updateItem(index, 'unit_price', parseInt(e.target.value) || 0)}
                                                            className="w-full h-10 px-2 text-right text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Total</label>
                                                        <div className="h-10 px-2 rounded-md flex items-center justify-end rounded-md border border-slate-200 bg-white font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 text-xs">
                                                            {formatCurrency(calculateItemTotal(item))}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Garansi (hari)</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        aria-label={`Garansi (hari) ${item.part_name || 'item'}`} value={item.warranty_period_days || 0}
                                                        onChange={(e) => updateItem(index, 'warranty_period_days', parseInt(e.target.value) || 0)}
                                                        className="w-full h-10 px-2 text-right text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500"
                                                    />
                                                </div>

                                                <div>
                                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Diskon</label>
                                                    <div className="flex items-center gap-2">
                                                        <div className="inline-flex h-10 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden">
                                                            <button
                                                                type="button"
                                                                onClick={() => updateItem(index, 'discount_type', 'percent')}
                                                                className={`px-2 text-[11px] font-semibold transition-colors ${
                                                                    (item.discount_type || 'percent') === 'percent'
                                                                        ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                        : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                                }`}
                                                            >
                                                                %
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateItem(index, 'discount_type', 'fixed')}
                                                                className={`px-2 text-[11px] font-semibold transition-colors ${
                                                                    item.discount_type === 'fixed'
                                                                        ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                        : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                                }`}
                                                            >
                                                                Rp
                                                            </button>
                                                        </div>
                                                        <div className="relative flex-1">
                                                            {item.discount_type === 'fixed' && (
                                                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">Rp</span>
                                                            )}
                                                            {item.discount_type !== 'fixed' && (
                                                                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">%</span>
                                                            )}
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                aria-label={`Diskon ${item.part_name || 'item'}`} value={item.discount_value || 0}
                                                                onChange={(e) => updateItem(index, 'discount_value', parseFloat(e.target.value) || 0)}
                                                                className={`w-full h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white text-xs font-semibold text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 text-right ${
                                                                    item.discount_type === 'fixed' ? 'pl-6 pr-2' : 'px-2 pr-6'
                                                                }`}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                            );
                                        })}
                                    </div>

                                    {/* Subtotal */}
                                    <div className="border-t border-slate-200 dark:border-slate-700 rounded-lg p-3 flex items-center justify-between bg-slate-50 dark:bg-slate-800">
                                        <span className="font-medium text-slate-700 dark:text-slate-300">Subtotal Item</span>
                                        <span className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(itemsSubtotal)}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-12 text-center">
                                    <div className="inline-flex items-center justify-center mb-4 h-16 w-16 rounded-full bg-slate-100 dark:bg-slate-800">
                                        <IconShoppingCart size={40} className="text-slate-500" />
                                    </div>
                                    <p className="font-medium text-slate-900 dark:text-slate-50">Belum ada item yang ditambahkan</p>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Cari sparepart di atas, lalu klik Tambah.</p>
                                </div>
                            )}
                        </div>

                        {/* Diskon, pajak, ringkasan */}
                        <div className="grid gap-6 lg:grid-cols-3">
                            {/* Diskon dan pajak */}
                            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                                <div className="px-6 py-4 border-b bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                            <IconDiscount size={20} />
                                        </div>
                                        <div>
                                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Diskon & Pajak</h3>
                                            <p className="text-sm text-slate-500 dark:text-slate-400">Potongan dan pajak transaksi</p>
                                        </div>
                                    </div>
                                </div>
                                <div className="p-4 space-y-4">
                                    <div>
                                        <VoucherInput
                                            value={data.voucher_code}
                                            onChange={(v) => setData('voucher_code', v)}
                                            availableVouchers={availableVouchers}
                                            itemsSubtotal={itemsSubtotal}
                                            transactionDiscount={transactionDiscount}
                                            taxAmount={taxAmount}
                                            errors={errors.voucher_code}
                                        />
                                    </div>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                                                <IconPercentage size={14} className="text-warning-700" />
                                                Diskon
                                            </label>
                                            <div className="flex gap-2 items-start">
                                                <div className="inline-flex h-10 rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
                                                    <button
                                                        type="button"
                                                        onClick={() => setData('discount_type', 'percent')}
                                                        className={`px-3 text-[11px] font-semibold transition-colors ${
                                                            data.discount_type === 'percent'
                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        %
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setData('discount_type', 'fixed')}
                                                        className={`px-3 text-[11px] font-semibold transition-colors ${
                                                            data.discount_type === 'fixed'
                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        Rp
                                                    </button>
                                                </div>
                                                <div className="relative flex-1">
                                                    {data.discount_type === 'fixed' && (
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">Rp</span>
                                                    )}
                                                    {data.discount_type !== 'fixed' && (
                                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">%</span>
                                                    )}
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={data.discount_value}
                                                        onChange={(e) => setData('discount_value', e.target.value)}
                                                        className={`w-full h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 text-right ${
                                                            data.discount_type === 'fixed' ? 'pl-8 pr-3' : 'pl-3 pr-8'
                                                        }`}
                                                    />
                                                </div>
                                            </div>
                                            <div className="mt-2 px-3 py-1.5 rounded-lg border border-warning-200 bg-warning-50 dark:border-warning-800 dark:bg-warning-950/40">
                                                <p className="text-xs font-medium text-warning-700 dark:text-warning-300">Potongan</p>
                                                <p className="text-base font-semibold tabular-nums text-warning-700 dark:text-warning-300">{formatCurrency(transactionDiscount)}</p>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                                                <IconReceipt size={14} className="text-success-700" />
                                                Pajak
                                            </label>
                                            <div className="flex gap-2 items-start">
                                                <div className="inline-flex h-10 rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
                                                    <button
                                                        type="button"
                                                        onClick={() => setData('tax_type', 'percent')}
                                                        className={`px-3 text-[11px] font-semibold transition-colors ${
                                                            data.tax_type === 'percent'
                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        %
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setData('tax_type', 'fixed')}
                                                        className={`px-3 text-[11px] font-semibold transition-colors ${
                                                            data.tax_type === 'fixed'
                                                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        Rp
                                                    </button>
                                                </div>
                                                <div className="relative flex-1">
                                                    {data.tax_type === 'fixed' && (
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">Rp</span>
                                                    )}
                                                    {data.tax_type !== 'fixed' && (
                                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">%</span>
                                                    )}
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={data.tax_value}
                                                        onChange={(e) => setData('tax_value', e.target.value)}
                                                        className={`w-full h-10 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50 font-semibold focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 text-right ${
                                                            data.tax_type === 'fixed' ? 'pl-8 pr-3' : 'pl-3 pr-8'
                                                        }`}
                                                    />
                                                </div>
                                            </div>
                                            <div className="mt-2 px-3 py-1.5 rounded-lg border border-success-200 bg-success-50 dark:border-success-800 dark:bg-success-950/40">
                                                <p className="text-xs font-medium text-success-700 dark:text-success-300">Pajak</p>
                                                <p className="text-base font-semibold tabular-nums text-success-700 dark:text-success-300">{formatCurrency(taxAmount)}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Ringkasan */}
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                            <IconCash size={20} className="text-slate-600 dark:text-slate-300" />
                                        </div>
                                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Ringkasan</h3>
                                    </div>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="space-y-3 text-sm">
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Subtotal</span>
                                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(itemsSubtotal)}</span>
                                        </div>
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Diskon</span>
                                            <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(transactionDiscount)}</span>
                                        </div>
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Pajak</span>
                                            <span className="font-semibold tabular-nums text-success-700 dark:text-success-300">+{formatCurrency(taxAmount)}</span>
                                        </div>
                                        {voucherDiscountAmount > 0 && (
                                            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                                <span className="text-slate-600 dark:text-slate-400 font-medium">Voucher</span>
                                                <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(voucherDiscountAmount)}</span>
                                            </div>
                                        )}
                                        {roundingAdjustment !== 0 && (
                                            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                                <span className="text-slate-600 dark:text-slate-400 font-medium">Pembulatan</span>
                                                <span className={`font-semibold tabular-nums ${roundingAdjustment > 0 ? 'text-success-700 dark:text-success-300' : 'text-danger-700 dark:text-danger-300'}`}>
                                                    {roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between pt-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-lg font-semibold text-slate-900 dark:text-slate-50">Total</span>
                                            <span className="text-2xl font-semibold tabular-nums text-success-700 dark:text-success-300">{formatCurrency(totalAmount)}</span>
                                        </div>
                                    </div>

                                    <div className="pt-1">
                                        <TransactionPaymentSection
                                            title="Pembayaran Penjualan"
                                            paymentMethod={data.payment_method}
                                            paidAmount={data.paid_amount}
                                            totalAmount={totalAmount}
                                            transferDestination={data.transfer_destination}
                                            formatCurrency={formatCurrency}
                                            onOpenPaymentModal={() => setShowPaymentModal(true)}
                                        />
                                        {data.status === 'waiting_stock' && totalAmount > 0 && (
                                            <p className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
                                                Pengingat pemesanan: DP disarankan minimal {formatCurrency(minimumDownPaymentReminder)} (50% dari total).
                                            </p>
                                        )}
                                    </div>

                                    <div className="pt-2 space-y-3">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Sisa Pembayaran</span>
                                            <span className={`font-semibold tabular-nums ${
                                                remainingAmount <= 0
                                                    ? 'text-success-700 dark:text-success-300'
                                                    : 'text-slate-900 dark:text-slate-50'
                                            }`}>
                                                {remainingAmount > 0 ? formatCurrency(remainingAmount) : '-'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm text-slate-600 dark:text-slate-400 font-medium">Status</span>
                                            <span className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                                                paymentStatus === 'paid' ? 'border-success-200 bg-success-100 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300' :
                                                paymentStatus === 'partial' ? 'border-warning-200 bg-warning-100 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300' :
                                                'border-danger-200 bg-danger-100 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300'
                                            }`}>
                                                {paymentStatus === 'paid' ? 'Lunas' : paymentStatus === 'partial' ? 'Sebagian' : 'Belum Bayar'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={handleSubmit}
                                            disabled={processing}
                                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-6 py-3 font-medium text-white shadow-sm transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled: bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            {processing ? (
                                                <>
                                                    <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                    </svg>
                                                    Menyimpan...
                                                </>
                                            ) : (
                                                <>
                                                    <IconCheck size={20} />
                                                    Simpan Penjualan
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Simpan (mobile) */}
                        <div className="lg:hidden">
                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={processing}
                                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-6 py-3 font-medium text-white shadow-sm transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                {processing ? (
                                    <>
                                        <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Menyimpan...
                                    </>
                                ) : (
                                    <>
                                        <IconCheck size={20} />
                                        Simpan Penjualan
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            <PaymentReceiptModal
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                totalAmount={totalAmount}
                cashDenominations={cashDenominations}
                initialPayment={data}
                formatCurrency={formatCurrency}
            />
        </>
    );
}
