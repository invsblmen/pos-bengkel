// Tile pecahan uang adopsi desain Stitch "Input Pecahan Rupiah"
// pilihan pemilik: tile warna penuh identitas BI TE 2022, nama warna
// kecil uppercase, nominal bold, garis perforasi kiri, watermark
// lingkaran +1. Tile adalah tombol tambah satu lembar/keping;
// koreksi jumlah tetap lewat stepper/input yang sudah ada.
import React from "react";
import { formatCurrency } from "@/Utils/format";

const TILES = {
    100000: { name: "Merah", backgroundColor: "#C81E3A", color: "#FFFFFF" },
    50000: { name: "Biru", backgroundColor: "#1D6FB8", color: "#FFFFFF" },
    20000: { name: "Hijau", backgroundColor: "#0B7A55", color: "#FFFFFF" },
    10000: { name: "Ungu", backgroundColor: "#6D4C9F", color: "#FFFFFF" },
    5000: { name: "Oranye", backgroundColor: "#B45309", color: "#FFFFFF" },
    2000: { name: "Abu-abu", backgroundColor: "#5B6B7C", color: "#FFFFFF" },
    1000: { name: "Kuning", backgroundColor: "#E3B505", color: "#1F2937" },
    500: { name: "Perak", backgroundColor: "#C7CEDA", color: "#1F2937" },
    200: { name: "Perak", backgroundColor: "#B9C2D0", color: "#1F2937" },
    100: { name: "Perak", backgroundColor: "#D3D9E2", color: "#1F2937" },
};

const tileOf = (value) => TILES[Number(value)] || TILES[500];

export function DenominationTile({ value, quantity = 0, onAdd, disabled = false, className = "" }) {
    const tile = tileOf(value);
    const darkText = tile.color !== "#FFFFFF";
    return (
        <button
            type="button"
            onClick={onAdd}
            disabled={disabled}
            aria-label={`Tambah satu pecahan ${formatCurrency(value)}`}
            style={{ backgroundColor: tile.backgroundColor, color: tile.color }}
            className={`relative min-h-14 w-full cursor-pointer overflow-hidden rounded-xl py-2 pl-6 pr-3 text-left shadow-xs transition hover:brightness-105 focus:outline-hidden focus:ring-2 focus:ring-primary-500/50 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:focus:ring-offset-slate-900 ${className}`}
        >
            <span
                aria-hidden="true"
                className={`absolute bottom-1.5 left-2.5 top-1.5 border-l border-dashed ${darkText ? "border-slate-900/30" : "border-white/50"}`}
            />
            <span className="block text-[10px] font-bold uppercase tracking-wider opacity-90">{tile.name}</span>
            <span className="block text-[15px] font-extrabold leading-5 tabular-nums">{formatCurrency(value)}</span>
            {quantity > 0 && (
                <span className={`absolute right-2 top-2 rounded-full px-1.5 py-px text-[11px] font-bold tabular-nums ${darkText ? "bg-slate-900/15" : "bg-white/25"}`}>
                    ×{quantity}
                </span>
            )}
            <span
                aria-hidden="true"
                className={`absolute -bottom-3 -right-2 flex h-10 w-10 items-start justify-center rounded-full pt-1 text-xs font-extrabold ${darkText ? "bg-slate-900/10" : "bg-white/20"}`}
            >
                +1
            </span>
        </button>
    );
}

// Label nominal ringkas berwarna penuh untuk permukaan baca saja
// (tabel Isi Laci, baris Cocokkan) yang bukan pemilih.
export function DenominationLabel({ value, children, className = "" }) {
    const tile = tileOf(value);
    return (
        <span
            style={{ backgroundColor: tile.backgroundColor, color: tile.color }}
            className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 font-bold tabular-nums ${className}`}
        >
            {children}
        </span>
    );
}
