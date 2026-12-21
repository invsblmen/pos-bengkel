# Pemetaan Migrasi Access ke pos-bengkel

Terakhir diperbarui: 21 Desember 2026.

Dokumen pemetaan per tabel/kolom dari program Microsoft Access lama
(Bengkel 2.0, back-end `Pelita.MDB`) ke pos-bengkel, disusun dari
inventaris struktur, pemeriksaan agregat baca-saja, dan manifest ekspor
CSV yang sudah diverifikasi. Dokumen ini hanya memuat struktur, hitungan
agregat, dan aturan pemetaan. File Access, CSV ekspor, data pelanggan
asli, dan nilai keuangan asli tidak pernah masuk repo ini; semuanya tetap
di PC bengkel.

Status persiapan dan keputusan ada di
[MIGRASI-ACCESS-STATUS.md](MIGRASI-ACCESS-STATUS.md).

## Batas tahap ini

PR ini hanya dokumen pemetaan, parser pelanggan
(`app/Services/AccessMigration/AccessCustomerParser.php`) beserta test
data dummy, dan catatan laporan wajib. Belum ada importer yang menulis
data, belum ada migration skema, belum cutover. Keputusan yang sudah
diambil pemilik dan menjadi dasar pemetaan:

- Seluruh riwayat dimigrasikan, bukan hanya master/saldo awal.
- Stok awal cutover berasal dari sisa lapisan FIFO Access.
- Cutover berjalan paralel dulu: Access tetap jalan berdampingan dengan
  pos-bengkel sebelum menjadi arsip baca-saja.
- Pelanggan: dedup nama+alamat hanya bila alamat terisi (lihat bagian
  Pelanggan dan kendaraan).

## Manifest final ekspor

Format manifest final sudah disepakati. Manifest ekspor cutover nanti
memuat, untuk setiap tabel yang diekspor:

- nama tabel dan jumlah baris;
- daftar kolom beserta urutannya;
- SHA-256 per file CSV;
- rentang tanggal transaksi (untuk tabel bertanggal);
- daftar tabel yang dikecualikan beserta alasannya.

CSV dan data asli tetap di PC bengkel; yang dibagikan hanya manifest dan
hasil agregatnya. Manifest uji 16 Desember 2026 berisi 41 tabel dan
1.477.020 baris, dan jumlahnya cocok dengan pemeriksaan agregat.

Dua belas tabel dikecualikan dari ekspor karena kosong/temp/user
(terverifikasi 17 Desember 2026): `TBLInfoDB`, `TBLItemRekap`,
`TBLItemSA`, `TBLPelangganSA`, `TBLRekap`, `TBLSupplierSA`,
`TBLTmpItemRekapDt`, `TBLTmpItemRekapHd`, `TBLTmpKasRekap`,
`TBLService_ExportErrors`, `TBLUser`, `TBLUserAkses`. Password user lama
tidak dibawa.

## Prinsip idempotensi

Importer nanti (belum dibuat) berjalan sebagai Artisan command yang
membaca CSV per potongan, bisa dilanjutkan dari titik terakhir, dan aman
dijalankan ulang. Kunci sumber untuk idempotensi per entitas:

- Nomor lama yang stabil dipertahankan apa adanya: `NoItem` menjadi
  `parts.part_number`/`services.code`, `NoService` menjadi
  `service_orders.order_number`, `NoTransaksi` pembelian menjadi
  `part_purchases.purchase_number`, `NoTransaksi` penjualan menjadi
  nomor penjualan.
- Detail memakai kunci header + `NoBaris`; keunikannya terverifikasi
  (0 grup duplikat di 10 tabel detail).
- Lapisan FIFO memakai `IDInv` (unik terverifikasi); kombinasi
  `IDInv` + `NoTransaksi` + `NoItem` unik di tabel FIFO konsumsi.
- Entitas tanpa nomor lama yang stabil (pelanggan hasil dedup,
  kendaraan) dicatat di tabel pemetaan impor (entitas, kunci lama, id
  baru) supaya impor ulang tidak menggandakan dan asal-usulnya bisa
  ditelusuri. Tabel pemetaan itu sendiri belum dibuat; skemanya
  diputuskan bersama importer.

