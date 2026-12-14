import React, { useState, useEffect } from 'react';
import { Head, router, Link } from '@inertiajs/react';
import toast from 'react-hot-toast';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import Modal from '@/Components/Dashboard/Modal';
import { IconArrowLeft, IconArrowBackUp, IconCalendar, IconTruck, IconUser, IconEdit, IconHistory, IconReceipt, IconPackage, IconCurrencyDollar, IconPrinter, IconCreditCard } from '@tabler/icons-react';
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

export default function Show({ purchase, cashDenominations = [], canCorrectPurchase = false }) {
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

    useEffect(() => {
        setNewStatus(purchase.status);
        setActualDeliveryDate(purchase.actual_delivery_date || todayLocalDate());
    }, [purchase.status, purchase.actual_delivery_date]);

    const [livePurchase, setLivePurchase] = useState(purchase);
    useEffect(() => { setLivePurchase(purchase); }, [purchase]);


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');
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

    const canChangeStatus = () => {
        return purchase.status !== 'cancelled' && purchase.status !== 'received';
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

    const updateStatus = () => {
        if (newStatus === purchase.status) {
            setShowStatusModal(false);
            return;
        }

        setUpdating(true);
        router.post(
            route('part-purchases.update-status', purchase.id),
            {
                status: newStatus,
                actual_delivery_date: newStatus === 'received' ? actualDeliveryDate : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Status pembelian berhasil diperbarui');
                    setShowStatusModal(false);
                    router.reload();
                },
                onError: (errors) => {
                    toast.error(errors?.message || 'Gagal memperbarui status');
                },
                onFinish: () => {
                    setUpdating(false);
                },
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
                        <div className="rounded-xl shadow-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                            <div className="px-6 py-5">
                                <div className="flex flex-wrap justify-between items-start gap-4">
                                    <div className="flex items-start gap-4">
                                        <button
                                            type="button"
                                            aria-label="Kembali"
                                            title="Kembali"
                                            onClick={() => router.visit(route('part-purchases.index'))}
                                            className="flex items-center justify-center flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-150"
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
                                                    {statusLabels[purchase.status] || purchase.status}
                                                </span>
                                                <span className="text-slate-500 dark:text-slate-400 text-sm">
                                                    {formatDate(purchase.purchase_date)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <Link
                                            href={route('part-purchases.print', purchase.id)}
                                            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 font-medium transition-colors duration-150"
                                        >
                                            <IconPrinter size={18} />
                                            <span>Cetak</span>
                                        </Link>
                                        {(purchase.status === 'pending' || purchase.status === 'ordered') && (
                                            <Link
                                                href={route('part-purchases.edit', purchase.id)}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 font-medium transition-colors duration-150"
                                            >
                                                <IconEdit size={18} />
                                                <span>Edit</span>
                                            </Link>
                                        )}
                                        {canChangeStatus() && (
                                            <button
                                                onClick={() => setShowStatusModal(true)}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-medium transition-colors duration-150 shadow-sm"
                                            >
                                                Ubah Status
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
                                <p className="text-sm font-semibold text-primary-900 dark:text-primary-300">Langkah berikutnya: tandai barang diterima</p>
                                <p className="mt-1 text-sm text-primary-800 dark:text-primary-300">
                                    Setelah barang datang dan dicek, ubah status menjadi <strong>Diterima</strong> lewat tombol Ubah Status di atas, stok sparepart bertambah otomatis.
                                    {(purchase.remaining_amount || 0) > 0 && <> Pembayaran sebesar {formatCurrency(purchase.remaining_amount)} juga masih belum dibayar dan bisa dicatat di bagian Pembayaran di bawah.</>}
                                </p>
                            </div>
                        ) : (purchase.remaining_amount || 0) > 0 ? (
                            <div className="flex flex-col gap-3 rounded-xl border border-warning-200 bg-warning-50 p-5 dark:border-warning-800 dark:bg-warning-950/40 md:flex-row md:items-center md:justify-between">
                                <div>
                                    <p className="text-sm font-semibold text-warning-900 dark:text-warning-300">Langkah berikutnya: selesaikan pembayaran</p>
                                    <p className="mt-1 text-sm text-warning-800 dark:text-warning-300">
                                        Barang sudah diterima. Sisa pembayaran <strong>{formatCurrency(purchase.remaining_amount)}</strong> belum dibayar, catat lewat bagian Pembayaran di bawah.
                                    </p>
                                </div>
                                <button
                                    onClick={() => setShowPaymentModal(true)}
                                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconCreditCard size={16} />
                                    Catat Pembayaran
                                </button>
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
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 hover:shadow-sm transition-colors duration-150">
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
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 hover:shadow-sm transition-colors duration-150">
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
                                                    {formatDate(purchase.expected_delivery_date)}
                                                </div>
                                            </div>
                                            {purchase.actual_delivery_date && (
                                                <div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400">Aktual</div>
                                                    <div className="font-semibold text-success-700 dark:text-success-300">
                                                        {formatDate(purchase.actual_delivery_date)}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Total */}
                            <div className="rounded-xl p-6 shadow-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 flex items-center justify-center flex-shrink-0">
                                        <IconCurrencyDollar size={24} className="text-slate-600 dark:text-slate-300" />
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
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 hover:shadow-sm transition-colors duration-150">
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
                                        {purchase.payment_method ? (
                                            <span className="capitalize">{purchase.payment_method}</span>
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
                                    <div className="flex justify-between items-center py-2">
                                        <span className="text-sm text-slate-500 dark:text-slate-400">Sisa Pembayaran</span>
                                        <span className={`font-semibold tabular-nums ${(purchase.remaining_amount || 0) > 0 ? 'text-warning-700 dark:text-warning-300' : 'text-success-700 dark:text-success-300'}`}>
                                            {formatCurrency(purchase.remaining_amount || 0)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {(livePurchase?.remaining_amount || 0) > 0 && purchase.status !== 'cancelled' && (
                                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Tekan tombol bayar ke supplier untuk mencatat pembayaran pembelian ini.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowPaymentModal(true)}
                                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        <IconCreditCard size={16} />
                                        Bayar ke Supplier
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Item */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                                            {canCorrectPurchase && (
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
                                                            Diskon: {detail.discount_type === 'percent' ? `${detail.discount_value}%` : `Rp ${new Intl.NumberFormat('id-ID').format(detail.discount_value)}`}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-center text-sm text-slate-600 dark:text-slate-400">
                                                    {detail.quantity}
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
                                                {canCorrectPurchase && (
                                                    <td className="px-6 py-4">
                                                        <div className="flex justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => openCorrectionModal('return', detail)}
                                                                disabled={(detail.remaining_quantity ?? detail.quantity) <= 0}
                                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconArrowBackUp size={16} />
                                                                Retur
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openCorrectionModal('correction', detail)}
                                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconEdit size={16} />
                                                                Koreksi
                                                            </button>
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
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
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

                        {/* Ringkasan dan catatan */}
                        <div className="grid md:grid-cols-2 gap-6">
                            {/* Ringkasan pembayaran */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 hover:shadow-sm transition-colors duration-150">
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
                                </div>
                            </div>

                            {/* Catatan dan referensi */}
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 hover:shadow-sm transition-colors duration-150">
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

                {/* Modal ubah status */}
                <Modal show={showStatusModal} onClose={() => setShowStatusModal(false)} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-800">
                                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Ubah Status Pembelian</h3>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label htmlFor="purchase-new-status" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Status Baru
                                    </label>
                                    <select
                                        id="purchase-new-status"
                                        value={newStatus}
                                        onChange={(e) => setNewStatus(e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="pending">Menunggu</option>
                                        <option value="ordered">Dipesan</option>
                                        <option value="received">Diterima</option>
                                        <option value="cancelled">Dibatalkan</option>
                                    </select>
                                </div>
                                {newStatus === 'received' && (
                                    <div>
                                        <label htmlFor="purchase-actual-delivery" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Tanggal Penerimaan Aktual
                                        </label>
                                        <input
                                            id="purchase-actual-delivery"
                                            type="date"
                                            value={actualDeliveryDate}
                                            onChange={(e) => setActualDeliveryDate(e.target.value)}
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        />
                                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                            Saat status diubah menjadi "Diterima", stok sparepart diperbarui otomatis.
                                        </p>
                                    </div>
                                )}
                            </div>
                            <div className="flex justify-end gap-3 border-t border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/60">
                                <button
                                    type="button"
                                    onClick={() => setShowStatusModal(false)}
                                    disabled={updating}
                                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={updateStatus}
                                    disabled={updating}
                                    className="min-h-10 rounded-lg px-4 py-2 font-medium text-white shadow-sm transition-colors disabled:opacity-50 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {updating ? 'Menyimpan...' : 'Simpan Status'}
                                </button>
                            </div>
                        </div>
                </Modal>
                {/* Modal retur dan koreksi, hanya dirender untuk super admin */}
                <Modal
                    show={Boolean(correctionModal)}
                    onClose={() => !submittingCorrection && setCorrectionModal(null)}
                    maxWidth="md"
                    scrollable={false}
                    panelClassName="bg-transparent shadow-none overflow-y-auto"
                >
                    {correctionModal && (
                        <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-800">
                                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                                    {correctionModal.mode === 'return' ? 'Retur ke Supplier' : 'Koreksi Item Pembelian'}
                                </h3>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {correctionModal.detail.part?.name || 'Sparepart'} · sisa batch {correctionModal.detail.remaining_quantity ?? correctionModal.detail.quantity} dari {correctionModal.detail.quantity} unit
                                </p>
                            </div>
                            <div className="space-y-4 p-6">
                                <div>
                                    <label htmlFor="correction-quantity" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        {correctionModal.mode === 'return' ? 'Jumlah Retur' : 'Jumlah Terima yang Benar'}
                                    </label>
                                    <input
                                        id="correction-quantity"
                                        type="number"
                                        min={correctionModal.mode === 'return' ? 1 : 0}
                                        max={correctionModal.mode === 'return' ? (correctionModal.detail.remaining_quantity ?? correctionModal.detail.quantity) : undefined}
                                        step="1"
                                        value={correctionForm.quantity}
                                        onChange={(event) => setCorrectionForm((form) => ({ ...form, quantity: event.target.value }))}
                                        aria-invalid={Boolean(correctionErrors.quantity)}
                                        aria-describedby={correctionErrors.quantity ? 'correction-quantity-error' : undefined}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {correctionErrors.quantity && (
                                        <p id="correction-quantity-error" className="mt-1 text-sm text-danger-700 dark:text-danger-300">{correctionErrors.quantity[0]}</p>
                                    )}
                                </div>
                                {correctionModal.mode === 'correction' && (
                                    <div>
                                        <label htmlFor="correction-unit-price" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Harga Beli Satuan yang Benar
                                        </label>
                                        <input
                                            id="correction-unit-price"
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={correctionForm.unit_price}
                                            onChange={(event) => setCorrectionForm((form) => ({ ...form, unit_price: event.target.value }))}
                                            aria-invalid={Boolean(correctionErrors.unit_price)}
                                            aria-describedby={correctionErrors.unit_price ? 'correction-unit-price-error' : undefined}
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        />
                                        {correctionErrors.unit_price && (
                                            <p id="correction-unit-price-error" className="mt-1 text-sm text-danger-700 dark:text-danger-300">{correctionErrors.unit_price[0]}</p>
                                        )}
                                    </div>
                                )}
                                <div>
                                    <label htmlFor="correction-reason" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Alasan
                                    </label>
                                    <textarea
                                        id="correction-reason"
                                        rows="3"
                                        maxLength="1000"
                                        value={correctionForm.reason}
                                        onChange={(event) => setCorrectionForm((form) => ({ ...form, reason: event.target.value }))}
                                        aria-invalid={Boolean(correctionErrors.reason)}
                                        aria-describedby={correctionErrors.reason ? 'correction-reason-error' : undefined}
                                        placeholder={correctionModal.mode === 'return' ? 'Contoh: barang rusak saat diterima' : 'Contoh: faktur supplier terkoreksi'}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {correctionErrors.reason && (
                                        <p id="correction-reason-error" className="mt-1 text-sm text-danger-700 dark:text-danger-300">{correctionErrors.reason[0]}</p>
                                    )}
                                </div>
                                <p className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300">
                                    Stok, batch, total, dan utang supplier dihitung ulang. Bila sudah dibayar melebihi total baru, kelebihan bayar dibalik lewat buku pembayaran.
                                </p>
                            </div>
                            <div className="flex justify-end gap-3 border-t border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/60">
                                <button
                                    type="button"
                                    onClick={() => setCorrectionModal(null)}
                                    disabled={submittingCorrection}
                                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={submitCorrection}
                                    disabled={submittingCorrection || correctionForm.reason.trim() === '' || correctionForm.quantity === ''}
                                    className="min-h-10 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {submittingCorrection ? 'Menyimpan...' : correctionModal.mode === 'return' ? 'Catat Retur' : 'Simpan Koreksi'}
                                </button>
                            </div>
                        </div>
                    )}
                </Modal>
            <PaymentReceiptModal
                direction="pay"
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                totalAmount={livePurchase?.remaining_amount || 0}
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
                                            {formatDate(purchase.purchase_date)}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <span className={`inline-block px-3 py-1 text-xs font-semibold rounded-md ${statusColors[purchase.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                            {statusLabels[purchase.status] || purchase.status}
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
                                        Perkiraan: {formatDate(purchase.expected_delivery_date)}
                                    </p>
                                    {purchase.actual_delivery_date && (
                                        <p className="text-sm text-slate-700">
                                            Aktual: {formatDate(purchase.actual_delivery_date)}
                                        </p>
                                    )}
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
                                                    {detail.quantity}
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
                                </div>
                            </div>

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
