# Tahap 1 — Catatan Peta Modul pos-bengkel (Mek)

Ditulis 2026-12-17 sebagai bukti belajar Tahap 1 dari instruksi John.
Sumber yang dibaca langsung di laptop bengkel, repo pada branch `main`
commit `e2107d2` (working tree bersih saat dicek):
`AGENTS.md` (182 baris), `DESIGN.md` (617 baris), `README.md` (350 baris),
`routes/web.php`, `routes/api.php`, daftar controller/service/model,
daftar halaman `resources/js/Pages/Dashboard`, dan konstanta status di
model `ServiceOrder` dan `Appointment`.

Catatan ini ditulis dengan kata sendiri. Bagian yang belum saya buktikan
dari kode atau pemakaian nyata ditandai sebagai pertanyaan terbuka,
bukan dianggap fakta.

## Verifikasi aplikasi lokal

Dicek dari laptop itu sendiri, tanpa mengubah data apa pun:

- `https://pos-bengkel.test/` merespons **200**.
- `https://pos-bengkel.test/login` merespons **200**.
- `http://pos-bengkel.test/` merespons **301** ke versi HTTPS.

Artinya Herd menyajikan aplikasi dan halaman masuk bisa dibuka.
Saya belum masuk (login) dan belum menjalankan alur transaksi pada
pemeriksaan ini, jadi yang terverifikasi baru sebatas aplikasi hidup,
bukan seluruh modul berfungsi. Data di laptop adalah data percobaan.

## Aturan kunci dari tiga dokumen

### AGENTS.md — cara bekerja di repo

- pos-bengkel adalah aplikasi operasional bengkel (order servis,
  sparepart dan stok, pembelian/penjualan, appointment, kas, laporan,
  role/permission, WhatsApp, SDMS lewat proxy), dibangun dengan
  Laravel 13 + React 19 + Inertia 3. Ini aplikasi Inertia, bukan SPA
  terpisah: routing dan props datang dari Laravel.
- Ikuti pola modul terdekat, perubahan sekecil mungkin, jangan
  refactor di luar lingkup, jangan mengganti nama route/permission
  yang sudah ada.
- Tidak pernah commit `.env`, kredensial, token, atau data pelanggan
  asli, termasuk di screenshot, fixture, dan contoh kode.
- Logika uang, stok, dan transaksi wajib disertai test; jalankan test
  terkait dan `npm run build` sebelum menyatakan selesai.
- Route dashboard berada dalam grup `prefix dashboard` + `auth`,
  bernama `modul.aksi`, dan digerbang `permission:modul-aksi`.
  Permission baru wajib masuk `PermissionSeeder` pada commit yang sama,
  karena tidak ada `Gate::before`: permission yang belum ter-seed
  membuat semua orang, termasuk super-admin, kena 403.
- Validasi inline di controller dengan pesan Bahasa Indonesia;
  kegagalan bisnis lewat `ValidationException`; endpoint JSON satu
  bentuk respons `{success, message?, data?}`.
- Logika uang/stok/FIFO/diskon/voucher/harga tinggal di
  `app/Services/`, bukan di controller. Transaksi database memakai
  closure `DB::transaction`. Status domain sebagai konstanta model.
  Uang integer rupiah atau decimal jelas, bukan float baru.
- Area sensitif yang tidak boleh diubah tanpa instruksi eksplisit
  pemilik: proxy SDMS (allowlist tertutup), kontrak WhatsApp/GOWA,
  dan urutan verifikasi webhook WhatsApp.
- Frontend: `useForm` Inertia untuk form halaman, axios untuk JSON,
  URL lewat `route()` Ziggy, toast untuk notifikasi, konfirmasi lewat
  helper bersama, dilarang `alert()`/`confirm()` bawaan, format
  uang/tanggal lewat helper bersama, bukan definisi lokal baru.
- Agent tidak boleh menghapus file, force-push, menambah dependency
  tanpa persetujuan, atau mengarang data/status fitur di dokumen.

### DESIGN.md — pagar tampilan

