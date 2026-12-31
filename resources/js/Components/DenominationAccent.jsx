// Aksen warna khas pecahan rupiah agar kasir mengenali nominal sekilas.
// Warna hanya pendamping: label nominal teks yang sudah ada tetap satu-
// satunya penyebutan nominal (tanpa chip dobel), input tetap netral, dan
// latar semantik (berubah/melebihi stok) tidak ditimpa.
const STRIPS = {
    100000: "#b91c1c",
    50000: "#1d4ed8",
    20000: "#15803d",
    10000: "#7e22ce",
    5000: "#92400e",
    2000: "#64748b",
    1000: "#65a30d",
    500: "#94a3b8",
    200: "#a8a29e",
    100: "#b45309",
};

// Strip kiri 4px + variabel latar tipis untuk fokus/terisi
// (kelas .denom-accent-row di app.css). `filled` memberi latar tipis
// permanen; lewati bila baris sudah berlatar semantik.
export function denominationRowStyle(value, filled = false) {
    const strip = STRIPS[Number(value)] || "#94a3b8";
    return {
        boxShadow: `inset 4px 0 0 ${strip}`,
        "--denom-tint": `${strip}14`,
        ...(filled ? { backgroundColor: `${strip}0d` } : {}),
    };
}
