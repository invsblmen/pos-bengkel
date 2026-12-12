# Instruksi GitHub Copilot — pos-bengkel

Baca dan ikuti [AGENTS.md](../AGENTS.md) sebagai acuan utama konvensi
project ini, dan [DESIGN.md](../DESIGN.md) untuk semua keputusan tampilan.
Ringkasan aturan yang paling sering dilanggar agent:

- Ini Laravel 13 + React 19 + Inertia 3 + Tailwind 3. Bukan SPA Vite
  terpisah; data dan routing datang dari Laravel, URL di frontend selalu
  lewat `route()` (Ziggy), jangan hardcode `/dashboard/...`.
- Setiap route dashboard: `->name('modul.aksi')` +
  `middleware('permission:modul-aksi')`. Permission baru wajib masuk
  `PermissionSeeder` di commit yang sama (tanpa itu semua user kena 403,
  termasuk super-admin).
- Validasi inline `$request->validate()` berpesan Bahasa Indonesia;
  kegagalan bisnis lewat `ValidationException::withMessages()`.
- Respons JSON satu bentuk: `{ success, message?, data? }`. Jangan pakai
  kunci `ok`.
- Logika uang/stok/transaksi di `app/Services/`, transaksi memakai
  closure `DB::transaction(...)`. Jangan hitung uang di controller.
- Frontend: form pakai `useForm`, JSON pakai `axios` (bukan `fetch`),
  notifikasi pakai toast/SweetAlert2 (bukan `alert`/`confirm`), format
  uang/tanggal jangan definisikan `formatCurrency` lokal baru — pakai
  definisi yang sudah ada di modul terdekat sampai helper bersama
  `resources/js/Utils/format.js` dibuat.
- Tampilan: slate + indigo, radius xl/2xl, ikon Tabler, pasangan `dark:`
  selalu. Jangan meniru komponen warisan Breeze abu-abu.
- Area sensitif: allowlist proxy SDMS dan webhook WhatsApp tidak diubah
  tanpa instruksi eksplisit pemilik. GOWA ada di luar repo; jangan
  tambahkan kode Go.
- Jangan commit `.env`/kredensial/data pelanggan. Jangan tambah
  dependency tanpa persetujuan. Perubahan sekecil mungkin sesuai tugas.
- Selesai berarti: test modul terkait dijalankan dan lolos,
  `npm run build` lolos, dan langkah manual pemilik (migrate/seeder/
  `.env`) disebutkan di ringkasan PR.