Transaksi historis diimpor sebagai catatan riwayat tanpa memicu mutasi
stok, konsumsi FIFO, atau pembayaran ulang. Stok akhir datang dari
`TBLItem.Quantity` dan sisa lapisan FIFO sebagai saldo awal, supaya
tidak terjadi penghitungan ganda.

## Pemetaan per tabel

### Master item: `TBLItem` dan `TBLItemJenis`

`TBLItem` (7.088 baris) berisi sparepart sekaligus jasa, dipisah
berdasarkan `Jenis`: `BARANG`, `BAN`, `OLI`, `MODIF`, `ALTH`, `HET`
menjadi `parts`; `JASA` dan `REMOTE` menjadi `services`. `StatusItem`
1 = barang, 2 = jasa. `StatusProduk` 1 = dijual, 2 = tidak dijual.

| Kolom Access | Tujuan pos-bengkel | Catatan |
|---|---|---|
| `NoItem` | `parts.part_number` / `services.code` | Kunci idempotensi. |
| `NamaItem` | `parts.name` / `services.title` | |
| `Jenis` | `parts.part_category_id` / `services.service_category_id` | Kategori mengikuti nilai Jenis. |
| `KodeBarCode` | `parts.barcode` | |
| `HargaPokok` | `parts.buy_price` | |
| `HargaJual` | `parts.sell_price` / `services.price` | |
| `Quantity` | `parts.stock` | Harus sama dengan total `Sisa` FIFO per item; terverifikasi selisih 0. |
| `StokMin` | `parts.minimal_stock` | |
| `RakBarang` | `parts.rack_location` | |
| `Satuan` | `parts.unit_measure` | |
| `Note` | `parts.description` / `services.description` | |
| `Supplier` | `parts.supplier_id` | Cocok ke master supplier; `Supplier2` terisi 319 item dan semuanya cocok, `Supplier3` kosong semua. |
| `JasaWaktu` | `services.est_time_minutes` | Hanya baris jasa. |
| `StatusProduk` | `parts.status` / `services.status` | 1 dijual, 2 tidak dijual. |

Tidak tertampung dan tidak dimigrasikan sebagai aturan operasional:
harga bertingkat `HargaJual2`/`HargaJual3` + `HJQty*` (praktis tidak
dipakai), `Supplier2`/`Supplier3` sebagai relasi kedua/ketiga, `Gambar`,
serta komisi bawaan `JenisKomisi`/`KomisiProsen`/`KomisiNominal` (ada
tetapi tidak dipakai; bonus mekanik dihitung di laporan mingguan,
dicatat apa adanya bila perlu).

### Mekanik: `TBLMekanik`

| Kolom Access | Tujuan | Catatan |
|---|---|---|
| `NoMekanik` | `mechanics.employee_number` dan/atau `source_code` | Kunci idempotensi; kode ini juga dipakai laporan mingguan/bonus. |
| `Nama` | `mechanics.name` | |
| `NoTelepon` | `mechanics.phone` | |
| `Keahlian` | `mechanics.specialization` | |
| Alamat/kota/provinsi | `mechanics.notes` | Tidak ada kolom alamat mekanik. |

### Supplier: `TBLSupplier`

`NamaSupplier`, `Telephone`, `Email`, `Alamat`, `KontakPerson` langsung
ke `suppliers.name`, `phone`, `email`, `address`, `contact_person`.
Data bank (`NamaBank`, `NoAccount`, `AtasNama`) tidak ada kolomnya dan
tidak dimigrasikan. `SaldoAwal`/`Sisa` menjadi bahan saldo awal utang
(lihat Hutang/piutang), bukan kolom supplier.

### Pelanggan dan kendaraan: `TBLPelanggan`, `TBLKendaraan`

Ini bagian tersulit migrasi dan batasnya dicatat terbuka:

- `TBLPelanggan` hanya 44 baris: pelanggan dagang/kredit, bukan
  pelanggan servis. `Telephone` menjadi `customers.phone`;
  `Potongan`/`LavelHarga`/`KGrup` tidak tertampung (`LavelHarga` kosong
  semua).
- Pelanggan servis diturunkan dari plat: `TBLService.NoPelanggan` hanya
  terisi 12 baris, jadi pemilik diambil dari `TBLKendaraan.Pemilik` dan
  `Alamat` (teks bebas, tanpa kolom telepon).