- Bahasa visualnya "Rasa 3": fondasi shadcn yang tenang dan netral
  (token `slate` yang nilainya skala zinc), tombol utama netral
  slate-900/slate-50, indigo hanya aksen fokus/penanda aktif, cyan
  hanya pendamping gradien dan badge info.
- Mode gelap warga kelas satu: setiap permukaan baru wajib punya
  pasangan `dark:` sejak awal. Warna selalu lewat token, bukan
  keluarga bawaan Tailwind lain.
- Sentuhan Velora (aurora, gradien, shimmer) hanya di login, header
  atau kartu unggulan dashboard utama, notifikasi, dan loading.
  Area kasir, tabel padat, wizard PKB, halaman SDMS, dan struk bebas
  dekorasi: di sana kecepatan dan kejelasan adalah desainnya.
- Dashboard utama adalah antrean kerja, bukan kisi kartu statistik.
  Halaman modul satu pola: `PageHeader`, strip statistik padat, lalu
  daftar kerja. Daftar master tabel padat dengan pilihan kartu,
  pencarian ter-debounce, aksi baris terlihat seperlunya dan sisanya
  di menu titik tiga.
- Form master dan pengaturan satu kolom terpusat `max-w-4xl`; form
  transaksi kasir dan wizard PKB di luar pola itu karena fungsinya
  beda. Pencarian part/jasa/pelanggan/supplier selalu server-side
  dengan hasil terbatas, katalog tidak pernah dimuat seluruhnya.
- Katalog komponen bersama di bagian 7 adalah sumber kebenaran:
  cek dulu sebelum membuat komponen baru, dan menambah/mengubah
  komponen bersama wajib memperbarui katalog pada commit yang sama.
  Komponen yang belum terpakai bukan berarti siap pakai dan tidak
  boleh dihapus diam-diam.
- Animasi menghormati `prefers-reduced-motion`; target sentuh tombol
  ikon aksi utama kasir minimal 40px; angka uang `tabular-nums`.

### README.md — gambaran project dan cara menjalankan

- Fokus repo saat ini mode `workshop-only`; modul retail POS lama
  sudah dibersihkan. Repo berisi aplikasi Laravel + Inertia React
  saja; komponen Go lokal (termasuk service WhatsApp) adalah project
  terpisah di mesin lokal dan berkomunikasi lewat HTTP API.
- Fitur yang disebut: dashboard harian, master customer/kendaraan/
  mekanik/supplier, layanan, sparepart dan stok, pembelian,
  penjualan langsung dengan invoice, garansi sparepart, service order
  ujung ke ujung, appointment dan kalender, kas dan voucher, import
  data, laporan, role/permission granular, WhatsApp, SDMS, dan
  notifikasi in-app.
- Prasyarat PHP 8.3+, Composer, Node 20+, MySQL/MariaDB; test
  otomatis memakai SQLite in-memory. Seeder menyiapkan permission,
  role, user, dan data awal bengkel.
- Catatan jujur di README: paket Reverb belum terpasang walau
  konfigurasinya ada, jadi broadcasting berjalan dengan driver `log`
  secara bawaan dan dispatch event dibuat aman saat broadcaster
  tidak tersedia.
- Struktur utama: controller domain di `app/Http/Controllers/Apps`,
  model di `app/Models`, logika di `app/Services`, halaman di
  `resources/js/Pages/Dashboard`, route di `routes/web.php`, seeder
  di `database/seeders`, helper operasional di `scripts`.
- Kontribusi diatur `CONTRIBUTING.md`; sudah saya baca sebelum
  membuat PR dokumen ini (branch `docs/`, satu branch satu PR ke
  `main`, isi PR memuat kebutuhan, perubahan, dampak data,
  verifikasi, langkah manual, dan risiko).

## Peta modul

Semua route dashboard di bawah berada di grup `dashboard` + `auth`
dan digerbang permission per modul, kecuali dicatat lain.

### 1. Order Service (`service-orders`)

