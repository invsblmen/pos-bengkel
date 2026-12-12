// Helper format bersama — satu-satunya tempat format uang/angka didefinisikan.
// Lihat AGENTS.md: jangan mendefinisikan formatCurrency/formatPrice lokal
// baru di halaman/komponen; impor dari sini. Helper tanggal ada di
// Utils/datetime.js (toDisplayDate, toDisplayDateTime, dll.).

const currencyFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
});

// "Rp 1.500.000" — nilai null/undefined/NaN diperlakukan sebagai 0,
// mengikuti perilaku mayoritas definisi lokal lama.
export function formatCurrency(value) {
    return currencyFormatter.format(Number(value) || 0);
}

// Alias historis; perilaku identik dengan formatCurrency.
export const formatPrice = formatCurrency;
export const formatRupiah = formatCurrency;

// "1.500.000" tanpa simbol mata uang (stok, jumlah, kilometer, dll.).
export function formatNumber(value) {
    return numberFormatter.format(Number(value) || 0);
}
