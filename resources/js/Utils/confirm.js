import Swal from 'sweetalert2';

// Konfirmasi bersama pengganti window.confirm() native.
// Lihat AGENTS.md: jangan pakai alert()/confirm() native di halaman baru;
// notifikasi ringan pakai toast, konfirmasi pakai helper ini.
//
// const ok = await confirmAction('Hapus data ini?', { danger: true });
// if (!ok) return;
export async function confirmAction(
    text,
    { title = 'Konfirmasi', confirmText = 'Ya', cancelText = 'Batal', danger = false } = {},
) {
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
    });

    return result.isConfirmed;
}
