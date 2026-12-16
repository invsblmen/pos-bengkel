// Label dan arah mutasi stok sparepart, satu sumber untuk riwayat stok
// dan detail sparepart. Arah ditentukan selisih stok sesudah-sebelum bila
// tersedia, jadi tipe baru tidak bisa tampil berlawanan dengan angkanya.

export const stockMovementTypes = {
    in: { label: 'Stok Masuk', direction: 'in' },
    out: { label: 'Stok Keluar', direction: 'out' },
    stock_in: { label: 'Stok Masuk', direction: 'in' },
    stock_out: { label: 'Stok Keluar', direction: 'out' },
    adjustment: { label: 'Penyesuaian Stok', direction: null },
    adjustment_in: { label: 'Penyesuaian Stok Naik', direction: 'in' },
    adjustment_out: { label: 'Penyesuaian Stok Turun', direction: 'out' },
    purchase: { label: 'Pembelian Diterima', direction: 'in' },
    purchase_received: { label: 'Pembelian Diterima', direction: 'in' },
    purchase_order_received: { label: 'Pesanan Pembelian Diterima', direction: 'in' },
    purchase_reversal: { label: 'Pembatalan Pembelian', direction: 'out' },
    purchase_order_reversal: { label: 'Pembatalan Pesanan Pembelian', direction: 'out' },
    purchase_return: { label: 'Retur Pembelian', direction: 'out' },
    purchase_correction_in: { label: 'Koreksi Pembelian (Stok Naik)', direction: 'in' },
    purchase_correction_out: { label: 'Koreksi Pembelian (Stok Turun)', direction: 'out' },
    sale: { label: 'Penjualan Sparepart', direction: 'out' },
    sales_order: { label: 'Penjualan Sparepart', direction: 'out' },
    sales_order_reversal: { label: 'Pembatalan Penjualan', direction: 'in' },
    return: { label: 'Retur', direction: 'in' },
    service_order: { label: 'Dipakai Order Service', direction: 'out' },
    service_order_reversal: { label: 'Pembatalan Order Service', direction: 'in' },
    manual_in: { label: 'Stok Masuk Manual', direction: 'in' },
    manual_out: { label: 'Stok Keluar Manual', direction: 'out' },
    warranty: { label: 'Pengganti Garansi', direction: 'out' },
    opname: { label: 'Opname', direction: null },
    reversal: { label: 'Koreksi Pembalik', direction: null },
};

export function stockMovementMeta(movement) {
    const type = stockMovementTypes[movement?.source] || stockMovementTypes[movement?.type];
    const before = Number(movement?.before_stock);
    const after = Number(movement?.after_stock);
    let direction = type?.direction ?? null;

    if (Number.isFinite(before) && Number.isFinite(after) && after !== before) {
        direction = after > before ? 'in' : 'out';
    }

    return {
        label: type?.label ?? 'Mutasi Stok',
        direction,
    };
}
