import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import toast from 'react-hot-toast';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import PartPurchaseModals from '@/Components/Dashboard/PartPurchaseModals';
import { IconArrowLeft, IconArrowBackUp, IconCalendar, IconTruck, IconUser, IconEdit, IconHistory, IconReceipt, IconPackage, IconPrinter, IconCreditCard } from '@tabler/icons-react';
import { toDisplayDate, toDisplayDateTime, todayLocalDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const statusColors = {
    pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    ordered: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const statusLabels = {
    pending: 'Menunggu',
    ordered: 'Dipesan',
    received: 'Diterima',
    cancelled: 'Dibatalkan',
};

const paymentMethodLabels = {
    cash: 'Tunai',
    credit: 'Kredit',
    mixed: 'Campuran',
    qris: 'QRIS',
    transfer: 'Transfer',
    edc: 'EDC',
};

const getPaymentBadge = (status) => {
    const badges = {
        paid: { color: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800', label: 'Lunas' },
        partial: { color: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800', label: 'Sebagian' },
        unpaid: { color: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Belum Bayar' },
    };
    return badges[status] || badges.unpaid;
};

const extractReferenceFromNotes = (notes = '') => {
    const text = String(notes || '');
    const billingMatch = text.match(/Billing\s+([^|\n]+)/i);
    const psMatch = text.match(/\bPS\s+([^|\n]+)/i);
    const spgMatch = text.match(/\bSPG\s+([^|\n]+)/i);
    const sjMatch = text.match(/Surat Jalan\s+([^|\n]+)/i);

    return {
        billingNumber: billingMatch?.[1]?.trim() || '',
        psNumber: psMatch?.[1]?.trim() || '',
        spgId: spgMatch?.[1]?.trim() || '',
        suratJalan: sjMatch?.[1]?.trim() || '',
    };
};

export default function Show({ purchase, cashDenominations = [], canCorrectPurchase = false, canReturnPurchase = false, can = {} }) {
    const [updating, setUpdating] = useState(false);
    const [showStatusModal, setShowStatusModal] = useState(false);
    const [newStatus, setNewStatus] = useState(purchase.status);
    const [actualDeliveryDate, setActualDeliveryDate] = useState(purchase.actual_delivery_date || todayLocalDate());
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [updatingPayment, setUpdatingPayment] = useState(false);
    const [correctionModal, setCorrectionModal] = useState(null);
    const [correctionForm, setCorrectionForm] = useState({ quantity: '', unit_price: '', reason: '' });
    const [correctionErrors, setCorrectionErrors] = useState({});
    const [submittingCorrection, setSubmittingCorrection] = useState(false);
    const [receiveQuantities, setReceiveQuantities] = useState(() => Object.fromEntries((purchase.details || []).map((detail) => [detail.id, Math.max(0, Number(detail.quantity || 0) - Number(detail.received_quantity || 0))])));
    const [dueDateInput, setDueDateInput] = useState(purchase.due_date ? String(purchase.due_date).slice(0, 10) : '');
    const [savingDueDate, setSavingDueDate] = useState(false);

    useEffect(() => {
        setNewStatus(purchase.status);
        setActualDeliveryDate(purchase.actual_delivery_date || todayLocalDate());
        setReceiveQuantities(Object.fromEntries((purchase.details || []).map((detail) => [detail.id, Math.max(0, Number(detail.quantity || 0) - Number(detail.received_quantity || 0))])));
    }, [purchase.status, purchase.actual_delivery_date, purchase.details]);



    const roundingAdjustment = Number(purchase.rounding_adjustment || 0);
    const purchaseReferences = extractReferenceFromNotes(purchase.notes);
    const grandTotalValue = Number(purchase.grand_total || purchase.total_amount || 0);
    const paidValue = Number(purchase.paid_amount || 0);
    const paymentProgress = grandTotalValue > 0 ? Math.min(100, Math.round((paidValue / grandTotalValue) * 100)) : 0;
    const hasReferences = Boolean(
        purchaseReferences.billingNumber || purchaseReferences.psNumber || purchaseReferences.spgId || purchaseReferences.suratJalan
    );
    // Catatan bawaan SPG isinya hanya segmen referensi (SPG | Billing | PS | Surat Jalan).
    // Bila seluruh catatan hanya berisi segmen seperti itu, teks mentahnya tidak perlu
    // ditampilkan lagi di bawah kotak referensi agar tidak dobel.
    const notesSegments = String(purchase.notes || '').split('|').map((segment) => segment.trim()).filter(Boolean);
    const notesAreOnlyReferences = notesSegments.length > 0
        && notesSegments.every((segment) => /^(SPG|Billing|PS|Surat Jalan)\s+/i.test(segment));

    const canUpdate = Boolean(can.update);
    const partiallyReceived = (purchase.details || []).some((detail) => Number(detail.received_quantity || 0) > 0);
    const receivingState = purchase.receiving_state || (purchase.status === 'received' ? 'received' : partiallyReceived ? 'partially_received' : purchase.status);
    const receivingLabel = receivingState === 'partially_received' ? 'Diterima Sebagian' : (statusLabels[receivingState] || receivingState);
    const receivedAmount = Number(purchase.received_amount ?? (purchase.status === 'received' ? grandTotalValue : 0));
    const supplierDebtAmount = Number(purchase.supplier_debt_amount ?? Math.max(0, receivedAmount - paidValue));
    const remainingToPay = Math.max(0, grandTotalValue - paidValue);
    const dueDateValue = purchase.due_date ? String(purchase.due_date).slice(0, 10) : '';
    const todayValue = todayLocalDate();
    const isOverdue = Boolean(dueDateValue && supplierDebtAmount > 0 && dueDateValue < todayValue);
    const isDueSoon = Boolean(dueDateValue && supplierDebtAmount > 0 && !isOverdue && dueDateValue <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    const paymentRecords = purchase.payment_records || purchase.paymentRecords || [];
    const paymentMethodLabel = (record) => {
        const method = String(record?.non_cash_method || record?.method || '').toLowerCase();
        if (method.includes('qris')) return 'QRIS';
        if (method.includes('transfer') || ['bni', 'bca', 'bri'].includes(method)) return 'Transfer';
        if (method.includes('edc')) return 'EDC';
        if (method === 'mixed') return 'Campuran';
        if (method === 'credit') return 'Kredit';
        return 'Tunai';
    };
    const paymentMethodsLabel = paymentRecords.length
        ? [...new Set(paymentRecords.filter((record) => Number(record.applied_amount || 0) !== 0).map(paymentMethodLabel))].join(' + ')
        : (purchase.transfer_destination ? paymentMethodLabel({ non_cash_method: purchase.transfer_destination }) : paymentMethodLabels[purchase.payment_method] || 'Belum dibayar');

    const canChangeStatus = () => {
        return canUpdate && purchase.status !== 'cancelled' && purchase.status !== 'received';
    };

    const openCorrectionModal = (mode, detail) => {
        setCorrectionModal({
            mode,
            detail,
            idempotencyKey: typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `koreksi-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        });
        setCorrectionForm({
            quantity: mode === 'return' ? '1' : String(detail.quantity ?? ''),
            unit_price: String(detail.unit_price ?? ''),
            reason: '',
        });
        setCorrectionErrors({});
    };

    const submitCorrection = () => {
        if (!correctionModal || submittingCorrection) return;

        const isReturn = correctionModal.mode === 'return';
        const payload = {
            quantity: Number(correctionForm.quantity),
            reason: correctionForm.reason.trim(),
            idempotency_key: correctionModal.idempotencyKey,
        };
        if (!isReturn) {
            payload.unit_price = Number(correctionForm.unit_price);
        }

        setSubmittingCorrection(true);
        setCorrectionErrors({});
        router.post(
            route(
                isReturn ? 'part-purchases.details.return' : 'part-purchases.details.correct',
                [purchase.id, correctionModal.detail.id]
            ),
            payload,
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(isReturn ? 'Retur pembelian berhasil dicatat' : 'Koreksi pembelian berhasil dicatat');
                    setCorrectionModal(null);
                    router.reload();
                },
                onError: (errors) => {
                    setCorrectionErrors(errors || {});
                    toast.error(errors?.quantity?.[0] || errors?.reason?.[0] || 'Retur atau koreksi gagal dicatat');
                },
                onFinish: () => setSubmittingCorrection(false),
            }
        );
    };

    const openStatusModal = () => {
        setActualDeliveryDate(todayLocalDate());
        setNewStatus(['pending', 'ordered'].includes(purchase.status) ? 'received' : purchase.status);
        setReceiveQuantities(Object.fromEntries((purchase.details || []).map((detail) => [detail.id, Math.max(0, Number(detail.quantity || 0) - Number(detail.received_quantity || 0))])));
        setShowStatusModal(true);
    };

    const updateStatus = () => {
        if (newStatus === purchase.status && newStatus !== 'received') {
            setShowStatusModal(false);
            return;
        }
        const items = newStatus === 'received'
            ? (purchase.details || []).map((detail) => ({ detail_id: detail.id, quantity: Number(receiveQuantities[detail.id] || 0), expected_received_quantity: Number(detail.received_quantity || 0) }))
            : undefined;
        if (newStatus === 'received' && items.reduce((sum, item) => sum + item.quantity, 0) <= 0) {
            toast.error('Isi jumlah barang yang diterima, minimal satu item.');
            return;
        }

        setUpdating(true);
        router.post(
            route('part-purchases.update-status', purchase.id),
            {
                status: newStatus,
                actual_delivery_date: newStatus === 'received' ? actualDeliveryDate : null,
                ...(items ? { items } : {}),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(newStatus === 'received' ? 'Penerimaan barang berhasil dicatat' : 'Status pembelian berhasil diperbarui');
                    setShowStatusModal(false);
                    router.reload();
                },
                onError: (errors) => {
                    toast.error(errors?.items?.[0] || errors?.status?.[0] || errors?.actual_delivery_date?.[0] || errors?.message || 'Gagal memperbarui status');
                },
                onFinish: () => setUpdating(false),
            }
        );
    };

    const handlePaymentConfirm = (paymentData) => {
        if (updatingPayment) return;
        setUpdatingPayment(true);
        try {
            const givenDenominations = Array.isArray(paymentData.payment_meta?.cash_breakdown)
                ? paymentData.payment_meta.cash_breakdown.map(item => ({
                    denomination_id: Number(item.denomination_id || 0),
                    quantity: Number(item.quantity || 0),
                  }))
                : [];

            const cashGivenTotal = Number(paymentData.payment_meta?.cash_given_total || paymentData.payment_meta?.cash_received_total || 0);
            const amountToApply = Number(paymentData.paid_amount || 0);

            const transformedData = {
                payment_amount: Math.max(1, cashGivenTotal),
                applied_amount: Math.max(0, amountToApply),
                payment_method: paymentData.payment_method || 'cash',
                transfer_destination: paymentData.transfer_destination || '',
                payment_meta: Object.assign({}, paymentData.payment_meta || {}, { cash_given_total: cashGivenTotal }),
                given_denominations: givenDenominations,
                change_denominations: paymentData.change_denominations || paymentData.payment_meta?.change_breakdown || [],
                idempotency_key: paymentData.idempotency_key || paymentData.payment_meta?.idempotency_key || '',
            };

            router.post(
                route('part-purchases.update-payment', purchase.id),
                transformedData,
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success('Pembayaran berhasil dicatat');
                        setShowPaymentModal(false);
                        router.reload();
                    },
                    onError: (errors) => {
                        const errorMessage = errors?.payment_amount?.[0] || errors?.error || JSON.stringify(errors) || 'Gagal mencatat pembayaran';
                        toast.error(errorMessage);
                    },
                    onFinish: () => setUpdatingPayment(false),
                }
            );
        } catch (error) {
            setUpdatingPayment(false);
            console.error('Payment handler error:', error);
            toast.error('Terjadi kesalahan saat memproses pembayaran');
        }
    };


    return (
        <>
            <div className="print:hidden">
                <div className="min-h-screen -m-6 p-4 sm:p-5 lg:p-6">
                    <div className="space-y-6">

                        {/* Header halaman */}
                        <div className="rounded-xl shadow-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                            <div className="px-6 py-5">
                                <div className="flex flex-wrap justify-between items-start gap-4">
                                    <div className="flex items-start gap-4">
                                        <button
                                            type="button"
                                            aria-label="Kembali"
                                            title="Kembali"
                                            onClick={() => router.visit(route('part-purchases.index'))}
                                            className="flex items-center justify-center flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-150"
                                        >
                                            <IconArrowLeft size={22} />
                                        </button>
                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                            <IconReceipt size={24} className="text-slate-600 dark:text-slate-300" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Pembelian Sparepart</div>
                                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 mb-2">{purchase.purchase_number}</h1>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-semibold ${statusColors[purchase.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                                    {receivingLabel}
                                                </span>
                                                <span className="text-slate-500 dark:text-slate-400 text-sm">
                                                    {(toDisplayDate(purchase.purchase_date) || '-')}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <Link
                                            href={route('part-purchases.print', purchase.id)}
                                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 font-medium transition-colors duration-150"
                                        >
                                            <IconPrinter size={18} />
                                            <span>Cetak</span>
                                        </Link>
                                        {canUpdate && !partiallyReceived && (purchase.status === 'pending' || purchase.status === 'ordered') && (
                                            <Link
                                                href={route('part-purchases.edit', purchase.id)}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 font-medium transition-colors duration-150"
                                            >
                                                <IconEdit size={18} />
                                                <span>Edit</span>
                                            </Link>
                                        )}
                                        {canChangeStatus() && (
                                            <button
                                                onClick={openStatusModal}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-xs bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-medium transition-colors duration-150 shadow-xs"
                                            >
                                                {['pending', 'ordered'].includes(purchase.status) ? 'Terima Barang' : 'Ubah Status'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Langkah Berikutnya */}
                        {purchase.status === 'cancelled' ? (
                            <div className="rounded-xl border border-danger-200 bg-danger-50 p-5 dark:border-danger-800 dark:bg-danger-950/40">
                                <p className="text-sm font-semibold text-danger-800 dark:text-danger-300">Pembelian dibatalkan</p>
                                <p className="mt-1 text-sm text-danger-800 dark:text-danger-300">Pembelian ini sudah dibatalkan dan tidak dapat diubah atau dibayar lagi.</p>
                            </div>
                        ) : purchase.status !== 'received' ? (
                            <div className="rounded-xl border border-primary-200 bg-primary-50 p-5 dark:border-primary-800 dark:bg-primary-950/40">
                                <p className="text-sm font-semibold text-primary-900 dark:text-primary-300">Langkah berikutnya: {partiallyReceived ? 'terima sisa barang' : 'terima barang'}</p>
                                <p className="mt-1 text-sm text-primary-800 dark:text-primary-300">
                                    {partiallyReceived ? 'Sebagian barang sudah masuk stok. Catat penerimaan berikutnya per item; sisa tetap ditunggu.' : 'Setelah barang datang dan dicek, catat jumlah per item lewat tombol Terima Barang. Boleh sebagian; sisa tetap ditunggu.'}
                                    {supplierDebtAmount > 0 && <> Utang dari barang yang sudah diterima sebesar <strong>{formatCurrency(supplierDebtAmount)}</strong>{dueDateValue ? `, jatuh tempo ${toDisplayDate(dueDateValue)}` : ''}.</>}
                                    {remainingToPay > supplierDebtAmount && <> Pembayaran/DP sebelum barang lengkap masih bisa dicatat sebesar {formatCurrency(remainingToPay)}.</>}
                                </p>
                            </div>
                        ) : supplierDebtAmount > 0 ? (
                            <div className="flex flex-col gap-3 rounded-xl border border-warning-200 bg-warning-50 p-5 dark:border-warning-800 dark:bg-warning-950/40 md:flex-row md:items-center md:justify-between">
                                <div>
                                    <p className="text-sm font-semibold text-warning-900 dark:text-warning-300">Langkah berikutnya: selesaikan pembayaran</p>
                                    <p className="mt-1 text-sm text-warning-800 dark:text-warning-300">
                                        Barang sudah diterima. Utang supplier <strong>{formatCurrency(supplierDebtAmount)}</strong> belum dibayar{dueDateValue ? `, jatuh tempo ${toDisplayDate(dueDateValue)}${isOverdue ? ' (lewat)' : ''}` : ''}.
                                    </p>
                                </div>
                                {canUpdate && <button
                                    onClick={() => setShowPaymentModal(true)}
                                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconCreditCard size={16} />
                                    Catat Pembayaran
                                </button>}
                            </div>
                        ) : (
                            <div className="rounded-xl border border-success-200 bg-success-50 p-5 dark:border-success-800 dark:bg-success-950/40">
                                <p className="text-sm font-semibold text-success-800 dark:text-success-300">Selesai</p>
                                <p className="mt-1 text-sm text-success-800 dark:text-success-300">Barang sudah diterima dan pembayaran lunas. Tidak ada tindakan lanjutan untuk pembelian ini.</p>
                            </div>
                        )}

                        {/* Ringkasan supplier, pengiriman, total */}
                        <div className="grid md:grid-cols-3 gap-6">
                            {/* Supplier */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 p-6 hover:shadow-xs transition-colors duration-150">
                                <div className="flex items-start gap-4">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
                                        <IconTruck size={24} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm text-slate-500 dark:text-slate-400 mb-1">Supplier</div>
                                        <div className="mb-1 text-lg font-semibold text-slate-900 dark:text-slate-50">{purchase.supplier?.name || '-'}</div>
                                        {purchase.supplier?.phone && (
                                            <div className="text-sm text-slate-600 dark:text-slate-400">{purchase.supplier.phone}</div>
                                        )}
                                        {purchase.supplier?.address && (
                                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{purchase.supplier.address}</div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Pengiriman */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 p-6 hover:shadow-xs transition-colors duration-150">
                                <div className="flex items-start gap-4">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
                                        <IconCalendar size={24} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm text-slate-500 dark:text-slate-400 mb-1">Pengiriman</div>
                                        <div className="space-y-2">
                                            <div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">Perkiraan</div>
                                                <div className="font-semibold text-slate-900 dark:text-slate-50">
                                                    {(toDisplayDate(purchase.expected_delivery_date) || '-')}
                                                </div>
                                            </div>
                                            {purchase.actual_delivery_date && (
                                                <div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400">Aktual Terakhir</div>
                                                    <div className="font-semibold text-success-700 dark:text-success-300">
                                                        {(toDisplayDate(purchase.actual_delivery_date) || '-')}
                                                    </div>
                                                </div>
                                            )}
                                            {purchase.first_received_at && (
                                                <div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400">Pertama Diterima</div>
                                                    <div className="font-semibold text-slate-900 dark:text-slate-50">{toDisplayDate(purchase.first_received_at)}</div>
                                                </div>
                                            )}
                                            <div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">Jatuh Tempo Utang</div>
                                                <div className={`font-semibold ${isOverdue ? 'text-danger-700 dark:text-danger-300' : isDueSoon ? 'text-warning-700 dark:text-warning-300' : 'text-slate-900 dark:text-slate-50'}`}>
                                                    {dueDateValue ? `${toDisplayDate(dueDateValue)}${isOverdue ? ' · lewat' : isDueSoon ? ' · dekat' : ''}` : 'Belum tercatat'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Total */}
                            <div className="rounded-xl p-6 shadow-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 flex items-center justify-center shrink-0">
                                        <span aria-hidden="true" className="text-base font-semibold text-slate-600 dark:text-slate-300">Rp</span>
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm text-slate-500 dark:text-slate-400 mb-1">Total Keseluruhan</div>
                                        <div className="text-2xl font-semibold tracking-tight tabular-nums">
                                            {formatCurrency(purchase.grand_total || purchase.total_amount)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Pembayaran */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 p-6 hover:shadow-xs transition-colors duration-150">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Pembayaran</h2>
                                <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-semibold ${getPaymentBadge(purchase.payment_status).color}`}>
                                    {getPaymentBadge(purchase.payment_status).label}
                                </span>
                            </div>

                            <div className="mt-5">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Terbayar {formatCurrency(purchase.paid_amount || 0)} dari {formatCurrency(purchase.grand_total || purchase.total_amount)}
                                    </span>
                                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{paymentProgress}%</span>
                                </div>
                                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div
                                        className={`h-full rounded-full transition-colors ${paymentProgress >= 100 ? 'bg-success-500' : 'bg-primary-500'}`}
                                        style={{ width: `${paymentProgress}%` }}
                                    />
                                </div>
                            </div>

                            <div className="mt-5 grid md:grid-cols-2 gap-6">
                                <div className="flex flex-col items-start gap-2">
                                    <div className="text-sm text-slate-500 dark:text-slate-400 font-medium">Metode Pembayaran</div>
                                    <div className="text-base font-semibold text-slate-900 dark:text-slate-50">
                                        {paymentMethodsLabel ? (
                                            <span>{paymentMethodsLabel}</span>
                                        ) : (
                                            <span className="text-slate-500 dark:text-slate-400">-</span>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Sudah Dibayar</span>
                                        <span className="font-semibold text-success-700 dark:text-success-300">{formatCurrency(purchase.paid_amount || 0)}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Nilai Diterima</span>
                                        <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(receivedAmount)}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Utang Supplier</span>
                                        <span className={`font-semibold tabular-nums ${supplierDebtAmount > 0 ? 'text-warning-700 dark:text-warning-300' : 'text-success-700 dark:text-success-300'}`}>{formatCurrency(supplierDebtAmount)}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-2">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Sisa Total Belum Dibayar</span>
                                        <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(remainingToPay)}</span>
                                    </div>
                                </div>
                            </div>

                            {canUpdate && remainingToPay > 0 && purchase.status !== 'cancelled' && (
                                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Pembayaran/DP ke supplier bisa dicatat sebelum barang lengkap; utang hanya dihitung dari barang yang sudah diterima.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowPaymentModal(true)}
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconCreditCard size={16} />
                                        Catat Pembayaran
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Item */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Item Pembelian</h2>
                                <span className="rounded-md bg-slate-200/70 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                    {purchase.details?.length || 0} item
                                </span>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full tabular-nums">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800">
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">No</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">Sparepart</th>
                                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">Jumlah</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Harga Satuan</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Subtotal</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Diskon</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Total</th>
                                            {(canReturnPurchase || canCorrectPurchase) && (
                                                <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">Retur / Koreksi</th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {purchase.details && purchase.details.map((detail, idx) => (
                                            <tr key={detail.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{idx + 1}</td>
                                                <td className="px-6 py-4">
                                                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">{detail.part?.name || '-'}</div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400">
                                                        Kode: {detail.part?.part_number || '-'}
                                                        {detail.part?.category && ` | ${detail.part.category.name}`}
                                                    </div>
                                                    {detail.discount_type && detail.discount_type !== 'none' && (
                                                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                            Diskon: {detail.discount_type === 'percent' ? `${detail.discount_value}%` : formatCurrency(detail.discount_value)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-center text-sm text-slate-600 dark:text-slate-400">
                                                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{detail.received_quantity || 0}/{detail.quantity}</span>
                                                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">diterima · sisa {Math.max(0, Number(detail.quantity || 0) - Number(detail.received_quantity || 0))}</div>
                                                    {detail.remaining_quantity !== undefined && (
                                                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Sisa batch {detail.remaining_quantity}</div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-right text-sm text-slate-600 dark:text-slate-400">{formatCurrency(detail.unit_price)}</td>
                                                <td className="px-6 py-4 text-right text-sm text-slate-600 dark:text-slate-400">{formatCurrency(detail.subtotal)}</td>
                                                <td className="px-6 py-4 text-right text-sm">
                                                    {(detail.discount_amount || 0) > 0 ? (
                                                        <span className="font-medium text-danger-700 dark:text-danger-300">-{formatCurrency(detail.discount_amount)}</span>
                                                    ) : (
                                                        <span className="text-slate-500">-</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-right text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(detail.final_amount || detail.subtotal)}</td>
                                                {(canReturnPurchase || canCorrectPurchase) && (
                                                    <td className="px-6 py-4">
                                                        <div className="flex justify-end gap-2">
                                                            {canReturnPurchase && (<button
                                                                type="button"
                                                                onClick={() => openCorrectionModal('return', detail)}
                                                                disabled={(detail.remaining_quantity ?? detail.quantity) <= 0}
                                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconArrowBackUp size={16} />
                                                                Retur
                                                            </button>)}
                                                            {canCorrectPurchase && (<button
                                                                type="button"
                                                                onClick={() => openCorrectionModal('correction', detail)}
                                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconEdit size={16} />
                                                                Koreksi
                                                            </button>)}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Riwayat retur dan koreksi */}
                        {(purchase.corrections?.length || 0) > 0 && (
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-700 dark:bg-slate-800">
                                    <IconHistory size={18} className="text-slate-500 dark:text-slate-400" />
                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Riwayat Retur dan Koreksi</h2>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {purchase.corrections.map((correction) => (
                                        <div key={correction.id} className="px-6 py-4">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                        {correction.action === 'return' ? 'Retur' : 'Koreksi'} {correction.part?.name || 'sparepart'}
                                                    </div>
                                                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                        {toDisplayDateTime(correction.created_at)}
                                                        {correction.creator?.name ? ` oleh ${correction.creator.name}` : ''}
                                                    </div>
                                                </div>
                                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                    {correction.action === 'return' ? 'Retur supplier' : 'Koreksi super admin'}
                                                </span>
                                            </div>
                                            <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-400 sm:grid-cols-2 lg:grid-cols-4">
                                                <div>Jumlah {correction.quantity_before} menjadi {correction.quantity_after}</div>
                                                <div>Harga {formatCurrency(correction.unit_price_before)} menjadi {formatCurrency(correction.unit_price_after)}</div>
                                                <div>Total {formatCurrency(correction.grand_total_before)} menjadi {formatCurrency(correction.grand_total_after)}</div>
                                                <div>
                                                    {correction.refund_amount > 0
                                                        ? `Kelebihan bayar dibalik ${formatCurrency(correction.refund_amount)}`
                                                        : 'Tidak ada kelebihan bayar'}
                                                </div>
                                            </div>
                                            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{correction.reason}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}


                        {paymentRecords.length > 0 && (
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Riwayat Pembayaran Supplier</h2>
                                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                                    {paymentRecords.map((record) => (
                                        <div key={record.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                                            <div>
                                                <p className="font-medium text-slate-900 dark:text-slate-50">{paymentMethodLabel(record)}{Number(record.applied_amount || 0) < 0 ? ' · pembalikan' : ''}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{toDisplayDate(record.paid_at || record.created_at)}</p>
                                            </div>
                                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(record.applied_amount || 0)}</span>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* Ringkasan dan catatan */}
                        <div className="grid md:grid-cols-2 gap-6">
                            {/* Ringkasan pembayaran */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 p-6 hover:shadow-xs transition-colors duration-150">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Ringkasan Pembayaran</h2>
                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-500 dark:text-slate-400">Subtotal</span>
                                        <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.total_amount)}</span>
                                    </div>

                                    {purchase.discount_amount > 0 && (
                                        <div className="flex justify-between text-sm border-t border-slate-100 dark:border-slate-800 pt-2">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Diskon {purchase.discount_type === 'percent' ? `(${purchase.discount_value}%)` : '(Tetap)'}
                                            </span>
                                            <span className="font-medium tabular-nums text-danger-700 dark:text-danger-300">-{formatCurrency(purchase.discount_amount)}</span>
                                        </div>
                                    )}

                                    {purchase.tax_amount > 0 && (
                                        <div className="flex justify-between text-sm border-t border-slate-100 dark:border-slate-800 pt-2">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Pajak {purchase.tax_type === 'percent' ? `(${purchase.tax_value}%)` : '(Tetap)'}
                                            </span>
                                            <span className="font-medium tabular-nums text-success-700 dark:text-success-300">+{formatCurrency(purchase.tax_amount)}</span>
                                        </div>
                                    )}

                                    {roundingAdjustment !== 0 && (
                                        <div className="flex justify-between text-sm border-t border-slate-100 dark:border-slate-800 pt-2">
                                            <span className="text-slate-500 dark:text-slate-400">Pembulatan</span>
                                            <span className={`font-medium tabular-nums ${roundingAdjustment > 0 ? 'text-success-700 dark:text-success-300' : 'text-danger-700 dark:text-danger-300'}`}>
                                                {roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}
                                            </span>
                                        </div>
                                    )}

                                    <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
                                        <span className="text-sm text-slate-700 dark:text-slate-300 font-semibold">Total Keseluruhan</span>
                                        <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(purchase.grand_total || purchase.total_amount)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm"><span className="text-slate-500 dark:text-slate-400">Nilai Diterima</span><span className="font-medium tabular-nums">{formatCurrency(receivedAmount)}</span></div>
                                    <div className="flex justify-between text-sm"><span className="text-slate-500 dark:text-slate-400">Dibayar ({paymentMethodsLabel})</span><span className="font-medium tabular-nums">{formatCurrency(paidValue)}</span></div>
                                    <div className="flex justify-between text-sm"><span className="text-slate-500 dark:text-slate-400">Utang Supplier</span><span className="font-semibold tabular-nums">{formatCurrency(supplierDebtAmount)}</span></div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                        <span className="text-slate-500 dark:text-slate-400">Jatuh Tempo</span>
                                        {canUpdate && purchase.status !== 'cancelled' ? (
                                            <span className="flex items-center gap-2">
                                                <input type="date" lang="id-ID" aria-label="Jatuh tempo utang" value={dueDateInput} onChange={(event) => setDueDateInput(event.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                                                <button type="button" disabled={savingDueDate} onClick={() => {
                                                    setSavingDueDate(true);
                                                    router.post(route('part-purchases.due-date', purchase.id), { due_date: dueDateInput || null }, {
                                                        preserveScroll: true,
                                                        onError: (errors) => toast.error(errors.due_date || 'Jatuh tempo gagal disimpan'),
                                                        onFinish: () => setSavingDueDate(false),
                                                    });
                                                }} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                    {savingDueDate ? 'Menyimpan...' : 'Simpan Tempo'}
                                                </button>
                                            </span>
                                        ) : (
                                            <span className="font-medium">{dueDateValue ? toDisplayDate(dueDateValue) : 'Belum tercatat'}</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Catatan dan referensi */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 p-6 hover:shadow-xs transition-colors duration-150">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Catatan dan Referensi</h2>
                                {hasReferences && (
                                    <div className="mb-4 grid gap-3 sm:grid-cols-2">
                                        {purchaseReferences.billingNumber && (
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                                                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Billing</div>
                                                <div className="mt-0.5 break-all text-sm font-semibold text-slate-900 dark:text-slate-50">{purchaseReferences.billingNumber}</div>
                                            </div>
                                        )}
                                        {purchaseReferences.psNumber && (
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                                                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">PS</div>
                                                <div className="mt-0.5 break-all text-sm font-semibold text-slate-900 dark:text-slate-50">{purchaseReferences.psNumber}</div>
                                            </div>
                                        )}
                                        {purchaseReferences.spgId && (
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                                                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">SPG (idBilling)</div>
                                                <div className="mt-0.5 break-all text-sm font-semibold text-slate-900 dark:text-slate-50">{purchaseReferences.spgId}</div>
                                            </div>
                                        )}
                                        {purchaseReferences.suratJalan && (
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                                                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Surat Jalan</div>
                                                <div className="mt-0.5 break-all text-sm font-semibold text-slate-900 dark:text-slate-50">{purchaseReferences.suratJalan}</div>
                                            </div>
                                        )}
                                    </div>
                                )}
                                {purchase.notes && !notesAreOnlyReferences ? (
                                    <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4">
                                        <p className="text-sm text-slate-700 dark:text-slate-300">{purchase.notes}</p>
                                    </div>
                                ) : !purchase.notes ? (
                                    <div className="text-sm text-slate-500 dark:text-slate-400">Tidak ada catatan</div>
                                ) : null}
                            </div>
                        </div>

                    </div>
                </div>

                <PartPurchaseModals
                    purchase={purchase}
                    receiveQuantities={receiveQuantities}
                    setReceiveQuantities={setReceiveQuantities}
                    showStatusModal={showStatusModal}
                    setShowStatusModal={setShowStatusModal}
                    newStatus={newStatus}
                    setNewStatus={setNewStatus}
                    actualDeliveryDate={actualDeliveryDate}
                    setActualDeliveryDate={setActualDeliveryDate}
                    updating={updating}
                    updateStatus={updateStatus}
                    correctionModal={correctionModal}
                    setCorrectionModal={setCorrectionModal}
                    correctionForm={correctionForm}
                    setCorrectionForm={setCorrectionForm}
                    correctionErrors={correctionErrors}
                    submittingCorrection={submittingCorrection}
                    submitCorrection={submitCorrection}
                />
            <PaymentReceiptModal
                direction="pay"
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                totalAmount={remainingToPay}
                cashDenominations={cashDenominations}
                initialPayment={{
                    payment_method: 'cash',
                    transfer_destination: '',
                    paid_amount: 0,
                    payment_meta: {},
                }}
                formatCurrency={formatCurrency}
            />
            </div>

            {/* Invoice cetak */}
            <div className="hidden print:block">
                <div className="min-h-screen bg-white p-0">
                    <div className="max-w-4xl mx-auto">
                        <div className="bg-white border border-slate-300 overflow-hidden">
                            <div className="bg-slate-100 px-6 py-6">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <IconReceipt size={22} className="text-slate-700" />
                                            <span className="text-sm font-medium text-slate-500">
                                                Invoice Pembelian
                                            </span>
                                        </div>
                                        <p className="text-2xl font-semibold tracking-tight text-slate-900">
                                            {purchase.purchase_number}
                                        </p>
                                        <p className="text-sm text-slate-600 mt-1">
                                            {(toDisplayDate(purchase.purchase_date) || '-')}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <span className={`inline-block px-3 py-1 text-xs font-semibold rounded-md ${statusColors[purchase.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                            {receivingLabel}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6 px-6 py-6 border-b border-slate-100">
                                <div>
                                    <p className="mb-2 text-xs font-medium text-slate-500">Supplier</p>
                                    <p className="text-base font-semibold text-slate-900">
                                        {purchase.supplier?.name || '-'}
                                    </p>
                                    {purchase.supplier?.address && (
                                        <p className="text-sm text-slate-600">{purchase.supplier.address}</p>
                                    )}
                                    {purchase.supplier?.phone && (
                                        <p className="text-sm text-slate-600">{purchase.supplier.phone}</p>
                                    )}
                                </div>
                                <div>
                                    <p className="mb-2 text-xs font-medium text-slate-500">Pengiriman</p>
                                    <p className="text-sm text-slate-700">
                                        Perkiraan: {(toDisplayDate(purchase.expected_delivery_date) || '-')}
                                    </p>
                                    {purchase.actual_delivery_date && (
                                        <p className="text-sm text-slate-700">
                                            Aktual: {(toDisplayDate(purchase.actual_delivery_date) || '-')}
                                        </p>
                                    )}
                                    <p className="text-sm text-slate-700">Jatuh tempo utang: {dueDateValue ? toDisplayDate(dueDateValue) : 'Belum tercatat'}</p>
                                </div>
                            </div>

                            <div className="px-6 py-6">
                                <table className="w-full text-sm tabular-nums">
                                    <thead>
                                        <tr className="border-b border-slate-100">
                                            <th scope="col" className="pb-3 text-left text-xs font-semibold text-slate-500">Sparepart</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-semibold text-slate-500">Harga</th>
                                            <th scope="col" className="pb-3 text-center text-xs font-semibold text-slate-500">Jumlah</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-semibold text-slate-500">Diskon</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-semibold text-slate-500">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {(purchase.details || []).map((detail, index) => (
                                            <tr key={detail.id ?? index}>
                                                <td className="py-3">
                                                    <p className="font-medium text-slate-900">
                                                        {detail.part?.name || '-'}
                                                    </p>
                                                    {detail.part?.part_number && (
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            Kode: {detail.part.part_number}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="py-3 text-right text-slate-600">
                                                    {formatCurrency(detail.unit_price)}
                                                </td>
                                                <td className="py-3 text-center text-slate-600">
                                                    {detail.received_quantity || 0}/{detail.quantity}
                                                </td>
                                                <td className="py-3 text-right text-slate-600">
                                                    {(detail.discount_amount || 0) > 0
                                                        ? `-${formatCurrency(detail.discount_amount)}`
                                                        : '-'}
                                                </td>
                                                <td className="py-3 text-right font-semibold text-slate-900">
                                                    {formatCurrency(detail.final_amount || detail.subtotal)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="bg-slate-50 px-6 py-6">
                                <div className="ml-auto max-w-xs space-y-2 text-sm tabular-nums">
                                    <div className="flex justify-between text-slate-600">
                                        <span>Subtotal</span>
                                        <span>{formatCurrency(purchase.total_amount)}</span>
                                    </div>
                                    {purchase.discount_amount > 0 && (
                                        <div className="flex justify-between text-slate-600">
                                            <span>Diskon</span>
                                            <span>-{formatCurrency(purchase.discount_amount)}</span>
                                        </div>
                                    )}
                                    {purchase.tax_amount > 0 && (
                                        <div className="flex justify-between text-slate-600">
                                            <span>Pajak</span>
                                            <span>+{formatCurrency(purchase.tax_amount)}</span>
                                        </div>
                                    )}
                                    {roundingAdjustment !== 0 && (
                                        <div className="flex justify-between text-slate-600">
                                            <span>Pembulatan</span>
                                            <span>{roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-lg font-semibold tabular-nums text-slate-900 pt-2 border-t border-slate-200">
                                        <span>Total</span>
                                        <span>{formatCurrency(purchase.grand_total || purchase.total_amount)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-600"><span>Nilai Diterima</span><span>{formatCurrency(receivedAmount)}</span></div>
                                    <div className="flex justify-between text-slate-600"><span>Dibayar ({paymentMethodsLabel})</span><span>{formatCurrency(paidValue)}</span></div>
                                    <div className="flex justify-between font-semibold text-slate-900"><span>Utang Supplier</span><span>{formatCurrency(supplierDebtAmount)}</span></div>
                                </div>
                            </div>

                            {paymentRecords.length > 0 && (
                                <div className="px-6 py-4 border-t border-slate-100 text-sm">
                                    <p className="mb-2 font-semibold text-slate-900">Riwayat Pembayaran</p>
                                    {paymentRecords.map((record) => <div key={record.id} className="flex justify-between"><span>{toDisplayDate(record.paid_at || record.created_at)} · {paymentMethodLabel(record)}</span><span>{formatCurrency(record.applied_amount || 0)}</span></div>)}
                                </div>
                            )}
                            {purchase.notes && (
                                <div className="px-6 py-4 border-t border-slate-100">
                                    <p className="mb-2 text-xs font-medium text-slate-500">Catatan</p>
                                    <p className="text-sm text-slate-700">{purchase.notes}</p>
                                </div>
                            )}

                            <div className="px-6 py-4 text-center border-t border-slate-100">
                                <p className="text-xs text-slate-500">
                                    Dokumen Pembelian Sparepart
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
