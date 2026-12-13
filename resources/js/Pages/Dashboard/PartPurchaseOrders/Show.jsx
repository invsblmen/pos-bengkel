import React, { useEffect } from 'react';
import { Head, useForm, Link } from '@inertiajs/react';
import { IconArrowLeft, IconCalendar, IconUser, IconTruck, IconClipboardCheck } from '@tabler/icons-react';
import { toDisplayDate } from '@/Utils/datetime';
import { formatCurrency } from '@/Utils/format';

const statusColors = {
    pending: 'bg-warning-100 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-300 dark:border-warning-800',
    approved: 'bg-primary-100 text-primary-700 border-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:border-primary-800',
    received: 'bg-success-100 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-800',
    cancelled: 'bg-danger-100 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-300 dark:border-danger-800',
};

const statusLabels = {
    pending: 'Menunggu',
    approved: 'Disetujui',
    received: 'Diterima',
    cancelled: 'Dibatalkan',
};

export default function Show({ order }) {
    const { data, setData, post, processing } = useForm({
        status: order.status,
        actual_delivery_date: order.actual_delivery_date || '',
    });

    useEffect(() => {
        setData('status', order.status);
        setData('actual_delivery_date', order.actual_delivery_date || '');
    }, [order.status, order.actual_delivery_date]);


    const formatDate = (dateString) => (dateString ? toDisplayDate(dateString) : '-');

    const handleStatusUpdate = (e) => {
        e.preventDefault();
        post(route('part-purchase-orders.update-status', order.id));
    };

    return (
        <>
            <Head title={`PO ${order.po_number}`} />
            <div className="p-6">
                {/* Header halaman */}
                <div className="flex items-center gap-4 mb-6">
                    <Link href={route('part-purchase-orders.index')} aria-label="Kembali" title="Kembali" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                        <IconArrowLeft size={20} />
                    </Link>
                    <div className="flex-1">
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{order.po_number}</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Detail Purchase Order</p>
                    </div>
                    <span className={`inline-flex items-center px-4 py-2 rounded-md text-sm font-medium border ${statusColors[order.status]}`}>
                        {statusLabels[order.status]}
                    </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Kolom kiri */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Kartu info */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        <IconTruck size={20} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Supplier</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{order.supplier?.name}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        <IconCalendar size={20} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Tanggal PO</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{formatDate(order.po_date)}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="w-10 h-10 rounded-lg bg-success-50 dark:bg-success-950/40 flex items-center justify-center">
                                        <IconClipboardCheck size={20} className="text-success-700 dark:text-success-300" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Total</p>
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(order.total_amount)}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Item Table */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                            <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Order Item</h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                        <tr>
                                            <th scope="col" className="text-left py-3 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Part</th>
                                            <th scope="col" className="text-right py-3 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Jumlah</th>
                                            <th scope="col" className="text-right py-3 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Harga Satuan</th>
                                            <th scope="col" className="text-right py-3 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {order.details?.map((detail) => (
                                            <tr key={detail.id}>
                                                <td className="py-3 px-6 text-sm text-slate-700 dark:text-slate-300">{detail.part?.name}</td>
                                                <td className="py-3 px-6 text-sm text-right tabular-nums text-slate-700 dark:text-slate-300">{detail.quantity}</td>
                                                <td className="py-3 px-6 text-sm text-right tabular-nums text-slate-700 dark:text-slate-300">{formatCurrency(detail.unit_price)}</td>
                                                <td className="py-3 px-6 text-sm text-right tabular-nums font-medium text-slate-900 dark:text-slate-50">{formatCurrency(detail.subtotal)}</td>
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
                        </div>

                        {/* Ringkasan harga */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Ringkasan Harga</h2>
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

                        {/* Catatan */}
                        {order.notes && (
                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-3">Catatan</h2>
                                <p className="text-sm text-slate-600 whitespace-pre-wrap">{order.notes}</p>
                            </div>
                        )}
                    </div>

                    {/* Right Column - Status Update & Linimasa */}
                    <div className="space-y-6">
                        {/* Form status */}
                        {order.status !== 'cancelled' && (
                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Perbarui Status</h2>
                                <form onSubmit={handleStatusUpdate} className="space-y-4">
                                    <div>
                                        <label htmlFor="field-show-1" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Status</label>
                                        <select id="field-show-1"
                                            value={data.status}
                                            onChange={(e) => setData('status', e.target.value)}
                                            className="w-full h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        >
                                            <option value="pending">Menunggu</option>
                                            <option value="approved">Disetujui</option>
                                            <option value="received">Diterima</option>
                                            <option value="cancelled">Dibatalkan</option>
                                        </select>
                                    </div>

                                    {data.status === 'received' && (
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
                                        className="w-full py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white transition-colors disabled:opacity-50 font-medium"
                                    >
                                        {processing ? 'Memperbarui...' : 'Perbarui Status'}
                                    </button>
                                </form>
                            </div>
                        )}

                        {/* Linimasa */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Linimasa</h2>
                            <div className="space-y-4">
                                <div className="flex gap-3">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center flex-shrink-0">
                                        <IconCalendar size={16} className="text-slate-600" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-slate-900 dark:text-slate-50">PO Dibuat</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(order.created_at)}</p>
                                    </div>
                                </div>

                                {order.expected_delivery_date && (
                                    <div className="flex gap-3">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-950/40 items-center justify-center flex-shrink-0">
                                            <IconTruck size={16} className="text-slate-600 dark:text-slate-300" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">Perkiraan Pengiriman</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(order.expected_delivery_date)}</p>
                                        </div>
                                    </div>
                                )}

                                {order.actual_delivery_date && (
                                    <div className="flex gap-3">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success-100 dark:bg-success-950/40 items-center justify-center flex-shrink-0">
                                            <IconClipboardCheck size={16} className="text-success-700 dark:text-success-300" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">Terkirim</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(order.actual_delivery_date)}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
