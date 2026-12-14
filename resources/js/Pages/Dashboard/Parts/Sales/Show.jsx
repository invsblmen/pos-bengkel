import React, { useMemo, useState, useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import TransactionPaymentSection from '@/Components/TransactionPaymentSection';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import Modal from '@/Components/Dashboard/Modal';
import { IconArrowLeft, IconPrinter, IconPencil, IconEdit, IconCheck, IconX, IconCash, IconShoppingCart, IconReceipt, IconUser, IconDiscount, IconShieldCheck } from '@tabler/icons-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { formatBusinessSocials } from '@/Utils/socialMediaFormatter';
import { formatCurrency } from '@/Utils/format';

const statusColors = {
    confirmed: 'bg-success-100 text-success-700 border-success-200 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    draft: 'bg-warning-100 text-warning-700 border-warning-200 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    waiting_stock: 'bg-warning-100 text-warning-700 border-warning-200 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
    ready_to_notify: 'bg-primary-100 text-primary-700 border-primary-200 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    waiting_pickup: 'bg-accent-100 text-accent-700 border-accent-200 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300',
    completed: 'bg-primary-100 text-primary-700 border-primary-200 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
};

const statusLabel = {
    draft: 'Draf',
    confirmed: 'Dikonfirmasi',
    waiting_stock: 'Pemesanan',
    ready_to_notify: 'Siap Diberitahu',
    waiting_pickup: 'Menunggu Diambil',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
};

// Sama dengan matriks PartSale::STATUS_TRANSITIONS di server.
const statusTransitions = {
    draft: ['confirmed', 'waiting_stock', 'cancelled'],
    confirmed: ['draft', 'waiting_stock', 'ready_to_notify', 'waiting_pickup', 'completed', 'cancelled'],
    waiting_stock: ['draft', 'confirmed', 'ready_to_notify', 'waiting_pickup', 'completed', 'cancelled'],
    ready_to_notify: ['draft', 'waiting_pickup', 'completed', 'cancelled'],
    waiting_pickup: ['draft', 'completed', 'cancelled'],
    completed: [],
    cancelled: [],
};

const paymentColors = {
    paid: 'bg-success-100 text-success-700 border-success-200 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
    partial: 'bg-primary-100 text-primary-700 border-primary-200 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
    unpaid: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-100',
};

export default function Show({ sale, businessProfile, cashDenominations = [] }) {
    const { auth } = usePage().props;
    const canNotifyWhatsApp = Boolean(auth?.super || auth?.permissions?.['part-sales-edit']);
    const canClaimWarranty = Boolean(auth?.super || auth?.permissions?.['part-sales-warranty-claim']);
    const [showStatusModal, setShowStatusModal] = useState(false);
    const [newStatus, setNewStatus] = useState(sale.status || 'draft');
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [notifyingWhatsApp, setNotifyingWhatsApp] = useState(false);
    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printMode, setPrintMode] = useState('invoice');
    const [paperSize, setPaperSize] = useState('a4');
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentAmount, setPaymentAmount] = useState('');
    const [updatingPayment, setUpdatingPayment] = useState(false);
    const [suggestingChange, setSuggestingChange] = useState(false);
    const [claimingDetailId, setClaimingDetailId] = useState(null);
    const [changeSuggestion, setChangeSuggestion] = useState(null);
    const [receivedDenominations, setReceivedDenominations] = useState(() => {
        const initial = {};
        (cashDenominations || []).forEach((item) => {
            initial[item.id] = '';
        });
        return initial;
    });

    useEffect(() => {
        setNewStatus(sale.status || 'draft');
    }, [sale.status]);


    const formatDate = (value) =>
        value
            ? new Date(value).toLocaleDateString('id-ID', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
              })
            : '-';

    const formatDateShort = (value) =>
        value
            ? new Date(value).toLocaleDateString('id-ID', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
              })
            : '-';

    const getWarrantyMeta = (detail) => {
        const period = Number(detail.warranty_period_days || 0);
        if (period <= 0 || !detail.warranty_end_date) {
            return {
                label: 'Tanpa Garansi',
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/60 dark:text-slate-200',
                canClaim: false,
                endDateLabel: '-',
            };
        }

        if (detail.warranty_claimed_at) {
            return {
                label: 'Sudah Diklaim',
                badgeClass: 'bg-primary-100 text-primary-700 border-primary-200 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300',
                canClaim: false,
                endDateLabel: formatDateShort(detail.warranty_end_date),
            };
        }

        const today = new Date();
        const endDate = new Date(detail.warranty_end_date);
        today.setHours(0, 0, 0, 0);
        endDate.setHours(0, 0, 0, 0);

        if (today > endDate) {
            return {
                label: 'Expired',
                badgeClass: 'bg-danger-100 text-danger-700 border-danger-200 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300',
                canClaim: false,
                endDateLabel: formatDateShort(detail.warranty_end_date),
            };
        }

        if (sale.status !== 'completed') {
            return {
                label: 'Menunggu Serah Terima',
                badgeClass: 'bg-warning-100 text-warning-700 border-warning-200 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300',
                canClaim: false,
                endDateLabel: formatDateShort(detail.warranty_end_date),
            };
        }

        return {
            label: 'Aktif',
            badgeClass: 'bg-success-100 text-success-700 border-success-200 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300',
            canClaim: canClaimWarranty,
            endDateLabel: formatDateShort(detail.warranty_end_date),
        };
    };

    const calculateItemSubtotal = (detail) => (detail.quantity || 0) * (detail.unit_price || 0);
    const calculateItemDiscount = (detail) => detail.discount_amount || 0;
    const calculateItemTotal = (detail) =>
        detail.final_amount !== null && detail.final_amount !== undefined
            ? detail.final_amount
            : calculateItemSubtotal(detail) - calculateItemDiscount(detail);

    const subtotal = sale.subtotal ?? sale.details.reduce((sum, detail) => sum + calculateItemTotal(detail), 0);
    const discountAmount = sale.discount_amount || 0;
    const voucherDiscountAmount = sale.voucher_discount_amount || 0;
    const taxAmount = sale.tax_amount || 0;
    const roundingAdjustment = Number(sale.rounding_adjustment || 0);
    const grandTotal = sale.grand_total ?? subtotal - discountAmount - voucherDiscountAmount + taxAmount;
    const minimumDownPaymentReminder = Math.ceil(grandTotal * 0.5);
    const paymentMeta = sale.payment_meta || {};
    const cashReceivedTotal = Number(paymentMeta.cash_received_total || 0);
    const cashChangeAmount = Number(paymentMeta.cash_change_amount || 0);
    const paidAmount = sale.paid_amount || 0;
    const remainingAmount = sale.remaining_amount ?? (grandTotal - paidAmount);
    const businessName = businessProfile?.business_name || 'POS BENGKEL';
    const businessPhone = businessProfile?.business_phone || '';
    const businessAddress = businessProfile?.business_address || '';
    const businessSocials = formatBusinessSocials(businessProfile);

    const denominationValueMap = useMemo(() => {
        const map = {};
        (cashDenominations || []).forEach((item) => {
            map[item.id] = Number(item.value || 0);
        });
        return map;
    }, [cashDenominations]);

    const receivedTotal = useMemo(() => {
        return Object.entries(receivedDenominations).reduce((sum, [id, qty]) => {
            const quantity = Number(qty || 0);
            if (quantity <= 0) {
                return sum;
            }
            return sum + (Number(denominationValueMap[id] || 0) * quantity);
        }, 0);
    }, [denominationValueMap, receivedDenominations]);

    const hasDenominationInput = receivedTotal > 0;

    const handlePrint = () => setShowPrintModal(true);

    const doPrint = (mode = 'invoice', size = 'a4') => {
        setPrintMode(mode);
        setPaperSize(size);
        setShowPrintModal(false);
        setTimeout(() => window.print(), 120);
    };

    const canChangeStatus = () => !['completed', 'cancelled'].includes(sale.status);

    const updateStatus = () => {
        if (newStatus === sale.status) {
            setShowStatusModal(false);
            return;
        }

        setUpdatingStatus(true);
        router.post(
            route('part-sales.update-status', sale.id),
            { status: newStatus },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Status penjualan berhasil diperbarui');
                    setShowStatusModal(false);
                    router.reload();
                },
                onError: (errors) => {
                    toast.error(errors?.error || 'Gagal memperbarui status');
                },
                onFinish: () => setUpdatingStatus(false),
            }
        );
    };

    const notifyWhatsApp = () => {
        setNotifyingWhatsApp(true);
        router.post(
            route('part-sales.whatsapp.notify-ready', sale.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Pesan WhatsApp masuk antrean untuk konsumen');
                    router.reload();
                },
                onError: (errors) => {
                    toast.error(errors?.phone || errors?.error || 'Gagal mengirim WhatsApp ke konsumen');
                },
                onFinish: () => setNotifyingWhatsApp(false),
            }
        );
    };

    const handleUpdatePayment = (paymentData = null) => {
        const paymentMeta = paymentData?.payment_meta || {};
        const amount = Number((paymentMeta.cash_received_total ?? paymentData?.paid_amount ?? paymentAmount) || 0);
        if (amount <= 0) {
            toast.error('Masukkan jumlah pembayaran');
            return;
        }

        const denominationSource = paymentMeta.cash_breakdown || Object.entries(receivedDenominations)
            .map(([denominationId, quantity]) => ({
                denomination_id: Number(denominationId),
                quantity: Number(quantity || 0),
            }))
            .filter((row) => row.quantity > 0);

        const denominationTotal = paymentMeta.cash_received_total !== undefined
            ? Number(paymentMeta.cash_received_total || 0)
            : receivedTotal;

        if (denominationSource.length > 0 && denominationTotal !== amount) {
            toast.error('Total pecahan harus sama dengan jumlah pembayaran');
            return;
        }

        const payload = {
            payment_amount: amount,
            applied_amount: Number((paymentData?.paid_amount ?? paymentMeta.total_paid ?? amount) || 0),
            payment_method: paymentData?.payment_method || paymentMeta.payment_method || 'cash',
            transfer_destination: paymentData?.transfer_destination || paymentMeta.non_cash_method || '',
            payment_meta: paymentMeta,
            received_denominations: denominationSource.map((item) => ({
                denomination_id: Number(item.denomination_id),
                quantity: Number(item.quantity || 0),
            })),
            idempotency_key: paymentData?.idempotency_key || paymentMeta.idempotency_key || '',
        };

        setUpdatingPayment(true);
        router.post(
            route('part-sales.update-payment', sale.id),
            payload,
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Pembayaran berhasil dicatat');
                    setShowPaymentModal(false);
                    setPaymentAmount('');
                    setChangeSuggestion(null);
                    setReceivedDenominations((prev) => {
                        const reset = {};
                        Object.keys(prev).forEach((key) => {
                            reset[key] = '';
                        });
                        return reset;
                    });
                    router.reload();
                },
                onError: (errors) => {
                    const errorMessage = errors?.payment_amount?.[0] || errors?.received_denominations?.[0] || errors?.error || 'Gagal mencatat pembayaran';
                    toast.error(errorMessage);
                },
                onFinish: () => setUpdatingPayment(false),
            }
        );
    };

    const handlePaymentConfirm = (paymentData) => {
        handleUpdatePayment(paymentData);
    };

    const handleSuggestChange = async () => {
        if (!hasDenominationInput) {
            toast.error('Isi pecahan uang diterima terlebih dahulu');
            return;
        }

        setSuggestingChange(true);
        try {
            const response = await axios.post(route('cash-management.change.suggest'), {
                total_due: Number(remainingAmount || 0),
                received: Object.entries(receivedDenominations)
                    .map(([denominationId, quantity]) => ({
                        denomination_id: Number(denominationId),
                        quantity: Number(quantity || 0),
                    }))
                    .filter((row) => row.quantity > 0),
            });

            setChangeSuggestion(response.data || null);
            if (response.data?.exact) {
                toast.success('Saran kembalian siap digunakan');
            } else {
                toast.error('Kembalian pas tidak tersedia dengan stok kas saat ini');
            }
        } catch (error) {
            const message = error?.response?.data?.message || 'Gagal menghitung saran kembalian';
            toast.error(message);
        } finally {
            setSuggestingChange(false);
        }
    };

    const handleClaimWarranty = (detail) => {
        if (claimingDetailId !== null) return;
        const notes = window.prompt('Catatan klaim garansi (opsional):') || '';
        setClaimingDetailId(detail.id);

        router.post(
            route('part-sales.details.claim-warranty', { partSale: sale.id, detail: detail.id }),
            { warranty_claim_notes: notes },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Klaim garansi berhasil dicatat');
                    router.reload();
                },
                onError: (errors) => {
                    toast.error(errors?.error || 'Gagal mencatat klaim garansi');
                },
                onFinish: () => setClaimingDetailId(null),
            }
        );
    };

    return (
        <>
            <Head title={`Penjualan ${sale.sale_number}`} />

            <div className="min-h-screen -m-6 p-6">
                <div className="space-y-6 print:hidden">
                    {/* Header halaman */}
                    <div className="rounded-xl shadow-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                        <div className="px-6 py-6">
                            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                                <div className="flex items-center gap-4">
                                    <Link href={route('part-sales.index')}>
                                        <button aria-label="Kembali" title="Kembali" className="flex items-center justify-center w-12 h-12 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-150">
                                            <IconArrowLeft size={20} />
                                        </button>
                                    </Link>
                                    <div className="flex items-center justify-center w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                        <IconShoppingCart size={24} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <div>
                                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{sale.sale_number}</h1>
                                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{formatDate(sale.sale_date || sale.created_at)}</p>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-semibold ${
                                        statusColors[sale.status] || 'bg-slate-100 text-slate-700 border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }`}>
                                        {statusLabel[sale.status] || sale.status}
                                    </span>
                                    <Link
                                        href={route('part-sales.print', sale.id)}
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                    >
                                        <IconPrinter size={18} /> Cetak
                                    </Link>
                                    {sale.status === 'draft' && (
                                        <Link
                                            href={route('part-sales.edit', sale.id)}
                                            className="inline-flex items-center gap-2 rounded-lg min-h-10 px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <IconPencil size={18} /> Edit
                                        </Link>
                                    )}
                                    {canChangeStatus() && (
                                        <button
                                            onClick={() => setShowStatusModal(true)}
                                            className="inline-flex items-center gap-2 rounded-lg min-h-10 px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <IconEdit size={18} /> Ubah Status
                                        </button>
                                    )}
                                    {canNotifyWhatsApp && ['ready_to_notify', 'waiting_pickup'].includes(sale.status) && (
                                        <button
                                            onClick={notifyWhatsApp}
                                            disabled={notifyingWhatsApp}
                                            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            {notifyingWhatsApp ? 'Mengirim...' : 'Beritahu Konsumen (WhatsApp)'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-3">
                        <div className="lg:col-span-2 space-y-6">
                            {/* Detail item */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                                <div className="px-6 py-4 border-b bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                            <IconReceipt size={20} />
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Detail Penjualan</h2>
                                            <p className="text-sm text-slate-500 dark:text-slate-400">{sale.details.length} item sparepart</p>
                                        </div>
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                            <tr>
                                                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Sparepart</th>
                                                <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Jumlah</th>
                                                <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Harga</th>
                                                <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Diskon</th>
                                                <th scope="col" className="px-6 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Garansi</th>
                                                <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {sale.details.map((detail) => {
                                                const warranty = getWarrantyMeta(detail);

                                                return (
                                                <tr key={detail.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                                                    <td className="px-6 py-4">
                                                        <div className="font-semibold text-slate-900 dark:text-slate-50">{detail.part?.name || '-'}</div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{detail.part?.part_number || '-'}</div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{detail.quantity}</td>
                                                    <td className="px-6 py-4 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(detail.unit_price)}</td>
                                                    <td className="px-6 py-4 text-right font-semibold tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(calculateItemDiscount(detail))}</td>
                                                    <td className="px-6 py-4 text-center">
                                                        <div className="flex flex-col items-center gap-2">
                                                            <span className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${warranty.badgeClass}`}>
                                                                <IconShieldCheck size={13} />
                                                                {warranty.label}
                                                            </span>
                                                            {Number(detail.warranty_period_days || 0) > 0 && (
                                                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                    {detail.warranty_period_days} hari • s.d. {warranty.endDateLabel}
                                                                </span>
                                                            )}
                                                            {warranty.canClaim && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleClaimWarranty(detail)}
                                                                    disabled={claimingDetailId !== null}
                                                                    className="inline-flex min-h-10 items-center rounded-md border border-primary-200 bg-white px-3 py-1 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-primary-800 dark:bg-slate-900 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                                                >
                                                                    {claimingDetailId === detail.id ? 'Memproses...' : 'Klaim'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(calculateItemTotal(detail))}</td>
                                                </tr>
                                            );})}
                                        </tbody>
                                        <tfoot className="border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                            <tr>
                                                <td colSpan="5" className="px-6 py-4 text-right font-medium text-slate-700 dark:text-slate-300">Subtotal Item</td>
                                                <td className="px-6 py-4 text-right text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(subtotal)}</td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>

                            {sale.notes && (
                                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                                    <div className="px-6 py-4 border-b bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                        <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-50">
                                            <IconReceipt size={18} className="text-slate-500 dark:text-slate-400" />
                                            Catatan Penjualan
                                        </h3>
                                    </div>
                                    <div className="p-6">
                                        <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{sale.notes}</p>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="space-y-6">
                            {/* Informasi */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                                <div className="px-6 py-4 border-b bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg shadow-sm border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 shadow-sm">
                                            <IconUser size={20} />
                                        </div>
                                        <h3 className="font-semibold text-slate-900 dark:text-slate-50">Informasi</h3>
                                    </div>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="space-y-3 text-sm">
                                        <div className="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Pelanggan</span>
                                            <span className="font-semibold text-slate-900 dark:text-slate-50">{sale.customer?.name || '-'}</span>
                                        </div>
                                        <div className="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Dibuat oleh</span>
                                            <span className="font-semibold text-slate-900 dark:text-slate-50">{sale.creator?.name || '-'}</span>
                                        </div>
                                        <div className="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Status Penjualan</span>
                                            <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${
                                                statusColors[sale.status] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200'
                                            }`}>
                                                {statusLabel[sale.status] || sale.status}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between py-3">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Status Pembayaran</span>
                                            <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-semibold ${
                                                paymentColors[sale.payment_status] || paymentColors.unpaid
                                            }`}>
                                                {sale.payment_status === 'paid' ? 'Lunas' : sale.payment_status === 'partial' ? 'Sebagian' : 'Belum Bayar'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Ringkasan */}
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                            <IconReceipt size={20} className="text-slate-600 dark:text-slate-300" />
                                        </div>
                                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Ringkasan Penjualan</h3>
                                    </div>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="space-y-3 text-sm">
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Subtotal</span>
                                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(subtotal)}</span>
                                        </div>
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium flex items-center gap-1">
                                                <IconDiscount size={14} className="text-danger-700" />
                                                Diskon
                                            </span>
                                            <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(discountAmount)}</span>
                                        </div>
                                        {voucherDiscountAmount > 0 && (
                                            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                                <span className="text-slate-600 dark:text-slate-400 font-medium">Voucher {sale.voucher_code ? `(${sale.voucher_code})` : ''}</span>
                                                <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(voucherDiscountAmount)}</span>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Pajak</span>
                                            <span className="font-semibold tabular-nums text-success-700 dark:text-success-300">+{formatCurrency(taxAmount)}</span>
                                        </div>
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
                                            <span className="text-2xl font-semibold tabular-nums text-success-700 dark:text-success-300">{formatCurrency(grandTotal)}</span>
                                        </div>
                                    </div>

                                    <div className="space-y-3 text-sm">
                                        <div className="flex items-center justify-between">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Nominal Dibayar</span>
                                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(paidAmount)}</span>
                                        </div>
                                        {cashReceivedTotal > 0 && (
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-600 dark:text-slate-400 font-medium">Tunai Diterima</span>
                                                <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(cashReceivedTotal)}</span>
                                            </div>
                                        )}
                                        {paymentMeta.cash_due_amount !== undefined && (
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-600 dark:text-slate-400 font-medium">Tunai Wajib Diterima</span>
                                                <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(Number(paymentMeta.cash_due_amount || 0))}</span>
                                            </div>
                                        )}
                                        {cashChangeAmount > 0 && (
                                            <div className="rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 dark:border-primary-800 dark:bg-primary-950/40">
                                                <div className="flex items-center justify-between">
                                                    <span className="font-semibold text-primary-700 dark:text-primary-300">Kembalian</span>
                                                    <span className="font-semibold tabular-nums text-danger-700 dark:text-danger-300">{formatCurrency(cashChangeAmount)}</span>
                                                </div>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between">
                                            <span className="text-slate-600 dark:text-slate-400 font-medium">Sisa Setelah Dibayar</span>
                                            <span className={`font-semibold tabular-nums ${
                                                remainingAmount <= 0
                                                    ? 'text-success-700 dark:text-success-300'
                                                    : 'text-slate-900 dark:text-slate-50'
                                            }`}>
                                                {remainingAmount > 0 ? formatCurrency(remainingAmount) : '-'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Pembayaran */}
                            {remainingAmount > 0 && sale.status !== 'draft' && (
                                <TransactionPaymentSection
                                    title="Pembayaran"
                                    paymentMethod={sale.payment_method || 'cash'}
                                    paidAmount={paidAmount}
                                    totalAmount={grandTotal}
                                    transferDestination={sale.transfer_destination || ''}
                                    formatCurrency={formatCurrency}
                                    onOpenPaymentModal={() => setShowPaymentModal(true)}
                                    note="Tekan tombol terima pembayaran untuk mencatat pembayaran penjualan sparepart ini."
                                />
                            )}
                        </div>
                    </div>
                </div>

                <PaymentReceiptModal
                    show={showPaymentModal}
                    onClose={() => setShowPaymentModal(false)}
                    onConfirm={handlePaymentConfirm}
                    totalAmount={remainingAmount}
                    cashDenominations={cashDenominations}
                    initialPayment={{
                        payment_method: 'cash',
                        transfer_destination: '',
                        paid_amount: 0,
                        payment_meta: {},
                    }}
                    formatCurrency={formatCurrency}
                />

                {/* Cetak invoice */}
                {printMode === 'invoice' && (
                    <div className="hidden print:block">
                        <div className="mx-auto max-w-[900px] text-slate-900 print:text-black">
                            <div className="border-b border-slate-300 pb-4 mb-4">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h1 className="text-2xl font-semibold tracking-tight">Invoice Penjualan Sparepart</h1>
                                        <p className="text-sm text-slate-600">{sale.sale_number}</p>
                                        <p className="text-sm text-slate-600 mt-1">{businessName}</p>
                                        {businessPhone && <p className="text-xs text-slate-500">{businessPhone}</p>}
                                        {businessAddress && <p className="text-xs text-slate-500">{businessAddress}</p>}
                                        {businessSocials.map((social) => (
                                            <p key={social.label} className="text-xs text-slate-500">
                                                {social.label}: {social.value}
                                            </p>
                                        ))}
                                    </div>
                                    <div className="text-right text-sm text-slate-700">
                                        <p><span className="font-semibold">Tanggal:</span> {formatDate(sale.sale_date || sale.created_at)}</p>
                                        <p><span className="font-semibold">Status:</span> {statusLabel[sale.status] || sale.status}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                <div className="border border-slate-300 rounded-md p-3">
                                    <p className="font-semibold mb-1">Pelanggan</p>
                                    <p>{sale.customer?.name || '-'}</p>
                                </div>
                                <div className="border border-slate-300 rounded-md p-3 text-right">
                                    <p className="font-semibold mb-1">Pembayaran</p>
                                    <p>{sale.payment_status === 'paid' ? 'Lunas' : sale.payment_status === 'partial' ? 'Sebagian' : 'Belum Bayar'}</p>
                                </div>
                            </div>

                            <table className="w-full border border-slate-300 text-sm tabular-nums">
                                <thead className="bg-slate-100">
                                    <tr>
                                        <th scope="col" className="px-3 py-2 text-left border-b border-slate-300">Sparepart</th>
                                        <th scope="col" className="px-3 py-2 text-right border-b border-slate-300">Harga</th>
                                        <th scope="col" className="px-3 py-2 text-right border-b border-slate-300">Jumlah</th>
                                        <th scope="col" className="px-3 py-2 text-right border-b border-slate-300">Diskon</th>
                                        <th scope="col" className="px-3 py-2 text-right border-b border-slate-300">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sale.details.map((detail) => (
                                        <tr key={detail.id} className="border-b border-slate-200">
                                            <td className="px-3 py-2">{detail.part?.name || '-'}</td>
                                            <td className="px-3 py-2 text-right">{formatCurrency(detail.unit_price)}</td>
                                            <td className="px-3 py-2 text-right">{detail.quantity}</td>
                                            <td className="px-3 py-2 text-right">-{formatCurrency(calculateItemDiscount(detail))}</td>
                                            <td className="px-3 py-2 text-right">{formatCurrency(calculateItemTotal(detail))}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="mt-4 flex justify-end">
                                <div className="w-80 space-y-2 rounded-md border border-slate-300 p-3 text-sm tabular-nums">
                                    <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                                    <div className="flex justify-between"><span>Diskon</span><span>-{formatCurrency(discountAmount)}</span></div>
                                    {voucherDiscountAmount > 0 && <div className="flex justify-between"><span>Voucher {sale.voucher_code ? `(${sale.voucher_code})` : ''}</span><span>-{formatCurrency(voucherDiscountAmount)}</span></div>}
                                    <div className="flex justify-between"><span>Pajak</span><span>+{formatCurrency(taxAmount)}</span></div>
                                    {roundingAdjustment !== 0 && <div className="flex justify-between"><span>Pembulatan</span><span>{roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}</span></div>}
                                    <div className="flex justify-between border-t border-slate-300 pt-2 font-semibold text-base"><span>Total</span><span>{formatCurrency(grandTotal)}</span></div>
                                </div>
                            </div>

                            {sale.notes && (
                                <div className="mt-4 text-sm border border-slate-300 rounded-md p-3">
                                    <p className="font-semibold">Catatan:</p>
                                    <p>{sale.notes}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Cetak struk */}
                {printMode === 'pos' && (
                    <div className="hidden print:block">
                        <div className={`${paperSize === '58mm' ? 'mx-auto w-[58mm]' : 'mx-auto w-[80mm]'} text-[11px] leading-tight text-black`}>
                            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
                                <p className="font-bold text-base">{businessName}</p>
                                {businessPhone && <p>{businessPhone}</p>}
                                {businessAddress && <p>{businessAddress}</p>}
                                {businessSocials.map((social) => (
                                    <p key={social.label}>{social.label}: {social.value}</p>
                                ))}
                                <p>{sale.sale_number}</p>
                                <p>{formatDate(sale.sale_date || sale.created_at)}</p>
                            </div>

                            <div className="mb-2">
                                <p>Pelanggan: {sale.customer?.name || '-'}</p>
                                <p>Status: {statusLabel[sale.status] || sale.status}</p>
                            </div>

                            <div className="border-y border-dashed border-black py-2 space-y-2">
                                {sale.details.map((detail) => (
                                    <div key={detail.id}>
                                        <p className="font-semibold">{detail.part?.name || '-'}</p>
                                        <div className="flex justify-between">
                                            <span>{detail.quantity} x {formatCurrency(detail.unit_price)}</span>
                                            <span>{formatCurrency(calculateItemTotal(detail))}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="py-2 space-y-1 border-b border-dashed border-black">
                                <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                                <div className="flex justify-between"><span>Diskon</span><span>-{formatCurrency(discountAmount)}</span></div>
                                {voucherDiscountAmount > 0 && <div className="flex justify-between"><span>Voucher {sale.voucher_code ? `(${sale.voucher_code})` : ''}</span><span>-{formatCurrency(voucherDiscountAmount)}</span></div>}
                                <div className="flex justify-between"><span>Pajak</span><span>+{formatCurrency(taxAmount)}</span></div>
                                {roundingAdjustment !== 0 && <div className="flex justify-between"><span>Pembulatan</span><span>{roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}</span></div>}
                                <div className="flex justify-between font-bold tabular-nums text-sm pt-1"><span>Total</span><span>{formatCurrency(grandTotal)}</span></div>
                                <div className="flex justify-between"><span>Bayar</span><span>{formatCurrency(paidAmount)}</span></div>
                                <div className="flex justify-between"><span>Sisa</span><span>{formatCurrency(remainingAmount)}</span></div>
                            </div>

                            <div className="pt-2 text-center">
                                <p>Terima kasih atas kunjungan Anda</p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Modal ubah status */}
                <Modal show={showStatusModal} onClose={() => setShowStatusModal(false)} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-md rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        <IconEdit size={20} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Ubah Status</h3>
                                </div>
                                <button
                                    type="button"
                                    aria-label="Tutup"
                                    title="Tutup"
                                    onClick={() => setShowStatusModal(false)}
                                    className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors duration-150"
                                >
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label htmlFor="sale-new-status" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Status Baru
                                    </label>
                                    <select
                                        id="sale-new-status"
                                        value={newStatus}
                                        onChange={(e) => setNewStatus(e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors"
                                    >
                                        <option value={sale.status}>{statusLabel[sale.status] || sale.status} (sekarang)</option>
                                        {(statusTransitions[sale.status] || []).map((status) => (
                                            <option key={status} value={status}>{statusLabel[status]}</option>
                                        ))}
                                    </select>
                                    {newStatus === 'waiting_stock' && grandTotal > 0 && (
                                        <p className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
                                            Pengingat pemesanan: DP disarankan minimal {formatCurrency(minimumDownPaymentReminder)} (50% dari total).
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3 px-6 py-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                                <button
                                    type="button"
                                    onClick={() => setShowStatusModal(false)}
                                    className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={updateStatus}
                                    disabled={updatingStatus}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-70 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {updatingStatus ? (
                                        <>
                                            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            Menyimpan...
                                        </>
                                    ) : (
                                        <>
                                            <IconCheck size={18} /> Simpan
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                </Modal>

                {/* Modal pilihan cetak */}
                <Modal show={showPrintModal} onClose={() => setShowPrintModal(false)} maxWidth="lg" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-lg rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pilih Format Cetak</h3>
                                <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowPrintModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="grid gap-3">
                                    <button type="button" onClick={() => doPrint('invoice', 'a4')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">Invoice A4</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Tata letak lengkap untuk administrasi</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '80mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 80mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 80mm</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '58mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 58mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 58mm</p>
                                    </button>
                                </div>
                            </div>
                        </div>
                </Modal>

                <style>{`
                    @media print {
                        @page {
                            size: ${printMode === 'pos' ? `${paperSize} auto` : 'A4'};
                            margin: ${printMode === 'pos' ? '4mm' : '12mm'};
                        }
                    }
                `}</style>
            </div>
        </>
    );
}
