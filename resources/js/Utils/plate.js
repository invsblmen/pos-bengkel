// Helper nomor polisi bersama. Bentuk ringkas (tanpa spasi/strip)
// dipakai untuk perbandingan dan penyimpanan lokal, bentuk berspasi
// untuk tampilan dan parameter pencarian SDMS yang memintanya.

export function compactPlate(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// "AG3912CH" / "ag-3912-ch" / "AG3912 CH" menjadi "AG 3912 CH".
// Plat belum lengkap atau tidak berpola huruf-angka-huruf dikembalikan
// apa adanya dalam huruf besar, agar pencarian sebagian tetap jalan.
export function formatPlate(value) {
    const match = compactPlate(value).match(/^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/);
    if (!match) return String(value || "").trim().toUpperCase();
    return `${match[1]} ${match[2]} ${match[3]}`;
}