- Alamat kendaraan kosong pada 38.935 dari 56.614 kendaraan (69%).
  Dedup nama+alamat ternormalisasi hanya menjangkau minoritas: untuk
  alamat terisi, 17.679 kendaraan menjadi 17.504 pelanggan unik (dedup
  hanya menghemat 175). Kendaraan beralamat kosong tidak digabung
  berdasarkan nama saja, satu pelanggan per kendaraan, karena nama sama
  tanpa alamat sangat mungkin orang berbeda (8.914 nama unik untuk
  38.935 kendaraan; grup nama terbesar 3.595 kendaraan, hampir pasti
  nama generik/placeholder). Perkiraan pelanggan hasil migrasi sekitar
  56.439 sebelum penggabungan plat duplikat. Salah pisah bisa digabung
  belakangan saat telepon/alamat tercatat; salah gabung mencampur
  riwayat dua orang.
- Nomor HP terselip di teks bebas diekstrak parser: di `Pemilik` pada
  10.517 kendaraan, di `Alamat` 122 baris, di `Note` kendaraan 738
  baris (656 valid, sisanya pola tanggal), dan di
  `TBLService.Keterangan` 4.693 order. Parser menormalisasi nomor
  08/+62 yang valid ke format 08, membersihkannya dari nama/alamat,
  mengisi `customers.phone`, mencatat nomor tambahan terpisah, dan
  memakai nomor keterangan servis paling baru per plat hanya bila
  kendaraan belum punya nomor. Penggabungan berdasarkan nomor yang
  sama hanya bila nama mirip; nomor bersama keluarga dengan nama
  berbeda tidak digabung.
- Dua kasus tepi ditandai, belum diputuskan: (1) nama pemilik isinya
  hanya nomor HP sehingga kosong setelah dibersihkan, perlu keputusan
  nama penggantinya; (2) nama+alamat sama persis tetapi nomor HP
  berbeda, ditahan dari penggabungan otomatis untuk dicek manusia.
  Parser menandainya lewat `flags`/alasan keputusan gabung.
- `vehicles.customer_id` wajib terisi, jadi setiap kendaraan hasil
  migrasi menunjuk pelanggan hasil parser di atas, termasuk pelanggan
  per kendaraan untuk alamat kosong. Telepon boleh kosong
  (`customers.phone` nullable); kewajiban telepon hanya ada di template
  import UI, command migrasi tidak memakainya.
- Plat duplikat setelah normalisasi ada 108 grup / 217 kendaraan.
  Karena `vehicles.plate_number` unik, grup itu digabung jadi satu
  kendaraan dengan plat ternormalisasi, plat asli dicatat di
  `vehicles.notes`, dan order servis menunjuk kendaraan hasil gabungan.

| Kolom Access `TBLKendaraan` | Tujuan | Catatan |
|---|---|---|
| `NoPolisi` | `vehicles.plate_number` | Dinormalisasi; kunci idempotensi bersama tabel pemetaan impor. |
| `Pemilik` + `Alamat` + `Note` | `customers.name`/`address`/`phone` | Lewat parser pelanggan, bukan salin mentah. |
| `Merek` | `vehicles.brand` | Kosong pada mayoritas baris. |
| `Tipe` | `vehicles.model` | |
| `TahunBuat` | `vehicles.year` / `manufacture_year` | |
| `Warna` | `vehicles.color` | |
| `Silinder` | `vehicles.cylinder_volume` | |
| `NoRangka` | `vehicles.chassis_number` | Kosong pada sekitar 39 ribu baris. |
| `NoMesin` | `vehicles.engine_number` | Kosong pada sekitar 39 ribu baris. |

### Servis: `TBLService`, `TBLServiceJasaDt`, `TBLServiceItemDt`

