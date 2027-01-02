---
name: pos-bengkel
colors:
  background: '#fafafa'
  background-dark: '#09090b'
  surface: '#ffffff'
  surface-dark: '#18181b'
  surface-container: '#f4f4f5'
  surface-container-dark: '#27272a'
  on-surface: '#18181b'
  on-surface-dark: '#fafafa'
  on-surface-variant: '#52525b'
  on-surface-variant-dark: '#d4d4d8'
  outline: '#e4e4e7'
  outline-dark: '#27272a'
  primary: '#4f46e5'
  neutral-action: '#18181b'
  neutral-action-dark: '#fafafa'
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
    fontWeight: '600'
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
  sm: 0.25rem
  DEFAULT: 0.375rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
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
dari seluruh `resources/js/**/*.jsx`. Keadaan kini: Tailwind CSS 4 lewat
plugin Vite, token tunggal di `@theme inline` pada `resources/css/app.css`;
`tailwind.config.js` sudah tidak ada dan `design-tokens.css` tinggal penanda
deprecated. Sebutan Tailwind CSS 3 dan dua file lama di paragraf ekstraksi
di atas adalah konteks historis saat dokumen ini dibuat.

## 1. Visual Theme & Atmosphere

Bahasa visual pos-bengkel adalah **Rasa 3**: fondasi shadcn yang tenang
dan netral, ditambah sentuhan Velora yang jelas terlihat sejak
pandangan pertama (dosis Paket 1B, keputusan Dany sesudah Paket 1
dinilai terlalu minim), tetap terkendali di area kerja padat.
Ini bahasa visual yang diambil ke komponen sendiri, bukan adopsi library
shadcn atau Velora dan bukan dependency baru. Dashboard operasional
tetap padat data (density ±8/10), fungsional, teks kecil rapat
(text-sm/text-xs mendominasi), dan hierarki dibangun dari bobot huruf,
kontras netral, serta border halus. Suasananya alat kerja kasir/admin
yang modern dan tenang, bukan landing page.

Token `slate` sengaja dipertahankan namanya, tetapi nilainya kini skala
zinc netral di `@theme inline` pada
`resources/css/app.css`: 50 `#fafafa`, 100 `#f4f4f5`, 200
`#e4e4e7`, 300 `#d4d4d8`, 400 `#a1a1aa`, 500 `#71717a`, 600 `#52525b`,
700 `#3f3f46`, 800 `#27272a`, 900 `#18181b`, 950 `#09090b`. Jangan
menambah keluarga `zinc-*` atau `gray-*` baru; tulis tetap `slate-*`.

Mode gelap adalah warga kelas satu, bukan tempelan: varian gelap berbasis
class (`@custom-variant dark` di `resources/css/app.css`) dan toggle tema
di navbar. Setiap halaman/komponen baru
wajib punya pasangan dark-nya.

## 2. Color Palette & Roles

