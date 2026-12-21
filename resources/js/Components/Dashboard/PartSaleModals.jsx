import React from 'react';
import Modal from '@/Components/Dashboard/Modal';
import { IconEdit, IconCheck, IconX } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';

// Modal ubah status dan pilihan cetak detail penjualan sparepart.
export default function PartSaleModals({ showStatusModal, setShowStatusModal, newStatus, setNewStatus, cancellationReason, setCancellationReason, sale, statusLabel, statusTransitions, grandTotal, minimumDownPaymentReminder, updatingStatus, updateStatus, showPrintModal, setShowPrintModal, doPrint }) {
    return (
        <>
            <Modal show={showStatusModal} onClose={() => setShowStatusModal(false)} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-5 dark:border-slate-700 dark:bg-slate-800">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconEdit size={20} />
                            </div>
                            <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Ubah Status</h3>
                        </div>
                        <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowStatusModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            <IconX size={20} />
                        </button>
                    </div>
                    <div className="space-y-4 p-6">
                        <div>
                            <label htmlFor="sale-new-status" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Status Baru</label>
                            <select id="sale-new-status" value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                <option value={sale.status}>{statusLabel[sale.status] || sale.status} (sekarang)</option>
                                {(statusTransitions[sale.status] || []).map((status) => (
                                    <option key={status} value={status}>{statusLabel[status]}</option>
                                ))}
                            </select>
                            {newStatus === 'waiting_stock' && grandTotal > 0 && (
                                <p className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
                                    Pengingat pemesanan: DP disarankan minimal {formatCurrency(minimumDownPaymentReminder)} (50% dari total). Reservasi parsial ditahan untuk pelanggan ini dan antrean tertua didahulukan.
                                </p>
                            )}
                            {newStatus === 'completed' && (
                                <p className="mt-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-xs leading-5 text-primary-800 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300">
                                    Selesai berarti barang sudah diserahkan. Boleh belum lunas; sisa menjadi piutang dan garansi mulai dari serah terima ini.
                                </p>
                            )}
                        </div>
                        {newStatus === 'cancelled' && (
                            <div>
                                <label htmlFor="sale-cancellation-reason" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Alasan Pembatalan</label>
                                <textarea id="sale-cancellation-reason" rows="3" maxLength="1000" value={cancellationReason || ''} onChange={(e) => setCancellationReason?.(e.target.value)} placeholder="Contoh: pelanggan membatalkan pesanan" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" />
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Reservasi dilepas, pembayaran dibalik, dan kuota voucher kembali.</p>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-5 dark:border-slate-800 dark:bg-slate-900/60">
                        <button type="button" onClick={() => setShowStatusModal(false)} className="min-h-10 rounded-lg border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                        <button type="button" onClick={updateStatus} disabled={updatingStatus} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-70 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            {updatingStatus ? 'Menyimpan...' : <><IconCheck size={18} /> Simpan</>}
                        </button>
                    </div>
                </div>
            </Modal>

            <Modal show={showPrintModal} onClose={() => setShowPrintModal(false)} maxWidth="lg" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-5 dark:border-slate-700 dark:bg-slate-800">
                        <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pilih Format Cetak</h3>
                        <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowPrintModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                            <IconX size={20} />
                        </button>
                    </div>
                    <div className="space-y-4 p-6">
                        <div className="grid gap-3">
                            <button type="button" onClick={() => doPrint('invoice', 'a4')} className="w-full rounded-lg border border-slate-200 p-4 text-left hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                <p className="font-semibold text-slate-900 dark:text-slate-50">Invoice A4</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Tata letak lengkap untuk administrasi</p>
                            </button>
                            <button type="button" onClick={() => doPrint('pos', '80mm')} className="w-full rounded-lg border border-slate-200 p-4 text-left hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 80mm</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 80mm</p>
                            </button>
                            <button type="button" onClick={() => doPrint('pos', '58mm')} className="w-full rounded-lg border border-slate-200 p-4 text-left hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 58mm</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 58mm</p>
                            </button>
                        </div>
                    </div>
                </div>
            </Modal>
        </>
    );
}