| Kolom Access | Tujuan | Catatan |
|---|---|---|
| `NoService` | `service_orders.order_number` | Kunci idempotensi. |
| `NoPolisi` | `service_orders.vehicle_id`, `customer_id` dari kendaraan | Kosong 70, terisi tapi yatim 79, cocok 168.849. Baris yatim/kosong ditandai untuk dicek, tidak dibuang diam-diam. |
| `Tanggal` | `service_orders.actual_start_at`/`actual_finish_at` | Riwayat 2011-2026 plus sedikit baris 2007. |
| `Status` | `service_orders.status` | 1 = menunggu, 2 = diproses, 3 = selesai. Bukan status 3 hanya 6 baris; yang 2026 diduga masih terbuka dan dicek saat cutover. |
| `Mekanik1` | `service_orders.mechanic_id` | Yatim 11 baris dari 2 kode; ditandai, order tetap diimpor tanpa mekanik bila kodenya tidak dikenal. |
| `Mekanik2`-`Mekanik4`, `BiayaM1`-`BiayaM4` | Catatan/meta order | pos-bengkel satu mekanik per order. Multi-mekanik hanya 102 order; riwayat empat mekanik dipertahankan sebagai catatan, bukan aturan bonus. |
| `KmSekarang` | `service_orders.odometer_km` | |
| `KmBerikut` | `service_orders.next_service_km` | |
| `SubTotalJasa` | `service_orders.labor_cost` | |
| `SubTotalItem` | `service_orders.material_cost` | |
| `SubTotal` | `service_orders.total` | |
| `Diskon`/`TotalDiskon` | `discount_value`/`discount_amount` | |
| `Pajak`/`TotalPajak` | `tax_value`/`tax_amount` | |
| `TotalAkhir` | `service_orders.grand_total` | |
| `Pembayaran` | `paid_amount`/`payment_status` | Dicatat sebagai riwayat, tidak memicu pembayaran ulang. |
| `Keterangan` | `service_orders.notes` | Sumber cadangan nomor HP per plat untuk parser; teks aslinya tetap disimpan. |

Detail jasa `TBLServiceJasaDt` menjadi `service_order_details` baris
jasa (`service_id` dari `NoItem`, `qty`, `price` dari `Harga`,
`discount_amount` dari `Potongan`, `final_amount` dari `Total`;
`Waktu` tidak ada kolomnya). Detail item `TBLServiceItemDt` menjadi
baris part (`part_id` dari `NoItem`, `qty` dari `Quantity`, harga,
potongan, total; `QtyRetur` dicatat di catatan bila terisi). Relasi
detail ke header dan detail ke item terverifikasi 0 yatim. Total nol
pada detail jasa 55.563 baris (diduga KPB/gratis) dan detail item 8.577
baris diimpor apa adanya, bukan dianggap error.

### Pembelian: `TBLPembelianHeader`, `TBLPembelianDetail`

`NoTransaksi` menjadi `part_purchases.purchase_number` (kunci
idempotensi), supplier, tanggal, diskon, pajak, dan total langsung ke
kolom padanannya; detail menjadi `part_purchase_details` dengan kunci
header + `NoBaris`. `NoOrder` kosong 21.097 dan cocok 1, terisi tapi
yatim 0: relasi order beli opsional, kosong berarti pembelian langsung.
`CaraBayar`, `TanggalJT`, `TanggalLunas`, `JumlahBayar`, `TotalRetur`,
dan `QtyRetur` per detail dicatat sebagai riwayat/meta; kolom pembayaran
lama tidak langsung dianggap saldo hutang cutover (`JumlahBayar` nol
sejak 2020, pelacakan bayar pindah ke tempat lain). `StsOrder` di detail
(-1 = ya) berarti barang dipesan dulu lewat menu pemesanan lalu
dilanjutkan ke transaksi; dicatat apa adanya.

### Penjualan: `TBLPenjualanHeader`, `TBLPenjualanDetail`

`NoTransaksi` menjadi nomor penjualan (kunci idempotensi), tanggal,
diskon, pajak, total, dan `Pembayaran` menjadi `paid_amount`; detail
menjadi `part_sale_details`. `NoPelanggan` kosong 12.767, cocok ke
master 1.411, terisi tapi yatim 0: penjualan historis mayoritas memang
tanpa pelanggan tercatat, jadi `customer_id` boleh kosong untuk riwayat
dan tidak diarang dari nama. `NoOrder` kosong 13.749/cocok 429 dan
`NoSales` kosong 14.175/cocok 3, terisi tapi yatim 0. Retur dan jatuh
tempo dicatat sebagai riwayat/meta.

### Order beli/jual: `TBLOrderHeader/Detail`, `TBLOrderJualHeader/Detail`

Menjadi `part_purchase_orders`/`part_sales_orders` beserta detailnya,
kunci header + `NoBaris`. Order beli belum diterima penuh 21 dan order
jual 418 menurut agregat; status terbukanya dicek ulang pada potret
beku cutover, bukan dari angka inventaris ini.

