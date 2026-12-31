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

// Konfirmasi aksi sensitif dengan alasan wajib (audit log).
// Mengembalikan teks alasan tertrim, atau null bila dibatalkan.
// Alasan dikirim pemanggil sebagai audit_reason.
export async function confirmWithReason(
    text,
    { title = 'Konfirmasi', confirmText = 'Ya', cancelText = 'Batal', danger = false, placeholder = 'Tulis alasan tindakan ini' } = {},
) {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const Swal = await loadSwal();
    const result = await Swal.fire({
        title,
        text,
        icon: 'warning',
        input: 'textarea',
        inputLabel: 'Alasan tindakan (wajib, tercatat di audit log)',
        inputPlaceholder: placeholder,
        inputAttributes: { maxlength: 500, 'aria-label': 'Alasan tindakan' },
        showCancelButton: true,
        confirmButtonColor: danger ? '#e11d48' : '#4f46e5',
        cancelButtonColor: '#64748b',
        confirmButtonText: confirmText,
        cancelButtonText: cancelText,
        reverseButtons: true,
        focusCancel: true,
        allowEscapeKey: true,
        allowOutsideClick: true,
        returnFocus: true,
        inputValidator: (value) => (!value?.trim() ? 'Alasan wajib diisi untuk tindakan ini.' : undefined),
        ...(reducedMotion ? { showClass: { popup: '' }, hideClass: { popup: '' } } : {}),
    });

    return result.isConfirmed ? result.value.trim() : null;
}
