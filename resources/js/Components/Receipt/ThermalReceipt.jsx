import React from "react";
import { toDisplayDateTime } from "@/Utils/datetime";

/**
 * ThermalReceipt - Receipt template optimized for thermal printers (58mm/80mm)
 *
 * Features:
 * - Monospace font for alignment
 * - Fixed width for thermal paper
 * - No colors (thermal printers are B&W)
 * - Simple lines using dashes
 * - Compact layout
 */
export default function ThermalReceipt({
    transaction,
    storeName = "TOKO ANDA",
    storeAddress = "",
    storePhone = "",
    businessSocials = [],
    businessSocialInfo = null,
    googleBusinessQrUrl = "",
    consumerNote = "Simpan nota ini sebagai bukti transaksi.",
    signatureLabels = { left: "Pelanggan", right: "Hormat Kami / Kasir" },
    signatureNames = {},
}) {
    const formatPrice = (price = 0) => {
        return "Rp " + Number(price || 0).toLocaleString("id-ID");
    };

    const formatDate = (value) => toDisplayDateTime(value);

    const items = transaction?.details ?? [];

    // Calculate totals
    const discount = Number(transaction?.discount || 0);
    const voucherDiscount = Number(transaction?.voucher_discount || 0);
    const tax = Number(transaction?.tax || 0);
    const roundingAdjustment = Number(transaction?.rounding_adjustment || 0);
    const total = Number(transaction?.grand_total || 0);
    const subtotal = Number(transaction?.subtotal ?? (total + discount + voucherDiscount - tax - roundingAdjustment));
    const cash = Number(transaction?.cash ?? transaction?.paid_amount ?? 0);
    const change = Number(transaction?.change || 0);
    const remaining = Number(transaction?.remaining_amount || 0);

    const paymentLabels = {
        cash: "TUNAI",
        qris: "QRIS",
        transfer: "TRANSFER",
        edc: "EDC",
        mixed: "CAMPURAN",
        credit: "KREDIT",
        midtrans: "MIDTRANS",
        xendit: "XENDIT",
    };
    const paymentMethod = transaction?.payment_method_label
        || paymentLabels[String(transaction?.payment_method || '').toLowerCase()]
        || (cash > 0 ? "TUNAI" : "BELUM BAYAR");

    const thermalStatusMap = {
        draft: 'DRAFT',
        confirmed: 'DIKONFIRMASI',
        waiting_stock: 'PEMESANAN',
        ready_to_notify: 'SIAP DIBERITAHU',
        waiting_pickup: 'MENUNGGU DIAMBIL',
        completed: 'SELESAI',
        cancelled: 'DIBATALKAN',
        partially_received: 'DITERIMA SEBAGIAN',
        received: 'DITERIMA',
        ordered: 'DIPESAN',
        pending: 'MENUNGGU',
    };
    const statusLabel = transaction?.status_label || thermalStatusMap[transaction?.status] || (transaction?.status || '-');

    // Line separator
    const line = "=".repeat(32);
    const dashLine = "-".repeat(32);
    const mergedSocialLine = businessSocialInfo?.mergedLine || '';
    const footerSocials = businessSocialInfo?.socials || businessSocials;

    return (
        <div
            className="thermal-receipt font-mono text-xs leading-tight"
            style={{ width: "80mm", padding: "4mm" }}
        >
            {/* Store Header */}
            <div className="text-center mb-2">
                <p className="text-sm font-bold">{storeName}</p>
                {storeAddress && <p className="text-xs">{storeAddress}</p>}
                {storePhone && <p className="text-xs">Telp: {storePhone}</p>}
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {/* Invoice Info */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>No:</span>
                    <span>{transaction?.invoice}</span>
                </div>
                <div className="flex justify-between">
                    <span>Tgl:</span>
                    <span>{formatDate(transaction?.created_at)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Kasir:</span>
                    <span>{transaction?.cashier?.name || "-"}</span>
                </div>
                <div className="flex justify-between">
                    <span>Pelanggan:</span>
                    <span>{transaction?.customer?.name || "Umum"}</span>
                </div>
                <div className="flex justify-between">
                    <span>Status:</span>
                    <span>{statusLabel}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {/* Items */}
            <div className="my-1">
                {items.map((item, index) => {
                    const qty = Number(item.qty) || 1;
                    const itemTotal = Number(item.price) || 0;
                    const unitPrice = itemTotal / qty;

                    return (
                        <div key={item.id || index} className="mb-1">
                            <p className="font-medium truncate">
                                {item.product?.title}
                            </p>
                            <div className="flex justify-between">
                                <span>
                                    {qty}x @ {formatPrice(unitPrice)}
                                </span>
                                <span>{formatPrice(itemTotal)}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>

            {/* Totals */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                </div>
                {discount > 0 && (
                    <div className="flex justify-between">
                        <span>Diskon</span>
                        <span>-{formatPrice(discount)}</span>
                    </div>
                )}
                {voucherDiscount > 0 && (
                    <div className="flex justify-between">
                        <span>Voucher{transaction?.voucher_code ? ` (${transaction.voucher_code})` : ''}</span>
                        <span>-{formatPrice(voucherDiscount)}</span>
                    </div>
                )}
                {tax > 0 && (
                    <div className="flex justify-between">
                        <span>Pajak</span>
                        <span>+{formatPrice(tax)}</span>
                    </div>
                )}
                {roundingAdjustment !== 0 && (
                    <div className="flex justify-between">
                        <span>Pembulatan</span>
                        <span>{roundingAdjustment > 0 ? "+" : ""}{formatPrice(roundingAdjustment)}</span>
                    </div>
                )}
                <div className="flex justify-between font-bold text-sm">
                    <span>TOTAL</span>
                    <span>{formatPrice(total)}</span>
                </div>
            </div>

            <pre className="whitespace-pre-wrap">{dashLine}</pre>

            {/* Payment Info */}
            <div className="my-1">
                <div className="flex justify-between">
                    <span>Bayar ({paymentMethod})</span>
                    <span>{formatPrice(cash)}</span>
                </div>
                {change > 0 && (
                    <div className="flex justify-between font-bold">
                        <span>Kembali</span>
                        <span>{formatPrice(change)}</span>
                    </div>
                )}
                {remaining > 0 && (
                    <div className="flex justify-between font-bold">
                        <span>{transaction?.remaining_label || 'Sisa'}</span>
                        <span>{formatPrice(remaining)}</span>
                    </div>
                )}
                {(transaction?.extra_lines || []).map((line) => (
                    <div key={line.label} className="flex justify-between">
                        <span>{line.label}</span>
                        <span>{line.value}</span>
                    </div>
                ))}
            </div>

            <pre className="whitespace-pre-wrap">{line}</pre>

            {/* Footer */}
            <div className="text-center mt-2">
                {(mergedSocialLine || footerSocials.length > 0) && (
                    <>
                        {mergedSocialLine && <p className="text-xs">{mergedSocialLine}</p>}
                        {footerSocials.map((social) => (
                            <p key={social.label} className="text-xs truncate">
                                {social.icon ? `${social.icon} ` : ''}{social.value}
                            </p>
                        ))}
                    </>
                )}
                {googleBusinessQrUrl && (
                    <div className="flex flex-col items-center mt-1">
                        <img src={googleBusinessQrUrl} alt="QR Google Business" className="w-[72px] h-[72px]" />
                        <p className="text-[10px] text-center">Yuk review {storeName} di Google</p>
                    </div>
                )}
                <p className="text-xs mt-1">{consumerNote}</p>
                <div className="grid grid-cols-2 gap-2 mt-4 text-[10px] leading-tight">
                    <div className="pt-8 border-t border-black">
                        <p>{signatureLabels.left}</p>
                        <p className="font-bold truncate">{signatureNames.left || transaction?.customer?.name || '-'}</p>
                    </div>
                    <div className="pt-8 border-t border-black">
                        <p>{signatureLabels.right}</p>
                        <p className="font-bold truncate">{signatureNames.right || transaction?.cashier?.name || '-'}</p>
                    </div>
                </div>
                <p className="text-xs">Terima kasih</p>
                <p className="text-xs">Barang yang sudah dibeli</p>
                <p className="text-xs">Retur sesuai kebijakan bengkel</p>
            </div>

            {/* Print-specific styles */}
            <style>{`
                @media print {
                    .thermal-receipt {
                        width: 80mm !important;
                        margin: 0 !important;
                        padding: 2mm !important;
                        font-size: 10pt !important;
                    }
                    @page {
                        size: 80mm auto;
                        margin: 0;
                    }
                }
            `}</style>
        </div>
    );
}

/**
 * Compact Receipt for 58mm printers
 */
export function ThermalReceipt58mm({
    transaction,
    storeName = "TOKO",
    storePhone = "",
    businessSocials = [],
    businessSocialInfo = null,
    googleBusinessQrUrl = "",
    consumerNote = "Simpan nota sebagai bukti transaksi.",
    signatureLabels = { left: "Pelanggan", right: "Kasir" },
    signatureNames = {},
}) {
    const formatPrice = (price = 0) => {
        return "Rp" + Number(price || 0).toLocaleString("id-ID");
    };

    const formatTime = (value) => toDisplayDateTime(value);
    const thermalStatusMap = {
        draft: 'DRAFT',
        confirmed: 'DIKONFIRMASI',
        waiting_stock: 'PEMESANAN',
        ready_to_notify: 'SIAP DIBERITAHU',
        waiting_pickup: 'MENUNGGU DIAMBIL',
        completed: 'SELESAI',
        cancelled: 'DIBATALKAN',
        partially_received: 'DITERIMA SEBAGIAN',
        received: 'DITERIMA',
        ordered: 'DIPESAN',
        pending: 'MENUNGGU',
    };
    const statusLabel = transaction?.status_label || thermalStatusMap[transaction?.status] || (transaction?.status || '-');

    const items = transaction?.details ?? [];
    const discount = Number(transaction?.discount || 0);
    const voucherDiscount = Number(transaction?.voucher_discount || 0);
    const tax = Number(transaction?.tax || 0);
    const roundingAdjustment = Number(transaction?.rounding_adjustment || 0);
    const total = Number(transaction?.grand_total || 0);
    const subtotal = Number(transaction?.subtotal ?? (total + discount + voucherDiscount - tax - roundingAdjustment));
    const paymentLabels = { cash: 'TUNAI', qris: 'QRIS', transfer: 'TRANSFER', edc: 'EDC', mixed: 'CAMPURAN', credit: 'KREDIT' };
    const paymentMethod = transaction?.payment_method_label || paymentLabels[String(transaction?.payment_method || '').toLowerCase()] || (Number(transaction?.cash || transaction?.paid_amount || 0) > 0 ? 'TUNAI' : 'BELUM BAYAR');
    const line = "-".repeat(24);
    const mergedSocialLine = businessSocialInfo?.mergedLine || '';
    const footerSocials = businessSocialInfo?.socials || businessSocials;

    return (
        <div
            className="thermal-receipt-58 font-mono text-xs"
            style={{ width: "58mm", padding: "2mm" }}
        >
            <div className="text-center">
                <p className="font-bold">{storeName}</p>
                {storePhone && <p>{storePhone}</p>}
            </div>

            <pre>{line}</pre>
            <p>#{transaction?.invoice}</p>
            <p>{formatTime(transaction?.created_at)}</p>
            <p>Status: {statusLabel}</p>
            <pre>{line}</pre>

            {items.map((item, i) => (
                <div key={i} className="mb-1">
                    <p className="truncate">{item.product?.title}</p>
                    <div className="flex justify-between">
                        <span>{item.qty}x</span>
                        <span>{formatPrice(item.price)}</span>
                    </div>
                </div>
            ))}

            <pre>{line}</pre>
            <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
            </div>
            {discount > 0 && (
                <div className="flex justify-between">
                    <span>Diskon</span>
                    <span>-{formatPrice(discount)}</span>
                </div>
            )}
            {voucherDiscount > 0 && (
                <div className="flex justify-between">
                    <span>Voucher{transaction?.voucher_code ? ` (${transaction.voucher_code})` : ''}</span>
                    <span>-{formatPrice(voucherDiscount)}</span>
                </div>
            )}
            {tax > 0 && (
                <div className="flex justify-between">
                    <span>Pajak</span>
                    <span>+{formatPrice(tax)}</span>
                </div>
            )}
            {roundingAdjustment !== 0 && (
                <div className="flex justify-between">
                    <span>Pembulatan</span>
                    <span>{roundingAdjustment > 0 ? "+" : ""}{formatPrice(roundingAdjustment)}</span>
                </div>
            )}
            <div className="flex justify-between font-bold">
                <span>TOTAL</span>
                <span>{formatPrice(total)}</span>
            </div>
            <div className="flex justify-between">
                <span>Bayar ({paymentMethod})</span>
                <span>{formatPrice(transaction?.cash ?? transaction?.paid_amount ?? 0)}</span>
            </div>
            {Number(transaction?.change || 0) > 0 && (
                <div className="flex justify-between">
                    <span>Kembali</span>
                    <span>{formatPrice(transaction?.change)}</span>
                </div>
            )}
            {Number(transaction?.remaining_amount || 0) > 0 && (
                <div className="flex justify-between font-bold">
                    <span>{transaction?.remaining_label || 'Sisa'}</span>
                    <span>{formatPrice(transaction?.remaining_amount)}</span>
                </div>
            )}
            {(transaction?.extra_lines || []).map((line) => (
                <div key={line.label} className="flex justify-between">
                    <span>{line.label}</span>
                    <span>{line.value}</span>
                </div>
            ))}
            <pre>{line}</pre>
            {(mergedSocialLine || footerSocials.length > 0) && (
                <div className="text-center mb-1">
                    {mergedSocialLine && <p className="text-[10px] truncate">{mergedSocialLine}</p>}
                    {footerSocials.map((social) => (
                        <p key={social.label} className="truncate text-[10px]">
                            {social.icon ? `${social.icon} ` : ''}{social.value}
                        </p>
                    ))}
                </div>
            )}
            {googleBusinessQrUrl && (
                <div className="flex flex-col items-center mb-1">
                    <img src={googleBusinessQrUrl} alt="QR Google Business" className="w-[58px] h-[58px]" />
                    <p className="text-[9px] text-center">Review {storeName}</p>
                </div>
            )}
            <p className="text-center text-[9px]">{consumerNote}</p>
            <div className="grid grid-cols-2 gap-1 mt-3 text-[9px] leading-tight">
                <div className="pt-6 border-t border-black">
                    <p>{signatureLabels.left}</p>
                    <p className="font-bold truncate">{signatureNames.left || transaction?.customer?.name || '-'}</p>
                </div>
                <div className="pt-6 border-t border-black">
                    <p>{signatureLabels.right}</p>
                    <p className="font-bold truncate">{signatureNames.right || transaction?.cashier?.name || '-'}</p>
                </div>
            </div>
            <p className="text-center">Terima kasih!</p>

            <style>{`
                @media print {
                    .thermal-receipt-58 {
                        width: 58mm !important;
                        font-size: 9pt !important;
                    }
                    @page { size: 58mm auto; margin: 0; }
                }
            `}</style>
        </div>
    );
}
