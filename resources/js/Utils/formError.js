// Pindah fokus ke field error pertama sesudah submit gagal.
// Tunggu render error selesai agar aria-invalid sudah ada di DOM.
export function focusFirstError() {
    requestAnimationFrame(() => {
        const field = document.querySelector('[aria-invalid="true"]');
        if (!field) return;
        field.scrollIntoView({ block: 'center', behavior: 'smooth' });
        field.focus({ preventScroll: true });
    });
}
