import React, { useEffect, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import TransactionPaymentSection from '@/Components/TransactionPaymentSection';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import {
    IconArrowLeft,
    IconPencil,
    IconPrinter,
    IconClipboardList,
    IconShieldCheck,
    IconUser,
    IconCar,
    IconTool,
    IconClock,
    IconCurrencyDollar,
    IconBrandWhatsapp,
} from '@tabler/icons-react';
import { toDisplayDateTime } from '@/Utils/datetime';
import toast from 'react-hot-toast';
import { formatPrice } from '@/Utils/format';
import { formatPlate } from '@/Utils/plate';
import Modal from '@/Components/Dashboard/Modal';
import OdometerCheckInModal from '@/Components/ServiceOrder/OdometerCheckInModal';
import {
    MechanicPickerModal,
    NextActionButtons,
    PAYMENT_PANEL_ID,
    PKB_STATUS_META,
    PaymentStatusBadge,
    PkbStatusBadge,
    WorkStatusBadge,
} from '@/Components/Dashboard/ServiceOrderStatus';
import { confirmAction } from '@/Utils/confirm';

const getErrorMessage = (value, fallback) => {
    if (Array.isArray(value)) {
        return value[0] || fallback;
    }

    return value || fallback;
};

export default function Show({ order, warrantyRegistrations = {}, permissions = {}, mechanics = [], cashDenominations = [] }) {
    const { auth } = usePage().props;
    const canUpdate = Boolean(auth?.super || auth?.permissions?.['service-orders-update']);
    const [liveOrder, setLiveOrder] = useState(order);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
    const [pendingActions, setPendingActions] = useState(() => new Set());
    const addPending = (key) => setPendingActions((prev) => new Set(prev).add(key));
    const clearPending = (key) => setPendingActions((prev) => { const next = new Set(prev); next.delete(key); return next; });
    const [submittingPayment, setSubmittingPayment] = useState(false);
    const [odometerOrder, setOdometerOrder] = useState(null);
    const [mechanicOrder, setMechanicOrder] = useState(null);
    const [showPkbModal, setShowPkbModal] = useState(false);
    const [pkbStatus, setPkbStatus] = useState(order?.sdms_pkb_status || 'pending');
    const [pkbNumber, setPkbNumber] = useState(order?.sdms_pkb_number || '');
    const [pkbError, setPkbError] = useState('');
    const [savingPkb, setSavingPkb] = useState(false);

    useEffect(() => {
        setLiveOrder(order);
    }, [order]);

    // Tautan "Catat Bayar" dari daftar mendarat di panel pembayaran.
    // Inertia menggulir ke anchor sesudah kunjungan; efek ini menutup
    // muat langsung/refresh ber-hash yang direset shell ke atas.
    useEffect(() => {
        if (window.location.hash !== `#${PAYMENT_PANEL_ID}`) return;
        const frame = requestAnimationFrame(() => {
            document.getElementById(PAYMENT_PANEL_ID)?.scrollIntoView({ block: 'start' });
        });
        return () => cancelAnimationFrame(frame);
    }, []);

    const currentOrder = liveOrder || order;


    const formatDate = (dateString) => (dateString ? toDisplayDateTime(dateString) : '-');
    const normalizeMoney = (value) => Math.max(0, Number(value || 0));

    const getWarrantyMeta = (detail) => {
        const registration = warrantyRegistrations?.[detail.id];
        if (!registration) {
            return {
                label: 'Tanpa Garansi',
                badgeClass: 'bg-slate-100 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                canClaim: false,
                periodDays: 0,
                endDate: null,
                isNearExpiry: false,
            };
        }

        const endDate = registration.warranty_end_date ? new Date(registration.warranty_end_date) : null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (endDate) endDate.setHours(0, 0, 0, 0);

        if (registration.claimed_at || registration.status === 'claimed') {
            return {
                label: 'Sudah Diklaim',
                badgeClass: 'bg-primary-100 border border-primary-200 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 dark:border-primary-800',
                canClaim: false,
                periodDays: Number(registration.warranty_period_days || 0),
                endDate: registration.warranty_end_date,
                isNearExpiry: false,
            };
        }

        if (!endDate || endDate < today) {
            return {
                label: 'Kedaluwarsa',
                badgeClass: 'bg-danger-100 border border-danger-200 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800',
                canClaim: false,
                periodDays: Number(registration.warranty_period_days || 0),
                endDate: registration.warranty_end_date,
                isNearExpiry: false,
            };
        }

        const warningThreshold = new Date(today);
        warningThreshold.setDate(warningThreshold.getDate() + 7);

        return {
            label: 'Aktif',
            badgeClass: 'bg-success-100 border border-success-200 text-success-700 dark:bg-success-900/30 dark:text-success-300 dark:border-success-800',
            canClaim: true,
            periodDays: Number(registration.warranty_period_days || 0),
            endDate: registration.warranty_end_date,
            isNearExpiry: endDate <= warningThreshold,
        };
    };

    const handleClaimWarranty = (detail) => {
        const key = `${detail.id}:claim`;
        if (pendingActions.has(key)) return;
        const notes = window.prompt('Catatan klaim garansi (opsional):') || '';

        addPending(key);
        router.post(
            route('service-orders.details.claim-warranty', { id: currentOrder.id, detailId: detail.id }),
            { claim_notes: notes },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Klaim garansi berhasil dicatat'),
                onError: (errors) => toast.error(errors?.error || 'Gagal mencatat klaim garansi'),
                onFinish: () => clearPending(key),
            }
        );
    };

    const handleSendWhatsAppSummary = () => {
        if (!currentOrder?.customer?.phone) {
            toast.error('Pelanggan belum memiliki nomor WhatsApp.');
            return;
        }

        setSendingWhatsApp(true);

        router.post(
            route('service-orders.whatsapp.send', currentOrder.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Pesan WhatsApp untuk pelanggan berhasil diantrekan.');
                },
                onError: (errors) => {
                    toast.error(getErrorMessage(errors?.phone, getErrorMessage(errors?.error, 'Gagal mengirim rincian WhatsApp')));
                },
                onFinish: () => {
                    setSendingWhatsApp(false);
                },
            }
        );
    };


    const isBusy = [...pendingActions].some((k) => k.startsWith(`${currentOrder.id}:`));

    const submitStatusChange = (newStatus, data = {}) => {
        const key = `${currentOrder.id}:status-${newStatus}`;
        if (isBusy) return;
        addPending(key);
        router.post(
            route('service-orders.update-status', currentOrder.id),
            { status: newStatus, ...data },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Status order service berhasil diperbarui.'),
                onError: (errors) => {
                    const firstError = Object.values(errors || {})
                        .flat()
                        .find((error) => typeof error === 'string' && error.trim());
                    toast.error(firstError || 'Gagal memperbarui status order service.');
                },
                onFinish: () => clearPending(key),
            }
        );
    };

    const handleStatusChange = (targetOrder, newStatus) => {
        // Mekanik ditentukan saat mulai dikerjakan.
        if (newStatus === 'in_progress' && targetOrder.status === 'pending' && !targetOrder.mechanic_id) {
            setMechanicOrder(targetOrder);
            return;
        }
        if (newStatus === 'completed' && (targetOrder.odometer_km === null || targetOrder.odometer_km === undefined)) {
            setOdometerOrder(targetOrder);
            return;
        }
        submitStatusChange(newStatus, {
            odometer_km: newStatus === 'completed' ? targetOrder.odometer_km : undefined,
        });
    };

    const handleCancel = async () => {
        const ok = await confirmAction(
            `Batalkan order service ${currentOrder.order_number} (${currentOrder.customer?.name || 'tanpa pelanggan'})? Order yang batal tidak bisa dikerjakan lagi.`,
            { title: 'Batalkan Order Service', confirmText: 'Ya, Batalkan', danger: true }
        );
        if (!ok) return;
        submitStatusChange('cancelled');
    };

    const handleOdometerSubmit = ({ odometer_km, notes }) => {
        submitStatusChange('completed', { odometer_km, notes });
        setOdometerOrder(null);
    };

    // Kontrak awal menyebut service-orders.pkb-status; backend mendarat
    // sebagai service-orders.update-pkb-status. Dukung keduanya.
    const pkbRouteName = route().has('service-orders.pkb-status')
        ? 'service-orders.pkb-status'
        : route().has('service-orders.update-pkb-status')
          ? 'service-orders.update-pkb-status'
          : null;
    const pkbRouteAvailable = pkbRouteName !== null;

    const openPkbModal = () => {
        setPkbStatus(currentOrder.sdms_pkb_status || 'pending');
        setPkbNumber(currentOrder.sdms_pkb_number || '');
        setPkbError('');
        setShowPkbModal(true);
    };

    const handlePkbSubmit = (e) => {
        e.preventDefault();
        if (!pkbRouteAvailable || savingPkb) return;
        if (pkbStatus === 'issued' && !pkbNumber.trim()) {
            setPkbError('Nomor PKB wajib diisi bila statusnya PKB Terbit.');
            return;
        }
        setPkbError('');
        setSavingPkb(true);
        router.post(
            route(pkbRouteName, currentOrder.id),
            {
                sdms_pkb_status: pkbStatus,
                sdms_pkb_number: pkbStatus === 'issued' ? pkbNumber.trim() : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Status PKB berhasil diperbarui.');
                    setShowPkbModal(false);
                },
                onError: (errors) => {
                    const firstError = Object.values(errors || {})
                        .flat()
                        .find((error) => typeof error === 'string' && error.trim());
                    setPkbError(firstError || 'Gagal memperbarui status PKB.');
                },
                onFinish: () => setSavingPkb(false),
            }
        );
    };
    const details = currentOrder.details || [];
    const totalItems = details.reduce((sum, detail) => sum + Number(detail.qty || 0), 0);
    // Harga dasar sebelum potongan otomatis: base_amount tersimpan;
    // data lama base_amount-nya 0 (default migration lama, tanpa
    // backfill) atau kosong, jadi nilai tidak positif diturunkan dari
    // amount sesudah potongan + auto_discount_amount. Jasa yang memang
    // harga dasarnya 0 tetap 0 karena amount dan auto discount-nya
    // juga 0. discount_amount hanya diskon manual item, jadi total
    // tersimpan tidak dihitung dobel.
    const detailBaseAmount = (detail) => {
        const storedBaseAmount = normalizeMoney(detail.base_amount);

        return storedBaseAmount > 0
            ? storedBaseAmount
            : normalizeMoney(detail.amount ?? detail.price * (detail.qty || 0) ?? 0)
                + normalizeMoney(detail.auto_discount_amount || 0);
    };
    const grossSubtotal = details.reduce((sum, detail) => sum + detailBaseAmount(detail), 0);
    const autoDiscountTotal = details.reduce(
        (sum, detail) => sum + normalizeMoney(detail.auto_discount_amount || 0),
        0
    );
    const itemDiscountTotal = details.reduce(
        (sum, detail) => sum + Math.max(0, normalizeMoney(detail.amount ?? 0) - normalizeMoney(detail.final_amount ?? detail.amount ?? 0)),
        0
    );
    const itemNetSubtotal = Math.max(0, grossSubtotal - autoDiscountTotal - itemDiscountTotal);
    const serviceCost = details.reduce(
        (sum, detail) => sum + (detail.service_id ? normalizeMoney(detail.final_amount ?? detail.amount ?? 0) : 0),
        0
    );
    const partCost = details.reduce(
        (sum, detail) => sum + (detail.part_id ? normalizeMoney(detail.final_amount ?? detail.amount ?? 0) : 0),
        0
    );
    const subtotal = details.reduce((sum, detail) => sum + normalizeMoney(detail.final_amount ?? detail.amount ?? 0), 0);
    const storedDiscountAmount = normalizeMoney(currentOrder.discount_amount || 0);
    const orderDiscountAmount = Math.max(0, storedDiscountAmount - itemDiscountTotal);
    const voucherAmount = Math.min(normalizeMoney(currentOrder.voucher_discount_amount || 0), Math.max(0, itemNetSubtotal - orderDiscountAmount));
    const taxAmount = normalizeMoney(currentOrder.tax_amount || 0);
    const roundingAdjustment = Number(currentOrder.rounding_adjustment || 0);
    const calculatedGrandTotal = Math.max(0, itemNetSubtotal - orderDiscountAmount - voucherAmount + taxAmount + roundingAdjustment);
    const storedGrandTotal = Number(currentOrder.grand_total || currentOrder.total || 0);
    const grandTotal = storedGrandTotal > 0 ? storedGrandTotal : calculatedGrandTotal;

    const warrantyActiveCount = details.reduce((sum, detail) => {
        const meta = getWarrantyMeta(detail);
        return meta.label === 'Aktif' ? sum + 1 : sum;
    }, 0);

    const getMechanicHref = (mechanicId) => {
        if (!mechanicId) return null;

        if (route().has('mechanics.show')) {
            return route('mechanics.show', mechanicId);
        }
        if (route().has('mechanics.performance.show')) {
            return route('mechanics.performance.show', mechanicId);
        }
        if (route().has('mechanics.index')) {
            return route('mechanics.index');
        }

        return null;
    };

    const mechanicHref = getMechanicHref(currentOrder.mechanic?.id);

    const paidAmount = Number(currentOrder.paid_amount || 0);
    const remainingAmount = grandTotal - paidAmount;

    const handlePaymentConfirm = (paymentData) => {
        if (submittingPayment) return;
        try {
            // Extract received_denominations from payment_meta.cash_breakdown
            const receivedDenominations = Array.isArray(paymentData.payment_meta?.cash_breakdown)
                ? paymentData.payment_meta.cash_breakdown.map(item => ({
                    denomination_id: Number(item.denomination_id || 0),
                    quantity: Number(item.quantity || 0),
                  }))
                : [];

            // IMPORTANT: payment_amount must be the TOTAL CASH RECEIVED, not the amount to apply
            // The backend will then calculate change: change = receivedTotal - appliedAmount
            const cashReceivedTotal = Number(paymentData.payment_meta?.cash_received_total || 0);
            const amountToApply = Number(paymentData.paid_amount || 0);

            // Transform frontend data structure to match backend expectations
            const transformedData = {
                payment_amount: Math.max(1, cashReceivedTotal), // Total cash received from customer
                applied_amount: Math.max(0, amountToApply), // Amount to apply to bill (may differ due to rounding/change)
                payment_method: paymentData.payment_method || 'cash',
                transfer_destination: paymentData.transfer_destination || '',
                payment_meta: paymentData.payment_meta || {},
                received_denominations: receivedDenominations,
            };

            console.log('Payment submission data:', {
                cashReceivedTotal,
                amountToApply,
                transformedData
            });

            setSubmittingPayment(true);
            router.post(
                route('service-orders.update-payment', currentOrder.id),
                transformedData,
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success('Pembayaran berhasil dicatat');
                        setShowPaymentModal(false);
                        router.reload();
                    },
                    onError: (errors) => {
                        console.error('Payment error response:', errors);
                        const errorMessage = errors?.payment_amount?.[0] || errors?.error || JSON.stringify(errors) || 'Gagal mencatat pembayaran';
                        toast.error(errorMessage);
                    },
                    onFinish: () => setSubmittingPayment(false),
                }
            );
        } catch (error) {
            setSubmittingPayment(false);
            console.error('Payment handler error:', error);
            toast.error('Terjadi kesalahan saat memproses pembayaran');
        }
    };

    return (
        <>
            <Head title={`Order Service ${currentOrder.order_number}`} />

            <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Order Service {currentOrder.order_number}</h1>
                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-900 dark:text-slate-50">{currentOrder.vehicle?.plate_number ? formatPlate(currentOrder.vehicle.plate_number) : 'Tanpa plat'}</span>
                                {' · '}{currentOrder.customer?.name || 'Tanpa pelanggan'}
                                {currentOrder.vehicle ? ` · ${[currentOrder.vehicle.brand, currentOrder.vehicle.model].filter(Boolean).join(' ')}` : ''}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <WorkStatusBadge status={currentOrder.status} />
                            <PaymentStatusBadge status={currentOrder.payment_status} />
                            <PkbStatusBadge order={currentOrder} />
                            <NextActionButtons
                                order={currentOrder}
                                canUpdate={canUpdate}
                                busy={isBusy || sendingWhatsApp}
                                onStatusChange={handleStatusChange}
                                onNotify={handleSendWhatsAppSummary}
                            />
                            {currentOrder.status !== 'ready_to_pickup' && (
                            <button
                                type="button"
                                onClick={handleSendWhatsAppSummary}
                                disabled={sendingWhatsApp || !currentOrder.customer?.phone}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-sm font-medium text-success-700 transition-colors hover:bg-success-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-success-800 dark:bg-success-900/20 dark:text-success-300 dark:hover:bg-success-900/40"
                            >
                                <IconBrandWhatsapp size={16} />
                                {sendingWhatsApp ? 'Mengirim...' : 'Kirim WhatsApp'}
                            </button>
                            )}
                            <Link href={route('service-orders.print', { id: currentOrder.id, mode: 'invoice' })} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                <IconPrinter size={16} /> Cetak Invoice
                            </Link>
                            <Link href={route('service-orders.print', { id: currentOrder.id, mode: 'work_order' })} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                <IconClipboardList size={16} /> Cetak Work Order
                            </Link>
                            <Link href={route('service-orders.index')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                <IconArrowLeft size={16} /> Kembali
                            </Link>
                            {canUpdate && (
                                <Link href={route('service-orders.edit', currentOrder.id)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                    <IconPencil size={16} /> Edit
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <IconCurrencyDollar size={14} /> Biaya Jasa
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(serviceCost)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <IconCar size={14} /> Biaya Suku Cadang
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(partCost)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <IconTool size={14} /> Item Pekerjaan
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{totalItems}</p>
                        <p className="text-xs text-success-700 dark:text-success-300">{warrantyActiveCount} item garansi aktif</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Akhir</p>
                            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(grandTotal)}</p>
                    </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <section aria-labelledby="order-timeline-title" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                        <h2 id="order-timeline-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Perjalanan Order</h2>
                        <ol className="mt-4 grid gap-4 sm:grid-cols-4">
                            {[
                                { label: 'Dibuat', at: currentOrder.created_at, done: true },
                                { label: 'Mulai Dikerjakan', at: currentOrder.actual_start_at, done: Boolean(currentOrder.actual_start_at) || ['in_progress', 'ready_to_pickup', 'completed'].includes(currentOrder.status) },
                                { label: 'Siap Diambil', at: currentOrder.ready_to_pickup_at, done: ['ready_to_pickup', 'completed'].includes(currentOrder.status) },
                                { label: 'Selesai', at: currentOrder.actual_finish_at, done: currentOrder.status === 'completed' },
                            ].map((step, index, steps) => (
                                <li key={step.label} className="relative">
                                    <div className="flex items-center gap-2">
                                        <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums ${step.done ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900' : 'border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'}`}>
                                            {index + 1}
                                        </span>
                                        {index < steps.length - 1 && <span aria-hidden="true" className={`hidden h-px flex-1 sm:block ${steps[index + 1].done ? 'bg-slate-900 dark:bg-slate-50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                                    </div>
                                    <p className={`mt-2 text-sm font-medium ${step.done ? 'text-slate-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{step.label}</p>
                                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{step.at ? formatDate(step.at) : step.done ? 'Waktu belum tercatat' : 'Belum'}</p>
                                </li>
                            ))}
                        </ol>
                        {currentOrder.status === 'cancelled' && (
                            <p className="mt-4 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300">
                                Order service ini sudah dibatalkan.
                            </p>
                        )}
                        {canUpdate && (currentOrder.status === 'pending' || currentOrder.status === 'in_progress' || currentOrder.status === 'ready_to_pickup') && (
                            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                                {currentOrder.status === 'in_progress' && (
                                    <button type="button" onClick={() => handleStatusChange(currentOrder, 'completed')} disabled={isBusy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                        Selesaikan Langsung
                                    </button>
                                )}
                                {currentOrder.status === 'ready_to_pickup' && (
                                    <button type="button" onClick={() => handleStatusChange(currentOrder, 'in_progress')} disabled={isBusy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                        Kembalikan ke Dikerjakan
                                    </button>
                                )}
                                {currentOrder.status === 'pending' && (
                                    <button type="button" onClick={handleCancel} disabled={isBusy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-danger-200 bg-white px-3 py-2 text-sm font-medium text-danger-700 shadow-xs transition-colors hover:bg-danger-50 focus:outline-hidden focus:ring-2 focus:ring-danger-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-danger-800 dark:bg-slate-900 dark:text-danger-300 dark:hover:bg-danger-950/40">
                                        Batalkan Order
                                    </button>
                                )}
                            </div>
                        )}
                    </section>

                    <section aria-labelledby="order-pkb-title" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <h2 id="order-pkb-title" className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">PKB SDMS</h2>
                        <div className="mt-3"><PkbStatusBadge order={currentOrder} /></div>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Nomor PKB</dt>
                                <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{currentOrder.sdms_pkb_number || '-'}</dd>
                            </div>
                            <div>
                                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Terakhir Disinkronkan</dt>
                                <dd className="tabular-nums text-slate-700 dark:text-slate-200">{currentOrder.sdms_pkb_synced_at ? formatDate(currentOrder.sdms_pkb_synced_at) : '-'}</dd>
                            </div>
                        </dl>
                        {canUpdate && (
                            <>
                                <button
                                    type="button"
                                    onClick={openPkbModal}
                                    disabled={!pkbRouteAvailable}
                                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Ubah Status PKB
                                </button>
                                {!pkbRouteAvailable && (
                                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Aksi status PKB belum tersedia dari server.</p>
                                )}
                            </>
                        )}
                    </section>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                            <IconUser size={14} /> Pelanggan
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{currentOrder.customer?.name || '-'}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{currentOrder.customer?.phone || 'Tanpa nomor telepon'}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{currentOrder.customer?.email || '-'}</p>
                        {permissions?.can_view_customers && currentOrder.customer?.id && (
                            <div className="mt-3">
                                <Link
                                    href={route('customers.show', currentOrder.customer.id)}
                                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Lihat Detail
                                </Link>
                            </div>
                        )}
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                            <IconCar size={14} /> Kendaraan
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{currentOrder.vehicle ? `${currentOrder.vehicle.brand || ''} ${currentOrder.vehicle.model || ''}`.trim() : '-'}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Plat: {currentOrder.vehicle?.plate_number ? formatPlate(currentOrder.vehicle.plate_number) : '-'}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tahun: {currentOrder.vehicle?.year || '-'}</p>
                        {permissions?.can_view_vehicles && currentOrder.vehicle?.id && (
                            <div className="mt-3">
                                <Link
                                    href={route('vehicles.show', currentOrder.vehicle.id)}
                                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Lihat Detail
                                </Link>
                            </div>
                        )}
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                            <IconTool size={14} /> Mekanik
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{currentOrder.mechanic?.name || 'Belum ditentukan'}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Spesialisasi: {currentOrder.mechanic?.specialty || '-'}</p>
                        {permissions?.can_view_mechanics && mechanicHref && (
                            <div className="mt-3">
                                <Link
                                    href={mechanicHref}
                                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Lihat Detail
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-4 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Detail Layanan dan Suku Cadang</h2>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800">
                            <thead className="bg-slate-50 dark:bg-slate-900">
                                <tr>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Item</th>
                                    <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Harga</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Diskon</th>
                                    <th scope="col" className="px-4 py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Garansi</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Subtotal</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {details.length === 0 && (
                                    <tr>
                                        <td colSpan="6" className="px-4 py-10 text-center">
                                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Belum ada item pada order ini</p>
                                            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Item layanan dan suku cadang akan tampil di sini.</p>
                                        </td>
                                    </tr>
                                )}
                                {details.map((detail) => {
                                    const warranty = getWarrantyMeta(detail);
                                    const itemBaseAmount = detailBaseAmount(detail);
                                    const itemFinalAmount = normalizeMoney(detail.final_amount ?? detail.amount ?? itemBaseAmount);
                                    const detailDiscount = Math.max(0, itemBaseAmount - itemFinalAmount);
                                    const autoDiscount = normalizeMoney(detail.auto_discount_amount || 0);
                                    const manualDiscount = normalizeMoney(detail.discount_amount || 0);
                                    return (
                                        <tr key={detail.id}>
                                            <td className="px-4 py-3 text-sm">
                                                <div className="font-medium text-slate-900 dark:text-slate-50">{detail.service?.title || detail.part?.name || '-'}</div>
                                                <div className="text-sm text-slate-500 dark:text-slate-400">
                                                    {detail.service ? 'Layanan' : detail.part ? 'Sparepart' : '-'}
                                                    {detail.part && (detail.part.part_number || detail.part.local_code) && (
                                                        <span className="font-mono"> · {detail.part.part_number || detail.part.local_code}</span>
                                                    )}
                                                </div>
                                                {(autoDiscount > 0 || manualDiscount > 0) && (
                                                    <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-medium">
                                                        {autoDiscount > 0 && (
                                                            <span className="rounded-md whitespace-nowrap bg-slate-100 border border-slate-200 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                                                                Potongan otomatis -{formatPrice(autoDiscount)}
                                                            </span>
                                                        )}
                                                        {manualDiscount > 0 && (
                                                            <span className="rounded-md whitespace-nowrap bg-danger-50 border border-danger-200 px-2 py-0.5 text-danger-700 dark:bg-danger-900/30 dark:text-danger-300 dark:border-danger-800">
                                                                Diskon manual -{formatPrice(manualDiscount)}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                                {detail.auto_discount_override_reason ? (
                                                    <div className="mt-1.5 space-y-0.5">
                                                        <span className="inline-block rounded-md whitespace-nowrap bg-warning-50 border border-warning-200 px-2 py-0.5 text-[11px] font-medium text-warning-700 dark:bg-warning-900/30 dark:text-warning-300 dark:border-warning-800">
                                                            Potongan otomatis dibatalkan kasir
                                                        </span>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            Alasan: {detail.auto_discount_override_reason}
                                                            {detail.auto_discount_override_user?.name ? ` · oleh ${detail.auto_discount_override_user.name}` : ''}
                                                            {detail.auto_discount_override_at ? ` · ${formatDate(detail.auto_discount_override_at)}` : ''}
                                                        </p>
                                                    </div>
                                                ) : detail.auto_discount_notes && (
                                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Potongan otomatis: {detail.auto_discount_notes}</p>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center text-sm tabular-nums text-slate-700 dark:text-slate-200">{detail.qty}</td>
                                            <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-700 dark:text-slate-200">{formatPrice(itemBaseAmount)}</td>
                                            <td className="px-4 py-3 text-right text-sm">
                                                {detailDiscount > 0 ? (
                                                    <span className="font-medium tabular-nums text-danger-600 dark:text-danger-400">-{formatPrice(detailDiscount)}</span>
                                                ) : (
                                                    <span className="text-slate-500 dark:text-slate-400">-</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-col items-center gap-1">
                                                    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${warranty.badgeClass}`}>
                                                        <IconShieldCheck size={12} /> {warranty.label}
                                                    </span>
                                                    {warranty.canClaim && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleClaimWarranty(detail)}
                                                            disabled={pendingActions.has(`${detail.id}:claim`)}
                                                            className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            {pendingActions.has(`${detail.id}:claim`) ? 'Memproses...' : 'Klaim Garansi'}
                                                        </button>
                                                    )}
                                                    {warranty.periodDays > 0 && (
                                                        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                            {warranty.periodDays} hari, s.d. {formatDate(warranty.endDate)}
                                                        </span>
                                                    )}
                                                    {warranty.isNearExpiry && <span className="text-xs font-medium text-warning-700 dark:text-warning-300">Mendekati kedaluwarsa</span>}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(itemFinalAmount)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-slate-50 dark:bg-slate-900">
                                <tr>
                                    <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">Subtotal bruto</td>
                                    <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(grossSubtotal)}</td>
                                </tr>
                                {autoDiscountTotal > 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">
                                            Potongan otomatis jasa
                                        </td>
                                        <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-danger-600 dark:text-danger-400">-{formatPrice(autoDiscountTotal)}</td>
                                    </tr>
                                )}
                                {itemDiscountTotal > 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">
                                            Diskon manual item
                                        </td>
                                        <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-danger-600 dark:text-danger-400">-{formatPrice(itemDiscountTotal)}</td>
                                    </tr>
                                )}
                                {orderDiscountAmount > 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">
                                            Diskon order {currentOrder.discount_type === 'percent' ? `(${currentOrder.discount_value || 0}%)` : '(nominal)'}
                                        </td>
                                        <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-danger-600 dark:text-danger-400">-{formatPrice(orderDiscountAmount)}</td>
                                    </tr>
                                )}
                                {voucherAmount > 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">Voucher {currentOrder.voucher_code ? `(${currentOrder.voucher_code})` : ''}</td>
                                        <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-danger-600 dark:text-danger-400">-{formatPrice(voucherAmount)}</td>
                                    </tr>
                                )}
                                {taxAmount > 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">Pajak</td>
                                        <td className="px-4 py-2 text-right text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">+{formatPrice(taxAmount)}</td>
                                    </tr>
                                )}
                                {roundingAdjustment !== 0 && (
                                    <tr>
                                        <td colSpan="5" className="px-4 py-2 text-right text-sm text-slate-500 dark:text-slate-400">Pembulatan</td>
                                        <td className={`px-4 py-2 text-right text-sm font-medium tabular-nums ${roundingAdjustment > 0 ? 'text-success-700 dark:text-success-300' : 'text-danger-600 dark:text-danger-400'}`}>
                                            {roundingAdjustment > 0 ? '+' : '-'}{formatPrice(Math.abs(roundingAdjustment))}
                                        </td>
                                    </tr>
                                )}
                                <tr className="border-t border-slate-200 dark:border-slate-800">
                                    <td colSpan="5" className="px-4 py-3 text-right text-sm font-semibold text-slate-900 dark:text-slate-50">Total Akhir</td>
                                    <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatPrice(grandTotal)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>

                {currentOrder.notes && (
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <h2 className="mb-3 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Catatan</h2>
                        <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{currentOrder.notes}</p>
                    </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                            <IconClock size={14} /> Estimasi Mulai
                        </p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatDate(currentOrder.estimated_start_at)}</p>
                        <p className="mt-3 text-xs text-slate-500">Estimasi Selesai</p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatDate(currentOrder.estimated_finish_at)}</p>
                        <p className="mt-3 text-xs text-slate-500">Dibuat</p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatDate(currentOrder.created_at)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-sm text-slate-500 dark:text-slate-400">Aktual Mulai</p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatDate(currentOrder.actual_start_at)}</p>
                        <p className="mt-3 text-xs text-slate-500">Aktual Selesai</p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatDate(currentOrder.actual_finish_at)}</p>
                        <p className="mt-3 text-xs text-slate-500">Odometer</p>
                        <p className="text-sm font-medium tabular-nums text-slate-900 dark:text-slate-50">{currentOrder.odometer_km ? `${Number(currentOrder.odometer_km).toLocaleString('id-ID')} km` : '-'}</p>
                    </div>
                </div>

                {remainingAmount > 0 && currentOrder.status !== 'cancelled' && (
                    <div id={PAYMENT_PANEL_ID} className="scroll-mt-4">
                    <TransactionPaymentSection
                        title="Pembayaran"
                        paymentMethod={currentOrder.payment_method || 'cash'}
                        paidAmount={paidAmount}
                        totalAmount={grandTotal}
                        transferDestination={currentOrder.transfer_destination || ''}
                        formatCurrency={formatPrice}
                        onOpenPaymentModal={() => setShowPaymentModal(true)}
                        note="Tekan tombol terima pembayaran untuk mencatat pembayaran order service ini."
                    />
                    </div>
                )}
            </div>

            <PaymentReceiptModal
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                totalAmount={remainingAmount}
                cashDenominations={cashDenominations}
                initialPayment={{
                    payment_method: currentOrder.payment_method || 'cash',
                    transfer_destination: currentOrder.transfer_destination || '',
                    paid_amount: remainingAmount,
                    payment_meta: currentOrder.payment_meta || {},
                }}
                formatCurrency={formatPrice}
            />

            <MechanicPickerModal
                order={mechanicOrder}
                mechanics={mechanics}
                busy={isBusy}
                onClose={() => setMechanicOrder(null)}
                onConfirm={(targetOrder, mechanicId) => {
                    submitStatusChange('in_progress', { mechanic_id: mechanicId });
                    setMechanicOrder(null);
                }}
            />
            <OdometerCheckInModal
                isOpen={odometerOrder !== null}
                onClose={() => setOdometerOrder(null)}
                onSuccess={handleOdometerSubmit}
            />

            <Modal show={showPkbModal} onClose={() => setShowPkbModal(false)} title="Ubah Status PKB" maxWidth="md">
                <form onSubmit={handlePkbSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="pkb-status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Status PKB</label>
                        <select
                            id="pkb-status"
                            value={pkbStatus}
                            onChange={(e) => setPkbStatus(e.target.value)}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            {Object.entries(PKB_STATUS_META).map(([value, meta]) => (
                                <option key={value} value={value}>{meta.label}</option>
                            ))}
                        </select>
                    </div>
                    {pkbStatus === 'issued' && (
                        <div>
                            <label htmlFor="pkb-number" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nomor PKB</label>
                            <input
                                id="pkb-number"
                                type="text"
                                value={pkbNumber}
                                onChange={(e) => setPkbNumber(e.target.value)}
                                placeholder="Salin nomor PKB dari SDMS"
                                aria-invalid={Boolean(pkbError)}
                                aria-describedby={pkbError ? 'pkb-error' : undefined}
                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                    )}
                    {pkbError && (
                        <p id="pkb-error" role="alert" className="text-sm font-medium text-danger-700 dark:text-danger-300">{pkbError}</p>
                    )}
                    <div className="flex flex-wrap justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setShowPkbModal(false)}
                            className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={savingPkb || !pkbRouteAvailable}
                            className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            {savingPkb ? 'Menyimpan...' : 'Simpan Status PKB'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
