---
name: pos-bengkel
colors:
  background: '#f1f5f9'
  background-dark: '#020617'
  surface: '#ffffff'
  surface-dark: '#0f172a'
  surface-container: '#f8fafc'
  surface-container-dark: '#1e293b'
  on-surface: '#0f172a'
  on-surface-dark: '#f8fafc'
  on-surface-variant: '#475569'
  on-surface-variant-dark: '#cbd5e1'
  outline: '#e2e8f0'
  outline-dark: '#1e293b'
  primary: '#4f46e5'
  primary-hover: '#4338ca'
  primary-container: '#eef2ff'
  on-primary: '#ffffff'
  accent: '#06b6d4'
  success: '#059669'
  warning: '#d97706'
  danger: '#e11d48'
  error: '#e11d48'
typography:
  page-title:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  section-title:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 28px
  body-base:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-small:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  mono:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
rounded:
  sm: 0.375rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  page-padding-mobile: 16px
  page-padding-desktop: 32px
  touch-min: 44px
  touch-comfortable: 48px
---

# Design System: pos-bengkel

Diekstrak 2026-12-12 dari source code `invsblmen/pos-bengkel` commit `4e39029`
(Laravel + React 19 + Inertia 3 + Tailwind CSS 3) memakai skill
`extract-design-md`. Sumber utama: `tailwind.config.js`,
`resources/css/design-tokens.css`, `resources/js/Layouts/DashboardLayout.jsx`,
dan pemakaian nyata di 185 file JSX. Angka pemakaian kelas di bawah dihitung
dari seluruh `resources/js/**/*.jsx`.

## 1. Visual Theme & Atmosphere

Dashboard operasional bengkel yang padat data (density ±8/10), tenang, dan
fungsional: kanvas slate sangat terang di mode terang dan slate nyaris hitam
di mode gelap, permukaan putih/slate-900, satu warna aksi indigo, sudut
membulat besar (xl–2xl), teks kecil rapat (text-sm/text-xs mendominasi).
Suasananya "alat kerja kasir/admin yang modern", bukan landing page: variasi
layout rendah, gerak seperlunya (transisi 150–200ms), hierarki dibangun dari
ketebalan huruf dan kontras slate, bukan dekorasi.

Mode gelap adalah warga kelas satu, bukan tempelan: strategi `darkMode:
"class"` dengan ±6.930 varian `dark:` di seluruh JSX dan toggle tema di
navbar. Setiap halaman/komponen baru wajib punya pasangan dark-nya.

## 2. Color Palette & Roles

