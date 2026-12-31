// Warna dan nama card pecahan mengikuti kode Stitch "Input
// Pecahan Rupiah" pilihan pemilik, termasuk varian lebih gelap
// untuk strip minus kanan. Hijau Stitch digelapkan minimal
// (#27ae60 ke #1e8449) agar teks putih lolos kontras 4,5:1;
// warna lain persis Stitch. Koin Rp100/Rp200 di luar delapan
// card Stitch memakai pola Perak yang sama agar tidak hilang.
import React from "react";

export const DENOMINATION_TILES = {
    100000: { name: "Merah", backgroundColor: "#d92b3a", color: "#FFFFFF", minusBackgroundColor: "#9c1f2a", minusColor: "#FFFFFF" },
    50000: { name: "Biru", backgroundColor: "#1f7ac0", color: "#FFFFFF", minusBackgroundColor: "#16588a", minusColor: "#FFFFFF" },
    20000: { name: "Hijau", backgroundColor: "#1e8449", color: "#FFFFFF", minusBackgroundColor: "#155e34", minusColor: "#FFFFFF" },
    10000: { name: "Ungu", backgroundColor: "#8e44ad", color: "#FFFFFF", minusBackgroundColor: "#66317d", minusColor: "#FFFFFF" },
    5000: { name: "Cokelat", backgroundColor: "#cf8a3e", color: "#17202B", minusBackgroundColor: "#95632d", minusColor: "#FFFFFF" },
    2000: { name: "Abu-abu", backgroundColor: "#bcc5cd", color: "#17202B", minusBackgroundColor: "#878e94", minusColor: "#17202B" },
    1000: { name: "Kuning", backgroundColor: "#e8d21c", color: "#17202B", minusBackgroundColor: "#a79714", minusColor: "#17202B" },
    500: { name: "Perak", backgroundColor: "#dde3e8", color: "#17202B", minusBackgroundColor: "#9fa3a7", minusColor: "#17202B" },
    200: { name: "Perak", backgroundColor: "#dde3e8", color: "#17202B", minusBackgroundColor: "#9fa3a7", minusColor: "#17202B" },
    100: { name: "Perak", backgroundColor: "#dde3e8", color: "#17202B", minusBackgroundColor: "#9fa3a7", minusColor: "#17202B" },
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