### Stok manual: `TBLItemMHeader/Detail`, `TBLItemKHeader/Detail`

Stok masuk/keluar manual menjadi `part_stock_movements` historis.
`TypeTr` semuanya kosong, pembedanya hanya tabelnya (masuk vs keluar).
Sebagai riwayat, mutasi ini tidak mengubah stok akhir; stok akhir tetap
dari `Quantity` dan sisa FIFO. Catatan tampilan: program lama punya bug
history yang menyembunyikan mutasi masuk FIFO saldo awal sehingga stok
tampil minus di layar, padahal data stok/FIFO-nya benar (tidak ada
`Quantity` negatif dan `Quantity` sama persis dengan total `Sisa`
FIFO). Pemetaan mengikuti data, bukan tampilan lama.

### FIFO: `TBLItemFifo` dan tabel `*DtFifo`

Lapisan FIFO tidak diimpor mentah-mentah sebagai riwayat konsumsi.
Yang dibutuhkan hanya lapisan yang masih punya `Sisa > 0` sebagai saldo
awal FIFO per part (keputusan pemilik), supaya HPP penjualan berikutnya
benar. Potret inventaris: 1.529 item berstok, 1.910 lapisan sisa
positif, stok negatif 0, `Quantity` semua item sama dengan total `Sisa`
FIFO. Angka final memakai potret beku cutover.

Pemulihan item FIFO servis lewat `IDInv`: 69.154 baris
`TBLServiceItemDtFifo` mempunyai `NoItem` yang tidak ada di `TBLItem`.
Itu hanya 146 kode berbeda, pola nama singkat lama (62.682 baris
mengandung spasi, huruf pertama terbanyak M), menurun tajam sesudah
2019 dan nol di 2026. `IDInv` baris-baris itu 100% cocok ke lapisan
`TBLItemFifo`, `NoItem`-nya 100% berbeda dari `NoItem` lapisan, dan
item dari lapisan ada di `TBLItem` untuk 100% baris. Jadi item
sebenarnya dipulihkan lewat `IDInv` ke `TBLItemFifo.NoItem` saat impor;
`NoItem` lama di baris FIFO tidak dipakai sebagai kunci item.

Arti `TipeTrs` FIFO (`BL`/`MSK`/`SA`/`IM`) belum dikonfirmasi pemilik;
dugaan sementara pembelian/masuk manual/saldo awal/impor dicatat
sebagai dugaan, bukan aturan, dan tidak menghalangi pemetaan saldo awal
karena yang dipakai hanya `Sisa > 0`.

### Kas: `TBLKasKeluarMasuk`, `TBLAkunKas`

Kas Access bukan sumber keuangan operasional: menu kas tidak pernah
dipakai pemilik, catatan yang ada diduga hanya percobaan. Isinya
2011-2019 plus 197 baris 2026, kosong 2020-2025. `Jenis` TRS adalah
catatan otomatis dari transaksi yang dijalankan sesekali, KKM pencatatan
manual (terbaru 2017). Arti kode `Trans`
(`SV`/`PJ`/`BL`/`RB`/`PI`/`RJ`) belum dikonfirmasi dan hanya dicatat
sebagai dugaan. Bila kas historis tetap diimpor, tujuannya
`cash_transactions` dengan `KodeAkun`/`Jenis`/`Trans`/`Status`/
`NoBukti` di `source`/`meta`, ditandai sebagai data historis parsial
supaya laporan kas tidak terlihat bolong. Keputusan mengimpor atau
mengarsipkan kas ini diambil bersama importer; keuangan operasional
tetap dari spreadsheet (lihat Laporan wajib).

### Hutang/piutang dan retur

`TBLHutangHeader/Detail` (84/1.113) dan `TBLPiutangHeader/Detail`
(3/15) hampir lunas menurut agregat; sisa terbukanya kecil. Tidak ada
tabel hutang khusus di pos-bengkel; saldo terbuka final dari potret
beku cutover dicatat sebagai saldo awal (pembayaran/kas + status
pembelian), bukan diimpor sebagai riwayat penuh tanpa keputusan.
Retur beli/jual nyaris kosong (sekitar 3 baris, satu retur jual yatim
ke penjualan) dan diselesaikan manual/saldo awal.

### Tidak dimigrasikan

