import React from 'react';
import Modal from '@/Components/Dashboard/Modal';

// Modal ubah status serta retur/koreksi super admin detail pembelian.
// Logika dan state tetap di halaman detail; komponen ini hanya tampilan.
export default function PartPurchaseModals({ purchase, receiveQuantities = {}, setReceiveQuantities, showStatusModal, setShowStatusModal, newStatus, setNewStatus, actualDeliveryDate, setActualDeliveryDate, updating, updateStatus, correctionModal, setCorrectionModal, correctionForm, setCorrectionForm, correctionErrors, submittingCorrection, submitCorrection }) {
    const partiallyReceived = (purchase?.details || []).some((detail) => Number(detail.received_quantity || 0) > 0);
    const receiveTotal = (purchase?.details || []).reduce((sum, detail) => sum + Number(receiveQuantities[detail.id] || 0), 0);
    return (
        <>
                {/* Modal ubah status */}
                <Modal show={showStatusModal} onClose={() => setShowStatusModal(false)} maxWidth="2xl" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                        <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                            <div className="border-b border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-800">
                                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{newStatus === 'received' ? 'Terima Barang' : 'Ubah Status Pembelian'}</h3>
                                {partiallyReceived && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Sudah diterima sebagian. Edit dan pembatalan ditutup; terima sisanya; retur tersedia sesudah penerimaan lengkap.</p>}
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
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="pending">Menunggu</option>
                                        <option value="ordered">Dipesan</option>
                                        <option value="received">Diterima</option>
                                        {!partiallyReceived && <option value="cancelled">Dibatalkan</option>}
                                    </select>
                                </div>
                                {newStatus === 'received' && (
                                    <div className="space-y-4">
                                        <div>
                                            <label htmlFor="purchase-actual-delivery" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                                Tanggal Penerimaan Aktual
                                            </label>
                                            <input
                                                id="purchase-actual-delivery"
                                                type="date" lang="id-ID"
                                                value={actualDeliveryDate}
                                                onChange={(e) => setActualDeliveryDate(e.target.value)}
                                                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            />
                                            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                                                Isi jumlah yang benar-benar datang per item. Sisa tetap ditunggu, stok masuk hanya yang diterima, dan utang supplier hanya dari nilai yang diterima.
                                            </p>
                                        </div>
                                        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div className="grid grid-cols-[minmax(0,1fr)_56px_56px_96px] gap-2 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                                <span>Sparepart</span><span className="text-right">Sudah</span><span className="text-right">Sisa</span><span className="text-right">Terima Kini</span>
                                            </div>
                                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {(purchase?.details || []).map((detail) => {
                                                    const received = Number(detail.received_quantity || 0);
                                                    const remaining = Math.max(0, Number(detail.quantity || 0) - received);
                                                    return (
                                                        <div key={detail.id} className="grid grid-cols-[minmax(0,1fr)_56px_56px_96px] items-center gap-2 px-3 py-2.5">
                                                            <div className="min-w-0">
                                                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">{detail.part?.name || '-'}</p>
                                                                <p className="text-xs text-slate-500 dark:text-slate-400">Pesan {detail.quantity}</p>
                                                            </div>
                                                            <span className="text-right text-sm tabular-nums text-slate-600 dark:text-slate-300">{received}</span>
                                                            <span className="text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{remaining}</span>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                max={remaining}
                                                                step="1"
                                                                value={receiveQuantities[detail.id] ?? remaining}
                                                                onChange={(event) => setReceiveQuantities?.((previous) => ({ ...previous, [detail.id]: event.target.value }))}
                                                                aria-label={`Terima kini ${detail.part?.name || 'sparepart'}`}
                                                                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-right font-semibold tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Total diterima kali ini: <strong className="tabular-nums text-slate-900 dark:text-slate-50">{receiveTotal} unit</strong>. Kosongkan item yang belum datang.</p>
                                    </div>
                                )}
                            </div>
                            <div className="flex justify-end gap-3 border-t border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/60">
                                <button
                                    type="button"
                                    onClick={() => setShowStatusModal(false)}
                                    disabled={updating}
                                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={updateStatus}
                                    disabled={updating || (newStatus === 'received' && receiveTotal <= 0)}
                                    className="min-h-10 rounded-lg px-4 py-2 font-medium text-white shadow-xs transition-colors disabled:opacity-50 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {updating ? 'Menyimpan...' : newStatus === 'received' ? 'Catat Penerimaan' : 'Simpan Status'}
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
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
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
                                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    onClick={submitCorrection}
                                    disabled={submittingCorrection || correctionForm.reason.trim() === '' || correctionForm.quantity === ''}
                                    className="min-h-10 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    {submittingCorrection ? 'Menyimpan...' : correctionModal.mode === 'return' ? 'Catat Retur' : 'Simpan Koreksi'}
                                </button>
                            </div>
                        </div>
                    )}
                </Modal>
        </>
    );
}
