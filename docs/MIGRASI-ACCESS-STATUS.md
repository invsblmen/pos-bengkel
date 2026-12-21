# Status Inventaris Migrasi Access

Terakhir diperbarui: 21 Desember 2026.

Catatan status persiapan pemindahan data dari program Microsoft Access lama
ke pos-bengkel. Dokumen ini hanya memuat status dan keputusan migrasi.
Data pelanggan, ekspor transaksi, file Access, dan kredensial tidak pernah
masuk repo ini.

## Sudah dikerjakan

- Struktur Access sudah diinventaris: daftar tabel, kolom, tipe data, kunci
  utama, dan jumlah baris tercatat di luar repo.
- Pemetaan tabel Access ke pos-bengkel per tabel/kolom sudah disusun di
  [MIGRASI-ACCESS-PEMETAAN.md](MIGRASI-ACCESS-PEMETAAN.md), termasuk kunci
  idempotensi, penanganan kolom kosong/yatim, pemulihan item FIFO servis
  lewat `IDInv`, dan catatan laporan wajib (keuangan bulanan dan Laporan
  Mingguan + bonus mekanik).
- Lingkup migrasi diputuskan: seluruh riwayat dimigrasikan.
- Strategi pelanggan diputuskan secara konservatif: penggabungan berdasarkan
  nama dan alamat hanya bila alamat terisi; kendaraan beralamat kosong tidak
  digabung berdasarkan nama saja.
- Nomor telepon yang tertanam di teks bebas diekstrak dan dibersihkan oleh
  parser pelanggan di `app/Services/AccessMigration/`, teruji dengan data
  dummy saja. Parser ini logika murni, bukan importer yang menulis data.
- Rute impor direncanakan lewat ekspor CSV dan Artisan command yang dapat
  dilanjutkan dan aman dijalankan ulang. Transaksi historis diimpor sebagai
  catatan riwayat tanpa memicu mutasi stok atau FIFO ulang.
- Pemeriksaan agregat baca-saja dan ekspor CSV sudah dijalankan pada salinan
  file Access di PC bengkel pada 16 Desember 2026. Hasilnya hanya hitungan
  agregat, daftar kode, dan nama tabel/kolom; file Access dan CSV asli tetap
  di PC bengkel.

## Temuan inventaris

- File data `Pelita.MDB` sekitar 368 MB adalah back-end data murni:
  53 tabel lokal, 0 linked table, 12 tabel sistem, Form/Report/Macro/Module
  0, Query select/action 0 dan query lain-lain 12, dibuka dengan
  Access 16.0. Tampilan program dan laporan berada di file front-end
  terpisah yang belum diinventarisasi.
- PC Access bengkel terpisah dari laptop pos-bengkel, memakai Windows 8,
  tidak terhubung akses jarak jauh, dan inventaris, script agregat, ekspor,
  serta manifest dilakukan manual pada salinan di luar jam sibuk.
- Pelanggan penjualan: dari 14.178 penjualan, `NoPelanggan` kosong 12.767,
  cocok ke master 1.411, dan terisi tetapi yatim 0. Angka 12.764 pada
  inventaris sebelumnya bukan kode pelanggan yatim; penjualan historis
  mayoritas memang tanpa pelanggan tercatat. Pelanggan servis diturunkan
  dari plat, pemilik, dan alamat di `TBLKendaraan`.
- Manifest ekspor 16 Desember 2026 pukul 17.45 berisi 41 tabel dan
  1.477.020 baris, dan jumlahnya cocok dengan pemeriksaan agregat.
  Dua belas tabel dikecualikan, total 102 baris: user, akses, temp, rekap,
  saldo awal kosong, info database, dan satu export error; isinya
  terverifikasi kosong/temp/user sehingga aman dikecualikan dengan alasan
  tercatat. Format manifest final sudah disepakati:
  daftar kolom per tabel, SHA-256 per CSV, rentang tanggal transaksi, dan
  daftar tabel yang dikecualikan beserta alasannya.
- Rentang data: servis dan pembelian mempunyai sedikit baris 2007 lalu
  2011–2026, penjualan 2011–2026, kas 2011–2019 plus 197 baris 2026.
  Menu kas Access tidak pernah dipakai pemilik dan catatan kasnya diduga
  hanya percobaan; keuangan operasional ada di spreadsheet, jadi kekosongan
  kas 2020–2025 bukan masalah migrasi.
