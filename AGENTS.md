# AGENTS.md — Panduan Agent & Kontributor pos-bengkel

Dokumen ini adalah acuan bersama untuk semua agent AI (GitHub Copilot,
Muse, Hermes, dll.) dan kontributor manusia yang bekerja di repo ini.
Tujuannya satu: siapa pun yang mengerjakan fitur berikutnya menulisnya
dengan cara yang sama seperti fitur sebelumnya. Baca dokumen ini dan
[DESIGN.md](DESIGN.md) sebelum mengubah kode.

## Tentang project

pos-bengkel adalah aplikasi POS dan manajemen operasional bengkel motor:
service order, sparepart & stok, pembelian/penjualan sparepart,
appointment, kas, laporan, role/permission, integrasi WhatsApp, dan
integrasi SDMS (sistem dealer Honda) lewat proxy.

- Backend: Laravel 13, PHP ^8.3 (runtime efektif 8.4), spatie/laravel-permission,
  Sanctum, Ziggy, PhpSpreadsheet.
- Frontend: React 19 + Inertia 3 + Tailwind CSS 4, ikon Tabler,
  toast react-hot-toast, konfirmasi SweetAlert2, grafik Chart.js.
  Ini aplikasi Inertia, BUKAN SPA Vite terpisah — routing dan data
  props datang dari Laravel.
- Dijalankan lokal oleh pemilik memakai Laravel Herd (HTTPS). Tidak ada
  deployment publik; jangan mengasumsikan server produksi.
- Bahasa antarmuka dan pesan pengguna: Bahasa Indonesia.

## Aturan emas

1. Ikuti pola yang sudah hidup di modul terdekat. Kalau ragu antara dua
   pola, pilih yang disebut dokumen ini; jangan menciptakan pola ketiga.
2. Perubahan sekecil mungkin untuk tugasnya. Jangan refactor file di luar
   lingkup tugas, jangan mengganti nama permission/route yang sudah ada.
3. Jangan pernah commit `.env`, kredensial, token, atau data pelanggan
   asli (termasuk di screenshot, fixture, dan contoh kode).
4. Logika uang, stok, dan transaksi wajib disertai test. Jalankan test
   terkait dan `npm run build` sebelum menyatakan selesai.
5. Kalau menemukan inkonsistensi lama di file yang sedang disentuh,
   samakan sekalian bila perubahannya kecil dan aman; kalau besar,
   catat dan laporkan, jangan kerjakan diam-diam.

## Backend (Laravel)

### Route & permission
- Route dashboard di dalam grup `prefix dashboard` + middleware `auth`
  di `routes/web.php`; setiap route diberi `->name('modul.aksi')` dan
  middleware `permission:modul-aksi`.
- Nama permission kebab-case `modul-aksi`, aksi baku: `access`, `create`,
  `update`, `delete`, `manage`. (Pengecualian lama `customers-edit` dan
  `part-categories-edit` dibiarkan; yang baru memakai `update`.)
- Permission baru WAJIB ditambahkan ke `PermissionSeeder`
  (`Permission::firstOrCreate`) dalam commit yang sama dengan route-nya.
  Repo ini tidak punya `Gate::before`, jadi permission yang belum
  ter-seed membuat semua user — termasuk super-admin — kena 403.
  `AddMissingPermissionsSeeder` menyinkronkan semua permission ke role
  super-admin; sebutkan di catatan rilis bila seeder perlu dijalankan.
- Menu sidebar (`resources/js/Utils/Menu.jsx`) mengikuti permission yang
  sama dengan route-nya.

### Controller, validasi, respons
- Controller modul di `app/Http/Controllers/Apps/`, laporan di
  `app/Http/Controllers/Reports/`. Halaman Inertia dirender dengan
  `Inertia::render('Dashboard/Modul/Halaman', [...])`.
- Validasi inline di controller: `$request->validate([...])` dengan pesan
  Bahasa Indonesia. FormRequest hanya warisan Breeze (Login/Profile);
  jangan membuat FormRequest baru tanpa alasan kuat.
