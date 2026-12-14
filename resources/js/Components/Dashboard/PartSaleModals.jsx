import React from 'react';
import Modal from '@/Components/Dashboard/Modal';
import { IconEdit, IconCheck, IconX } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';

// Modal ubah status dan pilihan cetak detail penjualan sparepart.
// Logika dan state tetap di halaman detail; komponen ini hanya tampilan.
export default function PartSaleModals({ showStatusModal, setShowStatusModal, newStatus, setNewStatus, sale, statusLabel, statusTransitions, grandTotal, minimumDownPaymentReminder, updatingStatus, updateStatus, showPrintModal, setShowPrintModal, doPrint }) {
    return (
        <>
                {/* Modal ubah status */}
                <Modal show={showStatusModal} onClose={() => setShowStatusModal(false)} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-md rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        <IconEdit size={20} className="text-slate-600 dark:text-slate-300" />
                                    </div>
                                    <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Ubah Status</h3>
                                </div>
                                <button
                                    type="button"
                                    aria-label="Tutup"
                                    title="Tutup"
                                    onClick={() => setShowStatusModal(false)}
                                    className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors duration-150"
                                >
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label htmlFor="sale-new-status" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Status Baru
                                    </label>
                                    <select
                                        id="sale-new-status"
                                        value={newStatus}
                                        onChange={(e) => setNewStatus(e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors"
                                    >
                                        <option value={sale.status}>{statusLabel[sale.status] || sale.status} (sekarang)</option>
                                        {(statusTransitions[sale.status] || []).map((status) => (
                                            <option key={status} value={status}>{statusLabel[status]}</option>
                                        ))}
                                    </select>
                                    {newStatus === 'waiting_stock' && grandTotal > 0 && (
                                        <p className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
                                            Pengingat pemesanan: DP disarankan minimal {formatCurrency(minimumDownPaymentReminder)} (50% dari total).
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3 px-6 py-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                                <button
                                    type="button"
                                    onClick={() => setShowStatusModal(false)}
                                    className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={updateStatus}
                                    disabled={updatingStatus}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-70 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {updatingStatus ? (
                                        <>
                                            <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            Menyimpan...
                                                {/* Modal pilihan cetak */}
                <Modal show={showPrintModal} onClose={() => setShowPrintModal(false)} maxWidth="lg" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-lg rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pilih Format Cetak</h3>
                                <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowPrintModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="grid gap-3">
                                    <button type="button" onClick={() => doPrint('invoice', 'a4')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">Invoice A4</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Tata letak lengkap untuk administrasi</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '80mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 80mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 80mm</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '58mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 58mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 58mm</p>
                                    </button>
                                </div>
                            </div>
                        </div>
                </Modal>
        </>
                                    ) : (
                                        <>
                                            <IconCheck size={18} /> Simpan
                                                {/* Modal pilihan cetak */}
                <Modal show={showPrintModal} onClose={() => setShowPrintModal(false)} maxWidth="lg" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-lg rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pilih Format Cetak</h3>
                                <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowPrintModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="grid gap-3">
                                    <button type="button" onClick={() => doPrint('invoice', 'a4')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">Invoice A4</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Tata letak lengkap untuk administrasi</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '80mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 80mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 80mm</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '58mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 58mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 58mm</p>
                                    </button>
                                </div>
                            </div>
                        </div>
                </Modal>
        </>
                                    )}
                                </button>
                            </div>
                        </div>
                </Modal>
                {/* Modal pilihan cetak */}
                <Modal show={showPrintModal} onClose={() => setShowPrintModal(false)} maxWidth="lg" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-lg rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 motion-safe:animate-slide-up">
                            <div className="px-6 py-5 flex items-center justify-between bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Pilih Format Cetak</h3>
                                <button type="button" aria-label="Tutup" title="Tutup" onClick={() => setShowPrintModal(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                                    <IconX size={20} />
                                </button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="grid gap-3">
                                    <button type="button" onClick={() => doPrint('invoice', 'a4')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">Invoice A4</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Tata letak lengkap untuk administrasi</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '80mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">POS Thermal 80mm</p>
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Struk kasir ukuran 80mm</p>
                                    </button>
                                    <button type="button" onClick={() => doPrint('pos', '58mm')} className="w-full text-left p-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-800">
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