- Relasi inti bersih: detail ke header dan detail ke item 0 yatim. Angka
  yatim besar pada order, pembelian, dan penjualan adalah relasi opsional
  yang kosong. Pengecualian nyata: servis ke kendaraan yatim 149,
  Mekanik1 yatim 11, retur jual ke penjualan yatim 1, dan FIFO servis ke
  item yatim 69.154 (146 kode nama singkat lama; item sebenarnya dipulihkan
  lewat `IDInv` ke lapisan FIFO, lihat dokumen pemetaan).
- Kunci header + `NoBaris` terverifikasi unik (0 grup duplikat di 10 tabel
  detail), `IDInv` lapisan FIFO unik, dan kombinasi `IDInv` + transaksi +
  item unik di tabel FIFO konsumsi.
- Uang detail bersih: kosong 0, negatif hanya 1 baris pembelian, pecahan
  rupiah hanya 232 baris pembelian dan 4 baris penjualan. Selisih total
  header terhadap detail di atas 1 sen adalah 0 untuk servis, pembelian,
  dan penjualan.
- Harga bertingkat praktis tidak dipakai dan `LavelHarga` pelanggan kosong
  semua. `Supplier2` terisi 319 item dan semuanya cocok; `Supplier3`
  kosong semua.
- Stok potret 16 Desember sore: 1.529 item berstok, 1.910 lapisan FIFO
  sisa positif, stok negatif 0, dan `Quantity` semua item sama dengan
  total `Sisa` FIFO. Sisa FIFO akhir menjadi stok awal cutover sesuai
  keputusan pemilik, memakai potret beku final.
- Mekanik terisi per order: 0 mekanik 20.857, 1 mekanik 148.039,
  2 mekanik 92, 3 mekanik 5, 4 mekanik 5. Riwayat empat mekanik
  dipertahankan, tetapi multi-mekanik hanya 102 order.
- Transaksi terbuka menurut agregat: servis bukan Status 3 ada 6, hutang
  detail belum lunas 2, piutang detail belum lunas 1, pembelian pembayaran
  kurang 3.942, penjualan 28, order beli belum diterima penuh 21, dan
  order jual 418. Kolom pembayaran lama tidak dapat langsung dianggap
  saldo hutang/piutang cutover.

## Penghalang yang masih terbuka

1. Nama pengganti pelanggan yang namanya hanya nomor HP, dan perlakuan
   akhir nama+alamat sama dengan nomor berbeda (parser sudah menandainya).
2. Keputusan mengimpor kas historis Access sebagai data parsial atau
   mengarsipkannya, bentuk saldo awal hutang/piutang terbuka, dan skema
   tabel pemetaan impor, diputuskan bersama importer.
3. Arti resmi `TipeTrs` FIFO dan kode `Trans` kas belum dikonfirmasi;
   status servis (1 menunggu, 2 diproses, 3 selesai), StatusItem,
   StatusProduk, dan `StsOrder` sudah dikonfirmasi pemilik. Komisi bawaan
   program ada tetapi tidak dipakai.
4. Nama file persis dan folder front-end Bengkel 2.0, tanggal salinan
   backup, dan uji pulih belum tercatat. Laporan yang masih dipakai sudah
   jelas: spreadsheet keuangan bulanan dan Laporan Mingguan + bonus
   mekanik, keduanya wajib bisa dibuat ulang di pos-bengkel.

## Cutover

Keputusan pemilik: sisa lapisan FIFO Access menjadi stok awal pos-bengkel
dan cutover berjalan paralel dulu, Access tetap jalan berdampingan sebelum
menjadi arsip baca-saja. Jadwal dan potret beku finalnya belum diputuskan.
Belum ada importer yang menulis data dan belum ada migration skema.

## Aturan keselamatan

- Pemeriksaan dilakukan pada salinan file, bukan file asli.
- Jangan menjalankan Compact and Repair pada file asli.
- Waspadai linked table yang mungkin masih menunjuk back-end operasional.
- File Access, folder CSV asli, dan backup tetap di komputer bengkel dan
  tidak masuk repo publik.
