import React from "react";

// Aksen warna khas pecahan rupiah agar kasir mengenali nominal sekilas.
// Warna hanya pendamping: label nominal teks selalu tampil, input tetap
// netral, dan latar semantik (berubah/melebihi stok) tidak ditimpa.
const ACCENTS = {
    100000: { strip: "#b91c1c", chip: "#fee2e2", text: "#7f1d1d", label: "100rb" },
    50000: { strip: "#1d4ed8", chip: "#dbeafe", text: "#1e3a8a", label: "50rb" },
    20000: { strip: "#15803d", chip: "#dcfce7", text: "#14532d", label: "20rb" },
    10000: { strip: "#7e22ce", chip: "#f3e8ff", text: "#581c87", label: "10rb" },
    5000: { strip: "#92400e", chip: "#fef3c7", text: "#78350f", label: "5rb" },
    2000: { strip: "#64748b", chip: "#e2e8f0", text: "#334155", label: "2rb" },
    1000: { strip: "#65a30d", chip: "#ecfccb", text: "#365314", label: "1rb" },
    500: { strip: "#94a3b8", chip: "#f1f5f9", text: "#334155", label: "500" },
    200: { strip: "#a8a29e", chip: "#f5f5f4", text: "#44403c", label: "200" },
    100: { strip: "#b45309", chip: "#fef3c7", text: "#78350f", label: "100" },
};

const FALLBACK = { strip: "#94a3b8", chip: "#f1f5f9", text: "#334155", label: "" };

export const denominationAccent = (value) => ACCENTS[Number(value)] || FALLBACK;

// Strip kiri 4px + variabel latar tipis untuk fokus/terisi
// (kelas .denom-accent-row di app.css). `filled` memberi latar tipis
// permanen; lewati bila baris sudah berlatar semantik.
export function denominationRowStyle(value, filled = false) {
    const accent = denominationAccent(value);
    return {
        boxShadow: `inset 4px 0 0 ${accent.strip}`,
        "--denom-tint": `${accent.strip}14`,
        ...(filled ? { backgroundColor: `${accent.strip}0d` } : {}),
    };
}

export function DenominationChip({ value }) {
    const accent = denominationAccent(value);
    if (!accent.label) return null;
    return (
        <span
            aria-hidden="true"
            className="inline-flex flex-none items-center rounded px-1.5 py-px text-[11px] font-bold tabular-nums"
            style={{ backgroundColor: accent.chip, color: accent.text, boxShadow: `inset 0 0 0 1px ${accent.strip}55` }}
        >
            {accent.label}
        </span>
    );
}
