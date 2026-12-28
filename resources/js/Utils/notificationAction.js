// Satu sumber aksi notifikasi untuk panel lonceng dan halaman Kelola,
// agar tujuan dan labelnya tidak berbeda antarpermukaan. Notifikasi
// garansi membawa sale_id atau service_order_id, jadi aksinya mengikuti
// transaksi sumbernya. tone hanya penanda warna; kelas tampilannya
// dipetakan masing-masing permukaan.
export function getNotificationAction(item) {
    if (item.purchase_id) {
        return { label: 'Lihat Pembelian', href: route('part-purchases.show', item.purchase_id), tone: 'warning' };
    }

    if (item.sale_id) {
        return { label: 'Lihat Penjualan Sparepart', href: route('part-sales.show', item.sale_id), tone: 'success' };
    }

    if (item.service_order_id) {
        return { label: 'Lihat Order Servis', href: route('service-orders.show', item.service_order_id), tone: 'primary' };
    }

    if (item.part_id) {
        return { label: 'Lihat Sparepart', href: route('parts.edit', item.part_id), tone: 'primary' };
    }

    return null;
}
