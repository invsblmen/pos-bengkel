import { compactPlate } from "./plate.js";

// Helper murni pencarian penerimaan cepat: kunci dan umur cache SDMS,
// penggabungan kandidat yang baru diperkaya pemiliknya, dan teks status
// per sumber. Dipisah dari komponen agar urutan keadaannya bisa diuji
// tanpa menjalankan UI.

// Hasil SDMS yang sudah diperkaya boleh dipakai ulang sebentar untuk
// query yang sama; hasil lokal tidak pernah di-cache agar status order
// aktif tidak basi.
export const SDMS_CACHE_TTL_MS = 60000;

export const sdmsCacheKey = (kind, query) => {
    if (kind === "plate") return `plate:${compactPlate(query)}`;
    if (kind === "name") return `name:${String(query || "").trim().toLowerCase().replace(/\s+/g, " ")}`;
    return null;
};

export const readSdmsCache = (cache, key, now = Date.now()) => {
    if (!key) return null;
    const entry = cache.get(key);
    if (!entry) return null;
    if (now - entry.at >= SDMS_CACHE_TTL_MS) {
        cache.delete(key);
        return null;
    }
    return entry;
};

export const writeSdmsCache = (cache, key, entry, now = Date.now()) => {
    if (key) cache.set(key, { ...entry, at: now });
};

// Kartu yang sama diperkaya di tempatnya; kandidat lain tidak berubah.
export const mergeEnrichedCandidate = (sdmsResults, index, candidate) =>
    sdmsResults.map((item, itemIndex) => (itemIndex === index ? candidate : item));

// Status menyebut sumber yang masih berjalan, supaya hasil lokal yang
// sudah bisa dipilih tidak tertutup kesan harus menunggu SDMS.
export const intakeStatusText = ({
    localSearching,
    sdmsSearching,
    searched,
    totalCount,
    localCount,
    localFailed,
    hasError,
}) => {
    if (localSearching && sdmsSearching) return "Mencari data lokal dan SDMS...";
    if (localSearching) return "Mencari data lokal...";
    if (sdmsSearching) {
        if (localCount > 0) return "Hasil data lokal sudah bisa dipilih, SDMS masih dicari...";
        if (localFailed) return "SDMS masih dicari...";
        return "Data lokal tidak ditemukan, SDMS masih dicari...";
    }
    if (!searched) return "";
    if (totalCount > 0) {
        return `${totalCount} hasil ditemukan. Pilih satu untuk mengisi formulir, atau isi manual di bawah.`;
    }
    return hasError
        ? "Pencarian belum membuahkan hasil. Isi manual di bawah, data baru akan tersimpan sebagai data lokal."
        : "Tidak ditemukan. Isi manual di bawah, data baru akan tersimpan sebagai data lokal.";
};