- Kegagalan bisnis: lempar `ValidationException::withMessages([...])`
  dengan pesan Bahasa Indonesia yang bisa ditampilkan ke pengguna.
- Endpoint JSON (untuk axios) memakai SATU bentuk respons:
  `{ "success": true|false, "message": "...", "data": ... }`
  (`message` dan `data` opsional). Jangan memakai kunci `ok` atau
  mengembalikan data telanjang untuk endpoint baru.
- Redirect setelah mutasi Inertia: `back()->with('success', '...')`
  atau `->with('error', '...')`, pesan Bahasa Indonesia.

### Logika bisnis & transaksi
- Logika uang, stok, FIFO costing, diskon/pajak, voucher, dan harga
  tinggal di `app/Services/` (contoh pola yang benar:
  `FIFOCostingService`, `DiscountTaxService`, `WorkshopPricingService`).
  Controller yang mulai menghitung uang/stok adalah tanda logikanya
  harus pindah ke Service.
- Transaksi database memakai closure `DB::transaction(fn () => ...)`,
  bukan `beginTransaction` manual. Tangkap `Throwable`, bukan hanya
  `Exception`, di batas transaksi/endpoint.
- Status domain (pending, waiting_pickup, ready_to_notify, dll.)
  didefinisikan sebagai konstanta di model terkait untuk pemakaian baru;
  jangan menambah literal status bebas yang tersebar.
- Model memakai `$fillable` (bukan `$guarded`) dan casts untuk
  tanggal/boolean/decimal. Uang disimpan sebagai integer rupiah atau
  decimal yang jelas — ikuti kolom yang sudah ada di modul terkait,
  jangan memperkenalkan float untuk uang.

### Area sensitif — jangan diubah tanpa instruksi eksplisit pemilik
- **Proxy SDMS** (`ApiProxyController`, rute allowlist di `routes/api.php`):
  allowlist bersifat tertutup. Menambah rute tulis SDMS, mengubah
  middleware `web + auth + permission:sdms-pkb-manage`, atau mengubah
  cara body diteruskan (body JSON mentah diteruskan apa adanya — pernah
  jadi akar bug HTTP 500) hanya atas persetujuan eksplisit pemilik,
  disertai test allowlist.
- **WhatsApp/GOWA**: GOWA berjalan di luar repo ini dan dihubungkan lewat
  API. Jangan menambahkan kode Go ke repo, jangan mengubah kontrak
  `GO_WHATSAPP_*` di `.env.example` tanpa persetujuan.
- **Webhook WhatsApp**: urutan verifikasi dan penyimpanan adalah
  keputusan keamanan; jangan mengubahnya sebagai "perapihan".

## Frontend (React + Inertia)

- Tampilan mengikuti [DESIGN.md](DESIGN.md) Rasa 3: netral zinc lewat
  token slate, tombol utama netral slate-900/slate-50, indigo primary
  sebagai aksen fokus/penanda aktif, radius kartu xl dan kontrol lg,
  teks Inter rapat, ikon Tabler, dan pasangan `dark:` untuk setiap
  permukaan sejak awal. Warna selalu lewat token
  (primary/success/warning/danger/slate), bukan keluarga bawaan
  Tailwind (emerald/indigo/gray/zinc). Accent cyan hanya pendamping
  gradien Velora dan badge info, bukan tombol aksi. Sentuhan Velora
  (aurora, border beam, teks gradien, shimmer, animasi notifikasi,
  number ticker) hanya di login, header/kartu unggulan dashboard
  utama, notifikasi, dan loading; kasir, tabel padat, wizard PKB,
  halaman SDMS, dan struk bebas dekorasi. Animasi wajib mati pada
  `prefers-reduced-motion`. Token tunggal di `@theme` pada `resources/css/app.css`;
  jangan hidupkan lagi `design-tokens.css`. Tombol ikon aksi utama
  kasir minimal 40px.