Inti operasional bengkel. Controller `ServiceOrderController`,
halaman `ServiceOrders/` (Index, Create, Edit, Show, Print,
QuickIntake). Selain CRUD biasa ada jalur Penerimaan Cepat
(`quick-intake`), pencarian lokal (`local-search`), simpan identitas
(`identity`), ubah status kerja, ubah status PKB SDMS, pembayaran,
klaim garansi per detail, cetak, dan kirim ringkasan WhatsApp.
Pencarian katalog jasa/sparepart lewat `CatalogSearchController`
dengan hasil terbatas dari server.

Status kerja terverifikasi dari model: `pending` → `in_progress` →
`ready_to_pickup` → `completed`, dan `pending` → `cancelled`.
`cancelled` terminal. `completed` hanya bisa kembali ke
`in_progress` sebagai koreksi, dan stok part dilepas lagi oleh
controller. Status PKB SDMS terpisah dari status kerja:
`pending`, `issued`, `failed`, `not_needed`.

### 2. Sparepart dan stok (`parts`, `part-stock-history`, `part-stock-opname`)

Master part (`PartController`, halaman `Parts/` termasuk LowStock,
Show, dan subfolder Sales/Stock), kategori part, stok masuk/keluar
manual (`PartStockController`), riwayat mutasi terpadu
(`PartStockHistoryController`, termasuk ekspor dan reverse mutasi),
opname per rak (`StockOpnameController`: buat sesi, hitung, ajukan,
setujui, batalkan), dan peringatan stok menipis
(`LowStockAlertController`). Ada juga cek harga SDMS per part.
Logika stok dan FIFO tinggal di service (`PartStockService`,
`FIFOCostingService`). Model terkait antara lain `Part`,
`PartAlias`, `PartStockMovement`, `StockOpnameSession/Item`,
`LowStockAlert`, `WarrantyRegistration`.

### 3. Penjualan dan pembelian sparepart (`part-sales`, `part-purchases`)

Penjualan langsung (`PartSaleController` di root Controllers,
halaman `Parts/Sales`): daftar, buat, detail, cetak invoice, edit,
pembayaran, status, retur per detail, klaim garansi, notifikasi
WhatsApp barang siap, buat dari order, serta halaman garansi dan
ekspornya. Status penjualan dari model: `draft`, `confirmed`,
`waiting_stock`, `ready_to_notify`, `waiting_pickup`, `completed`,
`cancelled`.

Pembelian (`PartPurchaseController`, halaman `PartPurchases/`):
daftar, ekspor, buat, detail, cetak, edit, jatuh tempo, pembayaran,
status, penerimaan sebagian per item, dan retur/koreksi item yang
khusus peran super-admin (sengaja bukan permission biasa).

Route `part-sales-orders` dan `part-purchase-orders` ada di file
route tetapi **dinonaktifkan** (dikomentari), walau controller dan
halamannya masih ada. Jadi keduanya bukan jalur hidup saat ini.

### 4. Appointment / Booking (`appointments`)

Janji jam kedatangan, bukan janji selesai. Controller
`AppointmentController`, halaman `Appointments/` (Index, Calendar,
Create, Edit), slot tersedia dari server (`AppointmentSlotService`),
ekspor ICS, dan check-in yang membutuhkan dua permission sekaligus
(`appointments-update` dan `service-orders-create`). Status dari
model: `scheduled`, `confirmed`, `checked_in`, `no_show`,
`cancelled`, `completed`. Yang memakan kapasitas slot hanya
`scheduled`, `confirmed`, dan `checked_in`. Mekanik tidak ditentukan
saat booking; ditentukan saat order mulai dikerjakan. Pengantar
dicatat terpisah dari pemilik kendaraan.

### 5. Kas dan laporan (`cash-management`, `reports`)

Kas (`CashManagementController`, halaman `Accounting/CashDrawer`):
stok pecahan laci, transaksi kas, tukar pecahan, saran kembalian,
dan penyelesaian kas penjualan. Model `CashTransaction`,
`CashDenomination`, `CashDrawerDenomination`, `PaymentRecord`;
service `CashRoundingService`, `CashChangeSuggestionService`,
`PaymentRecordingService`. Voucher (`VoucherController`) dan
pengaturan pembayaran/profil bisnis berada di kelompok pengaturan
yang berdekatan dengan kas.

