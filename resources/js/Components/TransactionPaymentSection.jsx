import React from 'react';
import { IconCash, IconCreditCard, IconReceipt, IconReceiptRefund } from '@tabler/icons-react';

const currencyFormat = (value = 0) =>
    new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(Number(value || 0));

const paymentDestinationLabels = {
    qris: 'QRIS',
    transfer_bni: 'Transfer BNI',
    transfer_bca: 'Transfer BCA',
    transfer_bri: 'Transfer BRI',
    edc_bri: 'EDC BRI',
    bni: 'Transfer BNI',
    bca: 'Transfer BCA',
    bri: 'Transfer BRI',
};

export default function TransactionPaymentSection({
    title = 'Pembayaran',
    paymentMethod = 'cash',
    paidAmount = 0,
    totalAmount = 0,
    transferDestination = '',
    formatCurrency = currencyFormat,
    onOpenPaymentModal,
    direction = 'receive',
    note = null,
    paymentStale = false,
    onClearPayment = null,
    embedded = false,
}) {
    const isPay = direction === 'pay';
    const noteText = note ?? (isPay
        ? 'Tekan tombol bayar ke supplier untuk mengisi pecahan cash atau memilih metode non-tunai.'
        : 'Tekan tombol terima pembayaran untuk mengisi pecahan cash atau memilih metode non-tunai.');
    const totalPaid = Number(paidAmount || 0);
    const remainingAmount = Math.max(0, Number(totalAmount || 0) - totalPaid);
    const isPaid = totalPaid >= Number(totalAmount || 0) && Number(totalAmount || 0) > 0;

    const paymentLabel = totalPaid <= 0
        ? 'Belum dipilih'
        : paymentMethod === 'cash'
            ? 'Tunai'
            : paymentMethod === 'mixed'
                ? 'Campuran'
                : 'Non-Tunai';

    if (embedded) {
        return (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</h3>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
                        {isPaid ? 'Lunas' : remainingAmount > 0 && totalPaid > 0 ? 'Belum Lunas' : 'Belum Dibayar'}
                    </p>
                </div>
                <p className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                    {paymentMethod === 'cash' ? <IconCash size={16} aria-hidden="true" className="shrink-0" /> : <IconCreditCard size={16} aria-hidden="true" className="shrink-0" />}
                    {paymentLabel}
                    {transferDestination ? ` · ${paymentDestinationLabels[transferDestination] || transferDestination}` : ''}
                </p>
                <button
                    type="button"
                    onClick={onOpenPaymentModal}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconReceipt size={16} aria-hidden="true" />
                    {isPay ? 'Bayar ke Supplier' : 'Terima Pembayaran'}
                </button>
                {paymentStale && (
                    <p className="rounded-lg bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:bg-warning-950/30 dark:text-warning-200" role="alert">
                        Total berubah sesudah pembayaran diisi. Periksa ulang pembayaran atau kosongkan sebelum menyimpan.
                    </p>
                )}
                {totalPaid > 0 && onClearPayment && (
                    <button type="button" onClick={onClearPayment} className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-danger-50 hover:text-danger-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-300 dark:hover:bg-danger-950/30 dark:hover:text-danger-300">
                        Kosongkan pembayaran
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <IconReceipt size={20} />
                </div>
                <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{noteText}</p>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Metode Saat Ini</p>
                    <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        {paymentMethod === 'cash' ? <IconCash size={16} /> : <IconCreditCard size={16} />}
                        {paymentLabel}
                    </div>
                    {transferDestination && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Tujuan: {paymentDestinationLabels[transferDestination] || transferDestination}
                        </p>
                    )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Status Pembayaran</p>
                    <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <IconReceiptRefund size={16} />
                        {isPaid ? 'Lunas' : remainingAmount > 0 ? 'Belum Lunas' : 'Belum Dibayar'}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {remainingAmount > 0 ? `Sisa ${formatCurrency(remainingAmount)}` : `Total ${formatCurrency(totalAmount)}`}
                    </p>
                </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Dibayar</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(totalPaid)}</p>
                </div>
                <button
                    type="button"
                    onClick={onOpenPaymentModal}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconReceipt size={16} />
                    {isPay ? 'Bayar ke Supplier' : 'Terima Pembayaran'}
                </button>
            </div>
            {paymentStale && (
                <p className="mt-3 rounded-lg bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:bg-warning-950/30 dark:text-warning-200" role="alert">
                    Total berubah sesudah pembayaran diisi. Periksa ulang pembayaran atau kosongkan sebelum menyimpan.
                </p>
            )}
            {totalPaid > 0 && onClearPayment && (
                <button type="button" onClick={onClearPayment} className="mt-3 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-danger-600 hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950/30">
                    Kosongkan pembayaran
                </button>
            )}
        </div>
    );
}