- Form halaman memakai `useForm` Inertia; panggilan JSON baru memakai
  `useHttp` Inertia (Paket C bertahap; sisa `axios` lama, termasuk
  SDMS/WhatsApp, dimigrasi per tahap). Jangan memakai `fetch` mentah.
- URL selalu lewat `route('nama.route')` (Ziggy), jangan hardcode
  string `/dashboard/...`.
- Umpan balik: toast untuk notifikasi, konfirmasi lewat helper
  `resources/js/Utils/confirm.js` (`confirmAction`, SweetAlert2).
  Dilarang `alert()`/`confirm()` bawaan browser.
- Format uang/angka memakai helper bersama
  `resources/js/Utils/format.js` (`formatCurrency`, alias
  `formatPrice`/`formatRupiah`, `formatNumber`); format tanggal memakai
  `resources/js/Utils/datetime.js`. JANGAN mendefinisikan
  `formatCurrency`/`formatDate` lokal baru — definisi lokal lama sudah
  dimigrasi ke helper bersama (pengecualian: `ThermalReceipt.jsx`
  yang format struknya memang beda spasi).
  Angka uang di tabel memakai `tabular-nums` (sudah global untuk
  elemen `table` di `resources/css/app.css`).
- Halaman di `resources/js/Pages/Dashboard/<Modul>/`, komponen bersama
  di `resources/js/Components/`. Satu halaman = satu file yang fokus;
  pecah komponen bila file melewati ±600 baris.
- Sebelum membuat komponen atau helper baru, cek katalog komponen
  bersama di [DESIGN.md](DESIGN.md) bagian 7 dan pola modul terdekat.
  Halaman dashboard memakai set `Components/Dashboard/`; set warisan
  Breeze di root `Components/` hanya untuk Auth/Profile. Menambah atau
  mengubah komponen bersama wajib memperbarui katalog itu pada commit
  yang sama.

## Test & verifikasi

- PHPUnit (bukan Pest) di `tests/Feature/<Modul>/`. Test wajib untuk:
  logika uang/stok/transaksi, perubahan permission/route, dan allowlist
  proxy SDMS.
- Sebelum selesai: jalankan test modul terkait
  (`php artisan test --filter=...`) dan `npm run build`. Laporkan hasil
  apa adanya; jangan menyatakan berhasil tanpa menjalankannya.
- Perubahan yang butuh langkah manual pemilik (migrate, seeder,
  perubahan `.env`, `git pull` + build) disebutkan eksplisit di
  ringkasan/PR.

## Yang tidak boleh dilakukan agent

- Menghapus file, force-push, atau menulis ulang histori git tanpa
  persetujuan eksplisit pemilik.
- Menambah dependency baru (composer/npm) tanpa menyebutkannya dan
  mendapat persetujuan.
- Mengubah `.env.example` selain menambah variabel baru yang memang
  dibutuhkan fitur, dengan nilai placeholder aman.
- Mengarang data, angka, atau status fitur di dokumen/PR — laporkan
  hanya yang terverifikasi dari kode atau hasil test.

## Anti-slop (filter UI/teks/komentar)

Untuk pekerjaan UI, teks antarmuka, atau komentar kode, terapkan
filter anti-slop (adopsi miqdadbadjuber/anti-slop): arah visual
tetap dari `DESIGN.md`, filter ini menolak teknik tanpa tujuan.
Ringkasnya: tanpa data/angka/klaim karangan, tanpa tombol atau
tautan mati, state kosong/loading/error wajib, kontras WCAG AA,
keyboard dan fokus terlihat, viewport tidak memblokir zoom,
`cursor: pointer` untuk elemen interaktif, gerak menghormati
`prefers-reduced-motion`, tanpa em dash di teks antarmuka, komentar
kode pendek dan menjelaskan mengapa (bukan mengulang kode).
Sebelum menyerahkan, jalankan build/test dan laporkan bukti
verifikasinya; jangan menyatakan selesai tanpa menjalankannya.