### Primary Foundation
- **Zinc Canvas** (#fafafa, slate-50) — latar aplikasi mode terang
- **Zinc Night** (#09090b, slate-950) — latar aplikasi mode gelap
- **Pure Surface** (#ffffff) — kartu/panel mode terang
- **Zinc Surface** (#18181b, slate-900) — kartu/panel mode gelap
- **Whisper Border** (#e4e4e7, slate-200 / dark: slate-800 #27272a)
  — garis pemisah 1px

Keluarga slate bernilai zinc adalah tulang punggung netral; jangan
campur keluarga gray/zinc baru di halaman dashboard.

### Aksi dan Aksen
- **Neutral Action** (#18181b, slate-900; dark: #fafafa slate-50
  dengan teks slate-900) — tombol utama komponen bersama dan aksi
  utama dashboard. Ini pola shadcn: aksi utama hampir hitam di terang
  dan hampir putih di gelap.
- **Workshop Indigo** (#4f46e5, primary-600) — aksen identitas bengkel:
  ring fokus, penanda aktif kecil, tautan penting, dan gradien Velora.
  Bukan lagi warna tombol utama bawaan. Pemanggil lama yang masih
  memberi warna primary lewat `className` disamakan bertahap per modul,
  bukan codemod warna massal.
- **Signal Cyan** (#06b6d4, accent-500) — pendamping gradien Velora
  indigo ke cyan dan badge info terbatas. Bukan tombol aksi mandiri.
- Gradien penuh hanya untuk teks angka unggulan dan aurora Velora;
  kartu statistik tidak lagi memakai gradien warna penuh.

### Typography & Text Hierarchy
- **Zinc Ink** (#18181b, slate-900; dark: slate-50) — teks utama
- **Zinc Secondary** (#52525b, slate-600; dark: slate-300) — teks pendukung
- **Zinc Muted** (#71717a, slate-500; dark: slate-400) — metadata.
  Slate-500 di atas putih berkontras 4,83:1 dan lolos AA untuk teks
  kecil. Slate-400 hanya untuk dekorasi, ikon non-esensial, dan
  placeholder, bukan teks informasi.

### Functional States
- **Success Emerald** (#059669, success-600) — berhasil/lunas/selesai.
- **Warning Amber** (#d97706, warning-600) — peringatan/menunggu.
- **Danger Rose** (#e11d48, danger-600) — error/hapus/batal.
- Badge status baru memakai latar lembut, teks fungsional, dan border
  tipis sekeluarga; status tidak pernah dibedakan warna saja.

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
- Tombol utama komponen bersama netral: slate-900/teks putih di terang,
  slate-50/teks slate-900 di gelap, radius lg, teks sm medium,
  shadow-sm, tinggi minimal 40px, transisi warna 150ms.
- `Dashboard/Button` mendukung `variant`: `primary` (netral),
  `outline`, `ghost`, dan `danger`. Tanpa `variant` dan tanpa
  `className`, tombol menjadi primary netral. Pemanggil lama yang
  memberi warna lewat `className` tidak ditimpa, agar migrasi warna
  bisa bertahap dan terukur.
- Tombol sekunder outline putih/slate-900 dengan border slate-300/
  slate-700. Danger tetap rose. Target ikon aksi kasir minimal 40px.

### Cards & Containers
- Kartu: permukaan putih/slate-900, border 1px slate-200/slate-800,
  radius xl untuk kartu dan lg untuk kontrol, shadow-sm tipis.
  Shadow-lg/xl hanya untuk modal, dropdown, dan permukaan melayang.
- Codemod radius Fase Visual 1 menggeser `rounded-2xl` menjadi
  `rounded-xl` dan `rounded-xl` menjadi `rounded-lg` di luar area
  SDMS dan struk termal. Komponen baru langsung memakai skala ini.

### Navigation
- Shell: latar konten beraurora indigo-cyan yang terlihat tetapi
  tenang, menyentuh bawah navbar dan memudar sebelum mengganggu
  tabel (`velora-shell-aurora` di `DashboardLayout`). Sidebar dan
  navbar permukaan kaca halus bertint brand konsisten terang/gelap
  (`velora-glass`/`velora-glass-bar`, blur hanya navbar). Logo satu
  komponen bersama `Components/AppLogo` (ikon perkakas Tabler di kotak
  membulat plus tulisan pos-bengkel) untuk landing, Login/Register,
  Sidebar, dan Navbar mobile; Sidebar ciut ikon saja. Varian chip
  gradien Velora untuk Login dan dashboard, varian solid netral untuk
  landing dan Register. Huruf K dan tulisan KASIR sisa starter tidak
  dipakai lagi. Keadaan menu aktif pill gradien lembut
  (`velora-active-pill`, teks slate-900 di terang dan slate-50 di
  gelap, terhitung AA) dengan bar aksen gradien kecil di kiri, sama
  di mode terbuka, ciut, dan dropdown; tombol favorit terlihat saat
  hover dan focus-visible dengan target minimal 24px. Tombol Cari
  navbar berpermukaan kaca halus dengan kbd rapi.
- Ikon: Tabler Icons, satu keluarga ikon, jangan campur emoji/ikon lain.
- Umpan balik: toast react-hot-toast kanan-atas radius lg mengikuti
  tema; SweetAlert2 untuk konfirmasi penting.

### Inputs & Forms
- Input, select, textarea, autocomplete, dan search: tinggi 40-44px,
  radius lg, border slate-300/slate-700, latar putih/slate-950,
  shadow-sm, teks sm, fokus border primary + ring primary/25.
- Label di atas input, error di bawah dan terhubung untuk pembaca
  layar. Placeholder bukan label dan tidak membawa informasi penting;
  placeholder pencarian pendek dan utuh terlihat di lebar kolomnya
  (petunjuk panjang pindah ke `aria-label`/`title`, bukan placeholder
  yang terpotong). Nama panjang yang memang harus terpotong memakai
  elipsis plus tooltip `title` utuh; slug hak akses membungkus penuh.
- Select selalu berpadding kanan cukup (`pr-8`/`pr-9`) agar chevron
  tidak menimpa teks pilihan terpanjang.
- Pemilih file berbahasa Indonesia: input file native disembunyikan
  (`sr-only`, tetap bisa fokus keyboard) di balik label tombol
  "Pilih file" plus nama file terpilih atau "Belum ada file dipilih";
  teks bawaan browser ("Choose File") tidak ditampilkan.
- Input tanggal native `lang="id"`; kontras indikator kalender di mode
  gelap dijaga `color-scheme` mengikuti tema aplikasi di `app.css`
  (`light` di terang, `dark` pada `body.dark`).
- Form pengaturan satu kolom `max-w-4xl` dengan bar simpan lengket
  memakai kelas bersama `settings-sticky-form` (`app.css`): ruang
  bawah konten dan `scroll-margin-bottom` field agar bar lengket
  tidak menutupi label/input saat digulir atau difokuskan.
- Checkbox dan radio tercentang berisian indigo primary-600 (gelap
  primary-500) dengan tanda putih, diatur sekali di `app.css` agar
  utilitas latar pemanggil tidak menimpa isian tercentang di
  Tailwind 4; pemanggil tidak perlu kelas `checked:` sendiri.

### Sentuhan Velora
Utilitas CSS murni di `resources/css/velora.css` (diimpor `app.css`
sesudah Tailwind dan `motion.css`), tanpa dependency
Motion: `velora-aurora`, `velora-aurora-header`, `velora-shell-aurora`,
`velora-aurora-on-dark` (panel yang selalu gelap), `velora-accent-bar`,
`velora-glass`, `velora-glass-bar`, `velora-active-pill`,
`velora-header-panel`, `velora-icon-chip`, `velora-layered`,
`velora-border-beam`, `velora-gradient-text`,
`velora-gradient-text-on-dark`, `velora-shimmer`, `velora-notify-in`,
`velora-rise`, `velora-card-hover`, `velora-spotlight` (melacak
pointer lewat `Utils/veloraSpotlight`, mati pada reduced-motion),
dan `velora-marquee` (hanya landing). Warna dekorasi membaca variabel
brand sempit `--velora-brand-from/via/to` (indigo primary ke cyan
accent dari token yang ada); ungu tidak dipakai di permukaan kerja
dan intensitas mode gelap diturunkan, bukan dinaikkan. Alasan
pemakaiannya adalah polesan momen, bukan dekorasi merata:

- Aurora shell menyentuh bawah navbar di semua halaman dashboard
  dan memudar sebelum tabel; aurora berdrift pelan di login/
  GuestLayout; panel kanan Login memakai `velora-aurora-on-dark`.
  Teks gradien untuk angka penting di atas permukaan kartu solid
  (angka StatTile/antrean di atas nol, Pendapatan Hari Ini, satu
  titik di panel Login), dengan stop yang dihitung lolos WCAG AA
  per mode dan tidak pernah langsung di atas aurora. Judul halaman
  tetap solid di dalam panel header ringkas beraurora bergaris beam
  gradien di tepi atas (`PageHeader`, padding rapat agar tinggi
  tidak membengkak). Tile KPI memakai chip titik status gradien per tone (pola resmi
  satu-satunya untuk tile KPI di semua modul termasuk WhatsApp,
  QueueCards, dan Widget lama, tanpa glyph ikon; hanya nilai nol
  yang meredup, nilai negatif tampil penuh;
  warna chip/titik menyampaikan status atau kategori, judul dan
  angka tetap pembawa makna),
  `velora-card-hover` terangkat 2px dengan bayangan bertint brand
  (hanya gerak diizinkan), dan `velora-spotlight` melacak pointer
  hanya tile interaktif, muncul saat hover dan fokus keyboard,
  mati pada reduced-motion. Teks pendukung di area aurora minimum
  slate-600 di terang dan slate-300 di gelap; teks ber-opacity
  tidak untuk informasi.
- Dashboard utama adalah antrean kerja satu halaman gulir (kurasi
  arahan Dany 2026-12-31, tanpa tema NeedMCP/Vaultly): header ringkas
  datar (judul, tanggal, mekanik aktif/total + tautan Performa
  Mekanik, pemilih periode, tiga aksi utama Order Service Baru /
  Penerimaan Cepat / Input Penjualan Part), strip lima KPI hari ini
  biasa tanpa tumpang-tindih banner (Order Menunggu, Sedang
  Dikerjakan, Siap Diambil/Diingatkan, Booking periode, Order
  Selesai periode; titik status hanya bila ada isi, nilai nol
  meredup, tetap tautan bila berhak), lalu grid dua kolom sederhana:
  Antrean Prioritas + Booking Hari Ini, Keuangan + Sparepart Perlu
  Restock. Antrean naik dekat atas; panel kosong ringkas. Tanpa tab
  perspektif, donut, tren pendapatan, Monitoring Laporan, panel
  Mekanik, Atur Widget, pintasan sekunder, dan dekorasi banner/bento:
  angka yang sama tidak ditampilkan dua kali dan panel inti tidak
  bisa tersembunyi di PC bersama. Pemilih periode hanya Hari Ini /
  Bulan Ini (rentang kalender Asia/Jakarta berakhir hari ini,
  tersimpan lokal, label rentang tegas mis. "Bulan Ini · 1–31 Des
  2026 · sampai hari ini") mengganti angka berdimensi waktu saja
  (pendapatan, penerimaan, kembalian, order selesai, booking;
  definisi sama persis); kuartal/tahun dan tren adalah fungsi
  laporan, tidak dihitung di dashboard. Kartu Keuangan berkelompok
  Pendapatan/Penerimaan/Laci & Kewajiban (baris label kiri, nilai
  tabular kanan, bisa diklik bila berhak); pendapatan, saldo laci,
  dan utang supplier hanya manajerial dan tidak dikirim ke kasir,
  kasir menerima penerimaan/tertunggak/uang muka/kembalian. Angka
  keadaan saat ini berpenanda "Saat ini". Umur tunggu antrean tampil
  relatif (mis. "2 jam 15 mnt") dan memerah kuning bila menunggu
  lebih dari 2 jam atau lewat sehari. Angka tampil langsung final
  tanpa number ticker atau animasi masuk.
- Halaman modul mengikuti pola yang sama (Paket A): panel header
  ringkas (`Dashboard/PageHeader`: judul text-2xl solid, satu
  kalimat konteks, aksi halaman di kanan), lalu strip statistik
  padat (`Dashboard/StatStrip`/`StatTile`: titik status hanya bila
  nilai di atas nol, nol meredup, tile tetap tautan atau tombol
  filter persis perilaku lamanya), baru daftar kerja. Ringkasan
  uang laporan/kas memakai satu kartu berkelompok
  (`SummaryGroup`/`SummaryRow`: label kiri, nilai tabular kanan,
  nol meredup tanpa warna, definisi panjang jadi catatan kaki
  kecil). Kartu KPI besar bersarang di dalam kartu header tidak
  dipakai lagi di halaman daftar modul. Halaman SDMS mengikuti
  pola yang sama: PageHeader ringkas tanpa eyebrow huruf besar,
  status sesi tampil sebagai badge/baris status tepat di bawah
  header, statistik lewat StatStrip; struktur wizard PKB tidak
  berubah oleh pola header ini.
- Daftar master (Pelanggan, Kendaraan, Layanan, Mekanik, Supplier,
  Voucher, dan sejenisnya) memakai tabel padat sebagai tampilan
  bawaan, kartu sebagai pilihan lewat toggle Tabel/Kartu yang
  tersimpan lokal per halaman, PageHeader + StatStrip (angka atas
  seluruh hasil pencarian/filter server, bukan halaman berjalan),
  dan toolbar pencarian debounce + filter status + "N per halaman".
  Aksi baris: Detail/Riwayat terlihat bila ada halamannya,
  Edit/Nonaktif/Hapus di menu titik tiga melayang (Hapus merah
  hanya di dalam menu, bukan tombol permanen), dan tombol
  Tambah/Edit/Nonaktif/Hapus hanya tampil bila pengguna memegang
  permission-nya. Nonaktif adalah jalan keluar data berriwayat;
  hapus hanya untuk yang belum pernah dipakai. Tarif/komisi
  mekanik dan utang per supplier (daftar dan detail) hanya
  manajerial: kolomnya hanya tampil dan payload server hanya
  mengirimnya untuk pemegang `reports-access` atau super-admin.
  Performa Mekanik adalah papan beban kerja tanpa angka uang untuk
  siapa pun (termasuk ekspor); angka uang hanya di Produktivitas
  dan Gaji Mekanik. Detail kendaraan menampilkan pemilik saat
  ini, aksi Pindah Pemilik (modal pemilik baru lewat pencarian
  pelanggan server, tanggal pindah, catatan opsional, akibat
  garansi aktif dan booking mendatang ikut pemilik baru
  dinyatakan sebelum simpan, hanya pemegang `vehicles-edit`),
  dan Riwayat Pemilik terbaru dulu dari prop
  `ownership_histories` dengan keadaan kosong menyebut pemilik
  saat ini. Label pemilik garansi dan booking membaca relasi
  customer hasil pindahan dari backend. Detail supplier satu pola
  PageHeader + StatStrip dengan utang per pembelian untuk
  manajerial. Nomor plat selalu tampil
  berspasi lewat helper `formatPlate`.
- Tabel daftar satu pola kanonis (`Dashboard/Table`): header
  `text-xs font-medium text-slate-500` (gelap slate-400) di atas latar
  slate-50 (gelap slate-800/60) dengan border bawah hairline, sel
  `px-4 py-3 text-sm`, baris hover slate-50 halus, pemisah baris
  slate-100 (gelap slate-800). Angka dan uang rata kanan
  `tabular-nums`, kolom aksi rata kanan dan selalu terlihat (kontainer
  gulir horizontal terkendali dengan lebar minimum tabel, kolom teks
  panjang terpotong rapi dengan tooltip). Halaman yang menulis tabel
  manual memakai konstanta `tableHeadClass`/`tableCellClass`/
  `tableHeadRowClass`/`tableBodyClass`/`tableRowClass` dari
  `Dashboard/Table`, bukan string kelas header sendiri. Header tabel
  bertint gradien sangat lembut dengan teks slate-600/slate-300
  (slate-500 gagal AA di atas tint), hover baris tint primary sangat
  tipis tanpa mengubah kepadatan; badan tabel tetap bebas dekorasi.
  `scope="col"`
  wajib di semua `th`. Ikon urut 16px: kolom terurut menonjol warna
  primary dengan `aria-sort`, kolom lain meredup. Tombol Detail baris
  master bergaya outline; tombol tindakan berikutnya transaksi tetap
  hitam sebagai aksi utama baris. Ditegakkan di daftar Order Service,
  Sparepart, Pelanggan, Kendaraan, Penjualan, Pembelian, dan tabel
  transaksi Laporan Keseluruhan; tabel cetak dan area SDMS di luar
  pola ini.
- Mutasi Stok dan Opname mengikuti pola modul yang sama: PageHeader,
  toolbar pencarian otomatis, tabel padat angka kanan, arah mutasi
  dari panah dan tanda (warna hanya untuk pengecualian seperti
  selisih dan modal tidak diketahui, nol meredup), ekspor/filter di
  overflow, tombol mengikuti permission, modal hanya manajerial.
  Sidebar Mutasi Stok satu menu saja tanpa submenu, masuk ke Riwayat
  dengan aksi Stok Masuk, Stok Keluar, dan Opname Stok yang jelas di
  header halaman mengikuti permission masing-masing (route lama tetap
  diakses lewat tombol itu, permission tidak digabung). Opname wajib
  per rak: sesi tidak bisa dimulai tanpa rak dan hitung bebas tanpa
  rak ditutup. Riwayat tanpa kartu statistik: satu baris
  ringkas hasil filter (total mutasi, masuk, keluar, bersih), chip
  arah Semua/Masuk/Keluar yang terlihat, filter lanjutan hanya
  Sparepart, Sumber, dan rentang tanggal (tanpa filter rak
  tersendiri), deskripsi bahasa lapangan. Riwayat tujuh kolom
  (Tanggal, Sparepart, Sumber, Jumlah, Referensi, Modal bila berhak,
  Aksi): pengguna jadi baris kedua Tanggal, sebelum ke sesudah jadi
  baris kedua Jumlah, catatan jadi baris kedua Referensi dengan
  tooltip utuh, sehingga tidak ada data yang hilang dari tampilan.
  Form Stok Masuk/Keluar terpusat `max-w-4xl` dengan panel empat
  angka utama (stok fisik, tereservasi, antrean menunggu, sesudah
  mutasi), rak dan status part satu baris keterangan, detail batch
  FIFO di lipatan `details`; alasan daftar tetap plus catatan, satu
  jalan keluar (tautan kembali), checkbox "Simpan lalu catat part
  berikutnya", dan deskripsi bahasa lapangan yang mengingatkan
  pembelian berfaktur tetap lewat Pembelian Sparepart. Daftar Opname
  tanpa kartu statistik: sesi Menunggu Persetujuan ditonjolkan dengan
  banner dan baris bertint bila ada, mulai opname lewat tombol yang
  membuka modal Rak dan Catatan. Sesi Opname ringkasan utamanya
  progres terhitung (jumlah, persen, bar, sisa) dan jumlah part
  berselisih, selisih bersih/absolut jadi keterangan kecil, plus
  langkah Hitung fisik, Ajukan persetujuan, Selisih disetujui;
  status sesi di daftar berupa badge, tidak dibedakan warna saja.
- Laporan Bengkel (Keseluruhan, Monitoring Keuangan Harian,
  Pendapatan Servis, Produktivitas dan Gaji Mekanik, Laba
  Sparepart, Inventaris Sparepart, Tertunggak) dan papan beban
  Performa Mekanik mengikuti pola modul yang sama: PageHeader
  ringkas beraurora dengan ekspor CSV di kanan, kartu saringan
  `velora-layered`, ringkasan angka lewat `StatStrip` (nol
  meredup, angka di atas nol teks gradien AA) atau satu kartu
  `SummaryGroup` untuk rincian uang panjang seperti keuangan
  harian, tabel manual memakai konstanta `Dashboard/Table`,
  badge status berborder tidak dibedakan warna saja. Kartu
  laba yang bisa negatif mempertahankan warna fungsional
  sukses/bahaya pada angkanya. Definisi angka, saringan,
  ekspor, dan pagination tidak berubah oleh pola tampilan ini;
  angka dan tabel laporan tetap diam tanpa ticker atau
  animasi masuk. Paket poles laporan: angka uang panjang
  (tampilan 13 karakter ke atas) di kartu ringkasan solid
  slate-900/slate-50 ukuran text-xl, gradien hanya angka
  pendek di atas nol, nol slate-600/slate-300 agar AA;
  header laporan satu-dua baris terpotong rapi dengan
  tooltip utuh, panel rapat, aurora dipertahankan;
  strip lima kartu 2/3/5 kolom (sm/lg/xl) agar tidak ada
  kartu yatim; kartu KPI sebaris sama tinggi (grid stretch),
  chip rata atas berukuran sama, area judul dan subjudul
  masing-masing dicadangkan dua baris pada sm ke atas bila
  strip yang sama punya judul/subjudul panjang agar chip,
  angka, dan subjudul sejajar dan label tidak dielipsis
  (strip berlabel pendek dan tile tanpa subjudul tetap rapat);
  chip titik status laporan
  dan Performa Mekanik sama-sama gradien per tone tanpa glyph,
  keadaan nol hanya opacity tanpa desaturasi; header
  kolom angka Performa Mekanik rata tengah, catatan kaki
  13px slate-600/slate-300; label submenu sidebar
  membungkus dua baris dengan tooltip nama penuh, bukan
  elipsis dan bukan melebarkan sidebar. Judul kartu laporan
  bahasa polos menyebut isi dan periodenya (mis. Pendapatan
  Servis Siap Diambil per Harian beserta rentang tanggal),
  bukan judul pertanyaan template; deskripsi header menyebut
  basis pengakuan angkanya dengan kalimat utuh. Label pendapatan
  servis menyebut status pengakuannya, "Pendapatan Servis (siap
  diambil/selesai)", dengan rentang periode laporan sebagai
  keterangan kecil di tile/baris ringkasannya, agar tidak terbaca
  sebagai pendapatan hari ini.
- Toolbar daftar satu pola (`Dashboard/Toolbar`): pencarian teks
  ikon di kiri dan otomatis ter-debounce sekitar 400ms tanpa tombol
  Terapkan, Enter menerapkan pencarian yang sama, mengosongkan kata
  kunci mengembalikan daftar penuh, chip status langsung berlaku.
  Filter lanjutan banyak field boleh tetap eksplisit dengan satu
  tombol Terapkan Filter bergaya sekunder di panelnya plus Reset.
  Pemilih jumlah selalu berlabel "N per halaman". Aksi sekunder
  toolbar (kolom, ekspor, cetak) masuk menu overflow titik tiga;
  aksi terlihat maksimal lima. Input tanggal native diberi
  `lang="id"`, tetapi format tampilnya tetap mengikuti locale
  browser; tanggal yang dirender aplikasi memakai helper
  `Utils/datetime` berformat Indonesia.
- Pencarian global Ctrl+K/Cmd+K (`Dashboard/CommandPalette`, tombol Cari di
  navbar berlabel pintasan mengikuti platform, Ctrl+K di Windows dan
  ⌘K di macOS, Alt+S membuka palet yang sama): satu kolom untuk nopol,
  nama pelanggan, nomor order, kode part, dan menu (placeholder,
  petunjuk kosong, dan petunjuk header menyebut menu yang sama), hasil
  berkelompok Order/Kendaraan/Pelanggan/Sparepart/Menu maksimal lima
  per kelompok dari endpoint `global-search` yang menggerbang tiap
  kelompok dengan permission modulnya. Navigasi panah + Enter + Esc,
  gerak modal Transitions.dev yang sama, tanpa dependency palet.
- Form tambah/edit data master satu pola wadah, mengikuti formulir
  sparepart (`Dashboard/PartForm`): satu kolom terpusat
  `mx-auto w-full max-w-4xl`, header halaman (tautan kembali, judul
  text-2xl, satu kalimat konteks) sejajar di dalam lebar wadah yang
  sama, bukan rata kiri sempit atau lebar penuh. Kaki form di kanan
  dengan urutan Batal (outline) lalu Simpan (hitam/putih netral);
  form panjang boleh memakai kaki lengket seperti sparepart dan
  kendaraan. Berlaku untuk Pelanggan, Kendaraan, Sparepart, Jasa,
  Kategori Jasa, Kategori Sparepart, Supplier, Mekanik, Voucher,
  dan Pengguna. Form pengaturan satu kolom mengikuti pola yang sama
  (Profil Bengkel, Pembayaran, Konfigurasi WhatsApp); halaman
  pengaturan berisi daftar, tabel, atau status koneksi tetap lebar
  penuh. Form yang memang modal (Tipe Motor, Role) tetap modal;
  edit Mekanik halaman form yang sama dengan tambah, bukan modal.
  Nama supplier dan nama/telepon mekanik sama persis diperingatkan
  dan hanya tersimpan sesudah konfirmasi sadar. Kelayakan voucher
  dipilih lewat pencarian server terbatas 20 hasil berchip, pilihan
  lama tampil utuh walau di luar hasil pencarian, dan katalog
  part/jasa tidak pernah dimuat seluruhnya ke form. Form transaksi kasir dan wizard PKB di luar
  pola ini karena tata letaknya beda fungsi. Di layar sempit wadah
  penuh dengan padding halaman, tanpa gulir horizontal.
- Shimmer hanya untuk skeleton/loading. Marquee hanya landing;
  meteors, sparkles, dan typewriter tidak dipakai di dashboard
  operasional. Badge status satu pola latar `bg-*-50` di terang dan
  `dark:bg-*-950/40` di gelap; keadaan kosong satu pola
  `Dashboard/EmptyState` (ikon lingkaran chip, judul,
  deskripsi, satu aksi opsional milik halaman; padding
  daftar/tabel `py-10`, kartu kecil `py-6`, bukan area
  kosong sangat besar).
- Semua animasi hanya hidup pada `prefers-reduced-motion:
  no-preference` dan mati pada reduce, termasuk transisi dekoratif
  spotlight dan card-hover serta animasi bawaan Tailwind dekoratif.
  Gerak permukaan 150-220ms hanya transform/opacity/border/shadow.
  Aurora tidak boleh menutupi atau menurunkan kontras konten.
- Permukaan non-laporan mengikuti pola modul yang sama: Penjualan,
  Pembelian, dan Pengaturan memakai panel header beraurora
  `PageHeader` (Pengaturan dengan tombol simpan di header dan kaki
  lengket), formulir Order Service panel berlapis dengan header kaca
  dan logo bersama, keadaan nonaktif katalog berborder putus-putus
  agar beda dari terpilih. Label sidebar membungkus dua baris dengan
  tooltip nama penuh; item dipin tampil sekali di atas dan entri
  seksinya disembunyikan kecuali saat mencari. Keadaan kosong
  ringkas, grafik tren Dashboard tidak lebih tinggi dari kebutuhan.
  Agenda kosong Kalender Appointment satu pesan dan satu aksi
  (keadaan kosong di bawah kartu tanggal, tanpa pengulangan pesan
  dan tombol di kartu tanggal). Kolom Referensi Riwayat Mutasi
  menampilkan referensi sekali; sub-barisnya hanya pihak lawan
  atau konteks catatan yang sudah dibersihkan dari pengulangan
  nomor referensi, tooltip memuat catatan utuh. Panel ringkasan
  formulir Order Service rapat mengikuti isi (tinggi maksimum,
  bukan tetap), tombol pembayaran meredup sampai formulir valid
  tanpa mengubah kapan tombol itu aktif, kaki simpan berpadding
  bawah, dan tautan Riwayat nonaktif di header terbaca
  (slate-500/slate-400 tanpa opacity). Select saringan
  Penjualan/Pembelian berpadding kanan agar chevron tidak
  menyentuh teks dan cukup lebar untuk label terpanjangnya
  ("Semua Pembayaran", "15 per halaman") tanpa kehilangan huruf,
  kolom pencarian saringan cukup lebar dengan placeholder pendek
  yang tidak terpotong (termasuk pencarian Kalender Booking),
  kolom Nomor Pembelian cukup lebar untuk nomor transaksi penuh
  tanpa mengorbankan lebar kolom Item, kolom Supplier Pembelian
  cukup lebar untuk nama supplier panjang, dan sub-baris
  Referensi Riwayat Mutasi bersih dari tanda baca menggantung
  bekas nomor yang tidak diulang (termasuk titik dua sebelum
  catatan kurung legacy) serta membungkus tanpa elipsis dengan
  tooltip catatan utuh.
- Area bebas dekorasi: kasir/POS, tabel padat, wizard PKB SDMS,
  halaman SDMS, dan struk termal. Di area itu kecepatan dan kejelasan
  adalah desainnya.

### Gerak permukaan sesekali
Modal dan menu titik tiga memakai kelas `motion-modal-enter/leave`
dan `motion-menu-enter/leave` di `resources/css/motion.css`,
diadaptasi dari resep
Transitions.dev: modal masuk 250ms skala 0.96 dan keluar 150ms,
menu masuk 200ms skala 0.97 dan keluar 120ms skala 0.99, tumbuh
dari pemicunya, hanya opacity dan transform, easing `--ease-out`
project. Pada `prefers-reduced-motion: reduce` gerak posisi mati
dan hanya fade 120ms yang tersisa. Resep yang lebih besar (panel
reveal 400ms, success check 550ms) tidak dipakai di area operasional.

### Gerak umpan balik (Paket Gerak Halus)
Gerak adalah umpan balik, bukan dekorasi yang terus bergerak dan
bukan beban PC bengkel. Hanya transform dan opacity yang
dianimasikan; jangan menganimasikan width/height/margin/padding/
top/left/blur/filter/bayangan besar/background-position. Semua
gerak umpan balik di bawah 300ms, ease-out, bisa diinterupsi,
tidak memblokir; hover hanya perangkat yang bisa hover. Tanpa
library animasi, JavaScript terus-menerus, atau `will-change`
menyeluruh. Pada `prefers-reduced-motion: reduce` gerak posisi
dan drift mati, hanya fade pendek yang tersisa.

- Perpindahan halaman mereset gulir kontainer utama shell ke atas
  hanya saat path berubah; ganti filter/query di halaman yang sama
  tidak melompat, fokus dan isian formulir tidak diganggu.
- Perpindahan halaman: konten shell dashboard masuk fade dan naik
  4px selama 180ms (`motion-page-enter`, dikunci per path di
  `DashboardLayout` agar reload sebagian dan ganti filter tidak
  mengulang animasi). Sidebar dan Navbar tidak masuk ulang;
  fokus, scroll, dan isian formulir tidak diganggu.
- Pill menu aktif Sidebar tidak digeser fisik antar item karena
  pengukuran layout-nya rapuh (dropdown, menu dipin, mode ciut,
  saringan pencarian); permukaan pill baru memudar masuk 200ms
  di belakang teks (`velora-active-pill::before`).
- Tombol utama yang menyatakan `pressFeedback` eksplisit pada
  `Dashboard/Button`: feedback tekan scale 0.98 selama 150ms,
  target klik tidak berubah. Tombol kecil berulang
  (edit/hapus/modal), baris tabel, dan kontrol kasir berulang
  tetap diam karena tidak memasang prop itu.
- Toast dirender sendiri oleh `Dashboard/MotionToaster`
  bersama untuk `DashboardLayout` dan `ServiceOrderLayout`:
  masuk 220ms fade dan turun 6px, keluar 160ms, isi/durasi/
  urutan/klik tidak berubah. Peran live region diturunkan dari
  tipe toast di renderer itu (sukses/loading `role=status`
  polite, error `role=alert` assertive), bukan dari opsi per
  tipe react-hot-toast yang tertimpa ariaProps bawaannya.
  Animasi bawaan react-hot-toast
  (masuk 350ms skala 0.6, keluar 400ms) tidak dipakai. Badge
  status beralih warna 180ms (`motion-status`) tanpa bergerak.
- Satu-satunya gerak berulang: drift aurora sangat pelan di
  Login (28s) dan aurora shell hanya di Dashboard utama (32s,
  `velora-shell-aurora-drift`), composite-only lewat transform.
  Teks gradien diam; animasi background-position lama dimatikan
  karena angka statistik harus tetap diam.
- Tetap diam: baris tabel, angka statistik, Command Palette dan
  aksi keyboard, pencarian, formulir kasir, formulir Order
  Service, SDMS/wizard PKB, cetak, dan struk. Number ticker dan
  animasi masuk kartu tidak dihidupkan lagi.

### Domain-Specific Components
- POS/kasir: target sentuh dan kepadatan dipertahankan; radius mengikuti
  skala baru, tanpa aurora, beam, atau animasi dekoratif.
- Wizard PKB SDMS dan struk termal tidak disentuh paket visual ini.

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
"Dashboard operasional bengkel padat data rasa shadcn tenang: kanvas
zinc slate-50 (gelap slate-950), kartu putih/slate-900 rounded-xl
border slate-200/slate-800 shadow-sm, tombol utama netral slate-900
(gelap slate-50), aksen indigo kecil untuk fokus dan penanda aktif,
teks Inter text-sm, judul semibold tracking rapat, ikon Tabler, mode
gelap penuh, transisi warna 150ms. Sentuhan Velora jelas terlihat di shell,
header panel, chip ikon, dan tile, terkendali di tabel padat."

### Color References
Neutral Action #18181b / gelap #fafafa, Zinc Canvas #fafafa, Zinc
Night #09090b, Workshop Indigo #4f46e5 sebagai aksen, Signal Cyan
#06b6d4 pendamping gradien, Success Emerald #059669, Warning Amber
#d97706, Danger Rose #e11d48.

### Component Prompts
- "Halaman daftar dengan tabel padat: panel header beraurora ringkas,
  kartu putih rounded-xl border slate-200 berlapis bayangan tint brand,
  judul semibold solid, tombol utama netral slate-900 rounded-lg,
  filter text-sm, header tabel tint gradien lembut, badge status
  lembut berborder, pasangan dark: slate-900/slate-800 untuk semua
  permukaan. Aurora shell memudar sebelum tabel."
- "Form di kartu rounded-xl: label text-sm medium di atas input
  h-11 border slate-300 rounded-lg shadow-sm fokus ring indigo,
  error danger text-xs di bawah field, footer tombol outline batal
  dan tombol utama netral simpan."

### Incremental Iteration
- Halaman baru memakai Rasa 3 dan komponen bersama sejak awal,
  termasuk dark:. Jangan menghidupkan lagi radius 2xl untuk kartu
  biasa, gradien kartu statistik, atau tombol utama indigo bawaan.
- Pemanggil lama berwarna primary disamakan per modul saat file
  disentuh. Jangan codemod warna primary massal tanpa penilaian
  visual per modul.
- Jangan menambah keluarga warna/font/ikon atau dependency visual
  baru tanpa memperbarui dokumen ini.

## 7. Katalog Komponen Bersama

Daftar ini sumber kebenaran komponen yang sudah ada. Cek katalog ini dan
pola modul terdekat sebelum membuat komponen baru; jangan menciptakan
komponen ketiga untuk tugas yang sudah punya komponen. Import memakai
alias `@/Components/...`. Katalog disusun 2026-12-13 dan diperbarui pada Paket Visual
Rasa 3; menambah atau mengubah komponen bersama wajib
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
| `Dashboard/Button` | Tombol aksi dashboard | `type`: `link`, `button`, `submit`, `delete`, `modal`, `edit`, `bulk`; `label`, `icon`, `href`/`url`, `loading`, `className`. `variant`: `primary` netral, `outline`, `ghost`, `danger`. Feedback tekan scale 0.98 150ms hanya bila pemanggil memasang `pressFeedback` eksplisit (tombol utama); tombol kecil berulang tetap diam. Tanpa variant dan tanpa `className` menjadi primary netral; warna `className` pemanggil lama tidak ditimpa. `type="delete"` sudah berisi konfirmasi beralasan wajib (audit log), hapus, dan reload sendiri; `confirmText` menyebut akibat hapus spesifik modul, pesan penolakan server ditampilkan apa adanya. |
| `Dashboard/Input` | Input teks/angka/tanggal satu baris | `label`, `type`, `errors`, `id`, sisanya diteruskan ke elemen input. Tinggi 44px, rounded-lg. |
| `Dashboard/Select` | Pilihan native satu nilai | `label`, `value`, `onChange`, `errors`, `required`; opsi sebagai `children` elemen `option`. |
| `Dashboard/AuditReasonField` | Alasan wajib aksi sensitif audit log | `value`, `onChange`, `errors`, `required`, `label`, `hint`, `placeholder`. Nilai dikirim pemanggil sebagai `audit_reason`; konfirmasi hapus/batal memakai helper `confirmWithReason` di `Utils/confirm.js`. |
| `Dashboard/TextArea` | Teks multi-baris | `label`, `errors`, `rows`, `id`. |
| `Dashboard/Checkbox` | Checkbox berlabel | `label`, `errors`, `id`; `checked`/`onChange` diteruskan. Isian tercentang indigo dari aturan bersama `app.css`, sama untuk checkbox/radio inline di halaman lain. |
| `Dashboard/Autocomplete` | Pilihan dengan pencarian dari data yang sudah dimuat | `label`, `value`, `onChange`, `options`, `displayField`, `searchFields`, `errors`, `required`, `onCreateNew` + `createLabel` untuk tombol buat baru, `renderOption`, `getOptionDisabled`. Bukan untuk fetch server; data disiapkan halaman. |
| `Dashboard/PartSearchPicker` | Pencarian sparepart server terbatas 20 hasil | `label`, `selectedPart`, `onSelect`, `context` (`purchase` untuk harga beli berpermission pembelian), `placeholder`, `errors`. Satu kolom kode/nama resmi/alias pasaran/kode lokal/barcode, debounce dan pembatalan basi, keadaan belum mencari/mencari/tanpa hasil/gagal, keyboard panah dan Enter. Dipakai penjualan, pembelian, stok masuk/keluar, saringan riwayat dan laporan inventaris; katalog tidak pernah dimuat seluruhnya. |
| `Dashboard/PartySearchPicker` | Pencarian pelanggan/supplier server terbatas 20 hasil | `label`, `routeName`, `selected`, `onSelect`, `placeholder`, `error`, `onAddNew` + `addLabel` untuk tambah cepat. Snapshot edit datang sebagai pilihan awal; master tidak dimuat seluruhnya. Debounce, pembatalan basi, keyboard panah dan Enter. |
| `Dashboard/PartTransactionForm` | Formulir bersama buat/edit penjualan dan pembelian sparepart | `kind` (`sale`/`purchase`), `transaction`, `selectedParty`, `salesOrder`, `availableVouchers`, `cashDenominations`. Identitas ringkas, pencarian part server berkode konteks penjualan/pembelian (part nonaktif dan harga modal tidak tampil di penjualan), item terpilih, penyesuaian item/transaksi dilipat, jatuh tempo pembelian opsional, kunci idempoten stabil per formulir, pecahan kembalian supplier diteruskan apa adanya, ringkasan pembayaran lengket, tombol utama penjualan langsung serahkan menjadi Selesai dengan sisa piutang, pemesanan/draf murni sekunder, pembeli umum tanpa data hanya lunas langsung tanpa garansi, stok terlihat di baris, pembayaran basi ditandai dan bisa dikosongkan, entri cepat fokus/Enter/barcode/part cepat, pembulatan Rp100 hanya tunai, header tanpa kartu pola PageHeader, ringkasan pembayaran datar berbaris hairline tanpa kartu bersarang dan angka berulang, nol meredup, baris item grid ringkas, di bawah xl item sebelum identitas dua kolom ringkas, aside lengket berbatas tinggi dengan tombol utama dan sekunder utuh terlihat pada 1440x900. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/PartTransactionList` | Daftar transaksi penjualan dan pembelian sparepart | Ekspor `QueueCards`, `ViewToggle`, `RowActions`, `CloseMenuOnViewportChange`, `StatusBadge`, `PaymentBadge`, `SearchField`, `FilterSelect`, `EmptyList`, hook `useStoredView` dan `useDirectFilters`. Tabel padat bawaan dengan pilihan kartu tersimpan lokal, kartu antrean status bisa diklik ke saringan yang sama, pencarian langsung debounce, satu aksi utama berikutnya (hitam; `primary.variant: 'outline'` untuk Detail master) dan aksi sekunder menu titik tiga; badge status/pembayaran satu pola latar `bg-*-50`/`dark:bg-*-950/40`, terpotong rapi di dalam sel dengan `title` utuh; `EmptyList` memakai `Dashboard/EmptyState`; `QueueCards` memakai chip titik status pola resmi per tone di kiri label (meredup hanya saat nol) plus pill hitungan, terangkat 2px saat hover, spotlight pointer, keadaan aktif pill gradien lembut. Menu titik tiga anchored portal Headless UI agar tidak terpotong overflow tabel/kartu, membuka ke atas bila ruang bawah kurang, dan tertutup saat klik luar, Escape, gulir halaman, atau ubah ukuran jendela. |
| `Dashboard/PartForm` | Formulir bersama tambah dan edit sparepart | `mode` (`create`/`edit`), `part` untuk edit, `suppliers`, `categories`. Satu kolom terpusat `max-w-4xl`, seksi Identitas Part, Harga dan Harga SDMS, Stok dan Rak, Kesesuaian Katalog, lalu Garansi dan Deskripsi terlipat. Supplier utama dan alternatif resmi dipilih lewat pencarian server terbatas berchip, pilihan lama tampil utuh termasuk yang nonaktif, harga beli terakhir per supplier dari pembelian diterima tampil apa adanya atau dinyatakan belum pernah dibeli. Kategori chip checkbox, harga SDMS menyatu di seksi harga, penyesuaian stok edit berketerangan wajib, kaki lengket menyebut perubahan belum disimpan dan tombol simpan berlabel akibat. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/ServiceForm` | Formulir bersama tambah dan edit jasa | `mode` (`create`/`edit`), `service` untuk edit, `categories`, `mechanics`. Satu kolom terpusat `max-w-4xl`, seksi Identitas Layanan (kategori wajib, kode manual SDMS atau otomatis, alias nama pasaran), Harga dan Durasi, Status dan Alat, garansi/insentif/potongan, lalu Kesesuaian Katalog dan harga khusus per tipe. Nama sama persis diperingatkan dan hanya tersimpan sesudah konfirmasi sadar; pemicu potongan dicari dari server terbatas hasil. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/MechanicForm` | Formulir bersama tambah dan edit mekanik | `mode` (`create`/`edit`), `mechanic` untuk edit, `canViewManagerial`. Satu kolom terpusat `max-w-4xl`, seksi Identitas Mekanik, Tarif dan Komisi (hanya manajerial, server tidak mengirim nilainya ke non-manajerial), lalu Catatan. Kode sumber historis opsional dan unik untuk migrasi Access. Nama atau telepon sama diperingatkan dan hanya tersimpan sesudah konfirmasi sadar. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/SupplierForm` | Formulir bersama tambah dan edit supplier | `mode` (`create`/`edit`), `supplier` untuk edit. Satu kolom terpusat `max-w-4xl`, seksi Identitas Supplier, Kontak Supplier, lalu Alamat dan Status. Nama sama persis diperingatkan seperti tambah cepat dan hanya tersimpan sesudah konfirmasi sadar; edit diri sendiri tidak memperingatkan. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/VoucherForm` | Formulir bersama tambah dan edit voucher | `mode` (`create`/`edit`), `voucher` untuk edit. Satu kolom terpusat `max-w-4xl`, seksi Identitas Voucher, Potongan (dengan estimasi), Masa Berlaku dan Kuota, lalu Kelayakan Item pada cakupan item. Picker part/jasa/kategori pencarian server terbatas 20 hasil berchip, pilihan lama tampil utuh; tanpa saklar gabung diskon karena voucher boleh bertumpuk. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/AppointmentForm` | Formulir bersama buat dan edit booking | `mode` (`create`/`edit`), `appointment` untuk edit, `settings`, `selectedDate`. Satu kolom terpusat `max-w-4xl`, seksi Jadwal Kedatangan (tanggal plus slot dari server dengan sisa kapasitas, keadaan memuat/gagal/libur/kosong, slot lama edit tetap terlihat), Pelanggan dan Kendaraan (mode tercatat mencari pelanggan server dan memilih kendaraan miliknya, mode baru nama/telepon/plat), Pengantar opsional terpisah dari pemilik, lalu Jasa Awal pencarian server terbatas dengan harga/durasi, keluhan, dan catatan. Tanpa mekanik: booking janji jam kedatangan, mekanik ditentukan saat mulai dikerjakan. Error per field memfokuskan field pertama, Batal isian kotor minta konfirmasi, tombol simpan berlabel akibat. Halaman Create/Edit hanya pembungkus tipis. |
| `Dashboard/AppointmentBooking` | Status dan aksi baris booking bersama daftar dan kalender | Ekspor `BOOKING_STATUS` (Terjadwal/Dikonfirmasi/Sudah Datang/Tidak Datang/Dibatalkan/Selesai dengan titik status tenang), `BookingStatus` (status, status WhatsApp terakhir, alasan batal), helper nama/telepon kontak (pengantar didahulukan, lalu tamu, lalu pelanggan tercatat, sama seperti `contactName()`/`contactPhone()` backend) dan plat berspasi, dan hook `useBookingActions(can)` yang menghasilkan satu aksi utama kontekstual (tombol Sudah Datang terlihat langsung untuk booking Terjadwal/Dikonfirmasi yang berhak: menuju check-in Penerimaan Cepat pada hari kedatangan, nonaktif beralasan di luar hari itu karena backend hanya menerima check-in hari kedatangan; atau Buka Order), penanda Lewat Jadwal pada status booking aktif bertanggal lampau plus kartu penanda Lewat Jadwal di Daftar dan Kalender Booking dari hitungan baca-saja `stats.overdue` plus menu titik tiga Konfirmasi/Tidak Datang/Edit/Pengingat WhatsApp/Ekspor ICS/Batal beralasan sesuai status dan permission. Tanpa Hapus dan tanpa mekanik. |
| `Dashboard/SdmsPriceCheck` | Cek harga SDMS satu part | `partNumber`, `buyPrice`, `sellPrice`, `onUseAsSellPrice` opsional, `variant` (`panel` bawaan untuk detail, `embedded` menyatu berdivider di seksi harga formulir). Harga SDMS acuan HET berdampingan harga jual/beli lokal dan selisih, waktu cek, keadaan memuat/gagal/lambat, part generik tanpa part number dijelaskan tidak bisa dicek. Tidak pernah menimpa harga lokal kecuali tombol pakai diklik. Dipakai detail, buat, dan edit sparepart. Di daftar sparepart, Cek Harga SDMS mengecek semua baris tampil bertahap 20 per permintaan (pagar backend per request dipertahankan): badge dan ringkasan terisi bertahap, progres "Mengecek X dari Y" dengan bilah progres, tombol nonaktif selama berjalan, batch gagal tidak membatalkan batch lain, dan 401 di tengah berhenti dengan hasil sebelumnya tetap tampil. |
| `Dashboard/PartSaleModals` | Modal detail penjualan sparepart | Modal ubah status (mengikuti matriks transisi server, pengingat DP pemesanan, Selesai berarti barang diserahkan boleh belum lunas, alasan pembatalan) dan pilihan cetak invoice/POS. State dan logika tetap di halaman detail penjualan; komponen ini hanya tampilan. |
| `Dashboard/PartPurchaseModals` | Modal detail pembelian sparepart | Modal ubah status dan terima barang sebagian per item (tanggal penerimaan aktual, jumlah diterima kini per item, sisa tetap ditunggu; edit/pembatalan tertutup sesudah penerimaan sebagian) serta retur/koreksi item khusus super admin beralasan wajib. State dan logika tetap di halaman detail pembelian; komponen ini hanya tampilan. |
| `Dashboard/ListBox` | Multi-pilih hak akses | `selected`, `data` (item `{id, name}`), `setSelected`, `label`, `errors`. Khusus pola role/permission, bukan select umum. |
| `Dashboard/Toolbar` | Toolbar daftar: `SearchInput`, `PerPageSelect`, `ToolbarOverflow`, hook `useDebouncedSearch` | Pencarian ikon kiri otomatis ter-debounce dengan ikon yang berubah warna saat fokus dan ring fokus primary, label jumlah "N per halaman" dengan lebar minimum dan padding kanan chevron agar teks tidak terpotong, aksi sekunder di menu titik tiga berpermukaan berlapis dengan item aktif pill gradien lembut. Parameter query tetap milik halaman dan tidak diubah komponen ini. |
| `Dashboard/CommandPalette` | Palet pencarian global Cmd+K/Ctrl+K (Alt+S sama) | `open`, `onClose`. Hasil entitas dari endpoint `global-search` (kelompok digerbang permission modul di server, maks 5 per kelompok) plus menu dari `Utils/Menu` yang sama dengan sidebar. Debounce 300ms, permintaan basi dibatalkan, panah/Enter/Esc, keadaan kosong mengajari; panel palet radius xl border slate-200/dark slate-800 shadow-lg (bukan permukaan velora-layered modal umum), header palet bertint gradien lembut, fokus input ditandai garis bawah dan ikon primary, item aktif pill gradien lembut berbar aksen kecil, label kelompok kontras AA. Dipasang di `DashboardLayout` (pemicu tombol Cari di `Navbar`) dan di `ServiceOrderLayout` agar Cmd+K/Ctrl+K juga bekerja di formulir Order Service, dengan pola pintasan dan daftar perintah yang sama; logika buka/tutup bersama di hook `Hooks/useCommandPalette.js`. |
| `Dashboard/Search` | Pencarian daftar | `route` atau `url`, `placeholder`, `initialValue`; submit GET dengan query `q`. |
| `Dashboard/IconPicker` | Memilih ikon Tabler | `label`, `value`, `onChange`, `errors`. Dipakai kategori part. |

### Tampilan dan data

| Komponen | Pakai untuk | Props kunci dan catatan |
|---|---|---|
| `Card` (root) | Kartu umum, kanonis | `children`, `className`; subkomponen `CardHeader`, `CardTitle`, `CardBody`. Paling banyak dipakai di dashboard. |
| `Dashboard/Card` | Kartu form berheader ikon dan footer | `icon`, `title`, `footer`, `form` (bila diisi, kartu menjadi elemen form). Baru satu pemakai; jangan mencampur dua jenis Card dalam satu halaman. |
| `Dashboard/Table` | Tabel daftar pola kanonis | Subkomponen `Table.Card` (radius xl, permukaan berlapis), header bertint gradien lembut teks slate-600/slate-300, hover baris tint primary tipis, `Table.Thead`, `Table.Tbody`, `Table.Th` (`align`, `ariaSort`, sudah `scope="col"`), `Table.Td` (`align`), `Table.Empty` (`colSpan`, `message`, aksi opsional sebagai `children`, memakai `Dashboard/EmptyState` padding `py-10`); konstanta kelas `tableHeadClass(align)`, `tableCellClass(align)`, `tableNumericCellClass`, `tableHeadRowClass`, `tableBodyClass`, `tableRowClass`, `tableSortButtonClass(align)` untuk tabel manual daftar utama. |
| `Dashboard/Pagination` | Navigasi halaman daftar | `links` dari paginator Laravel; tidak tampil bila halaman tunggal. Pill aktif chip gradien indigo ke cyan teks putih, fokus keyboard eksplisit ring primary. |
| `Dashboard/EmptyState` | Keadaan kosong satu pola daftar dan kartu | `icon`, `title`, `description`, `action` (satu aksi opsional dari pemanggil), `className`. Ikon dalam lingkaran chip gradien indigo ke cyan; perilaku reset/buat tetap milik halaman. Dipakai `Table.Empty`, `PartTransactionList.EmptyList`, dashboard utama, daftar utama, dan tabel laporan; padding daftar/tabel `py-10`, kartu kecil `py-6`. |
| `Dashboard/Widget` | Kartu statistik lama (hanya halaman Dashboard legacy) | `title`, `subtitle`, `total`; prop `icon`/`color` lama diterima tetapi tidak digambar, chip titik status slate pola resmi. Tile KPI baru memakai `Dashboard/PageHeader` StatTile, bukan Widget. |
| `Dashboard/PageHeader` | Panel header halaman modul ringkas beraurora, strip statistik padat, dan ringkasan berkelompok | Ekspor `PageHeader` (`title`, `description`, `wrapDescription` untuk kalimat penjelasan yang membungkus penuh tanpa elipsis seperti Laporan Gaji Mekanik, aksi sebagai `children` di kanan; panel header ringkas beraurora bergaris beam gradien, judul solid, dekorasi panel dan aurora shell mati saat cetak), `StatStrip` (`items`, enam tile menjadi enam kolom di xl) dan `StatTile` (`title`, `value`, `subtitle`, `detail`, `tone` warning/primary/accent/success/danger/slate, `format` number/currency, `href`/`onClick`/`active` (tanpa prop `icon`: tile KPI resmi titik status, glyph ikon tidak dipakai); chip titik status gradien per tone meredup hanya saat nol (nilai negatif tampil penuh, tone Laba menjadi danger saat negatif; gradien warning 700 ke 600 agar titik putih minimal 3,19:1), angka di atas nol teks gradien AA di atas kartu solid, nol meredup, judul membungkus dua baris tanpa elipsis dan area judul/subtitle masing-masing dicadangkan dua baris pada sm ke atas bila strip yang sama punya judul/subtitle panjang, kartu sebaris sama tinggi (strip grid stretch, tile `h-full`) dengan chip rata atas berukuran sama agar angka sejajar, subtitle tidak terpotong agar rincian angka laporan tidak hilang, angka panjang solid dan nol AA, tile tanpa subtitle rapat tanpa area subtitle; tile interaktif terangkat 2px, spotlight pointer dengan padanan fokus, mati pada reduced-motion), `SummaryGroup` (`title`, `rows`) dan `SummaryRow` (`label`, `hint`, `value`, `format`, `href`, `strong`; label kiri nilai tabular kanan, nol meredup). Pola dashboard utama yang digeneralisasi untuk halaman modul; tile antrean dashboard utama memakai bagian bersama `StatTileChip`/`StatTileNumber` dari file ini, kartu keuangan dan `EmptyState` bersama tetap seperti sebelumnya. |
| `Dashboard/MechanicReportBreakdown` | Rincian gaji/produktivitas mekanik yang bisa diperiksa | Ekspor `EstimasiLamaBadge` (penanda order lama tanpa snapshot), `TarifSnapshotList` (tarif snapshot berkelompok per menit, entri estimasi tarif kini berlabel), dan `MechanicOrderBreakdown` (baris rincian per order: menit standar x tarif snapshot = upah menit, insentif per jasa beserta persen dan basisnya). Dipakai Laporan Gaji Mekanik dan Produktivitas Mekanik; angka datang dari server, komponen hanya menampilkan. |
| `Dashboard/Barcode` | Render barcode part | `value` dan opsi jsbarcode. Dipakai halaman Parts. |
| `Dashboard/Skeleton` | Placeholder loading | Ekspor `Skeleton`, `SkeletonText`, `SkeletonCard`, `SkeletonTable`, `SkeletonProductGrid`, `SkeletonStats`, `SkeletonList`, `SkeletonAvatar`. Belum dipakai halaman mana pun; periksa tampilan terang/gelap sebelum pemakaian pertama. |

### Modal

| Komponen | Pakai untuk | Props kunci dan catatan |
|---|---|---|
| `Dashboard/Modal` | Wadah modal, kanonis | `show`, `onClose`, `title`, `maxWidth` (`sm` sampai `5xl`), `closeable`, `scrollable`, `panelClassName`, `headerAction` (aksi di baris judul, di luar isi bergulir). Panel selalu `relative` agar di atas backdrop; permukaan berlapis bertint brand, judul modal bertint gradien lembut, backdrop blur; isi modal tidak perlu mengulang `relative` untuk menerima klik. |
| `Dashboard/AddSupplierModal`, `Dashboard/AddPartCategoryModal` | Tambah cepat supplier/kategori part | `isOpen`, `onClose`, `onSuccess`. |
| `Dashboard/QuickCreatePartModal`, `Dashboard/QuickCreateVehicleModal` | Buat cepat part/kendaraan dari form lain; kendaraan bisa memilih tipe motor dari master lintas merek, merek/model manual tetap bisa | `isOpen`, `onClose`, `initialName`/`initialPlateNumber`, `onSuccess`. |
| `POS/AddCustomerModal` | Tambah pelanggan di kasir | `isOpen`, `onClose`, `onSuccess`. |
| `Dashboard/SDMSAuthModal` + `Dashboard/SDMSSessionStatus` | Login dan status sesi SDMS | `show`, `onClose`, `sdms`, `redirectTo`; status: `sdms`, `compact`. |
| `PaymentReceiptModal` | Terima/bayar pembayaran per pecahan | `show`, `onClose`, `onConfirm`, `totalAmount`, `cashDenominations` (dengan stok laci), `initialPayment`, `direction` (`receive`/`pay`), `serverError`/`errors`. Metode Cash/Non-Tunai (QRIS, transfer, EDC)/Campuran; nominal non-tunai selalu diisi manual agar DP sebagian sah; pecahan cash wajib pasti; tombol simpan nonaktif beralasan terbaca selama prasyarat metode belum terpenuhi, termasuk tunai diterima masih Rp0, tanpa memblokir DP sebagian yang sah; pembulatan manual pembayaran turun kelipatan Rp500 dibedakan dari pembulatan tagihan Rp100; kembalian pelanggan tidak pas diperingatkan akan ditolak server; pada `direction: 'pay'` pecahan fisik kembalian dari supplier wajib diisi persis dan dikirim sebagai `change_denominations`, server tidak mengarang komposisi laci; payload membawa `idempotency_key` unik per pembukaan modal dan `payment_records` per baris metode. |
| `DenominationInput` | Satu input pecahan uang setia prototipe Stitch | `denominations`, `values`, `onChange`, `title`, `helper`, `idPrefix`, `limitToStock`, `showStock`, `recordedValues`, `markChanged`, `manual`, `onReset`/`resetLabel`, dan nominal manual opsional `amount`/`onAmountChange`/`amountError` di kartu total yang sama. Kartu total nominal (bisa diketuk untuk nominal persis bila permukaan punya nominal manual, tanpa chip nominal cepat, bukan kotak terpisah di atas) + pill jumlah pecahan + Reset saat total >0, grid card pendek menaik dua kolom di mobile, tiga/empat kolom mengikuti lebar komponen di desktop agar card tidak melebar kosong (min-height 80px, radius 14px, gap 10px, geometri kode Stitch pemilik), klik seluruh badan card termasuk lencana ×N/+1 tambah satu, stok dan lencana ×N/+1 sebaris di dasar card kiri strip minus kanan selebar 56px setinggi penuh card yang kliknya mengurangi satu, koreksi angka persis lewat chip ringkasan, tanpa motif lingkaran besar, chip ringkasan, satu baris koreksi angka persis untuk pecahan terpilih yang hilang saat jumlah pecahan itu kembali 0. Tidak ada stepper per pecahan dan tidak ada tabel pecahan kedua. Warna/nama tile di `Components/DenominationAccent`, logika jumlah di `Utils/denominations`. |
| `ServiceOrder/OdometerCheckInModal`, `ServiceOrder/VehicleHistoryModal` | Check-in odometer, riwayat kendaraan | `isOpen`/`show`, `onClose`, `onSuccess`/`vehicle` + `serviceHistory`. |
| `Dashboard/QuickCreateCustomerModal`, `Dashboard/QuickCreateServiceModal` | Buat cepat pelanggan/jasa | Sudah ada tetapi belum ada pemanggil; periksa wiring `onSuccess` sebelum memakai, jangan membuat versi baru. |

Konfirmasi aksi memakai helper `Utils/confirm.js` (`confirmAction`,
SweetAlert2) dan notifikasi ringan memakai toast react-hot-toast.
Dilarang `alert()`/`confirm()` bawaan browser.

### Komponen domain

Komponen berikut terikat modulnya; ikuti polanya di dalam modul yang
sama, jangan digeneralisasi tanpa promosi seperti aturan 5 di atas.

- Service order: `Dashboard/ServiceOrderForm` (formulir bersama Buat
  dan Edit Order Service; `Create.jsx`/`Edit.jsx` hanya pembungkus
  tipis mode create/edit; alur jasa di awal, part menyusul, mekanik
  boleh kosong sampai mulai dikerjakan, pembayaran pilihan; kolom
  identitas ringkas: pencarian di atas, isi manual dilipat, kartu
  identitas sesudah pelanggan dan kendaraan terpilih; kolom tengah
  pencarian katalog server jasa/sparepart terbatas 20 hasil (part tidak pernah dimuat seluruhnya; kode, nama resmi, dan alias pasaran dalam satu kolom; saringan kesesuaian tipe motor dengan saklar tampilkan semua; harga jasa mengikuti tipe terpilih) dengan lencana jumlah
  terpilih, pemilih jasa tujuan sparepart, dan daftar item terpilih
  berkelompok part di bawah jasanya untuk ubah jumlah, harga, dan
  diskon),
  `ServiceOrder/CustomerSelect`, `VehicleSelect`
  (pemilih dengan pencarian; prop `onSearch` opsional mencari ke
  server berbatas dengan keadaan memuat/kosong/error, tanpa itu
  saringan lokal), `MechanicSelect` (pemilih dengan pencarian dan buat cepat),
  `ServiceOrder/DiscountModeToggle`,
  `Dashboard/ServiceOrderStatus` (badge status kerja, pembayaran, dan
  PKB SDMS, tombol tindakan berikutnya termasuk tautan hitam "Catat
  Bayar" order selesai bersisa menuju anchor panel pembayaran detail
  bagi pemegang izin update, menu aksi sekunder order,
  `MechanicPickerModal` untuk memilih mekanik saat Mulai Kerjakan),
  `Dashboard/QuickIntakeSearch` (pencarian hibrida lokal dan SDMS
  untuk Penerimaan Cepat dan formulir Order Service lewat varian
  `compact`, degradasi rapi saat SDMS tidak terjangkau; kandidat SDMS
  tampil sebelum detail pemilik selesai dengan keadaan memuat pada
  kartu dan belum bisa dipilih, status pencarian per sumber, hasil
  SDMS terperkaya di-cache 60 detik di memori sementara hasil lokal
  selalu segar).
- Katalog tipe motor: `Dashboard/VehicleTypePicker` (pemilih tipe
  motor pencarian server terbatas hasil, mode banyak berchip untuk
  kesesuaian dan mode satu untuk kendaraan) dan
  `Dashboard/CatalogCompatibility` (bagian kesesuaian katalog pada
  form sparepart dan jasa: tipe yang cocok, alias nama pasaran, kode
  lokal part generik, harga khusus jasa per tipe; kosong berarti
  universal atau belum tercatat; `PartCatalogFields` menerima
  `embedded` agar menyatu di seksi formulir tanpa kartu bersarang,
  tipe motor dan alias berdampingan dua kolom di layar lebar).
- Transaksi: `TransactionPaymentSection` (ringkasan pembayaran; prop `embedded` meratakannya menjadi baris hairline metode/status plus tombol selebar kolom di dalam ringkasan form transaksi, tanpa kartu mini dan duplikasi total/sisa),
  `VoucherInput`, `PaymentReceiptModal` (pembayaran per pecahan, DP
  sebagian cash/non-tunai/campuran, lihat katalog Modal),
  `Receipt/ThermalReceipt`
  (format struk termal 58/80mm; metode bayar sebenarnya, voucher,
  pajak, terbayar dan sisa piutang/utang tampil jujur, status
  penerimaan sebagian dan baris tambahan jatuh tempo/retur;
  satu-satunya pengecualian helper format lokal).
- SDMS: `SDMS/PkbCreateForm` (wizard PKB; payload dan logika simpan
  jangan diubah sebagai perapihan; langkah per file di
  `SDMS/PkbCreate/` bersama `shared.jsx`, `parsers.js`, dan `hooks.js`),
  `SDMSAuthModal`, `SDMSSessionStatus`, `Dashboard/SdmsStatusPanel`
  (panel status PKB di detail order: badge, langkah berikutnya per
  status, nomor, sinkron terakhir, alasan gagal bila server
  mengirimnya, aksi manual dan kirim berkonfirmasi hanya bila
  route-nya terdaftar), halaman `Dashboard/SDMSBatch` (pratinjau
  batch PKB siap/dilewati+alasan/sudah aktif dari data lokal,
  pilihan baris siap, konfirmasi sebelum kirim, progres per baris,
  rekap dan unduhan CSV; eksekusi nonaktif beralasan sampai backend
  mengonfirmasi route kirim).
- Booking: pola daftar/kalender/form satu bahasa Booking (bukan Appointment). Kalender klik tanggal memilih agenda beraksi, Buat Booking tombol dominan menuju formulir `?date=`; daftar saringan server status/tanggal/cari dengan tabel padat bawaan dan kartu pilihan tersimpan; pengaturan jam/kapasitas/hari tutup/libur di Profil Bisnis seksi Booking; check-in lewat Terima ke Penerimaan Cepat ter-prefill tanpa tombol Simpan & Buat Lagi.
- Akuntansi Kas: `Accounting/CashDrawer` memakai meja kerja dua kolom
  alternatif pilihan Dany/Mek: strip ringkasan satu baris, lima tab
  ringkas berlabel penuh (Uang Masuk, Uang Keluar, Setoran &
  Pengambilan Pemilik, Tukar Pecahan, Cocokkan Laci), formulir di kiri,
  panel Isi Laci di kanan memuat stok semua pecahan laci (stok
  berada di panel itu, keputusan pemilik) dengan baris berubah
  menonjol dan pratinjau Sesudah simpan, serta riwayat tabel penuh
  di bawah dengan saldo sesudah transaksi. Input pecahan satu-satunya
  ada di formulir kiri, termasuk hitung fisik Cocokkan Laci.
  Bar simpan lengket beralasan nonaktif dan bar aksi bawah mobile
  dipertahankan; non-tunai selalu terpisah dari saldo laci.
  Draf tiap pekerjaan dan arah pemilik dipertahankan selama halaman
  terbuka dan ditandai titik pada tab; Keterangan formulir kas
  berada di atas input pecahan agar diisi dulu (wajib hanya bila
  aturan existing mewajibkan), lalu nominal diketuk di kartu total
  atau card pecahan diklik, pecahan manual ditandai karena nominal
  mengikutinya.
  Panel Isi Laci lengket di dalam kontainer gulir shell desktop
  (pembungkus grid meregang, panel sticky di dalamnya) dan memuat
  stok semua pecahan; baris berubah berwarna dengan kolom Berubah
  dan Sesudah, baris tetap redup. Simpan uang keluar, pemilik, tukar,
  Cocokkan, dan uang masuk besar dikonfirmasi ringkas; pending
  mengunci tab dan field. Pencarian riwayat menyebut cakupan baris
  yang dimuat, modal koreksi mengulang identitas dan saldo sesudah
  koreksi, kasir memakai jalan Minta koreksi ke manajerial; manajerial bisa menolak permintaan itu sebagai selesai tanpa koreksi dengan alasan wajib, jejak penolak/waktu/alasan tampil di riwayat, dan kasir bisa mengajukan lagi sesudah ditutup. Antrean pending tampil sebagai seksi tersendiri untuk manajerial di atas riwayat, lepas dari saringan riwayat; saringan jenis memuat Tukar Pecahan dan Cocokkan Laci; umpan balik simpan kas satu toast kaya saldo dari halaman kas, bukan flash layout kedua; tombol simpan di belakang dialog konfirmasi berbunyi Menunggu konfirmasi, bukan Menyimpan.
  Catatan uang fisik cukup satu baris redup yang bisa ditutup selama
  halaman terbuka, pencegahan QRIS/transfer/kartu tetap disebut pada
  konfirmasi simpan. Titik draf berlabel Draf dengan tooltip, termasuk
  arah pemilik. Modal koreksi berjudul dan berkaki tetap dengan isi
  bergulir. Tukar Pecahan satu grid dengan saklar segmen Keluar/Masuk
  dan total kedua sisi selalu tampil, bukan dua editor berdampingan.
  Kolom Aksi riwayat lengket dan selalu terlihat.
  Ukuran visual mengikuti prototipe alternatif Mek: strip ringkasan
  padat satu baris di desktop dengan aksen gradien tipis, tab lebar
  mengikuti label tanpa membungkus, meja formulir dan panel Isi Laci
  392px, kartu radius 10px, input pecahan satu grid tile, dan
  riwayat tabel padat; shell aplikasi dan data asli boleh membuat
  kepala halaman serta catatan periode lebih panjang dari prototipe.
  Ringkasan periode satu bahasa rekonsiliasi: saldo awal, operasional
  tunai neto di luar pemilik, aliran pemilik neto koreksi, neto
  periode, selisih Cocokkan Laci, lalu saldo akhir. Aliran pemilik,
  koreksi kas, dan Cocokkan Laci manajerial saja (reports-access atau
  super-admin); kasir dengan cash-management-manage tetap mencatat
  kas operasional dan tukar pecahan. Cocokkan tanpa selisih tetap bisa
  disimpan sebagai bukti audit.
  Komponen domainnya `CashSummary`, `CashDrawerPanel`, dan
  `CashHistory` tinggal di folder Accounting; input pecahannya
  komponen bersama `Components/DenominationInput`.
  Pecahan uang adalah satu input utuh setia prototipe Stitch
  "Input Pecahan Rupiah" yang disetujui pemilik: kartu total
  nominal besar di atas dengan pill jumlah pecahan dan Reset hanya
  saat total >0, baris "Pilih Pecahan Uang — Klik untuk tambah",
  grid tile urutan menaik Perak Rp500, Kuning Rp1.000,
  Abu-abu Rp2.000, Cokelat Rp5.000, Ungu Rp10.000, Hijau Rp20.000,
  Biru Rp50.000, Merah Rp100.000 persis Stitch (koin Rp100/Rp200
  di luar delapan tile memakai pola Perak yang sama agar tidak
  hilang), teks gelap di tile terang dan putih di tile jenuh, nama
  warna kecil uppercase kiri atas, nominal bold, garis putus-putus
  halus, tanpa motif lingkaran besar. Geometri mengikuti kode
  Stitch pemilik dan dirapikan untuk kolom desktop lebar: card
  pendek min-height 80px, radius 14px, gap 10px, grid dua kolom
  di mobile lalu tiga kolom mulai lebar komponen 620px dan empat
  kolom mulai 800px agar tengah card tidak kosong dan strip minus
  tetap proporsional. Klik
  seluruh badan card termasuk lencana ×N, penanda +1, nama warna,
  nominal, dan stok menambah satu lembar/keping mengikuti batas stok yang
  berlaku dengan alasan terbaca bila jumlah disesuaikan. Card
  terpilih ber-outline dan bayangan halus; minus bukan lingkaran,
  melainkan strip kanan selebar 56px setinggi penuh card, sudut
  kanan mengikuti radius, pembatas vertikal lurus, latar varian
  lebih gelap warna card, glyph minus tebal persis di tengah
  strip, hanya tampil saat jumlah minimal 1 dan kliknya mengurangi
  satu tanpa menambah. Stok/tercatat, lencana ×N pill hitam, dan
  penanda +1 solid kontras kuat sejajar satu garis di dasar card
  kiri strip; ruang lencana dan strip selalu dicadangkan agar
  tidak ada layout jump saat strip pertama muncul. Palet persis kode Stitch, Hijau digelapkan
  minimal agar teks putih lolos kontras 4,5:1. Di bawah grid chip ringkasan pecahan terpilih, lalu
  satu baris koreksi angka persis hanya untuk pecahan terpilih
  terakhir/diketuk chip ringkasannya (minus, input jumlah, plus,
  subtotal, kosongkan). Tidak ada stepper per pecahan, tidak ada
  daftar baris pecahan kedua, dan tidak ada input pecahan ketiga:
  panel Isi Laci baca saja memuat stok semua pecahan dengan label
  teks dan titik warna kecil, baris berubah menonjol. Nominal
  manual permukaan kas diketuk di kartu total komponen yang sama,
  tanpa chip nominal cepat dan bukan blok terpisah di atas grid.
  Baris koreksi hilang saat jumlah pecahan yang dikoreksi kembali 0 lewat minus, koreksi angka, Kosongkan draf,
  atau reset konteks, walau pecahan lain masih terpilih. Kontras
  teks card minimal 4,5:1. Tukar Pecahan
  satu grid saklar Keluar/Masuk, Cocokkan Laci grid yang sama
  sebagai hitung fisik di formulir dengan tercatat dan selisih
  terbaca, modal pembayaran komponen yang sama dan kembalian
  supplier instance kedua hanya saat ada kembalian, terlipat
  sebagai ringkasan sampai dibuka. Batas 100.000/pecahan, draf per
  tab, sinkronisasi nominal manual, penanda berubah/manual, dan
  SaveBar/konfirmasi sebagai gerbang akhir tetap berlaku; tidak
  ada simpan otomatis. Teks tile kontras di terang dan gelap.
  Semantik keyboard kas: tab pekerjaan desktop tablist sungguhan
  (roving tabindex, panah/Home/End aktivasi otomatis, panel tabpanel),
  bar mobile tetap nav aria-pressed agar ID tidak ganda, arah pemilik
  radiogroup berpanah, chip saringan riwayat satu
  pemberhentian Tab dengan panah/Home/End, daerah gulir panel dan
  tabel riwayat region berlabel yang dapat difokuskan.
  Fokus kas satu kelas bersama (`cashFocusClass`, varian inset untuk
  daerah gulir/editor, varian input untuk field): cincin primary-500
  solid `focus-visible` (tanpa alpha, kontras indikator minimal 3:1
  terang/gelap) dengan offset surface terang/gelap dan
  scroll-margin agar tidak tertutup SaveBar lengket, bar mobile,
  atau header shell; ringkasan modal minta/tolak yang menerima
  fokus awal memakai cincin solid yang sama, bukan kotak field. Target berulang
  permukaan kas minimal 44px: tab desktop, chip nominal dan
  saringan, SaveBar, input umum, Buka Laporan, tutup catatan uang
  fisik (area 44px, ikon tetap kecil), lencana dan chip pecahan,
  search/tanggal riwayat, aksi Koreksi/Minta koreksi/Diminta dan
  antrean, serta summary rekonsiliasi; kepadatan dijaga lewat
  padding seksi, bukan target atau teks yang dikecilkan lagi.
  Teks informasi kerja kas minimum 12px (badge Draf pendek boleh
  10px dengan nama aksesibel lengkap), catatan penting tidak
  dipotong truncate, kontras dihitung terang/gelap (teks stok di
  slate-100 memakai slate-600, nol masuk/keluar netral bukan
  hijau/merah), tanda wajib dibacakan sebagai kata wajib, dan
  tabel panel/riwayat bercaption dengan header scope yang benar.
  Kontrol saringan riwayat tidak menjadi disabled saat loading
  (chip/pagination aria-disabled, input readOnly) agar fokus
  keyboard tidak hilang sesudah chip diaktifkan; tombol Reset
  saringan yang hilang sesudah diaktifkan (termasuk dari keadaan
  kosong) memindahkan fokus sengaja ke input cari riwayat.
  Modal koreksi fokus awal langsung ke kolom alasan koreksi;
  modal minta koreksi dan tolak permintaan fokus awal ringkasan
  akibat. Ketiganya tombol X 44px berlabel Tutup di baris judul
  modal (lewat `headerAction`, di luar isi bergulir); hanya judul
  dan kaki modal yang tetap, penjelasan dan ringkasan ikut bergulir
  agar layar pendek/keyboard mobile tidak kehilangan ruang alasan.
  Escape/klik latar hanya saat tidak pending, formulir aria-busy
  saat pending, fokus kembali ke tombol pemicu baris/antrean asal
  atau judul Riwayat Kas bila pemicu hilang sesudah reload.
  Sesudah simpan transaksi kas berhasil dan draf bersih, fokus
  berpindah ke input nominal untuk catatan berikutnya, bukan hilang
  bersama SaveBar yang menjadi nonaktif; perpindahan itu menunggu
  reload props kas selesai dan pending lepas, karena fokus yang
  dipindah saat post selesai hilang lagi oleh reload berikutnya.
  Tukar pecahan berakhir fokus di catatan, Cocokkan Laci di alasan
  selisih, dengan urutan yang sama.
  Konfirmasi simpan kas fokus awal ke tombol aman Periksa lagi,
  tombol konfirmasi menyebut tindakan dan nominal, Escape/klik luar
  membatalkan dan fokus kembali ke SaveBar, animasi dialog mati
  pada reduced motion. Toast kas sukses polite berdurasi baca
  5 detik manajerial/9 detik kasir dan satu ID stabil, sehingga
  simpan berikutnya mengganti toast kas yang masih tampil, bukan
  menumpuk dobel; lebar toast dibatasi viewport
  320px, pengumuman loading/saring riwayat tunggal lewat cakupan
  hasil. Tile pecahan tombol asli berlabel "Tambah satu pecahan
  Rp…", lencana dan minus berlabel koreksi/kurangi, jumlah terbaca
  pembaca layar, fokus terlihat, reduced motion mematikan transisi
  tile. Keadaan kosong riwayat ringkas di area tabel: kosong
  saringan menyebut cakupan pencarian dan Reset saringan 44px,
  kosong total berbunyi belum ada transaksi kas, ikon dekoratif
  aria-hidden, tanpa fokus otomatis. Reduced motion permukaan kas
  menyeluruh: transisi kontrol kas mati
  (`motion-reduce:transition-none`), chevron editor dan panel tidak
  berputar (keadaan terbuka tetap jelas dari teks Tutup/Ubah atau
  Tutup/Lihat pecahan dan `aria-expanded`), spinner SaveBar dan
  toast loading berhenti berputar dengan teks Menyimpan/Memuat
  sebagai sinyal, scroll chip saringan dan panel memakai perilaku
  auto, modal dan toast hanya fade pendek dari `motion.css` tanpa
  scale/translate, dan tidak ada animasi saldo, baris tabel, atau
  panel; hover tidak menggeser layout.
- WhatsApp: `WhatsApp/PageHeader`, `WhatsApp/StatCard` (tile KPI chip
  titik status gradien `StatTileChip` yang sama dengan modul lain,
  meredup hanya saat nol, tanpa glyph ikon dan tanpa kotak netral khusus),
  `WhatsApp/HealthBadge`.

### Shell, navigasi, dan utilitas

Logo bersama: `Components/AppLogo` (`variant` chip/solid, `boxClass`,
`iconSize`, `textClass`, `showText`); dipakai landing, Login/Register,
`Dashboard/Sidebar` (ciut ikon saja), dan `Dashboard/Navbar` mobile.

Jangan membuat ulang: `Layouts/DashboardLayout` (konten masuk `motion-page-enter` 180ms per path, toast bersama `Dashboard/MotionToaster` masuk 220ms/keluar 160ms yang juga dipakai `ServiceOrderLayout`, drift aurora shell hanya di `/dashboard`, area konten `overflow-x-clip` agar drift tidak membuat scrollbar horizontal) dengan
`Dashboard/Sidebar`, `Dashboard/Navbar`, `Dashboard/AuthDropdown`
(menu profil menampilkan nama, peran, dan email dari props auth yang
sudah ada di atas Logout), `Dashboard/Notification` (panel mengikuti
tinggi isi dengan batas atas, timestamp Bahasa Indonesia lewat
`Utils/datetime` rata kanan sejajar antarbaris; klik baris belum dibaca
menandainya dibaca optimistic lalu navigasi, tombol Tandai semua dibaca
di header panel, gabungan sistem + stok minim belum-dibaca-dulu lalu
kronologis, badge cap 99+, penanda belum dibaca latar halus + titik,
baris stok menuju halaman stok minim, drawer mobile tertutup
`invisible` + `inert` dengan overlay, tombol tutup, dan Esc; permukaan dropdown
profil, notifikasi, dan palet Ctrl+K sama dengan menu titik tiga
baris: radius xl, border slate-200/dark slate-800, shadow-lg),
`Dashboard/LinkItem`,
`Dashboard/LinkItemDropdown` (toggle grup ber-`aria-label` dan
`aria-expanded` di mode expand maupun ciut, tooltip nama grup saat
ciut; label membungkus dua baris tanpa elipsis dengan tombol favorit
sebagai saudara tautan, bukan bersarang di dalam `<a>`, sejajar tengah
vertikal target 24px terlihat saat hover/focus; penanda aktif dari
href menu terpanjang yang cocok lewat `getActiveSidebarHref` di
`Utils/sidebarShortcuts.js`, sehingga menu bersarang seperti Garansi
tidak menyalakan Penjualan; judul topbar `Dashboard/Navbar` dari
`getPageTitle` di util yang sama: peta eksplisit subhalaman SDMS tanpa
item menu sendiri (Buat/Edit PKB, SPG, Autentikasi SDMS) lalu item menu
href terpanjang yang cocok, sehingga List PKB, List Pemesanan, dan
Proxy Lab SDMS tidak lagi berjudul Autentikasi SDMS), `Dashboard/SidebarSearch`; definisi menu
dan permission di `Utils/Menu.jsx`; state sidebar/tema di
`Context/SidebarContext` dan `Context/ThemeSwitcherContext`.
`Layouts/GuestLayout` untuk Auth, `Layouts/ServiceOrderLayout` untuk
service order, `Layouts/AuthenticatedLayout` warisan Breeze.

Utilitas bersama di `resources/js/Utils/`: `veloraSpotlight.js` (handler spotlight pointer tile, mati pada reduced-motion), `format.js`
(`formatCurrency`, alias `formatPrice`/`formatRupiah`, `formatNumber`,
`formatCylinderVolume` untuk kapasitas mesin satu satuan cc),
`datetime.js` (format dan nilai input tanggal/waktu), `confirm.js`
(`confirmAction`), `cashRounding.js` (`roundToCashDenomination`),
`formError.js` (`focusFirstError`), `plate.js` (`compactPlate`,
`formatPlate`), `stockMovement.js` (label dan arah mutasi stok),
`sdmsWilayah.js` (`resolveSdmsWilayah`, nama wilayah
SDMS dari GUID lewat LOV wizard saat simpan data lokal),
`sidebarShortcuts.js`,
`quickIntakeSearch.js` (kunci/umur cache SDMS, penggabungan kandidat
terperkaya, dan teks status per sumber untuk pencarian penerimaan),
`socialMediaFormatter.js`. Jangan mendefinisikan helper format lokal
baru. Hooks bersama: `Hooks/useRealtimeEvents`,
`Hooks/useRealtimeReportHistoryReload`, `Hooks/useKeyboardShortcuts`.

### Warisan Breeze (hanya Auth/Profile)

`PrimaryButton`, `SecondaryButton`, `DangerButton`, `TextInput`,
`InputLabel`, `InputError`, `Modal` (root), `Dropdown`, `NavLink`,
`ResponsiveNavLink`, `ApplicationLogo`. Tampilannya mengikuti Rasa 3, tetapi halaman dashboard baru memakai set Dashboard
di atas, bukan set ini. `Checkbox` root tidak terpakai; yang hidup
`Dashboard/Checkbox`.

### Belum terpakai (jangan dipakai, jangan dihapus diam-diam)

Komponen dan utilitas berikut tidak punya pemanggil pada saat katalog
disusun: `Dashboard/InputSelect`, `Dashboard/PartAutocomplete`,
`Dashboard/LazyImage`, `Dashboard/Header`,
`ServiceOrder/ServiceGrid` (penyusun item lama, digantikan katalog dan
daftar item terpilih di `Dashboard/ServiceOrderForm`),
`ServiceOrder/ServiceGrid_backup`, `Utils/Permission.jsx`,
`Utils/imageUrl.js`, `Hooks/useBarcodeScanner`,
`Hooks/useRealtimeToggle`, `Hooks/useReportRealtimeEvents`. Bila
kebutuhan yang sama muncul, periksa file lama ini dulu sebelum menulis
baru; penghapusan massal adalah pekerjaan bersih-bersih tersendiri
dengan persetujuan pemilik.

## Catatan inkonsistensi (temuan ekstraksi)

1. ~~Token terdefinisi dua kali~~ — `design-tokens.css` sudah dikosongkan
   (Fase 4 beres-beres, kini Tailwind CSS 4): token tunggal di
   `@theme inline` pada `resources/css/app.css`, gaya dasar dan utilitas
   scrollbar yang masih hidup juga di `app.css`. File
   lama tinggal penanda deprecated dan aman dihapus.
2. ~~Dua bahasa visual~~ — komponen warisan Breeze (tombol, Card, input,
   GuestLayout) sudah disamakan ke slate+primary pada Fase 2 beres-beres.
3. ~~Accent cyan praktis mati~~ — dipertahankan dengan peran terbatas
   (pendamping gradien + badge info) pada Fase 5. ~~success kalah oleh
   emerald hardcoded~~ — kelas emerald/indigo hardcoded sudah dicodemod
   ke token success/primary (Fase 3 beres-beres, nilai hex identik).
4. ~~JetBrains Mono tidak dimuat; tabular-nums jarang~~ — font sudah
   dimuat dan tabel memakai tabular-nums global sejak Fase 1 beres-beres.
5. Token target sentuh 44/48px terdefinisi di `@theme inline` tetapi utilitasnya
   belum dipakai; `.glass`/`.touch-target` lama sudah dibuang bersama
   `design-tokens.css`.
