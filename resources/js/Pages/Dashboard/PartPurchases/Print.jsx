import React, { useMemo, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { IconArrowLeft, IconPrinter, IconReceipt, IconFileInvoice } from '@tabler/icons-react';
import ThermalReceipt, { ThermalReceipt58mm } from '@/Components/Receipt/ThermalReceipt';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatBusinessSocials, getCompactBusinessSocialDisplay, getGoogleBusinessQrUrl } from '@/Utils/socialMediaFormatter';
import { formatCurrency } from '@/Utils/format';

export default function Print({ purchase, businessProfile }) {
    const [printMode, setPrintMode] = useState('invoice');

    const extractReferenceFromNotes = (notes = '') => {
        const text = String(notes || '');
        const billingMatch = text.match(/Billing\s+([^|\n]+)/i);
        const psMatch = text.match(/\bPS\s+([^|\n]+)/i);

        return {
            billingNumber: billingMatch?.[1]?.trim() || '',
            psNumber: psMatch?.[1]?.trim() || '',
        };
    };


    const subtotal = Number(purchase?.total_amount || 0);
    const discountAmount = Number(purchase?.discount_amount || 0);
    const taxAmount = Number(purchase?.tax_amount || 0);
    const roundingAdjustment = Number(purchase?.rounding_adjustment || 0);
    const grandTotal = Number(purchase?.grand_total || subtotal - discountAmount + taxAmount + roundingAdjustment);
    const paidAmount = Number(purchase?.paid_amount || 0);
    const receivedAmount = Number(purchase?.received_amount ?? (purchase?.status === 'received' ? grandTotal : 0));
    const supplierDebtAmount = Number(purchase?.supplier_debt_amount ?? Math.max(0, receivedAmount - paidAmount));
    const receivingState = purchase?.receiving_state || purchase?.status;
    const receivingLabel = receivingState === 'partially_received' ? 'Diterima Sebagian' : receivingState === 'received' ? 'Diterima' : receivingState === 'ordered' ? 'Dipesan' : receivingState === 'cancelled' ? 'Dibatalkan' : 'Menunggu';
    const paymentRecords = purchase?.payment_records || purchase?.paymentRecords || [];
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
        : (purchase?.transfer_destination ? paymentMethodLabel({ non_cash_method: purchase.transfer_destination }) : purchase?.payment_method === 'credit' ? 'Kredit' : purchase?.payment_method === 'mixed' ? 'Campuran' : paidAmount > 0 ? 'Tunai' : 'Belum Bayar');

    const businessName = businessProfile?.business_name || 'POS BENGKEL';
    const businessPhone = businessProfile?.business_phone || '';
    const businessAddress = businessProfile?.business_address || '';
    const consumerNote = businessProfile?.receipt_note_part_purchase || 'Simpan nota ini sebagai arsip transaksi pembelian part.';
    const businessSocials = formatBusinessSocials(businessProfile);
    const compactSocialInfo = getCompactBusinessSocialDisplay(businessProfile);
    const googleBusinessQrUrl = getGoogleBusinessQrUrl(businessProfile?.google_my_business, 108);
    const purchaseReferences = extractReferenceFromNotes(purchase?.notes);
    const printPagePadding = printMode === 'invoice'
        ? 'print:px-[8mm] print:py-[6mm]'
        : 'print:p-0';

    const thermalPayload = useMemo(() => ({
        invoice: purchase?.purchase_number,
        created_at: purchase?.purchase_date || purchase?.created_at,
        customer: purchase?.supplier ? { name: purchase.supplier.name } : null,
        status: receivingState,
        status_label: receivingLabel.toUpperCase(),
        details: (purchase?.details || []).map((detail) => ({
            id: detail.id,
            qty: Number(detail.quantity || 0),
            price: Number(detail.final_amount || detail.subtotal || 0),
            product: {
                title: detail.part?.name || '-',
            },
        })),
        subtotal,
        discount: discountAmount,
        tax: taxAmount,
        rounding_adjustment: roundingAdjustment,
        grand_total: grandTotal,
        cash: paidAmount,
        paid_amount: paidAmount,
        change: Number(purchase?.payment_meta?.cash_change_amount || 0),
        remaining_amount: supplierDebtAmount,
        remaining_label: 'Utang Supplier',
        payment_method: purchase?.payment_method || 'credit',
        payment_method_label: paymentMethodsLabel,
        extra_lines: [
            { label: 'Nilai Diterima', value: formatCurrency(receivedAmount) },
            { label: 'Jatuh Tempo', value: purchase?.due_date ? toDisplayDateTime(purchase.due_date) : 'Belum tercatat' },
        ],
    }), [purchase, subtotal, discountAmount, taxAmount, roundingAdjustment, grandTotal, paidAmount, receivedAmount, supplierDebtAmount, receivingState, receivingLabel, paymentMethodsLabel]);

    return (
        <>
            <Head title={`Cetak Pembelian ${purchase?.purchase_number || ''}`} />

            <div className={`part-purchase-print-page ${printMode === 'invoice' ? 'part-purchase-print-invoice' : 'part-purchase-print-thermal'} min-h-screen bg-slate-100 dark:bg-slate-950 py-8 px-4 print:min-h-0 print:bg-white print:m-0 print:text-black ${printPagePadding}`}>
                <div className="max-w-5xl mx-auto space-y-6 print:w-full print:max-w-none print:p-0 print:m-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                        <Link
                            href={route('part-purchases.show', purchase?.id)}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                            <IconArrowLeft size={18} />
                            Kembali ke detail
                        </Link>

                        <div className="flex items-center gap-2">
                            <div className="flex bg-slate-200 dark:bg-slate-800 rounded-lg p-1">
                                <button
                                    type="button"
                                    aria-pressed={printMode === 'invoice'}
                                    onClick={() => setPrintMode('invoice')}
                                    className={`min-h-10 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                        printMode === 'invoice'
                                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-50'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
                                    }`}
                                >
                                    <IconFileInvoice size={16} className="inline mr-1" />
                                    Invoice
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={printMode === 'thermal80'}
                                    onClick={() => setPrintMode('thermal80')}
                                    className={`min-h-10 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                        printMode === 'thermal80'
                                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-50'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
                                    }`}
                                >
                                    <IconReceipt size={16} className="inline mr-1" />
                                    Struk 80mm
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={printMode === 'thermal58'}
                                    onClick={() => setPrintMode('thermal58')}
                                    className={`min-h-10 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                        printMode === 'thermal58'
                                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-50'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
                                    }`}
                                >
                                    <IconReceipt size={16} className="inline mr-1" />
                                    Struk 58mm
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconPrinter size={18} />
                                Cetak
                            </button>
                        </div>
                    </div>

                    {(printMode === 'thermal80' || printMode === 'thermal58') && (
                        <div className="flex justify-center print:block">
                            <div className="bg-white rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-4 print:shadow-none print:border-0 print:p-0 print:rounded-none">
                                {printMode === 'thermal80' ? (
                                    <ThermalReceipt
                                        transaction={thermalPayload}
                                        storeName={businessName}
                                        storeAddress={businessAddress}
                                        storePhone={businessPhone}
                                        businessSocials={businessSocials}
                                        businessSocialInfo={compactSocialInfo}
                                        googleBusinessQrUrl={googleBusinessQrUrl}
                                        consumerNote={consumerNote}
                                        signatureLabels={{ left: 'Supplier', right: 'Admin' }}
                                        signatureNames={{ left: purchase?.supplier?.name, right: purchase?.creator?.name }}
                                    />
                                ) : (
                                    <ThermalReceipt58mm
                                        transaction={thermalPayload}
                                        storeName={businessName}
                                        storePhone={businessPhone}
                                        businessSocials={businessSocials}
                                        businessSocialInfo={compactSocialInfo}
                                        googleBusinessQrUrl={googleBusinessQrUrl}
                                        consumerNote={consumerNote}
                                        signatureLabels={{ left: 'Supplier', right: 'Admin' }}
                                        signatureNames={{ left: purchase?.supplier?.name, right: purchase?.creator?.name }}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {printMode === 'invoice' && (
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm print:w-full print:max-w-none print:m-0 print:shadow-none print:border-0 print:rounded-none">
                            <div className="px-6 py-6 print:bg-none print:bg-white print:text-black print:border-b print:border-black print:px-4 print:py-2 border-b border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                                <div className="flex flex-wrap items-start justify-between gap-4 print:flex-nowrap print:gap-3">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <IconReceipt size={24} />
                                            <span className="text-sm font-medium opacity-90 print:opacity-100">INVOICE PEMBELIAN SPAREPART</span>
                                        </div>
                                        <p className="text-2xl font-semibold tracking-tight">{purchase?.purchase_number}</p>
                                        <p className="text-sm opacity-80 print:opacity-100 mt-1">
                                            {toDisplayDateTime(purchase?.purchase_date || purchase?.created_at)}
                                        </p>
                                    </div>

                                    <div className="text-right max-w-sm">
                                        <p className="text-sm font-semibold print:text-slate-700">{businessName}</p>
                                        {businessPhone && <p className="text-xs opacity-80 print:opacity-100 mt-1">{businessPhone}</p>}
                                        {businessAddress && <p className="text-xs opacity-80 print:opacity-100 mt-1">{businessAddress}</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 print:grid-cols-2 gap-6 px-6 py-6 border-b border-slate-100 dark:border-slate-800 print:gap-3 print:px-4 print:py-2">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Supplier</p>
                                    <p className="text-base font-semibold text-slate-900 dark:text-slate-50">{purchase?.supplier?.name || '-'}</p>
                                    {purchase?.supplier?.phone && <p className="text-sm text-slate-600 dark:text-slate-400">{purchase.supplier.phone}</p>}
                                    {purchase?.supplier?.address && <p className="text-sm text-slate-600 dark:text-slate-400">{purchase.supplier.address}</p>}
                                </div>
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Pengiriman</p>
                                    <p className="text-sm text-slate-700 dark:text-slate-300">Status: <strong>{receivingLabel}</strong></p>
                                    <p className="text-sm text-slate-700 dark:text-slate-300">Estimasi: {toDisplayDateTime(purchase?.expected_delivery_date)}</p>
                                    {purchase?.actual_delivery_date && (
                                        <p className="text-sm text-slate-700 dark:text-slate-300">Aktual: {toDisplayDateTime(purchase.actual_delivery_date)}</p>
                                    )}
                                    <p className="text-sm text-slate-700 dark:text-slate-300">Jatuh tempo utang: {purchase?.due_date ? toDisplayDateTime(purchase.due_date) : 'Belum tercatat'}</p>
                                    <p className="text-sm text-slate-700 dark:text-slate-300">Pembayaran: {paymentMethodsLabel}</p>
                                    {(purchaseReferences.billingNumber || purchaseReferences.psNumber) && (
                                        <div className="mt-3 rounded-lg border border-accent-200 bg-accent-50 p-3 text-sm text-accent-900 dark:border-accent-900/40 dark:bg-accent-950/20 dark:text-accent-100">
                                            {purchaseReferences.billingNumber && <div>Billing: {purchaseReferences.billingNumber}</div>}
                                            {purchaseReferences.psNumber && <div>PS: {purchaseReferences.psNumber}</div>}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="px-6 py-6 print:px-4 print:py-2">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800">
                                            <th scope="col" className="pb-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400">Item</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Harga</th>
                                            <th scope="col" className="pb-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {(purchase?.details || []).map((detail) => (
                                            <tr key={detail.id}>
                                                <td className="py-3 print:py-1.5">
                                                    <p className="font-medium text-slate-900 dark:text-slate-50">{detail.part?.name || '-'}</p>
                                                    {detail.part?.part_number && <p className="text-xs text-slate-500 dark:text-slate-400">Kode: {detail.part.part_number}</p>}
                                                </td>
                                                <td className="py-3 print:py-1.5 text-right text-slate-600 dark:text-slate-400">{formatCurrency(detail.unit_price)}</td>
                                                <td className="py-3 print:py-1.5 text-center text-slate-600 dark:text-slate-400">{detail.received_quantity || 0}/{detail.quantity}</td>
                                                <td className="py-3 print:py-1.5 text-right font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(detail.final_amount || detail.subtotal)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-800/50 px-6 py-6 print:px-4 print:py-2.5 border-t border-slate-100 dark:border-slate-800">
                                <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-[1fr_280px] gap-4 print:gap-2 items-start">
                                    <div className="space-y-2 print:space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                                        {(compactSocialInfo.mergedLine || compactSocialInfo.socials.length > 0 || businessProfile?.google_my_business) && (
                                            <div className="flex items-start justify-between gap-3 print:gap-2">
                                                <div className="space-y-1">
                                                    {compactSocialInfo.mergedLine && <p>{compactSocialInfo.mergedLine}</p>}
                                                    {compactSocialInfo.socials.map((social) => (
                                                        <p key={social.label}>{social.icon ? `${social.icon} ` : ''}{social.value}</p>
                                                    ))}
                                                </div>
                                                {googleBusinessQrUrl && (
                                                    <div className="text-center shrink-0">
                                                        <img src={googleBusinessQrUrl} alt="QR Google Business" className="w-[70px] h-[70px] print:w-[58px] print:h-[58px]" />
                                                        <p className="text-[10px] text-slate-500 mt-0.5">Yuk review {businessName} di Google</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <div>
                                            <p className="font-semibold">Catatan untuk Konsumen</p>
                                            <p>{consumerNote}</p>
                                        </div>
                                    </div>

                                    <div className="ml-auto w-full max-w-xs space-y-1 text-sm tabular-nums print:text-xs">
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                            <span>Subtotal</span>
                                            <span>{formatCurrency(subtotal)}</span>
                                        </div>
                                        {discountAmount > 0 && (
                                            <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                                <span>Diskon</span>
                                                <span>- {formatCurrency(discountAmount)}</span>
                                            </div>
                                        )}
                                        {taxAmount > 0 && (
                                            <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                                <span>Pajak</span>
                                                <span>+ {formatCurrency(taxAmount)}</span>
                                            </div>
                                        )}
                                        {roundingAdjustment !== 0 && (
                                            <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                                <span>Pembulatan</span>
                                                <span>{roundingAdjustment > 0 ? '+ ' : ''}{formatCurrency(roundingAdjustment)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50 pt-1 border-t border-slate-200 dark:border-slate-700 print:text-sm">
                                            <span>Total</span>
                                            <span>{formatCurrency(grandTotal)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400"><span>Nilai Diterima</span><span>{formatCurrency(receivedAmount)}</span></div>
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400"><span>Dibayar ({paymentMethodsLabel})</span><span>{formatCurrency(paidAmount)}</span></div>
                                        <div className="flex justify-between font-semibold text-slate-900 dark:text-slate-50"><span>Utang Supplier</span><span>{formatCurrency(supplierDebtAmount)}</span></div>
                                    </div>
                                </div>
                            </div>

                            {paymentRecords.length > 0 && (
                                <div className="px-6 py-4 print:px-4 print:py-2 text-sm print:text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                                    <p className="font-semibold mb-1">Riwayat Pembayaran</p>
                                    {paymentRecords.map((record) => <div key={record.id} className="flex justify-between gap-3"><span>{toDisplayDateTime(record.paid_at || record.created_at)} · {paymentMethodLabel(record)}</span><span className="tabular-nums">{formatCurrency(record.applied_amount || 0)}</span></div>)}
                                </div>
                            )}
                            {purchase?.notes && (
                                <div className="px-6 py-4 print:px-4 print:py-2 text-sm print:text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                                    <p className="font-semibold mb-1">Catatan</p>
                                    <p className="whitespace-pre-line">{purchase.notes}</p>
                                    {(purchaseReferences.billingNumber || purchaseReferences.psNumber) && (
                                        <div className="mt-2 text-xs text-accent-700 dark:text-accent-300">
                                            {purchaseReferences.billingNumber && <div>Billing: {purchaseReferences.billingNumber}</div>}
                                            {purchaseReferences.psNumber && <div>PS: {purchaseReferences.psNumber}</div>}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-8 px-6 pt-8 pb-6 text-center text-sm text-slate-700 dark:text-slate-300 print:break-inside-avoid print:gap-4 print:px-4 print:pt-4 print:pb-2 print:text-xs">
                                        <div>
                                            <div className="h-16 print:h-12" />
                                            <div className="border-t border-slate-400 pt-1">
                                                <p>Supplier</p>
                                                <p className="font-semibold text-slate-900 dark:text-slate-50">{purchase?.supplier?.name || '-'}</p>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="h-16 print:h-12" />
                                            <div className="border-t border-slate-400 pt-1">
                                                <p>Admin</p>
                                                <p className="font-semibold text-slate-900 dark:text-slate-50">{purchase?.creator?.name || '-'}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <style>{`
                @media print {
                    html,
                    body,
                    #app {
                        background: #fff !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }

                    .part-purchase-print-page,
                    .part-purchase-print-page * {
                        color: #000 !important;
                        background-color: #fff !important;
                        background-image: none !important;
                        border-color: #000 !important;
                        box-shadow: none !important;
                        font-family: "Courier New", Courier, monospace !important;
                    }

                    .part-purchase-print-page .font-light {
                        font-weight: 500 !important;
                    }

                    .part-purchase-print-page.part-purchase-print-invoice,
                    .part-purchase-print-page.part-purchase-print-invoice * {
                        font-size: 11pt !important;
                        font-weight: 500;
                    }

                    @page {
                        margin: 0;
                    }
                }
            `}</style>
        </>
    );
}