`TBLSales` dan `TBLPelangganGrup` (komisi sales dan grup diskon, tidak
ada padanannya), `TBLSetting`, `TBLPerusahaan`, dan 12 tabel
kosong/temp/user pada bagian manifest. Konfigurasi perusahaan diisi
ulang di pos-bengkel, bukan disalin dari Access.

## Laporan yang wajib bisa dibuat ulang

Dua laporan spreadsheet yang masih dipakai sehari-hari wajib bisa
direproduksi pos-bengkel sebelum cutover dianggap selesai. Keduanya
bukan laporan bawaan Bengkel 2.0.

### Spreadsheet keuangan bulanan

Laporan keuangan bulanan di Drive adalah sumber keuangan operasional,
bukan kas Access. Isinya per bulan: tab tanggal harian (masuk, keluar,
selisih), tab supplier (nota dan pembayaran), tab faktur kedatangan
barang, dan dashboard ringkasan dengan rata-rata harian otomatis dan
label periode mengikuti tanggal terakhir terisi. Yang wajib bisa dibuat
ulang di pos-bengkel:

- rekap masuk/keluar/selisih per hari dan per bulan, dengan minggu
  Minggu-Sabtu untuk rekap mingguan di dalam bulan;
- pengurangan pembayaran supplier dan nilai barang yang benar-benar
  tiba di bengkel (basis kedatangan, bukan tanggal faktur keluar
  gudang pemasok);
- dashboard ringkasan bulanan setara, termasuk rata-rata per hari
  terisi dan perbandingan antarbulan.

Nilai keuangan aslinya tidak masuk repo; yang dicatat di sini hanya
bentuk laporannya.

### Laporan Mingguan dan bonus mekanik

Laporan Mingguan di folder Drive "Report Mingguan" adalah dasar
pencairan bonus mekanik per minggu Minggu-Sabtu. Tab Servis/Jasa/Part
diambil langsung dari database Access dengan rentang 7 hari
Minggu-Sabtu, lalu diolah menjadi tab Data (turunan per servis: kode,
plat, tanggal, km, grup follow-up, kategori pekerjaan, mekanik) dan tab
Bonus (bonus per kode mekanik, kategori pekerjaan yang merupakan kode
jasa di Access, tarif per kejadian, total pekerjaan, tambahan, dan
bagian karyawan dengan penyesuaian absen). Yang wajib bisa dibuat ulang
di pos-bengkel:

- ekspor/daftar servis, jasa, dan part per rentang Minggu-Sabtu yang
  sama isinya dengan tarikan Access, termasuk kode mekanik dan kode
  jasa kategori bonus;
- perhitungan bonus per mekanik per kategori dengan tarif per kejadian,
  total pekerjaan, tambahan, dan penyesuaian absen;
- riwayat bonus per minggu yang bisa diaudit kembali ke order servisnya.

Komisi bawaan program Access tidak dipakai dan tidak perlu
direproduksi sebagai aturan operasional; bonus mengikuti laporan
mingguan ini. Karena itu pemetaan servis wajib mempertahankan kode
mekanik, kode jasa, tanggal, dan plat apa adanya.

## Validasi yang direncanakan

Sesudah importer dibuat (tahap berikutnya, bukan PR ini), hasil impor
divalidasi terhadap Access: jumlah baris per tabel terhadap manifest,
total servis/pembelian/penjualan per bulan, stok akhir per part
terhadap `Quantity` dan sisa FIFO, serta contoh laporan mingguan dan
keuangan bulanan yang dibuat ulang dari data pos-bengkel. Selisih harus
dijelaskan, bukan ditoleransi diam-diam.

## Masih menunggu keputusan

- Nama pengganti untuk pelanggan yang namanya hanya nomor HP, dan
  perlakuan akhir nama+alamat sama dengan nomor berbeda (parser sudah
  menandainya).
- Mengimpor kas historis Access sebagai data parsial atau
  mengarsipkannya di luar pos-bengkel.
- Bentuk saldo awal hutang/piutang terbuka dan skema tabel pemetaan
  impor, diputuskan bersama importer.
- Arti resmi `TipeTrs` FIFO dan kode `Trans` kas bila nanti dibutuhkan;
  saat ini hanya dugaan tercatat.
- Potret beku final untuk stok awal FIFO dan transaksi terbuka, serta
  jadwal cutover paralel.
