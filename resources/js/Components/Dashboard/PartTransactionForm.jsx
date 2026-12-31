import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    IconAlertCircle, IconArrowLeft, IconCheck, IconChevronDown,
    IconPlus, IconReceipt, IconTrash,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import AddCustomerModal from '@/Components/POS/AddCustomerModal';
import AddSupplierModal from '@/Components/Dashboard/AddSupplierModal';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import PartySearchPicker from '@/Components/Dashboard/PartySearchPicker';
import QuickCreatePartModal from '@/Components/Dashboard/QuickCreatePartModal';
import { confirmAction } from '@/Utils/confirm';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import TransactionPaymentSection from '@/Components/TransactionPaymentSection';
import VoucherInput from '@/Components/VoucherInput';
import AuditReasonField from '@/Components/Dashboard/AuditReasonField';
import { roundToCashDenomination } from '@/Utils/cashRounding';
import { extractDateFromISO, toDisplayDateShort, todayLocalDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300';
const cardClass = 'rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900';
const formatInputNumber = (value) => value === '' || value === null || value === undefined
    ? ''
    : new Intl.NumberFormat('id-ID').format(Number(value) || 0);
const parseInputNumber = (value) => {
    const digits = String(value).replace(/[^0-9]/g, '');
    return digits === '' ? '' : Number(digits);
};

function DiscountFields({ type, value, onType, onValue, label = 'Diskon', error = null }) {
    return (
        <div>
            <span className={labelClass}>{label}</span>
            <div className="flex gap-2">
                <div className="inline-flex h-11 shrink-0 overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700" role="group" aria-label={`Tipe ${label.toLowerCase()}`}>
                    {['percent', 'fixed'].map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={type === option}
                            onClick={() => onType(option)}
                            className={`min-w-11 px-2 text-sm font-semibold ${type === option
                                ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900'
                                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}
                        >
                            {option === 'percent' ? '%' : 'Rp'}
                        </button>
                    ))}
                </div>
                <input
                    type="number"
                    min="0"
                    max={type === 'percent' ? 100 : undefined}
                    value={value ?? ''}
                    onChange={(event) => onValue(event.target.value === '' ? '' : Number(event.target.value))}
                    aria-label={`${label} ${type === 'percent' ? 'persen' : 'rupiah'}`}
                    aria-invalid={error ? true : undefined}
                    className={`${inputClass} text-right tabular-nums`}
                />
            </div>
            {error && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{error}</p>}
        </div>
    );
}

function AdjustmentDetails({ title, summary, filled, hasError, children }) {
    const [open, setOpen] = useState(Boolean(filled || hasError));
    useEffect(() => {
        if (hasError) setOpen(true);
    }, [hasError]);

    return (
        <details
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
            className="rounded-lg border border-slate-200 dark:border-slate-800"
        >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 text-sm font-medium text-slate-700 marker:hidden dark:text-slate-300">
                <span>{title}{summary ? <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">{summary}</span> : null}</span>
                <IconChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
            </summary>
            <div className="space-y-3 border-t border-slate-200 p-3 dark:border-slate-800">{children}</div>
        </details>
    );
}

// Satu pola formulir transaksi sparepart ala Order Service: identitas
// ringkas, pencarian part server, item terpilih, ringkasan lengket.
// Status tidak dipilih di awal; tombol simpan menyebut akibatnya dan
// memetakan status sah yang ditegakkan server.
export default function PartTransactionForm({
    kind,
    transaction = null,
    selectedParty = null,
    salesOrder = null,
    cashDenominations = [],
}) {
    const isSale = kind === 'sale';
    const isEdit = Boolean(transaction);
    const partyKey = isSale ? 'customer_id' : 'supplier_id';
    const dateKey = isSale ? 'sale_date' : 'purchase_date';
    const [party, setParty] = useState(selectedParty || transaction?.customer || transaction?.supplier || null);
    const [showPartyModal, setShowPartyModal] = useState(false);
    const [showPartModal, setShowPartModal] = useState(false);
    const [paymentBasis, setPaymentBasis] = useState(null);
    const { auth } = usePage().props;
    const can = (permission) => Boolean(auth?.super || auth?.permissions?.[permission]);
    const canQuickPart = can('parts-create') || can(isSale ? 'part-sales-create' : 'part-purchases-create')
        || can(isSale ? 'part-sales-edit' : 'part-purchases-update');
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [selectedPart, setSelectedPart] = useState(null);
    const [itemQty, setItemQty] = useState(1);
    const [itemPrice, setItemPrice] = useState('');
    const [itemDiscountType, setItemDiscountType] = useState('percent');
    const [itemDiscountValue, setItemDiscountValue] = useState('');
    const [itemWarrantyDays, setItemWarrantyDays] = useState('');
    const [itemMarginType, setItemMarginType] = useState('percent');
    const [itemMarginValue, setItemMarginValue] = useState('');
    const [itemPromoType, setItemPromoType] = useState('percent');
    const [itemPromoValue, setItemPromoValue] = useState('');
    const [submittingStatus, setSubmittingStatus] = useState(null);
    const [voucherPreview, setVoucherPreview] = useState(null);
    const statusRef = useRef(isSale ? 'completed' : 'pending');

    const initialItems = (transaction?.details || salesOrder?.details || []).map((detail) => ({
        part_id: detail.part_id,
        part_name: detail.part?.name || detail.part_name || '',
        part_number: detail.part?.part_number || detail.part?.local_code || detail.part?.code || detail.part_number || '',
        quantity: detail.quantity || 1,
        stock: detail.part?.stock ?? null,
        minimal_stock: detail.part?.minimal_stock ?? null,
        rack_location: detail.part?.rack_location || '',
        has_warranty: Boolean(detail.part?.has_warranty),
        warranty_duration_days: detail.part?.warranty_duration_days || 0,
        unit_price: detail.unit_price ?? detail.part?.sell_price ?? '',
        discount_type: detail.discount_type === 'none' || !detail.discount_type ? 'percent' : detail.discount_type,
        discount_value: detail.discount_value || '',
        ...(isSale
            ? { warranty_period_days: detail.warranty_period_days || '' }
            : {
                margin_type: detail.margin_type || 'percent',
                margin_value: detail.margin_value || '',
                promo_discount_type: detail.promo_discount_type === 'none' || !detail.promo_discount_type ? 'percent' : detail.promo_discount_type,
                promo_discount_value: detail.promo_discount_value || '',
            }),
    }));

    const form = useForm({
        [partyKey]: party?.id || transaction?.[partyKey] || salesOrder?.customer_id || '',
        [dateKey]: extractDateFromISO(transaction?.[dateKey]) || todayLocalDate(),
        ...(isSale ? {} : { expected_delivery_date: extractDateFromISO(transaction?.expected_delivery_date) || '' }),
        items: initialItems,
        notes: transaction?.notes || '',
        ...(isSale ? { voucher_code: transaction?.voucher_code || '' } : {}),
        discount_type: transaction?.discount_type === 'none' || !transaction?.discount_type ? 'percent' : transaction.discount_type,
        discount_value: transaction?.discount_value || '',
        audit_reason: '',
        tax_type: transaction?.tax_type === 'none' || !transaction?.tax_type ? 'percent' : transaction.tax_type,
        tax_value: transaction?.tax_value || '',
        payment_method: transaction?.payment_method || 'cash',
        paid_amount: transaction?.paid_amount || 0,
        applied_amount: transaction?.paid_amount || 0,
        payment_meta: transaction?.payment_meta || {},
        change_denominations: transaction?.payment_meta?.change_breakdown || [],
        transfer_destination: transaction?.transfer_destination || '',
        status: transaction?.status || (isSale ? 'completed' : 'pending'),
        expected_updated_at: transaction?.updated_at || '',
        idempotency_key: transaction?.idempotency_key || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `trx-${Date.now()}-${Math.random().toString(16).slice(2)}`),
        ...(isSale ? {} : { due_date: extractDateFromISO(transaction?.due_date) || '' }),
        ...(salesOrder ? { part_sales_order_id: salesOrder.id } : {}),
    });
    const { data, setData, processing, errors, isDirty } = form;

    useEffect(() => {
        if (!isDirty || processing) return undefined;
        const warn = (event) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty, processing]);

    const itemDiscount = (item) => {
        const subtotal = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
        const value = Number(item.discount_value) || 0;
        if (!value) return 0;
        return Math.min(subtotal, Math.round(item.discount_type === 'fixed' ? value : (subtotal * value) / 100));
    };
    const itemTotal = (item) => Math.max(0, (Number(item.quantity) || 0) * (Number(item.unit_price) || 0) - itemDiscount(item));
    const sellingPricePreview = (item) => {
        const unit = Number(item.unit_price) || 0;
        const afterDiscount = Math.max(0, unit - (Number(item.discount_value)
            ? Math.min(unit, Math.round(item.discount_type === 'fixed' ? Number(item.discount_value) : unit * Number(item.discount_value) / 100))
            : 0));
        const margin = item.margin_type === 'fixed'
            ? Number(item.margin_value) || 0
            : Math.round(afterDiscount * (Number(item.margin_value) || 0) / 100);
        const normal = (!Number(item.margin_value) && !Number(item.promo_discount_value)) ? unit : afterDiscount + margin;
        const promo = Number(item.promo_discount_value)
            ? Math.min(normal, Math.round(item.promo_discount_type === 'fixed' ? Number(item.promo_discount_value) : normal * Number(item.promo_discount_value) / 100))
            : 0;
        return Math.max(0, normal - promo);
    };
    const itemsSubtotal = data.items.reduce((sum, item) => sum + itemTotal(item), 0);
    const voucherContext = isSale ? {
        customer_id: data.customer_id || null,
        items: data.items.map((item) => ({
            type: 'part',
            id: item.part_id,
            amount: itemTotal(item),
        })),
        transaction_discount_type: Number(data.discount_value) > 0 ? data.discount_type : 'none',
        transaction_discount_value: Number(data.discount_value) || 0,
    } : null;
    const previewMatches = Boolean(voucherContext)
        && voucherPreview?.context_key === JSON.stringify(voucherContext);
    // Subtotal server adalah basis simpan; klien hanya cadangan
    // sebelum pratinjau pertama kembali.
    const effectiveSubtotal = previewMatches && voucherPreview.subtotal !== null ? Number(voucherPreview.subtotal || 0) : itemsSubtotal;
    const transactionDiscount = (() => {
        const value = Number(data.discount_value) || 0;
        if (!value) return 0;
        return Math.min(effectiveSubtotal, Math.round(data.discount_type === 'fixed' ? value : (effectiveSubtotal * value) / 100));
    })();
    // Nilai voucher datang dari pratinjau server, jalur hitung yang
    // sama dengan simpan. Selama kode berubah, nilai lama tidak dipakai.
    const voucherDiscount = isSale && previewMatches && voucherPreview?.status === 'ok'
        && voucherPreview.code === String(data.voucher_code || '').trim().toUpperCase()
        ? Math.max(0, Math.min(Number(voucherPreview.discount_amount || 0), effectiveSubtotal))
        : 0;
    const afterDiscount = Math.max(0, effectiveSubtotal - transactionDiscount - voucherDiscount);
    const taxAmount = (() => {
        const value = Number(data.tax_value) || 0;
        if (!value) return 0;
        return Math.round(data.tax_type === 'fixed' ? value : (afterDiscount * value) / 100);
    })();
    const rawTotal = Math.max(0, afterDiscount + taxAmount);
    const { roundingAdjustment, grandTotal: totalAmount } = data.payment_method === 'cash'
        ? roundToCashDenomination(rawTotal)
        : { roundingAdjustment: 0, grandTotal: rawTotal };
    const paidAmount = Number(data.applied_amount ?? data.paid_amount) || 0;
    const remainingAmount = Math.max(0, totalAmount - paidAmount);
    useEffect(() => {
        if (paymentBasis === null && paidAmount > 0) setPaymentBasis(totalAmount);
        // Basis awal edit saja; perubahan total berikutnya harus terlihat basi.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const paymentStale = paidAmount > 0 && paymentBasis !== null && paymentBasis !== totalAmount;

    const missing = [
        ...(!isSale && !data[partyKey] ? ['supplier belum dipilih'] : []),
        ...(data.items.length === 0 ? ['item sparepart belum ada'] : []),
        ...(!data[dateKey] ? ['tanggal belum diisi'] : []),
    ];

    const errorEntries = Object.entries(errors || {}).filter(([, message]) => message);
    const focusError = (key) => {
        const itemMatch = key.match(/^items\.(\d+)\.(quantity|unit_price|warranty_period_days)$/);
        if (itemMatch) {
            const fieldId = { quantity: 'item-qty', unit_price: 'item-price', warranty_period_days: 'item-warranty' }[itemMatch[2]];
            const target = document.getElementById(`${fieldId}-${itemMatch[1]}`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
            return;
        }
        const dateTarget = { [dateKey]: 'transaction-date', expected_delivery_date: 'expected-delivery-date', due_date: 'due-date' }[key];
        if (dateTarget) {
            const target = document.getElementById(dateTarget);
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
            return;
        }
        const targetId = key.startsWith('items')
            ? 'transaction-items'
            : key === partyKey
                ? 'transaction-party'
                : key.includes('discount') || key.includes('tax') || key.includes('voucher')
                    ? 'transaction-adjustments'
                    : key.includes('payment') || key.includes('paid') || key.includes('applied')
                        ? 'transaction-payment'
                        : 'transaction-identity';
        const target = document.getElementById(targetId);
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target?.querySelector('input, select, textarea, button')?.focus({ preventScroll: true });
    };

    const chooseParty = (nextParty) => {
        if (!isSale && paidAmount > 0 && party && nextParty?.id !== party.id) {
            toast.error('Supplier tidak bisa diganti sesudah ada pembayaran/DP. Kosongkan pembayaran dulu atau buat pembelian baru.');
            return;
        }
        setParty(nextParty);
        setData(partyKey, nextParty?.id || '');
    };

    const partPrice = (part) => {
        const value = isSale ? part?.sell_price : part?.buy_price;
        return value === null || value === undefined ? '' : Number(value);
    };

    const addItem = () => {
        if (!selectedPart) {
            toast.error('Pilih sparepart terlebih dahulu');
            return;
        }
        if (data.items.some((item) => item.part_id === selectedPart.id)) {
            toast.error('Sparepart sudah ditambahkan');
            return;
        }
        if (Number(itemQty) < 1) {
            toast.error('Jumlah minimal 1');
            return;
        }
        if (itemPrice === '' || Number(itemPrice) < 0 || (!isSale && Number(itemPrice) <= 0)) {
            toast.error(isSale ? 'Harga wajib diisi dan tidak boleh negatif' : 'Harga beli harus lebih dari Rp 0. Periksa faktur supplier.');
            return;
        }
        if (isSale && Number(itemQty) > Number(selectedPart.stock ?? 0)) {
            toast('Stok tidak mencukupi untuk serah terima langsung. Item tetap ditambahkan untuk Pemesanan.', { icon: '!' });
        }
        setData('items', [...data.items, {
            part_id: selectedPart.id,
            part_name: selectedPart.name,
            part_number: selectedPart.code || selectedPart.part_number || selectedPart.local_code || '',
            quantity: Number(itemQty),
            stock: selectedPart.stock ?? null,
            minimal_stock: selectedPart.minimal_stock ?? null,
            rack_location: selectedPart.rack_location || '',
            has_warranty: Boolean(selectedPart.has_warranty),
            warranty_duration_days: selectedPart.warranty_duration_days || 0,
            unit_price: Number(itemPrice),
            supplier_options: isSale ? [] : (selectedPart.supplier_options || []),
            discount_type: itemDiscountType,
            discount_value: Number(itemDiscountValue) || 0,
            ...(isSale
                ? { warranty_period_days: Number(itemWarrantyDays) || 0 }
                : {
                    margin_type: itemMarginType,
                    margin_value: Number(itemMarginValue) || 0,
                    promo_discount_type: Number(itemPromoValue) > 0 ? itemPromoType : 'none',
                    promo_discount_value: Number(itemPromoValue) || 0,
                }),
        }]);
        setSelectedPart(null);
        setItemQty(1);
        setItemPrice('');
        setItemDiscountType('percent');
        setItemDiscountValue('');
        setItemWarrantyDays('');
        setItemMarginType('percent');
        setItemMarginValue('');
        setItemPromoType('percent');
        setItemPromoValue('');
        toast.success('Item ditambahkan');
        requestAnimationFrame(() => document.getElementById('transaction-part-search')?.focus());
    };

    const updateItem = (index, field, value) => {
        setData('items', data.items.map((item, itemIndex) => (
            itemIndex === index ? { ...item, [field]: value } : item
        )));
    };

    const handlePaymentConfirm = (paymentData) => {
        form.setData((current) => ({
            ...current,
            payment_method: paymentData.payment_method || 'cash',
            paid_amount: Number(paymentData.paid_amount || 0),
            applied_amount: Number(paymentData.applied_amount ?? paymentData.paid_amount ?? 0),
            transfer_destination: paymentData.transfer_destination || '',
            change_denominations: paymentData.change_denominations || paymentData.payment_meta?.change_breakdown || [],
            // Kunci form stabil: modal pembayaran tidak menggantinya.
            idempotency_key: current.idempotency_key || paymentData.idempotency_key,
            payment_meta: {
                ...(paymentData.payment_meta || {}),
                payment_received_at: new Date().toISOString(),
            },
        }));
        setPaymentBasis(totalAmount);
        setShowPaymentModal(false);
        toast.success('Data pembayaran tersimpan');
    };

    const clearPayment = () => {
        form.setData((current) => ({
            ...current,
            payment_method: 'cash',
            paid_amount: 0,
            applied_amount: 0,
            transfer_destination: '',
            change_denominations: [],
            payment_meta: {},
        }));
        setPaymentBasis(null);
        toast.success('Pembayaran dikosongkan');
    };

    const submit = (status) => {
        if (processing) return;
        if (missing.length) {
            toast.error(`Lengkapi dulu: ${missing.join(', ')}`);
            focusError(!isSale && !data[partyKey] ? partyKey : 'items');
            return;
        }
        if (isSale && status === 'draft' && paidAmount > 0) {
            toast.error('Draf murni tidak menerima DP. Kosongkan pembayaran, atau simpan sebagai Pemesanan.');
            focusError('applied_amount');
            return;
        }
        if (paymentStale) {
            toast.error('Total berubah sesudah pembayaran diisi. Periksa ulang pembayaran atau kosongkan dulu.');
            focusError('applied_amount');
            return;
        }
        if (isSale && !data.customer_id) {
            const hasWarranty = data.items.some((item) => Number(item.warranty_period_days) > 0
                || (item.has_warranty && Number(item.warranty_duration_days) > 0));
            if (status === 'waiting_stock' || hasWarranty || (status !== 'draft' && remainingAmount > 0)) {
                toast.error('Pembeli umum hanya untuk penjualan langsung yang lunas tanpa garansi. Pilih pelanggan untuk kredit, pemesanan, atau garansi.');
                focusError('customer_id');
                return;
            }
        }
        const hasManualDiscount = isSale && (Number(data.discount_value) > 0
            || data.items.some((item) => Number(item.discount_value) > 0));
        if (hasManualDiscount && !String(data.audit_reason || '').trim()) {
            toast.error('Alasan diskon manual wajib diisi');
            return;
        }
        statusRef.current = status;
        setSubmittingStatus(status);
        form.transform((formData) => ({
            ...formData,
            status,
            discount_value: Number(formData.discount_value) || 0,
            tax_value: Number(formData.tax_value) || 0,
            items: formData.items.map(({ supplier_options: _supplierOptions, stock: _stock, minimal_stock: _min, rack_location: _rack, has_warranty: _hw, warranty_duration_days: _wd, ...item }) => ({
                ...item,
                quantity: Number(item.quantity) || 0,
                unit_price: Number(item.unit_price) || 0,
                discount_value: Number(item.discount_value) || 0,
                ...(isSale
                    ? { warranty_period_days: Number(item.warranty_period_days) || 0 }
                    : {
                        margin_value: Number(item.margin_value) || 0,
                        promo_discount_value: Number(item.promo_discount_value) || 0,
                    }),
            })),
        }));
        const options = {
            preserveScroll: true,
            onSuccess: () => toast.success(isSale ? 'Penjualan berhasil disimpan' : 'Pembelian berhasil disimpan'),
            onError: (formErrors) => {
                const first = Object.entries(formErrors || {})[0];
                if (first) {
                    toast.error(first[1]);
                    focusError(first[0]);
                }
            },
            onFinish: () => setSubmittingStatus(null),
        };
        if (isEdit) {
            form.put(route(isSale ? 'part-sales.update' : 'part-purchases.update', transaction.id), options);
        } else {
            form.post(route(isSale ? 'part-sales.store' : 'part-purchases.store'), options);
        }
    };

    const actions = isSale
        ? [
            { status: 'completed', label: remainingAmount > 0 ? `Serahkan dan Selesaikan · sisa piutang ${formatCurrency(remainingAmount)}` : 'Serahkan dan Selesaikan', primary: true },
            { status: 'waiting_stock', label: 'Simpan sebagai Pemesanan' },
            { status: 'draft', label: 'Simpan Draf Murni (tanpa DP)' },
        ]
        : [
            { status: 'ordered', label: 'Simpan dan Tandai Dipesan', primary: true },
            { status: 'pending', label: 'Simpan sebagai Pesanan' },
        ];

    const title = isSale
        ? (isEdit ? 'Edit Penjualan Sparepart' : 'Penjualan Sparepart Baru')
        : (isEdit ? 'Edit Pembelian Sparepart' : 'Pembelian Sparepart Baru');
    const number = transaction?.sale_number || transaction?.purchase_number;
    const headerFilled = Boolean(Number(data.discount_value) || Number(data.tax_value) || data.voucher_code);
    const headerError = errorEntries.some(([key]) => key.includes('discount') || key.includes('tax') || key.includes('voucher'));
    const addAdjustmentFilled = Boolean(Number(itemDiscountValue) || Number(itemWarrantyDays) || Number(itemMarginValue) || Number(itemPromoValue));

    return (
        <>
            <Head title={title} />
            <div className="space-y-4">
                <div>
                    <div className="flex items-center gap-3">
                        <Link
                            href={route(isSale ? 'part-sales.index' : 'part-purchases.index')}
                            aria-label="Kembali ke daftar"
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={20} aria-hidden="true" />
                        </Link>
                        <div className="min-w-0">
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                {title}
                            </h1>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                {number ? `Transaksi ${number}` : isSale ? 'Pembeli umum boleh tanpa data untuk penjualan langsung lunas. Tambahkan item, lalu serahkan.' : 'Pilih supplier, tambahkan item, lalu simpan sebagai pesanan atau tandai dipesan.'}
                            </p>
                        </div>
                    </div>
                </div>

                {errorEntries.length > 0 && (
                    <div className="rounded-xl border border-danger-200 bg-danger-50 p-4 dark:border-danger-900 dark:bg-danger-950/30" role="alert">
                        <p className="flex items-center gap-2 text-sm font-semibold text-danger-800 dark:text-danger-200">
                            <IconAlertCircle size={18} aria-hidden="true" /> Periksa isian berikut
                        </p>
                        <ul className="mt-2 space-y-1">
                            {errorEntries.map(([key, message]) => (
                                <li key={key}>
                                    <button type="button" onClick={() => focusError(key)} className="min-h-10 text-left text-sm text-danger-700 underline-offset-2 hover:underline dark:text-danger-300">
                                        {message}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <form onSubmit={(event) => event.preventDefault()} className="grid items-start gap-4 pb-24 xl:grid-cols-[280px_minmax(0,1fr)_340px] xl:pb-0">
                    <section id="transaction-identity" className={`${cardClass} order-2 grid gap-4 p-4 sm:grid-cols-2 xl:order-1 xl:grid-cols-1`}>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 sm:col-span-2 xl:col-span-1">{isSale ? 'Pelanggan dan Tanggal' : 'Supplier dan Tanggal'}</h2>
                        <div id="transaction-party">
                            <PartySearchPicker
                                label={isSale ? 'Pelanggan' : 'Supplier'}
                                routeName={isSale ? 'catalog.search.customers' : 'catalog.search.suppliers'}
                                selected={party}
                                onSelect={chooseParty}
                                placeholder={isSale ? 'Pembeli umum' : 'Cari supplier...'}
                                error={errors[partyKey]}
                                onAddNew={() => setShowPartyModal(true)}
                                addLabel={isSale ? 'Tambah pelanggan baru' : 'Tambah supplier baru'}
                            />
                        </div>
                        {isSale && !party && (
                            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950/40 dark:text-slate-300">
                                Pembeli umum: hanya penjualan langsung yang lunas tanpa garansi. Kredit, pemesanan, dan garansi wajib memilih pelanggan.
                            </p>
                        )}
                        {!isSale && paidAmount > 0 && (
                            <p className="rounded-lg bg-warning-50 px-3 py-2 text-xs font-medium text-warning-800 dark:bg-warning-950/30 dark:text-warning-200">
                                Sudah ada pembayaran {formatCurrency(paidAmount)}; supplier terkunci agar DP tidak berpindah nama.
                            </p>
                        )}
                        <div>
                            <label htmlFor="transaction-date" className={labelClass}>{isSale ? 'Tanggal Penjualan' : 'Tanggal Pembelian'}</label>
                            <input
                                id="transaction-date"
                                type="date"
                                lang="id-ID"
                                value={data[dateKey] || ''}
                                onChange={(event) => setData(dateKey, event.target.value)}
                                aria-invalid={errors[dateKey] ? true : undefined}
                                aria-describedby={errors[dateKey] ? 'transaction-date-error' : undefined}
                                className={inputClass}
                            />
                            {data[dateKey] && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{toDisplayDateShort(data[dateKey])}</p>}
                            {errors[dateKey] && <p id="transaction-date-error" className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors[dateKey]}</p>}
                        </div>
                        {!isSale && (
                            <div>
                                <label htmlFor="expected-delivery-date" className={labelClass}>Tanggal Perkiraan Tiba</label>
                                <input
                                    id="expected-delivery-date"
                                    type="date"
                                    lang="id-ID"
                                    value={data.expected_delivery_date || ''}
                                    onChange={(event) => setData('expected_delivery_date', event.target.value)}
                                    aria-invalid={errors.expected_delivery_date ? true : undefined}
                                    className={inputClass}
                                />
                                {errors.expected_delivery_date && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors.expected_delivery_date}</p>}
                                {data.expected_delivery_date && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{toDisplayDateShort(data.expected_delivery_date)}</p>}
                                <label className={`${labelClass} mt-3`} htmlFor="due-date">Jatuh Tempo Utang</label>
                                <input id="due-date" type="date" lang="id-ID" value={data.due_date || ''} onChange={(event) => setData('due_date', event.target.value)} aria-invalid={errors.due_date ? true : undefined} className={inputClass} />
                                {errors.due_date && <p className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors.due_date}</p>}
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Penerimaan barang dan penambahan stok dilakukan dari detail pembelian.</p>
                            </div>
                        )}
                        <div className="sm:col-span-2 xl:col-span-1">
                            <label htmlFor="transaction-notes" className={labelClass}>Catatan</label>
                            <textarea
                                id="transaction-notes"
                                rows={2}
                                value={data.notes || ''}
                                onChange={(event) => setData('notes', event.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                    </section>

                    <section id="transaction-items" className={`${cardClass} order-1 min-w-0 xl:order-2`}>
                        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Item Sparepart</h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{data.items.length} item terpilih</p>
                        </div>
                        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_96px_150px]">
                                <PartSearchPicker
                                    autoFocus
                                    inputId="transaction-part-search"
                                    selectedPart={selectedPart}
                                    context={isSale ? 'sale' : 'purchase'}
                                    onSelect={(part) => {
                                        setSelectedPart(part);
                                        setItemPrice(part ? partPrice(part) : '');
                                    }}
                                />
                                <div>
                                    <label htmlFor="new-item-qty" className={labelClass}>Jumlah</label>
                                    <input id="new-item-qty" type="number" min="1" value={itemQty} onChange={(event) => setItemQty(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addItem(); } }} className={`${inputClass} text-center tabular-nums`} />
                                </div>
                                <div>
                                    <label htmlFor="new-item-price" className={labelClass}>{isSale ? 'Harga Jual' : 'Harga Beli'}</label>
                                    <input
                                        id="new-item-price"
                                        type="text"
                                        inputMode="numeric"
                                        value={formatInputNumber(itemPrice)}
                                        onChange={(event) => setItemPrice(parseInputNumber(event.target.value))}
                                        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addItem(); } }}
                                        className={`${inputClass} text-right tabular-nums`}
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {selectedPart && (
                                    <p className={`text-sm font-medium tabular-nums ${isSale && Number(itemQty) > Number(selectedPart.stock ?? 0) ? 'text-warning-700 dark:text-warning-300' : 'text-slate-600 dark:text-slate-300'}`}>
                                        Stok {selectedPart.stock ?? 0}
                                        {selectedPart.minimal_stock !== null && selectedPart.minimal_stock !== undefined ? ` · minimum ${selectedPart.minimal_stock}` : ''}
                                        {selectedPart.rack_location ? ` · rak ${selectedPart.rack_location}` : ''}
                                        {isSale && Number(itemQty) > Number(selectedPart.stock ?? 0) ? ' · melebihi stok, gunakan Pemesanan' : ''}
                                    </p>
                                )}
                                {canQuickPart && (
                                    <button type="button" onClick={() => setShowPartModal(true)} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-950/30">
                                        <IconPlus size={16} aria-hidden="true" /> Part belum terdaftar, tambah cepat
                                    </button>
                                )}
                            </div>
                            {!isSale && selectedPart && (selectedPart.supplier_options || []).length > 0 && (
                                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Supplier part ini</p>
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        Pilih utama atau alternatif resmi sebagai supplier pembelian ini. Harga adalah pembelian diterima terakhir dari supplier itu.
                                    </p>
                                    <ul className="mt-2 space-y-2">
                                        {selectedPart.supplier_options.map((supplier) => {
                                            const chosen = Number(data.supplier_id) === supplier.id;
                                            return (
                                                <li key={supplier.id} className="flex min-h-11 flex-wrap items-center gap-2">
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                            {supplier.name}
                                                            <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                                                {supplier.is_primary ? 'Utama' : 'Alternatif resmi'}
                                                                {supplier.is_active === false ? ', nonaktif' : ''}
                                                            </span>
                                                        </span>
                                                        <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                            {supplier.last_buy_price === null || supplier.last_buy_price === undefined
                                                                ? 'Belum pernah dibeli dari supplier ini.'
                                                                : `Harga beli terakhir ${formatCurrency(supplier.last_buy_price)}${supplier.last_purchase_date ? `, ${supplier.last_purchase_date}` : ''}.`}
                                                        </span>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={supplier.is_active === false || chosen}
                                                        onClick={() => {
                                                            chooseParty(supplier);
                                                            if (supplier.last_buy_price !== null && supplier.last_buy_price !== undefined) {
                                                                setItemPrice(supplier.last_buy_price);
                                                            }
                                                        }}
                                                        className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                    >
                                                        {chosen ? 'Supplier Terpilih' : 'Pakai Supplier Ini'}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            )}
                            {selectedPart && (
                            <AdjustmentDetails
                                title="Penyesuaian item"
                                summary={addAdjustmentFilled ? 'terisi' : 'diskon dan lainnya'}
                                filled={addAdjustmentFilled}
                                hasError={false}
                            >
                                <DiscountFields type={itemDiscountType} value={itemDiscountValue} onType={setItemDiscountType} onValue={setItemDiscountValue} />
                                {isSale ? (
                                    <div>
                                        <label htmlFor="new-item-warranty" className={labelClass}>Garansi (hari)</label>
                                        <input id="new-item-warranty" type="number" min="0" max="3650" value={itemWarrantyDays} onChange={(event) => setItemWarrantyDays(event.target.value)} placeholder={selectedPart?.has_warranty ? `Kosong ikut master ${selectedPart.warranty_duration_days || 0} hari` : '0 bila tanpa garansi'} className={`${inputClass} text-right tabular-nums`} />
                                    </div>
                                ) : (
                                    <>
                                        <DiscountFields label="Margin" type={itemMarginType} value={itemMarginValue} onType={setItemMarginType} onValue={setItemMarginValue} />
                                        <DiscountFields label="Promo" type={itemPromoType} value={itemPromoValue} onType={setItemPromoType} onValue={setItemPromoValue} />
                                    </>
                                )}
                            </AdjustmentDetails>
                            )}
                            <button
                                type="button"
                                onClick={addItem}
                                disabled={!selectedPart}
                                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white sm:w-auto"
                            >
                                <IconPlus size={18} aria-hidden="true" /> Tambah Item
                            </button>
                        </div>

                        {data.items.length === 0 ? (
                            <div className="px-4 py-6 text-center">
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Belum ada item</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Cari sparepart di atas, isi jumlah dan harga, lalu tambahkan.</p>
                                {errors.items && <p className="mt-2 text-sm text-danger-600 dark:text-danger-300">{errors.items}</p>}
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                                {data.items.map((item, index) => {
                                    const filled = Boolean(Number(item.discount_value) || Number(item.warranty_period_days) || Number(item.margin_value) || Number(item.promo_discount_value));
                                    const itemError = errorEntries.some(([key]) => key.startsWith(`items.${index}.`));
                                    return (
                                        <li key={`${item.part_id}-${index}`} className="space-y-2 px-4 py-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{item.part_name}</p>
                                                    {item.part_number && <p className="truncate text-xs text-slate-500 dark:text-slate-400">Kode: {item.part_number}</p>}
                                                    {item.stock !== null && item.stock !== undefined && (
                                                        <p className={`text-xs tabular-nums ${isSale && Number(item.quantity) > Number(item.stock) ? 'font-medium text-warning-700 dark:text-warning-300' : 'text-slate-500 dark:text-slate-400'}`}>
                                                            Stok {item.stock}{item.minimal_stock !== null && item.minimal_stock !== undefined ? ` · minimum ${item.minimal_stock}` : ''}{item.rack_location ? ` · rak ${item.rack_location}` : ''}
                                                            {isSale && Number(item.quantity) > Number(item.stock) ? ' · melebihi stok, gunakan Pemesanan' : ''}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex shrink-0 items-center gap-2">
                                                    <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(itemTotal(item))}</p>
                                                    <button
                                                        type="button"
                                                        aria-label={`Hapus item ${item.part_name}`}
                                                        onClick={() => setData('items', data.items.filter((_, itemIndex) => itemIndex !== index))}
                                                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-danger-50 hover:text-danger-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-danger-950/30 dark:hover:text-danger-300"
                                                    >
                                                        <IconTrash size={18} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[96px_150px_minmax(0,1fr)]">
                                                <div>
                                                    <label htmlFor={`item-qty-${index}`} className={labelClass}>Jumlah</label>
                                                    <input id={`item-qty-${index}`} type="number" min="1" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); document.getElementById('transaction-part-search')?.focus(); } }} aria-invalid={errors[`items.${index}.quantity`] ? true : undefined} aria-describedby={errors[`items.${index}.quantity`] ? `item-qty-${index}-error` : undefined} className={`${inputClass} text-center tabular-nums`} />
                                                    {errors[`items.${index}.quantity`] && <p id={`item-qty-${index}-error`} className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors[`items.${index}.quantity`]}</p>}
                                                </div>
                                                <div>
                                                    <label htmlFor={`item-price-${index}`} className={labelClass}>{isSale ? 'Harga Jual' : 'Harga Beli'}</label>
                                                    <input id={`item-price-${index}`} type="text" inputMode="numeric" value={formatInputNumber(item.unit_price)} onChange={(event) => updateItem(index, 'unit_price', parseInputNumber(event.target.value))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); document.getElementById('transaction-part-search')?.focus(); } }} aria-invalid={errors[`items.${index}.unit_price`] ? true : undefined} aria-describedby={errors[`items.${index}.unit_price`] ? `item-price-${index}-error` : undefined} className={`${inputClass} text-right tabular-nums`} />
                                                    {errors[`items.${index}.unit_price`] && <p id={`item-price-${index}-error`} className="mt-1 text-sm text-danger-600 dark:text-danger-300">{errors[`items.${index}.unit_price`]}</p>}
                                                </div>
                                                <div className="col-span-2 sm:col-span-1 sm:pt-[26px]">
                                            <AdjustmentDetails
                                                title="Penyesuaian item"
                                                summary={filled ? [
                                                    Number(item.discount_value) ? `diskon ${item.discount_type === 'fixed' ? formatCurrency(item.discount_value) : `${item.discount_value}%`}` : null,
                                                    Number(item.warranty_period_days) ? `garansi ${item.warranty_period_days} hari` : null,
                                                    Number(item.margin_value) ? `margin ${item.margin_type === 'fixed' ? formatCurrency(item.margin_value) : `${item.margin_value}%`}` : null,
                                                    Number(item.promo_discount_value) ? `promo ${item.promo_discount_type === 'fixed' ? formatCurrency(item.promo_discount_value) : `${item.promo_discount_value}%`}` : null,
                                                ].filter(Boolean).join(' · ') : 'diskon dan lainnya'}
                                                filled={filled}
                                                hasError={itemError}
                                            >
                                                <DiscountFields
                                                    type={item.discount_type || 'percent'}
                                                    value={item.discount_value}
                                                    onType={(value) => updateItem(index, 'discount_type', value)}
                                                    onValue={(value) => updateItem(index, 'discount_value', value)}
                                                    error={errors[`items.${index}.discount_value`]}
                                                />
                                                {isSale ? (
                                                    <div>
                                                        <label htmlFor={`item-warranty-${index}`} className={labelClass}>Garansi (hari)</label>
                                                        <input id={`item-warranty-${index}`} type="number" min="0" max="3650" value={item.warranty_period_days ?? ''} onChange={(event) => updateItem(index, 'warranty_period_days', event.target.value)} className={`${inputClass} text-right tabular-nums`} />
                                                    </div>
                                                ) : (
                                                    <>
                                                        <DiscountFields label="Margin" type={item.margin_type || 'percent'} value={item.margin_value} onType={(value) => updateItem(index, 'margin_type', value)} onValue={(value) => updateItem(index, 'margin_value', value)} />
                                                        <DiscountFields label="Promo" type={item.promo_discount_type === 'none' ? 'percent' : item.promo_discount_type} value={item.promo_discount_value} onType={(value) => updateItem(index, 'promo_discount_type', value)} onValue={(value) => updateItem(index, 'promo_discount_value', value)} error={errors[`items.${index}.promo_discount_value`]} />
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            Harga jual hasil margin dan promo: <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{formatCurrency(sellingPricePreview(item))}</span>. Promo tidak mengurangi tagihan supplier.
                                                        </p>
                                                    </>
                                                )}
                                            </AdjustmentDetails>
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    <aside className={`${cardClass} order-3 space-y-3 p-4 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto`}>
                        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                            <IconReceipt size={20} aria-hidden="true" /> Ringkasan Pembayaran
                        </h2>
                        <div id="transaction-adjustments">
                            <AdjustmentDetails
                                title="Penyesuaian transaksi"
                                summary={headerFilled ? 'terisi' : isSale ? 'voucher, diskon, pajak' : 'diskon, pajak'}
                                filled={headerFilled}
                                hasError={headerError}
                            >
                                {isSale && (
                                    <VoucherInput
                                        value={data.voucher_code}
                                        onChange={(value) => setData('voucher_code', value)}
                                        previewContext={voucherContext}
                                        preservedVoucher={transaction?.voucher_code ? {
                                            code: transaction.voucher_code,
                                            amount: Number(transaction.voucher_discount_amount || 0),
                                        } : null}
                                        transactionDiscount={transactionDiscount}
                                        errors={errors.voucher_code}
                                        onPreviewChange={setVoucherPreview}
                                    />
                                )}
                                <DiscountFields type={data.discount_type} value={data.discount_value} onType={(value) => setData('discount_type', value)} onValue={(value) => setData('discount_value', value)} error={errors.discount_value} />
                                <DiscountFields label="Pajak" type={data.tax_type} value={data.tax_value} onType={(value) => setData('tax_type', value)} onValue={(value) => setData('tax_value', value)} error={errors.tax_value} />
                                {isSale && (Number(data.discount_value) > 0 || data.items.some((item) => Number(item.discount_value) > 0)) && (
                                    <AuditReasonField
                                        label="Alasan diskon manual"
                                        value={data.audit_reason}
                                        onChange={(event) => setData('audit_reason', event.target.value)}
                                        errors={errors.audit_reason}
                                        placeholder="Contoh: Pelanggan langganan, disetujui kepala bengkel"
                                    />
                                )}
                            </AdjustmentDetails>
                        </div>

                        <dl className="space-y-1.5 text-sm">
                            <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Subtotal item</dt><dd className={`font-medium tabular-nums ${(isSale ? effectiveSubtotal : itemsSubtotal) > 0 ? 'text-slate-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{formatCurrency(isSale ? effectiveSubtotal : itemsSubtotal)}</dd></div>
                            {transactionDiscount > 0 && <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Diskon transaksi</dt><dd className="font-medium tabular-nums text-slate-700 dark:text-slate-200">-{formatCurrency(transactionDiscount)}</dd></div>}
                            {voucherDiscount > 0 && <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Voucher{data.voucher_code ? ` ${String(data.voucher_code).toUpperCase()}` : ''}</dt><dd className="font-medium tabular-nums text-slate-700 dark:text-slate-200">-{formatCurrency(voucherDiscount)}</dd></div>}
                            {transactionDiscount > 0 && voucherDiscount > 0 && <div className="flex justify-between gap-3 font-medium"><dt className="text-slate-700 dark:text-slate-200">Total potongan</dt><dd className="tabular-nums text-slate-700 dark:text-slate-200">-{formatCurrency(transactionDiscount + voucherDiscount)}</dd></div>}
                            {taxAmount > 0 && <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Pajak</dt><dd className="font-medium tabular-nums">+{formatCurrency(taxAmount)}</dd></div>}
                            {roundingAdjustment !== 0 && <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Pembulatan</dt><dd className="font-medium tabular-nums">{formatCurrency(roundingAdjustment)}</dd></div>}
                            <div className="flex justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                <dt className="font-semibold text-slate-900 dark:text-slate-50">Total</dt>
                                <dd className={`text-lg font-semibold tabular-nums ${totalAmount > 0 ? 'text-slate-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{formatCurrency(totalAmount)}</dd>
                            </div>
                            <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Sudah dibayar</dt><dd className={`font-medium tabular-nums ${paidAmount > 0 ? 'text-slate-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{formatCurrency(paidAmount)}</dd></div>
                            <div className="flex justify-between gap-3">
                                <dt className="font-medium text-slate-700 dark:text-slate-300">Sisa tagihan</dt>
                                <dd className={`font-semibold tabular-nums ${remainingAmount > 0 ? 'text-slate-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{formatCurrency(remainingAmount)}</dd>
                            </div>
                        </dl>

                        <div id="transaction-payment">
                            <TransactionPaymentSection
                                embedded
                                title="Pembayaran"
                                direction={isSale ? 'receive' : 'pay'}
                                paymentMethod={data.payment_method}
                                paidAmount={paidAmount}
                                totalAmount={totalAmount}
                                transferDestination={data.transfer_destination}
                                formatCurrency={formatCurrency}
                                onOpenPaymentModal={() => setShowPaymentModal(true)}
                                paymentStale={paymentStale}
                                onClearPayment={clearPayment}
                            />
                            {isSale && totalAmount > 0 && paidAmount < Math.ceil(totalAmount * 0.5) && (
                                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                                    Draf murni tanpa DP. Untuk pemesanan, DP disarankan minimal {formatCurrency(Math.ceil(totalAmount * 0.5))} (50% dari total).
                                </p>
                            )}
                        </div>

                        {missing.length > 0 && (
                            <p className="rounded-lg bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:bg-warning-950/30 dark:text-warning-200">
                                Lengkapi dulu: {missing.join(', ')}.
                            </p>
                        )}

                        <div className="sticky bottom-0 space-y-2 bg-white pb-1 pt-2 dark:bg-slate-900">
                            {actions.map((action) => (
                                <button
                                    key={action.status}
                                    type="button"
                                    onClick={() => submit(action.status)}
                                    disabled={processing}
                                    className={action.primary
                                        ? 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white'
                                        : 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}
                                >
                                    {processing && submittingStatus === action.status ? 'Menyimpan...' : <>{action.primary && <IconCheck size={18} aria-hidden="true" />}{action.label}</>}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={async () => {
                                    if (isDirty && !(await confirmAction('Isian belum disimpan akan hilang.', { title: 'Buang isian?', confirmText: 'Buang', danger: true }))) return;
                                    router.visit(route(isSale ? 'part-sales.index' : 'part-purchases.index'));
                                }}
                                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                Batal
                            </button>
                        </div>
                    </aside>
                        <div className="fixed inset-x-3 bottom-3 z-20 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-slate-900 xl:hidden">
                            <div className="min-w-0 text-sm">
                                <p className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(totalAmount)}</p>
                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">Sisa {formatCurrency(remainingAmount)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => submit(actions[0].status)}
                                disabled={processing}
                                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900"
                            >
                                {processing && submittingStatus === actions[0].status ? 'Menyimpan...' : actions[0].label}
                            </button>
                        </div>
                </form>
            </div>

            {isSale ? (
                <AddCustomerModal
                    isOpen={showPartyModal}
                    onClose={() => setShowPartyModal(false)}
                    onSuccess={(customer) => {
                        chooseParty(customer);
                        setShowPartyModal(false);
                    }}
                />
            ) : (
                <AddSupplierModal
                    isOpen={showPartyModal}
                    onClose={() => setShowPartyModal(false)}
                    onSuccess={(supplier) => {
                        chooseParty(supplier);
                        setShowPartyModal(false);
                    }}
                />
            )}
            <QuickCreatePartModal
                isOpen={showPartModal}
                onClose={() => setShowPartModal(false)}
                categories={[]}
                onSuccess={(part) => {
                    const normalized = {
                        ...part,
                        code: part.part_number || part.local_code || '',
                        stock: part.stock ?? 0,
                        sell_price: part.sell_price ?? 0,
                        buy_price: part.buy_price ?? 0,
                    };
                    setSelectedPart(normalized);
                    setItemPrice(isSale ? normalized.sell_price : normalized.buy_price);
                    setShowPartModal(false);
                    toast.success('Sparepart baru terpilih');
                    requestAnimationFrame(() => document.getElementById('new-item-qty')?.focus());
                }}
            />
            <PaymentReceiptModal
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                direction={isSale ? 'receive' : 'pay'}
                totalAmount={totalAmount}
                cashDenominations={cashDenominations}
                initialPayment={data}
                formatCurrency={formatCurrency}
            />
        </>
    );
}
