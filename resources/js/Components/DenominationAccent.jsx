// Warna dan nama tile pecahan mengikuti identitas Stitch "Input
// Pecahan Rupiah" pilihan pemilik, saturasinya diperkuat agar
// Perak/Abu-abu/Cokelat tidak mirip sekilas. Kontras teks tiap
// tile minimal 4,5:1. Koin Rp100/Rp200 di luar delapan tile
// Stitch memakai pola Perak yang sama agar tidak hilang dari data.
import React from "react";

export const DENOMINATION_TILES = {
    100000: { name: "Merah", backgroundColor: "#C81E3A", color: "#FFFFFF" },
    50000: { name: "Biru", backgroundColor: "#1D6FB8", color: "#FFFFFF" },
    20000: { name: "Hijau", backgroundColor: "#0B7A55", color: "#FFFFFF" },
    10000: { name: "Ungu", backgroundColor: "#6D3FA0", color: "#FFFFFF" },
    5000: { name: "Cokelat", backgroundColor: "#C47F3D", color: "#241203" },
    2000: { name: "Abu-abu", backgroundColor: "#8FA3B8", color: "#17202B" },
    1000: { name: "Kuning", backgroundColor: "#E8B400", color: "#17202B" },
    500: { name: "Perak", backgroundColor: "#AFC2D6", color: "#17202B" },
    200: { name: "Perak", backgroundColor: "#B9C7D8", color: "#17202B" },
    100: { name: "Perak", backgroundColor: "#C7D2E0", color: "#17202B" },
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
