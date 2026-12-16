import React, { useMemo, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { IconArrowLeft, IconPrinter, IconReceipt, IconFileInvoice } from '@tabler/icons-react';
import ThermalReceipt, { ThermalReceipt58mm } from '@/Components/Receipt/ThermalReceipt';
import { toDisplayDateTime } from '@/Utils/datetime';
import { formatBusinessSocials, getCompactBusinessSocialDisplay, getGoogleBusinessQrUrl } from '@/Utils/socialMediaFormatter';
import { formatCurrency } from '@/Utils/format';

export default function Print({ sale, businessProfile }) {
    const [printMode, setPrintMode] = useState('invoice');

    const statusLabel = {
        draft: 'Draf',
        confirmed: 'Dikonfirmasi',
        waiting_stock: 'Pemesanan',
        ready_to_notify: 'Siap Diberitahu',
        waiting_pickup: 'Menunggu Diambil',
        completed: 'Selesai',
        cancelled: 'Dibatalkan',
    };

    const saleStatusLabel = statusLabel[sale?.status] || sale?.status || '-';


    const netLineTotal = (detail) => {
        const qty = Number(detail.quantity || 0);
        const fallback = (qty * Number(detail.unit_price || 0)) - Number(detail.discount_amount || 0);
        const gross = Number(detail.final_amount ?? fallback) || 0;
        const returned = Math.min(qty, Number(detail.returned_quantity || 0));
        return qty > 0 ? gross * ((qty - returned) / qty) : gross;
    };
    const subtotal = sale?.subtotal ?? (sale?.details || []).reduce((sum, detail) => sum + netLineTotal(detail), 0);
    const discountAmount = Number(sale?.discount_amount || 0);
    const voucherDiscountAmount = Number(sale?.voucher_discount_amount || 0);
    const taxAmount = Number(sale?.tax_amount || 0);
    const roundingAdjustment = Number(sale?.rounding_adjustment || 0);
    const grandTotal = Number(sale?.grand_total ?? (subtotal - discountAmount - voucherDiscountAmount + taxAmount + roundingAdjustment));
    const paidAmount = Number(sale?.paid_amount || 0);
    const remainingAmount = Number(sale?.remaining_amount ?? Math.max(0, grandTotal - paidAmount));
    const paymentRecords = sale?.payment_records || sale?.paymentRecords || [];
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
        : (sale?.transfer_destination ? paymentMethodLabel({ non_cash_method: sale.transfer_destination }) : sale?.payment_method === 'credit' ? 'Kredit' : sale?.payment_method === 'mixed' ? 'Campuran' : paidAmount > 0 ? 'Tunai' : 'Belum Bayar');

    const businessName = businessProfile?.business_name || 'POS BENGKEL';
    const businessPhone = businessProfile?.business_phone || '';
    const businessAddress = businessProfile?.business_address || '';
    const consumerNote = businessProfile?.receipt_note_part_sale || 'Simpan nota ini sebagai bukti pembelian sparepart. Garansi sparepart mengikuti ketentuan produk.';
    const businessSocials = formatBusinessSocials(businessProfile);
    const compactSocialInfo = useMemo(() => getCompactBusinessSocialDisplay(businessProfile), [businessProfile]);
    const googleBusinessQrUrl = useMemo(() => getGoogleBusinessQrUrl(businessProfile?.google_my_business, 108), [businessProfile]);
    const printPagePadding = printMode === 'invoice'
        ? 'print:px-[8mm] print:pt-[6mm] print:pb-[6mm]'
        : 'print:p-0';

    const thermalPayload = useMemo(() => ({
        invoice: sale?.sale_number,
        created_at: sale?.sale_date || sale?.created_at,
        status: sale?.status,
        cashier: sale?.creator ? { name: sale.creator.name } : null,
        customer: sale?.customer ? { name: sale.customer.name } : null,
        details: (sale?.details || []).map((detail) => {
            const qty = Number(detail.quantity) || 1;
            const itemTotal = netLineTotal(detail);
            return {
                id: detail.id,
                qty,
                price: itemTotal,
                product: {
                    title: detail.part?.name || '-',
                },
            };
        }),
        subtotal,
        discount: discountAmount,
        voucher_discount: voucherDiscountAmount,
        voucher_code: sale?.voucher_code || '',
        tax: taxAmount,
        rounding_adjustment: roundingAdjustment,
        grand_total: grandTotal,
        cash: paidAmount,
        paid_amount: paidAmount,
        change: Number(sale?.payment_meta?.cash_change_amount || 0),
        remaining_amount: remainingAmount,
        remaining_label: 'Sisa Piutang',
        payment_method: sale?.payment_method || 'cash',
        payment_method_label: paymentMethodsLabel,
        status_label: sale?.status === 'completed' ? 'SELESAI / DISERAHKAN' : undefined,
        extra_lines: [
            ...(sale?.delivered_at ? [{ label: 'Diserahkan', value: toDisplayDateTime(sale.delivered_at) }] : []),
            ...((sale?.returns || []).length ? [{ label: 'Retur', value: `${sale.returns.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} unit` }] : []),
        ],
    }), [sale, subtotal, discountAmount, voucherDiscountAmount, taxAmount, roundingAdjustment, grandTotal, paidAmount, remainingAmount, paymentMethodsLabel]);

    return (
        <>
            <Head title={`Cetak Penjualan ${sale?.sale_number || ''}`} />

            <div className={`part-sales-print-page ${printMode === 'invoice' ? 'part-sales-print-invoice' : 'part-sales-print-thermal'} min-h-screen bg-slate-100 dark:bg-slate-950 py-8 px-4 print:min-h-0 print:bg-white print:m-0 print:text-black ${printPagePadding}`}>
                <div className="max-w-5xl mx-auto space-y-6 print:w-full print:max-w-none print:p-0 print:m-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                        <Link
                            href={route('part-sales.show', sale?.id)}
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
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {printMode === 'invoice' && (
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm print:w-full print:max-w-none print:p-0 print:m-0 print:shadow-none print:border-0 print:rounded-none">
                            <div className="px-6 py-6 print:bg-none print:bg-white print:text-black print:border-b print:border-slate-300 print:px-4 print:py-2 border-b border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                                <div className="flex flex-wrap items-start justify-between gap-4 print:flex-nowrap print:gap-3">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2 print:mb-1">
                                            <IconReceipt size={24} className="print:w-5 print:h-5" />
                                            <span className="text-sm font-medium text-slate-500 dark:text-slate-400 print:text-xs print:text-black">INVOICE PENJUALAN SPAREPART</span>
                                        </div>
                                        <p className="text-2xl font-semibold tracking-tight print:text-lg">{sale?.sale_number}</p>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 print:mt-0.5 print:text-xs print:text-black">
                                            {toDisplayDateTime(sale?.sale_date || sale?.created_at)}
                                        </p>
                                    </div>

                                    <div className="text-right max-w-sm">
                                        <p className="text-sm font-semibold print:text-slate-700 print:text-xs">{businessName}</p>
                                        {businessPhone && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 print:mt-0.5 print:text-black">{businessPhone}</p>}
                                        {businessAddress && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 print:mt-0.5 print:text-black">{businessAddress}</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-3 print:grid-cols-3 gap-6 px-6 py-6 border-b border-slate-100 dark:border-slate-800 print:gap-3 print:px-4 print:py-2">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 print:mb-1">Pelanggan</p>
                                    <p className="text-base font-semibold text-slate-900 dark:text-slate-50 print:text-sm">{sale?.customer?.name || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 print:mb-1">Kasir</p>
                                    <p className="text-base font-semibold text-slate-900 dark:text-slate-50 print:text-sm">{sale?.creator?.name || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 print:mb-1">Status Penjualan</p>
                                    <p className="text-base font-semibold text-slate-900 dark:text-slate-50 print:text-sm">{saleStatusLabel}{sale?.status === 'completed' ? ' · barang diserahkan' : ''}</p>
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sale?.payment_status === 'paid' ? 'Lunas' : sale?.payment_status === 'partial' ? 'Sebagian' : 'Belum Bayar'} · {paymentMethodsLabel}</p>
                                    {sale?.delivered_at && <p className="text-xs text-slate-500 dark:text-slate-400">Diserahkan {toDisplayDateTime(sale.delivered_at)}</p>}
                                </div>
                            </div>

                            <div className="px-6 py-6 print:px-4 print:py-2">
                                <table className="w-full text-sm tabular-nums print:text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800">
                                            <th scope="col" className="pb-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 print:pb-2">Item</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400 print:pb-2">Harga</th>
                                            <th scope="col" className="pb-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400 print:pb-2">Jumlah</th>
                                            <th scope="col" className="pb-3 text-right text-xs font-medium text-slate-500 dark:text-slate-400 print:pb-2">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {(sale?.details || []).map((detail) => {
                                            const qty = Number(detail.quantity || 0);
                                            const lineTotal = netLineTotal(detail);
                                            const grossLineTotal = Number(detail.final_amount ?? ((qty * Number(detail.unit_price || 0)) - Number(detail.discount_amount || 0))) || 0;
                                            const unitPrice = qty > 0 ? grossLineTotal / qty : 0;

                                            return (
                                                <tr key={detail.id}>
                                                    <td className="py-3 print:py-1.5">
                                                        <p className="font-medium text-slate-900 dark:text-slate-50 print:text-xs">{detail.part?.name || '-'}</p>
                                                        {detail.part?.part_number && <p className="text-xs text-slate-500 dark:text-slate-400 print:text-[10px]">Kode: {detail.part.part_number}</p>}
                                                    </td>
                                                    <td className="py-3 print:py-1.5 text-right text-slate-600 dark:text-slate-400">{formatCurrency(unitPrice)}</td>
                                                    <td className="py-3 print:py-1.5 text-center text-slate-600 dark:text-slate-400">{qty}{Number(detail.returned_quantity || 0) > 0 ? ` (retur ${detail.returned_quantity})` : ''}</td>
                                                    <td className="py-3 print:py-1.5 text-right font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(lineTotal)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-800/50 px-6 py-6 print:px-4 print:py-2 border-t border-slate-100 dark:border-slate-800">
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
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                            <span>Diskon</span>
                                            <span>- {formatCurrency(discountAmount)}</span>
                                        </div>
                                        {voucherDiscountAmount > 0 && (
                                            <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                                <span>Voucher{sale?.voucher_code ? ` (${sale.voucher_code})` : ''}</span>
                                                <span>- {formatCurrency(voucherDiscountAmount)}</span>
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
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400"><span>Dibayar ({paymentMethodsLabel})</span><span>{formatCurrency(paidAmount)}</span></div>
                                        <div className="flex justify-between font-semibold text-slate-900 dark:text-slate-50"><span>Sisa Piutang</span><span>{formatCurrency(remainingAmount)}</span></div>
                                    </div>
                                </div>
                            </div>

                            {(paymentRecords.length > 0 || (sale?.returns || []).length > 0) && (
                                <div className="grid gap-4 px-6 py-4 text-sm text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 print:grid-cols-2 print:px-4 print:py-2 print:text-xs">
                                    {paymentRecords.length > 0 && <div><p className="font-semibold">Riwayat Pembayaran</p>{paymentRecords.map((record) => <div key={record.id} className="flex justify-between gap-3"><span>{toDisplayDateTime(record.paid_at || record.created_at)} · {paymentMethodLabel(record)}</span><span className="tabular-nums">{formatCurrency(record.applied_amount || 0)}</span></div>)}</div>}
                                    {(sale?.returns || []).length > 0 && <div><p className="font-semibold">Retur</p>{sale.returns.map((item) => <div key={item.id} className="flex justify-between gap-3"><span>{item.quantity} unit · {item.reason}</span><span className="tabular-nums">{formatCurrency(item.amount || 0)}</span></div>)}</div>}
                                </div>
                            )}
                            {sale?.notes && (
                                <div className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 print:px-4 print:py-2 print:text-xs">
                                    <p className="font-semibold mb-1 print:mb-0.5">Catatan</p>
                                    <p className="whitespace-pre-line print:leading-tight">{sale.notes}</p>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-8 px-6 pt-8 pb-6 text-center text-sm text-slate-700 dark:text-slate-300 print:break-inside-avoid print:gap-4 print:px-4 print:pt-4 print:pb-2 print:text-xs">
                                <div>
                                    <div className="h-16 print:h-12" />
                                    <div className="border-t border-slate-400 pt-1">
                                        <p>Pelanggan</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{sale?.customer?.name || '-'}</p>
                                    </div>
                                </div>
                                <div>
                                    <div className="h-16 print:h-12" />
                                    <div className="border-t border-slate-400 pt-1">
                                        <p>Hormat Kami / Kasir</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{sale?.creator?.name || '-'}</p>
                                    </div>
                                </div>
                            </div>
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

                    .part-sales-print-page,
                    .part-sales-print-page * {
                        color: #000 !important;
                        background-color: #fff !important;
                        background-image: none !important;
                        border-color: #000 !important;
                        box-shadow: none !important;
                        font-family: "Courier New", Courier, monospace !important;
                    }

                    .part-sales-print-page .font-light {
                        font-weight: 500 !important;
                    }

                    .part-sales-print-page.part-sales-print-invoice,
                    .part-sales-print-page.part-sales-print-invoice * {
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