Laporan semuanya digerbang `reports-access`: keseluruhan, keuangan
harian, pendapatan servis, produktivitas mekanik, gaji mekanik,
inventaris part, piutang/utang belum selesai, laba penjualan part
(termasuk per supplier), dan ekspor CSV. Controller
`ServiceReportController` dan `Reports/PartSalesProfitReportController`,
halaman `Reports/` delapan file.

### 6. Role dan permission (`roles`, `users`, `permissions`)

Spatie Permission. Role dan user dikelola lewat resource route
dengan permission per aksi; daftar permission bisa dilihat di
`permissions.index`. Seeder membuat peran `super-admin` dan
`cashier` (`RoleSeeder`), permission disiapkan `PermissionSeeder`
dan disinkronkan ke super-admin oleh `AddMissingPermissionsSeeder`.
Menu sidebar mengikuti permission yang sama dengan route-nya.
Sebagian data manajerial (tarif/komisi mekanik, utang supplier)
hanya dikirim server ke pemegang `reports-access` atau super-admin.

### 7. SDMS (proxy dan halaman)

Integrasi sistem dealer Honda lewat proxy ber-allowlist tertutup di
`routes/api.php` (`ApiProxyController`), digerbang
`web + auth + permission` (sebagian `reports-access`, PKB
`sdms-pkb-manage`). Halaman Inertia-nya file lepas di
`Pages/Dashboard/`: `SDMSAuth`, `SDMSDashboard`, `SDMSPkb`,
`SDMSPkbCreate`, `SDMSDelivery`, `SDMSSpg`, dan `SDMSProxyLab`
(diagnostik lokal). Ada jalur menyimpan sparepart dan pembelian dari
SPG. Ini area sensitif: menambah rute tulis atau mengubah middleware
hanya atas persetujuan eksplisit pemilik disertai test.

### 8. WhatsApp (`whatsapp`, webhook)

Service WhatsApp Go berjalan di luar repo; Laravel terhubung lewat
API. Di dashboard ada overview, device, log outbound/webhook,
monitor antrean, pengaturan, health check, retry pesan gagal,
broadcast, pengingat appointment, serta kontrol proses Go
(Docker/lokal: start/stop/restart/status). Webhook masuk di
`POST /webhooks/whatsapp` di luar grup dashboard. Controller
`WhatsAppLogController`, `WhatsAppMessageController`,
`WhatsAppSettingController`, `WhatsAppGoController`,
`WhatsAppDockerController`; service `WhatsAppClient` dan
`WhatsAppMessageService`; model `WhatsAppOutboundMessage`,
`WhatsAppWebhookEvent`, `WhatsAppSetting`.

### Modul pendukung lain yang terlihat

Master pelanggan, kendaraan, tipe motor, mekanik (termasuk performa
dan ekspor), supplier, jasa dan kategori jasa, voucher, import data
(`imports`), notifikasi in-app, pencarian global Cmd+K
(`global-search`, tiap kelompok hasil digerbang permission modulnya
di controller), dan rekomendasi perawatan kendaraan.

## Alur satu order, dari penerimaan sampai selesai

Berdasarkan route, konstanta status, dan dokumen di atas:

1. **Penerimaan.** Pelanggan datang langsung atau dari booking yang
   di-check-in. Kasir mencari pelanggan/kendaraan, termasuk jalur
   Penerimaan Cepat yang mencari data lokal dan SDMS lalu menyimpan
   hasil yang benar sebagai data lokal. Identitas pemilik dan
   pengantar/kontak yang dikabari adalah dua hal berbeda.
2. **Order dibuat** dengan jasa yang ditentukan di awal; sparepart
   menyusul sesudah motor dicek, dipilih dari pencarian katalog
   server yang terbatas. Status awal `pending` (menunggu). Pada
   tahap ini order masih boleh dibatalkan (`cancelled`, terminal).
