// Gerbang tombol simpan modal pembayaran. Aturannya meniru
// validasi simpan yang sudah ada: DP sebagian tunai/non-tunai
// tetap sah, tetapi metode yang dipilih harus benar-benar
// membawa nominal dan pecahan tunai tidak boleh Rp0.
export function paymentSaveState({
    paymentMethod,
    transferDestination = "",
    nonCashAmount = 0,
    payableAmount = 0,
    cashReceivedTotal = 0,
    cashDueAmount = 0,
    totalPaidAmount = 0,
    overDrawerStock = false,
    changeNotExact = false,
    isPay = false,
    cashChangeAmount = 0,
    changeClaimTotal = 0,
}) {
    const blocked = (reason) => ({ disabled: true, reason });

    if (paymentMethod !== "cash" && !transferDestination) {
        return blocked("Pilih metode non-tunai (QRIS, transfer, atau EDC) terlebih dahulu.");
    }
    if (paymentMethod !== "cash" && Number(nonCashAmount || 0) <= 0) {
        return blocked("Isi nominal non-tunai yang benar-benar diterima/dibayarkan. DP sebagian boleh, tidak harus penuh.");
    }
    if (Number(nonCashAmount || 0) > Number(payableAmount || 0)) {
        return blocked("Nominal non-tunai melebihi tagihan. Kurangi nominalnya.");
    }
    if (paymentMethod !== "credit" && Number(cashReceivedTotal || 0) <= 0) {
        return blocked(isPay
            ? "Isi pecahan uang yang diserahkan ke supplier. Jumlah tiap pecahan harus pasti."
            : "Isi pecahan uang yang diterima. Jumlah tiap pecahan harus pasti.");
    }
    if (paymentMethod === "mixed" && Number(cashDueAmount || 0) <= 0) {
        return blocked("Nominal non-tunai sudah menutup seluruh tagihan. Pakai metode Non-Tunai, atau kurangi nominal non-tunai untuk campuran.");
    }
    if (overDrawerStock) {
        return blocked("Pecahan yang diserahkan melebihi stok laci. Periksa jumlah tiap pecahan.");
    }
    if (changeNotExact) {
        return blocked("Kembalian tidak bisa disiapkan pas dari stok laci. Tukar pecahan dulu, minta pecahan lain, atau aktifkan pembulatan manual.");
    }
    if (isPay && Number(cashChangeAmount || 0) > 0 && Number(changeClaimTotal || 0) !== Number(cashChangeAmount || 0)) {
        return blocked("Isi pecahan kembalian fisik dari supplier sampai pas.");
    }
    if (Number(totalPaidAmount || 0) <= 0) {
        return blocked("Belum ada nominal pembayaran yang bisa disimpan.");
    }

    return { disabled: false, reason: "" };
}
