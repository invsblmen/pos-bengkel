// Warna dan nama tile pecahan persis desain Stitch "Input Pecahan
// Rupiah" pilihan pemilik. Koin Rp100/Rp200 di luar delapan tile
// Stitch memakai pola Perak yang sama agar tidak hilang dari data.
import React from "react";

export const DENOMINATION_TILES = {
    100000: { name: "Merah", backgroundColor: "#C81E3A", color: "#FFFFFF" },
    50000: { name: "Biru", backgroundColor: "#1D6FB8", color: "#FFFFFF" },
    20000: { name: "Hijau", backgroundColor: "#0B7A55", color: "#FFFFFF" },
    10000: { name: "Ungu", backgroundColor: "#6D3FA0", color: "#FFFFFF" },
    5000: { name: "Cokelat", backgroundColor: "#D9A066", color: "#2B1A08" },
    2000: { name: "Abu-abu", backgroundColor: "#B7C0CB", color: "#1F2937" },
    1000: { name: "Kuning", backgroundColor: "#F0C400", color: "#1F2937" },
    500: { name: "Perak", backgroundColor: "#D9DEE7", color: "#1F2937" },
    200: { name: "Perak", backgroundColor: "#CBD3DF", color: "#1F2937" },
    100: { name: "Perak", backgroundColor: "#E2E7EF", color: "#1F2937" },
};

export const denominationTileOf = (value) => DENOMINATION_TILES[Number(value)] || DENOMINATION_TILES[500];

// Label baca saja: teks biasa dengan titik warna kecil, bukan blok
// warna penuh, agar panel ringkasan tidak jadi tabel pecahan kedua.
export function DenominationLabel({ value, children, className = "" }) {
    const tile = denominationTileOf(value);
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-bold tabular-nums ${className}`}>
            <span
                aria-hidden="true"
                style={{ backgroundColor: tile.backgroundColor }}
                className="h-2.5 w-2.5 flex-none rounded-full border border-slate-900/15 dark:border-white/25"
            />
            {children}
        </span>
    );
}