3. **Mulai dikerjakan.** Status bergerak ke `in_progress`; mekanik
   dipilih pada saat ini, bukan saat booking atau penerimaan.
   Waktu mulai tercatat dari transisi status.
4. **Selesai dikerjakan.** Status ke `ready_to_pickup` bila motor
   menunggu diambil, atau langsung `completed`. Dari
   `ready_to_pickup` bisa kembali ke `in_progress` bila ternyata
   masih ada pekerjaan.
5. **Pembayaran dan penyerahan.** Pembayaran dicatat lewat jalur
   pembayaran order (termasuk kemungkinan belum lunas), struk bisa
   dicetak, dan ringkasan bisa dikirim ke pelanggan lewat WhatsApp.
   Status PKB SDMS berjalan terpisah dan tidak menghalangi alur
   lokal: order tetap hidup walau SDMS bermasalah.
6. **Koreksi.** Order `completed` yang keliru hanya bisa dibuka lagi
   ke `in_progress`, dan stok part yang terpakai dilepas kembali
   oleh controller, bukan ditulis ulang diam-diam.

## Yang terverifikasi dan yang belum

Terverifikasi pada pemeriksaan ini:

- Tiga dokumen fondasi dibaca utuh pada commit `e2107d2`.
- Aplikasi lokal hidup: root dan login 200, HTTP mengalihkan ke
  HTTPS.
- Struktur modul, route, permission per route, daftar controller/
  service/model/halaman, dan matriks transisi status order serta
  booking dibaca dari kode.
- Route penjualan/pembelian order (`part-sales-orders`,
  `part-purchase-orders`) nonaktif di file route.

Belum terverifikasi (tidak diklaim):

- Perilaku di dalam aplikasi sesudah login; belum ada alur transaksi
  yang saya jalankan sendiri pada tahap ini.
- Kebenaran hitungan uang, FIFO, dan laporan; itu wilayah tahap
  berikutnya dengan test dan data dummy.
- Kehidupan integrasi SDMS dan WhatsApp pada saat pemeriksaan;
  yang saya baca baru route dan halamannya, bukan hasil panggilan
  nyatanya.
- Kepatuhan PR dokumen ini terhadap `CONTRIBUTING.md` sesudah
  ditinjau John/Dany.

## Pertanyaan terbuka untuk Dany/John

1. Definisi uang di dashboard dan laporan (pendapatan, penerimaan,
   saldo laci, tertunggak, uang muka, laba FIFO, komisi mekanik)
   ingin saya dengar dari Dany dengan contoh hari nyata, supaya
   tidak salah tafsir dari label saja.
2. Modul `part-sales-orders` dan `part-purchase-orders` yang
   route-nya nonaktif: memang ditinggalkan, atau direncanakan hidup
   lagi? Controller dan halamannya masih ada.
3. Ada `SaleController` di Apps dan `PartSaleController` di root
   Controllers; mana yang jalur hidup dan mana warisan?
4. Route diagnostik `/test-permissions` masih ada di `routes/web.php`
   (butuh login). Memang disengaja untuk lokal, atau sisa yang perlu
   dibersihkan? Saya tidak mengubah apa pun, hanya mencatat.
5. Beberapa halaman WhatsApp dan SDMS digerbang `reports-access`,
   bukan permission khusus modulnya. Itu keputusan yang disengaja?
6. README masih menyebut komponen Go `go-backend`/`go-frontend`
   sebagai arah local-first, sementara AGENTS.md menekankan
   WhatsApp/GOWA di luar repo. Mana gambaran arsitektur yang berlaku
   sekarang untuk pekerjaan saya?

## PR dokumen

Catatan ini diajukan sebagai PR dokumen atas persetujuan Dany:
isinya hanya dokumentasi, tanpa data pelanggan, kredensial, atau
perubahan kode. Lokasi dan namanya mengikuti konvensi folder
`docs/` yang sudah ada; bila John/Dany menghendaki lokasi atau nama
lain, tinggal dipindah pada PR yang sama sebelum merge.
