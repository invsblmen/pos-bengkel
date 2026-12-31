// Label nominal pecahan sebagai chip kombinasi border dan latar warna
// sampel lembaran emisi 2022 agar kasir mengenali nominal sekilas:
// latar tint pucat dari hex sampel, border 1px hex sampel yang
// digelapkan, teks nominal gelap kontras di terang maupun gelap.
// Chip menggantikan label teks (bukan tambahan di sampingnya), tanpa
// strip; input tetap netral dan latar semantik baris (berubah/
// melebihi stok) tidak ditimpa.
const CHIPS = {
    100000: { backgroundColor: "#EAC9CF", borderColor: "#894753" },
    50000: { backgroundColor: "#CDDFE7", borderColor: "#4F7383" },
    20000: { backgroundColor: "#D2EBDA", borderColor: "#598A68" },
    10000: { backgroundColor: "#C8C4D2", borderColor: "#453D58" },
    5000: { backgroundColor: "#EFDECF", borderColor: "#927153" },
    2000: { backgroundColor: "#BFC4C7", borderColor: "#323C42" },
    1000: { backgroundColor: "#F0EDD0", borderColor: "#948F55" },
    500: { backgroundColor: "#DCDFE2", borderColor: "#6C7279" },
    200: { backgroundColor: "#D7DBDF", borderColor: "#636B73" },
    100: { backgroundColor: "#E1E3E6", borderColor: "#767B81" },
};

export function DenominationChip({ value, children, className = "" }) {
    const chip = CHIPS[Number(value)] || CHIPS[500];
    return (
        <span
            style={chip}
            className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 font-bold tabular-nums text-slate-900 ${className}`}
        >
            {children}
        </span>
    );
}
