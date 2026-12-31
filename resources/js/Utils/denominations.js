// Logika pecahan uang bersama untuk DenominationInput dan permukaan kas.
// Satu nilai dibangun dari tile; tidak ada daftar stepper per pecahan.
import { formatCurrency, formatNumber } from "./format.js";

export const MAX_CASH_AMOUNT = 1000000000;
export const MAX_DENOMINATION_QUANTITY = 100000;

export const denominationUnitLabel = (value) => (Number(value) < 1000 ? "keping" : "lembar");

// Terima format Indonesia yang wajar (100000, 100.000, Rp 100.000).
// Desimal, tanda negatif, dan huruf ditolak terang-terangan, bukan
// dibuang diam-diam menjadi angka lain.
export function parseCashInteger(raw, { max = MAX_CASH_AMOUNT, label = "Nominal" } = {}) {
    const text = String(raw ?? "").trim();
    if (text === "") return { value: 0, error: "" };
    const normalized = text.replace(/^rp\.?\s*/i, "").replace(/\s+/g, "");
    if (/^-/.test(normalized)) return { value: null, error: `${label} tidak boleh negatif.` };
    if (normalized.includes(",")) return { value: null, error: `${label} harus bilangan bulat rupiah, tanpa desimal koma.` };
    const typedAfterFormatted = /^\d{1,3}(\.\d{3})*\.\d{4}$/.test(normalized);
    if (!typedAfterFormatted && !/^\d{1,3}(\.\d{3})*$|^\d+$/.test(normalized)) {
        return { value: null, error: `${label} hanya boleh berisi angka dan pemisah ribuan titik.` };
    }
    const value = Number(normalized.replace(/\./g, ""));
    if (!Number.isSafeInteger(value) || value > max) {
        return { value: null, error: `${label} melebihi batas ${formatCurrency(max)}. Periksa lagi isianmu.` };
    }
    return { value, error: "" };
}

export function denominationTotal(denominations, values) {
    return denominations.reduce(
        (total, denomination) => total + denomination.value * Number(values?.[denomination.id] || 0),
        0,
    );
}

export function denominationPieces(denominations, values) {
    return denominations.reduce(
        (total, denomination) => total + Number(values?.[denomination.id] || 0),
        0,
    );
}

export function splitAmount(denominations, amount, useStockLimit = false) {
    let remaining = Math.max(0, Number(amount || 0));
    const breakdown = {};
    [...denominations]
        .sort((left, right) => right.value - left.value)
        .forEach((denomination) => {
            const wanted = Math.floor(remaining / denomination.value);
            const quantity = useStockLimit ? Math.min(wanted, Number(denomination.quantity || 0)) : wanted;
            breakdown[denomination.id] = quantity;
            remaining -= quantity * denomination.value;
        });
    return { breakdown, remaining };
}

// Jumlah satu pecahan dari tile, tombol minus, atau baris koreksi.
// Batas stok laci dan batas 100.000/pecahan ditegakkan di sini agar
// semua permukaan berperilaku sama dan alasannya terbaca.
export function resolveDenominationQuantity(denomination, raw, { limitToStock = false } = {}) {
    const parsed = typeof raw === "number"
        ? {
            value: Math.max(0, raw),
            error: raw > MAX_DENOMINATION_QUANTITY
                ? `Jumlah pecahan melebihi batas ${formatNumber(MAX_DENOMINATION_QUANTITY)}.`
                : "",
        }
        : parseCashInteger(raw, { max: MAX_DENOMINATION_QUANTITY, label: "Jumlah pecahan" });
    if (parsed.error || parsed.value === null) {
        return { quantity: null, error: parsed.error, message: "" };
    }
    let quantity = parsed.value;
    let message = "";
    if (limitToStock && quantity > Number(denomination.quantity || 0)) {
        quantity = Number(denomination.quantity || 0);
        message = `Stok laci ${formatCurrency(denomination.value)} hanya ${formatNumber(quantity)} ${denominationUnitLabel(denomination.value)}. Jumlah disesuaikan ke stok itu.`;
    }
    return { quantity, error: "", message };
}

// Baris koreksi hanya hidup selama pecahan yang sedang
// dikoreksi jumlahnya masih di atas 0. Mengembalikannya ke 0
// lewat minus, koreksi angka, Kosongkan, atau reset konteks
// menutup baris itu, walau pecahan lain masih terpilih.
export function shouldShowDenominationCorrection(denominations, values, selectedId) {
    if (!selectedId) return false;
    const selected = denominations.find(
        (denomination) => Number(denomination.id) === Number(selectedId),
    );
    return Boolean(selected) && Number(values?.[selected.id] || 0) > 0;
}

export function denominationShortLabel(value) {
    const amount = Number(value || 0);
    if (amount >= 1000 && amount % 1000 === 0) return `${formatNumber(amount / 1000)}rb`;
    return formatNumber(amount);
}