### Primary Foundation
- **Slate Mist** (#f1f5f9, slate-100) — latar aplikasi mode terang
  (`bg-slate-100` di DashboardLayout)
- **Midnight Slate** (#020617, slate-950) — latar aplikasi mode gelap
- **Pure Surface** (#ffffff) — kartu/panel mode terang
- **Deep Slate Surface** (#0f172a, slate-900) — kartu/panel mode gelap
- **Whisper Border** (#e2e8f0, slate-200 / dark: slate-800) — garis pemisah 1px

Keluarga slate adalah tulang punggung netral (±8.530 pemakaian kelas
slate-*); jangan campur keluarga gray baru di halaman dashboard.

### Accent & Interactive
- **Workshop Indigo** (#4f46e5, primary-600; hover primary-700 #4338ca) —
  aksi utama, state aktif, fokus. Skala primary 50–950 = indigo Tailwind.
  ±1.405 pemakaian kelas primary-*.
- **Signal Cyan** (#06b6d4, accent-500) — keputusan Fase 5: dipertahankan
  dengan peran terbatas sebagai pendamping gradien primary (indigo→cyan,
  ±35 pemakaian di 6 file, terbanyak halaman Customers) dan badge info.
  Jangan jadikan warna tombol aksi mandiri; aksi utama tetap primary.
- Gradien (bg-gradient, ±223 pemakaian) dipakai sebagai penekanan terbatas,
  umumnya keluarga indigo — bukan latar halaman.

### Typography & Text Hierarchy
- **Slate Ink** (#0f172a, slate-900; dark: slate-50) — teks utama
- **Slate Secondary** (#475569, slate-600; dark: slate-300) — teks pendukung
- **Slate Muted** (#94a3b8, slate-400; dark: slate-500) — metadata/placeholder

### Functional States
- **Success Emerald** (#059669, success-600) — berhasil/lunas/selesai.
  Kelas emerald-* hardcoded sudah dicodemod ke success-* (Fase 3).
- **Warning Amber** (#d97706, warning-600) — peringatan/menunggu
- **Danger Rose** (#e11d48, danger-600) — error/hapus/batal (±266 pemakaian
  token danger-*, token fungsional paling konsisten dipakai)

## 3. Typography Rules

### Hierarchy & Weights
- Keluarga: **Inter** tunggal (dimuat dari Google Fonts di
  `app.blade.php`, bobot 300–800). Plus Jakarta Sans dibuang pada Fase 5
  karena tidak pernah terpilih dari tumpukan font. Karakter Inter: netral,
  sangat terbaca di ukuran kecil — tepat untuk tabel dan form padat.
- Mono: **JetBrains Mono** (bobot 400–700, dimuat di blade sejak Fase 1)
  untuk kode, nomor rangka/mesin, dan angka yang perlu sejajar.
- Skala efektif: judul halaman ±text-2xl bold, judul seksi text-lg
  semibold, isi text-sm (±1.822 pemakaian), keterangan/label text-xs
  (±1.297). font-semibold (±1.314) adalah bobot kerja utama; font-bold
  (±741) untuk penekanan/angka penting.
- Angka uang/tabel: tabular-nums berlaku global untuk semua `table`
  sejak Fase 1; di luar tabel tambahkan kelas `tabular-nums` pada angka
  uang yang berdiri sendiri.

### Spacing Principles
- Unit dasar 4px (skala Tailwind). Padding halaman: px-4 → md:px-6 → lg:px-8,
  py-6, dengan pb-20 di mobile (ruang navigasi bawah) → md:pb-6.
- Target sentuh (keputusan Fase 5): token minimum 44px/nyaman 48px
  (`min-h-touch`/`min-w-touch`) untuk konteks tablet kasir. Aturan
  praktisnya: tombol ikon aksi utama kasir minimal 40px (h-10 w-10),
  diterapkan saat file disentuh — bukan codemod massal yang menggeser
  tabel padat. Audit menyeluruh hanya bila kasir benar-benar pakai tablet.

## 4. Component Stylings

### Buttons
- Pola dashboard: indigo solid untuk aksi utama, radius lg–xl, teks sm
  semibold, transisi 150–200ms. Varian danger rose untuk destruktif.
- Komponen tombol bersama (`PrimaryButton` primary-600, `SecondaryButton`
  slate, `DangerButton` danger-600) sudah disamakan ke pola dashboard:
  rounded-xl, teks sm semibold, pasangan dark:. Dipakai halaman
  Auth/Profile; halaman dashboard boleh memakainya atau pola setara.

### Cards & Containers
- Kartu: permukaan putih/slate-900, border 1px slate-200/slate-800,
  radius dominan rounded-xl (±859) dan rounded-2xl (±447), shadow-sm untuk
  elevasi dasar; shadow-lg/xl (±172) hanya untuk modal/dropdown melayang,
  hover interaktif, dan tombol aksi utama — bukan kartu/header konten.
- Komponen `Card` bersama sudah slate-200/slate-900 + rounded-2xl,
  sekeluarga dengan kartu dashboard.
- Efek kaca (backdrop-blur, ±22): di luar halaman SDMS hanya untuk
  overlay modal dan navbar sticky; utilitas `.glass` di
  CSS token terdefinisi tetapi tidak dipakai.

### Navigation
- Shell: sidebar kiri (dapat diciutkan, state tersimpan di localStorage) +
  navbar atas berisi toggle sidebar dan switcher tema; konten scroll
  mandiri di area utama (`h-screen overflow-hidden`).
- Ikon: Tabler Icons (`@tabler/icons-react`, dipakai di 131 file) — satu
  keluarga ikon, jangan campur emoji/ikon lain.
- Umpan balik: toast react-hot-toast kanan-atas (radius 12px, mengikuti
  tema) untuk notifikasi ringan; SweetAlert2 untuk konfirmasi penting.

### Inputs & Forms
- Plugin @tailwindcss/forms aktif. `TextInput` bersama: border slate-300
  (dark: slate-700), permukaan putih/slate-900, fokus primary
  (border+ring), rounded-lg, shadow-sm, teks sm.
- Label di atas input, error di bawah (InputLabel/InputError), sesuai pola
  Breeze yang dipertahankan.

### Domain-Specific Components
- POS/kasir: kartu produk dengan hover angkat -2px + shadow-lg dan active
  scale 0.98 (`.product-card`), tombol nominal cepat (`.quick-amount-btn`)
  — gerak taktil singkat, khas layar sentuh kasir.
- Wizard PKB SDMS: form multi-langkah padat; ikuti kepadatan text-sm,
  kartu rounded-xl/2xl, dan status fungsional di atas.

## 5. Layout Principles

### Grid & Structure
- Konten dashboard selebar area utama (tanpa max-width global); max-width
  hanya untuk form/modal (2xl/md/3xl paling umum).
- Breakpoint Tailwind standar; pemakaian nyata lg (±311) > md (±261) >
  sm (±205) > xl (±50): desain desktop/tablet-first yang tetap rapi di
  mobile, bukan mobile-first murni.

### Whitespace Strategy
- Rapat tetapi bernapas: gap antar kartu/blok umumnya 16–24px, padding
  kartu 16–24px. Kepadatan informasi diutamakan daripada ruang kosong.

### Alignment & Visual Balance
- Rata kiri untuk teks dan tabel; angka uang rata kanan dengan tabular-nums.
- Hierarki lewat bobot huruf + kontras slate; warna hanya untuk aksi/status.

### Responsive Behavior & Touch
- Sidebar diciutkan/di-toggle di layar kecil; padding bawah ekstra di mobile
  untuk navigasi bawah. Target sentuh ideal 44–48px sesuai token.

## 6. Generation Notes

### Language to Use
"Dashboard operasional bengkel padat data, kanvas slate-100 (gelap:
slate-950), kartu putih rounded-2xl border slate-200, aksi utama indigo
#4f46e5, teks Inter text-sm, judul semibold, ikon Tabler, mode gelap penuh
dengan varian dark:, transisi 150–200ms."

### Color References
Workshop Indigo #4f46e5 (aksi), Slate Mist #f1f5f9 (latar terang), Midnight
Slate #020617 (latar gelap), Success Emerald #059669, Warning Amber #d97706,
Danger Rose #e11d48.

### Component Prompts
- "Halaman daftar dengan tabel padat: kartu putih rounded-2xl, header judul
  text-2xl bold + tombol utama indigo rounded-xl, filter bar text-sm,
  baris tabel border-b slate-100, badge status pill emerald/amber/rose,
  pasangan dark: untuk semua permukaan."
- "Form dua kolom di kartu rounded-2xl: label text-xs semibold di atas
  input border slate-300 rounded-lg fokus ring indigo, error rose text-xs
  di bawah field, footer tombol batal ghost + simpan indigo."

### Incremental Iteration
- Halaman baru: mulai dari pola dashboard (slate+primary) dan komponen
  bersama. Sertakan dark: sejak awal, bukan menyusul.
- Kelas warna hardcoded emerald/indigo/gray sudah dicodemod ke token
  success/primary/slate (Fase 3 beres-beres); file baru langsung pakai
  token, jangan kenalkan lagi keluarga warna bawaan Tailwind.
- Jangan menambah keluarga warna/font/ikon baru tanpa memperbarui dokumen ini.

## 7. Katalog Komponen Bersama

Daftar ini sumber kebenaran komponen yang sudah ada. Cek katalog ini dan
pola modul terdekat sebelum membuat komponen baru; jangan menciptakan
komponen ketiga untuk tugas yang sudah punya komponen. Import memakai
alias `@/Components/...`. Katalog disusun 2026-12-13 dari kode pada
commit `98a9a7d`; menambah atau mengubah komponen bersama wajib
memperbarui katalog ini pada commit yang sama.

Aturan pakai:

1. Halaman dashboard baru memakai set `Components/Dashboard/` ditambah
   `Card` root. Set warisan Breeze di root `Components/` hanya untuk
   Auth/Profile (lihat subbagian warisan di bawah).
2. Varian tampilan lewat props dan `className`, bukan fork komponen per
   halaman. Warna tetap token primary/success/warning/danger/slate.
3. Error form diteruskan sebagai `errors={form.errors.nama_field}`.
   Komponen form dashboard menghubungkan label, field, dan error untuk
   pembaca layar secara otomatis; jangan membuat label/error manual
   yang menduplikasi itu.
4. Modal baru memakai `Dashboard/Modal` (Headless Dialog: fokus
   terkurung, Escape menutup, fokus kembali ke pemicu). Jangan membuat
   modal kustom dengan div dan state sendiri.
5. Komponen domain tinggal di folder domainnya dan tidak diimpor lintas
   modul. Bila komponen domain mulai dipakai modul kedua, promosikan ke
   `Components/Dashboard/` dan catat di katalog ini.
6. Komponen berstatus belum terpakai bukan berarti siap pakai: periksa
   dulu wiring dan tampilannya, atau laporkan sebagai kandidat
   bersih-bersih. Menghapus file tetap butuh persetujuan pemilik.

### Form dan aksi (dashboard)

| Komponen | Pakai untuk | Props kunci dan catatan |
|---|---|---|
| `Dashboard/Button` | Tombol aksi dashboard | `type`: `link`, `button`, `submit`, `delete`, `modal`, `edit`, `bulk`; `label`, `icon`, `href`/`url`, `loading`, `className`. Warna ditentukan pemanggil lewat `className`; prop `variant` ada tetapi belum berfungsi, jangan diandalkan. `type="delete"` sudah berisi konfirmasi, hapus, dan reload sendiri. |
| `Dashboard/Input` | Input teks/angka/tanggal satu baris | `label`, `type`, `errors`, `id`, sisanya diteruskan ke elemen input. Tinggi 44px, rounded-xl. |
| `Dashboard/Select` | Pilihan native satu nilai | `label`, `value`, `onChange`, `errors`, `required`; opsi sebagai `children` elemen `option`. |
| `Dashboard/TextArea` | Teks multi-baris | `label`, `errors`, `rows`, `id`. |
| `Dashboard/Checkbox` | Checkbox berlabel | `label`, `errors`, `id`; `checked`/`onChange` diteruskan. |
| `Dashboard/Autocomplete` | Pilihan dengan pencarian dari data yang sudah dimuat | `label`, `value`, `onChange`, `options`, `displayField`, `searchFields`, `errors`, `required`, `onCreateNew` + `createLabel` untuk tombol buat baru, `renderOption`, `getOptionDisabled`. Bukan untuk fetch server; data disiapkan halaman. |
| `Dashboard/ListBox` | Multi-pilih hak akses | `selected`, `data` (item `{id, name}`), `setSelected`, `label`, `errors`. Khusus pola role/permission, bukan select umum. |
| `Dashboard/Search` | Pencarian daftar | `route` atau `url`, `placeholder`, `initialValue`; submit GET dengan query `q`. |
| `Dashboard/IconPicker` | Memilih ikon Tabler | `label`, `value`, `onChange`, `errors`. Dipakai kategori part. |

### Tampilan dan data

| Komponen | Pakai untuk | Props kunci dan catatan |
|---|---|---|
| `Card` (root) | Kartu umum, kanonis | `children`, `className`; subkomponen `CardHeader`, `CardTitle`, `CardBody`. Paling banyak dipakai di dashboard. |
| `Dashboard/Card` | Kartu form berheader ikon dan footer | `icon`, `title`, `footer`, `form` (bila diisi, kartu menjadi elemen form). Baru satu pemakai; jangan mencampur dua jenis Card dalam satu halaman. |
| `Dashboard/Table` | Tabel daftar | Subkomponen `Table.Card`, `Table.Thead`, `Table.Tbody`, `Table.Th` (sudah `scope="col"`), `Table.Td`, `Table.Empty` (`colSpan`, `message`) untuk keadaan kosong. |
| `Dashboard/Pagination` | Navigasi halaman daftar | `links` dari paginator Laravel; tidak tampil bila halaman tunggal. |
| `Dashboard/Widget` | Kartu statistik dashboard utama | `title`, `icon`, `subtitle`, `total`, `color`. |
| `Dashboard/Barcode` | Render barcode part | `value` dan opsi jsbarcode. Dipakai halaman Parts. |
| `Dashboard/Skeleton` | Placeholder loading | Ekspor `Skeleton`, `SkeletonText`, `SkeletonCard`, `SkeletonTable`, `SkeletonProductGrid`, `SkeletonStats`, `SkeletonList`, `SkeletonAvatar`. Belum dipakai halaman mana pun; periksa tampilan terang/gelap sebelum pemakaian pertama. |

### Modal

| Komponen | Pakai untuk | Props kunci dan catatan |
|---|---|---|
| `Dashboard/Modal` | Wadah modal, kanonis | `show`, `onClose`, `title`, `maxWidth` (`sm` sampai `5xl`), `closeable`, `scrollable`, `panelClassName`. |
| `Dashboard/AddSupplierModal`, `Dashboard/AddPartCategoryModal` | Tambah cepat supplier/kategori part | `isOpen`, `onClose`, `onSuccess`. |
| `Dashboard/QuickCreatePartModal`, `Dashboard/QuickCreateVehicleModal` | Buat cepat part/kendaraan dari form lain | `isOpen`, `onClose`, `initialName`/`initialPlateNumber`, `onSuccess`. |
| `POS/AddCustomerModal` | Tambah pelanggan di kasir | `isOpen`, `onClose`, `onSuccess`. |
| `Dashboard/SDMSAuthModal` + `Dashboard/SDMSSessionStatus` | Login dan status sesi SDMS | `show`, `onClose`, `sdms`, `redirectTo`; status: `sdms`, `compact`. |
| `PaymentReceiptModal` | Struk pembayaran | `show`, `onClose`. |
| `ServiceOrder/OdometerCheckInModal`, `ServiceOrder/VehicleHistoryModal` | Check-in odometer, riwayat kendaraan | `isOpen`/`show`, `onClose`, `onSuccess`/`vehicle` + `serviceHistory`. |
| `Dashboard/QuickCreateCustomerModal`, `Dashboard/QuickCreateServiceModal` | Buat cepat pelanggan/jasa | Sudah ada tetapi belum ada pemanggil; periksa wiring `onSuccess` sebelum memakai, jangan membuat versi baru. |

Konfirmasi aksi memakai helper `Utils/confirm.js` (`confirmAction`,
SweetAlert2) dan notifikasi ringan memakai toast react-hot-toast.
Dilarang `alert()`/`confirm()` bawaan browser.

### Komponen domain

Komponen berikut terikat modulnya; ikuti polanya di dalam modul yang
sama, jangan digeneralisasi tanpa promosi seperti aturan 5 di atas.

- Service order: `ServiceOrder/CustomerSelect`, `VehicleSelect`,
  `MechanicSelect` (pemilih dengan pencarian dan buat cepat),
  `ServiceOrder/ServiceGrid` (baris jasa dan part),
  `ServiceOrder/DiscountModeToggle`.
- Transaksi: `TransactionPaymentSection` (ringkasan pembayaran),
  `VoucherInput`, `PaymentReceiptModal`, `Receipt/ThermalReceipt`
  (format struk termal; satu-satunya pengecualian helper format lokal).
- SDMS: `SDMS/PkbCreateForm` (wizard PKB; payload dan logika simpan
  jangan diubah sebagai perapihan), `SDMSAuthModal`,
  `SDMSSessionStatus`.
- WhatsApp: `WhatsApp/PageHeader`, `WhatsApp/StatCard`,
  `WhatsApp/HealthBadge`.

### Shell, navigasi, dan utilitas

Jangan membuat ulang: `Layouts/DashboardLayout` dengan
`Dashboard/Sidebar`, `Dashboard/Navbar`, `Dashboard/AuthDropdown`,
`Dashboard/Notification`, `Dashboard/LinkItem`,
`Dashboard/LinkItemDropdown`, `Dashboard/SidebarSearch`; definisi menu
dan permission di `Utils/Menu.jsx`; state sidebar/tema di
`Context/SidebarContext` dan `Context/ThemeSwitcherContext`.
`Layouts/GuestLayout` untuk Auth, `Layouts/ServiceOrderLayout` untuk
service order, `Layouts/AuthenticatedLayout` warisan Breeze.

Utilitas bersama di `resources/js/Utils/`: `format.js`
(`formatCurrency`, alias `formatPrice`/`formatRupiah`, `formatNumber`),
`datetime.js` (format dan nilai input tanggal/waktu), `confirm.js`
(`confirmAction`), `cashRounding.js` (`roundToCashDenomination`),
`formError.js` (`focusFirstError`), `sidebarShortcuts.js`,
`socialMediaFormatter.js`. Jangan mendefinisikan helper format lokal
baru. Hooks bersama: `Hooks/useRealtimeEvents`,
`Hooks/useRealtimeReportHistoryReload`, `Hooks/useKeyboardShortcuts`.

### Warisan Breeze (hanya Auth/Profile)

`PrimaryButton`, `SecondaryButton`, `DangerButton`, `TextInput`,
`InputLabel`, `InputError`, `Modal` (root), `Dropdown`, `NavLink`,
`ResponsiveNavLink`, `ApplicationLogo`. Tampilannya sudah disamakan ke
slate dan primary, tetapi halaman dashboard baru memakai set Dashboard
di atas, bukan set ini. `Checkbox` root tidak terpakai; yang hidup
`Dashboard/Checkbox`.

### Belum terpakai (jangan dipakai, jangan dihapus diam-diam)

Komponen dan utilitas berikut tidak punya pemanggil pada saat katalog
disusun: `Dashboard/InputSelect`, `Dashboard/PartAutocomplete`,
`Dashboard/LazyImage`, `Dashboard/Header`,
`ServiceOrder/ServiceGrid_backup`, `Utils/Permission.jsx`,
`Utils/imageUrl.js`, `Hooks/useBarcodeScanner`,
`Hooks/useRealtimeToggle`, `Hooks/useReportRealtimeEvents`. Bila
kebutuhan yang sama muncul, periksa file lama ini dulu sebelum menulis
baru; penghapusan massal adalah pekerjaan bersih-bersih tersendiri
dengan persetujuan pemilik.

## Catatan inkonsistensi (temuan ekstraksi)

1. ~~Token terdefinisi dua kali~~ — `design-tokens.css` sudah dikosongkan
   (Fase 4 beres-beres): token tunggal di `tailwind.config.js`, gaya dasar
   dan utilitas scrollbar yang masih hidup dipindah ke `app.css`. File
   lama tinggal penanda deprecated dan aman dihapus.
2. ~~Dua bahasa visual~~ — komponen warisan Breeze (tombol, Card, input,
   GuestLayout) sudah disamakan ke slate+primary pada Fase 2 beres-beres.
3. ~~Accent cyan praktis mati~~ — dipertahankan dengan peran terbatas
   (pendamping gradien + badge info) pada Fase 5. ~~success kalah oleh
   emerald hardcoded~~ — kelas emerald/indigo hardcoded sudah dicodemod
   ke token success/primary (Fase 3 beres-beres, nilai hex identik).
4. ~~JetBrains Mono tidak dimuat; tabular-nums jarang~~ — font sudah
   dimuat dan tabel memakai tabular-nums global sejak Fase 1 beres-beres.
5. Token target sentuh 44/48px terdefinisi di config tetapi utilitasnya
   belum dipakai; `.glass`/`.touch-target` lama sudah dibuang bersama
   `design-tokens.css`.
