// SweetAlert2 dimuat malas saat konfirmasi pertama dibutuhkan,
// bukan di bundle semua halaman (audit UI kasir 31 Des 2026).
let swalPromise = null;
export function loadSwal() {
    swalPromise ??= import('sweetalert2').then((module) => module.default);
    return swalPromise;
}

// Konfirmasi bersama pengganti window.confirm() native.
// Lihat AGENTS.md: jangan pakai alert()/confirm() native di halaman baru;
// notifikasi ringan pakai toast, konfirmasi pakai helper ini.
//
// const ok = await confirmAction('Hapus data ini?', { danger: true });
// if (!ok) return;
export async function confirmAction(
    text,
    { title = 'Konfirmasi', confirmText = 'Ya', cancelText = 'Batal', danger = false, focusCancel = false } = {},
) {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const Swal = await loadSwal();
    const result = await Swal.fire({
        title,
        text,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: danger ? '#e11d48' : '#4f46e5',
        cancelButtonColor: '#64748b',
        confirmButtonText: confirmText,
        cancelButtonText: cancelText,
        reverseButtons: true,
        // Aksi keuangan berisiko: fokus awal ke tombol aman, Escape dan
        // klik luar membatalkan, fokus kembali ke pemicu sesudah dialog.
        focusCancel,
        allowEscapeKey: true,
        allowOutsideClick: true,
        returnFocus: true,
        ...(reducedMotion ? { showClass: { popup: '' }, hideClass: { popup: '' } } : {}),
    });

    return result.isConfirmed;
}
