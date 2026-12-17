import { useEffect, useState } from "react";

// Logika buka/tutup Command Palette bersama DashboardLayout dan
// ServiceOrderLayout: Cmd+K / Ctrl+K membuka palet pencarian global
// dari mana saja, termasuk saat mengetik di formulir; Alt+S
// diarahkan ke palet yang sama lewat event dari
// useKeyboardShortcuts. Escape dan pengembalian fokus ditangani
// Modal di dalam CommandPalette, isian formulir tidak disentuh.
export default function useCommandPalette() {
    const [paletteOpen, setPaletteOpen] = useState(false);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setPaletteOpen((previous) => !previous);
            }
        };
        const openPalette = () => setPaletteOpen(true);
        window.addEventListener("keydown", handleKeyDown);
        window.addEventListener("open-command-palette", openPalette);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("open-command-palette", openPalette);
        };
    }, []);

    return {
        paletteOpen,
        openPalette: () => setPaletteOpen(true),
        closePalette: () => setPaletteOpen(false),
    };
}
