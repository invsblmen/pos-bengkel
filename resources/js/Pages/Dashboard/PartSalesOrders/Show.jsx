import React, { useState, useEffect } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { IconArrowLeft, IconCalendar } from '@tabler/icons-react';
import { toDisplayDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

export default function Show({ order }) {
    const { data, setData, post, processing } = useForm({
        status: order.status,
        actual_delivery_date: order.actual_delivery_date || '',
    });

    const [showStatusForm, setShowStatusForm] = useState(false);

    useEffect(() => {
        setData('status', order.status);
        setData('actual_delivery_date', order.actual_delivery_date || '');
    }, [order.status, order.actual_delivery_date]);

    const handleStatusSubmit = (e) => {
        e.preventDefault();
        post(route('part-sales-orders.update-status', order.id));
    };

    const statusBadgeColor = {
        pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
        confirmed: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
        fulfilled: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
        cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
    };

    const statusLabel = {
        pending: 'Menunggu',
        confirmed: 'Dikonfirmasi',
        fulfilled: 'Terpenuhi',
        cancelled: 'Dibatalkan',
    };


    const formatDate = (date) => (date ? toDisplayDate(date) : '-');

    return (
        <>
            <Head title={`Sales Order ${order.order_number}`} />
            <div className="p-6">
                <div className="flex items-center gap-4 mb-6">
                    <Link href={route('part-sales-orders.index')} aria-label="Kembali" title="Kembali" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                        <IconArrowLeft size={20} />
                    </Link>
                    <div className="flex-1">
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{order.order_number}</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Detail Sales Order</p>
                    </div>
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-md border font-medium text-sm ${statusBadgeColor[order.status]}`}>
                        {statusLabel[order.status]}
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Pelanggan</p>
                        <p className="font-semibold text-slate-900 dark:text-slate-50">{order.customer?.name}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Tanggal Pesanan</p>
                        <p className="font-semibold text-slate-900 dark:text-slate-50">{formatDate(order.order_date)}</p>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Total</p>
                        <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(order.total_amount)}</p>
                    </div>
                </div>

                {/* Item */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 mb-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Item</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-slate-200 dark:border-slate-700">
                                    <th scope="col" className="text-left py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Nama Sparepart</th>
                                    <th scope="col" className="text-center py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Jumlah</th>
                                    <th scope="col" className="text-right py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Harga Satuan</th>
                                    <th scope="col" className="text-right py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Subtotal</th>
                                </tr>
                            </thead>
                            <tbody>
                                {order.details?.map(detail => (
                                    <tr key={detail.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">
                                        <td className="py-3 text-sm text-slate-700 dark:text-slate-300">{detail.part?.name}</td>
                                        <td className="py-3 text-center text-sm tabular-nums text-slate-700 dark:text-slate-300">{detail.quantity}</td>
                                        <td className="py-3 text-right text-sm tabular-nums text-slate-700 dark:text-slate-300">{formatCurrency(detail.unit_price)}</td>
                                        <td className="py-3 text-right text-sm tabular-nums font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(detail.subtotal)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700">
                                <tr>
                                    <td colSpan="3" className="py-3 px-6 text-sm font-semibold text-right text-slate-900 dark:text-slate-50">Total:</td>
                                    <td className="py-3 px-6 text-sm font-semibold tabular-nums text-right">{formatCurrency(order.total_amount)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    {/* Ringkasan harga */}
                    <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Ringkasan Harga</h3>
                        <div className="space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-600 dark:text-slate-400">Subtotal Item:</span>
                                <span className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(order.total_amount)}</span>
                            </div>
                            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                                <div className="flex justify-between text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                    <span>Total:</span>
                                    <span>{formatCurrency(order.total_amount)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Form status */}
                {order.status !== 'cancelled' && (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 mb-6">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Perbarui Status</h3>
                            <button
                                type="button"
                                onClick={() => setShowStatusForm(!showStatusForm)}
                                className="min-h-10 px-2 text-sm font-medium text-primary-700 hover:text-primary-800 dark:text-primary-300 dark:hover:text-primary-200"
                            >
                                {showStatusForm ? 'Batal' : 'Ubah Status'}
                            </button>
                        </div>

                        {showStatusForm && (
                            <form onSubmit={handleStatusSubmit}>
                                <div className="space-y-4">
                                    <div>
                                        <label htmlFor="field-show-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Status Baru *</label>
                                        <select id="field-show-1"
                                            value={data.status}
                                            onChange={(e) => setData('status', e.target.value)}
                                            className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="pending">Menunggu</option>
                                            <option value="confirmed">Dikonfirmasi</option>
                                            <option value="fulfilled">Terpenuhi</option>
                                            <option value="cancelled">Dibatalkan</option>
                                        </select>
                                    </div>

                                    {data.status === 'fulfilled' && (
                                        <div>
                                            <label htmlFor="field-show-2" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Tanggal Pengiriman Aktual</label>
                                            <input id="field-show-2"
                                                type="date"
                                                value={data.actual_delivery_date}
                                                onChange={(e) => setData('actual_delivery_date', e.target.value)}
                                                className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            />
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={processing}
                                        className="w-full h-11 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white transition-colors disabled:opacity-50 font-medium"
                                    >
                                        {processing ? 'Memperbarui...' : 'Perbarui Status'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                )}

                {/* Catatan */}
                {order.notes && (
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 mb-6">
                        <h3 className="font-semibold text-slate-900 dark:text-slate-50 mb-2">Catatan</h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300">{order.notes}</p>
                    </div>
                )}

                {/* Linimasa */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Linimasa</h3>
                    <div className="space-y-3 text-sm">
                        <div className="flex items-center gap-3">
                            <IconCalendar size={16} className="text-slate-500" />
                            <div>
                                <p className="text-slate-600 dark:text-slate-400">Dibuat</p>
                                <p className="font-medium">{formatDate(order.created_at)}</p>
                            </div>
                        </div>
                        {order.expected_delivery_date && (
                            <div className="flex items-center gap-3">
                                <IconCalendar size={16} className="text-slate-500" />
                                <div>
                                    <p className="text-slate-600 dark:text-slate-400">Perkiraan Pengiriman</p>
                                    <p className="font-medium">{formatDate(order.expected_delivery_date)}</p>
                                </div>
                            </div>
                        )}
                        {order.actual_delivery_date && (
                            <div className="flex items-center gap-3">
                                <IconCalendar size={16} className="text-success-700 dark:text-success-300" />
                                <div>
                                    <p className="text-slate-600 dark:text-slate-400">Pengiriman Aktual</p>
                                    <p className="font-medium text-success-700">{formatDate(order.actual_delivery_date)}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
