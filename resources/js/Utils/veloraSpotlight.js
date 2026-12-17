// Spotlight pointer untuk tile interaktif: menulis variabel CSS
// langsung ke elemen (tanpa state React per gerakan) dan mati total
// pada prefers-reduced-motion, kembali ke sorot statis di tengah.
let frame = null;

export function handleSpotlightMove(event) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
        el.style.setProperty("--spot-x", `${x}px`);
        el.style.setProperty("--spot-y", `${y}px`);
    });
}
