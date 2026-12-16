# Status Inventaris Migrasi Access

Terakhir diperbarui: 16 Desember 2026.

Catatan status persiapan pemindahan data dari program Microsoft Access lama
ke pos-bengkel. Dokumen ini hanya memuat status dan keputusan migrasi.
Data pelanggan, ekspor transaksi, file Access, dan kredensial tidak pernah
masuk repo ini.

## Sudah dikerjakan

- Struktur Access sudah diinventaris: daftar tabel, kolom, tipe data, kunci
  utama, dan jumlah baris tercatat di luar repo.
- Pemetaan tabel Access ke pos-bengkel sudah disusun.
- Lingkup migrasi diputuskan: seluruh riwayat dimigrasikan.
- Strategi pelanggan diputuskan secara konservatif: penggabungan berdasarkan
  nama dan alamat hanya bila alamat terisi; kendaraan beralamat kosong tidak
  digabung berdasarkan nama saja.
- Nomor telepon yang tertanam di teks bebas akan diekstrak dan dibersihkan
  oleh parser migrasi; prototipenya sudah teruji dengan data dummy.
  Pemetaan dan parser telepon masih berada di workspace lokal Mek dan akan
  dibagikan lewat branch/pull request terpisah sesudah dipastikan bebas data
  pelanggan.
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
  saldo awal kosong, info database, dan satu export error. `TBLInfoDB`,
  `TBLRekap`, dan `TBLService_ExportErrors` masih perlu diperiksa agregat
  sebelum diputuskan tidak berguna. Manifest final masih perlu daftar dan
  urutan kolom, encoding, pemisah, format tanggal/desimal, hash file,
  identitas salinan sumber, rentang tanggal, jumlah per tahun, dan alasan
  pengecualian tabel.
- Rentang data: servis dan pembelian mempunyai sedikit baris 2007 lalu
  2011–2026, penjualan 2011–2026, kas 2011–2019 plus 197 baris 2026.
  Lokasi catatan kas 2020–2025 masih menunggu konfirmasi Dany.
- Relasi inti bersih: detail ke header dan detail ke item 0 yatim. Angka
  yatim besar pada order, pembelian, dan penjualan adalah relasi opsional
  yang kosong. Pengecualian nyata: servis ke kendaraan yatim 149,
  Mekanik1 yatim 11, retur jual ke penjualan yatim 1, dan FIFO servis ke
  item yatim 69.154.
- Kunci header/`NoBaris` kosong 0, tetapi keunikan header + `NoBaris`
  belum terverifikasi karena script error `Invalid use of Null`. `IDInv`
  dan kombinasi transaksi + item tidak unik pada tabel FIFO turunan.
- Qty pecahan dan negatif 0. Selisih total header terhadap detail di atas
  1 sen adalah 0 untuk servis, pembelian, dan penjualan. Pemeriksaan uang
  detail masih error dan perlu diulang.
- Harga bertingkat praktis tidak dipakai dan `LavelHarga` pelanggan kosong
  semua. `Supplier2` terisi 319 item dan semuanya cocok; `Supplier3`
  kosong semua.
- Stok potret 16 Desember sore: 1.529 item berstok, 1.910 lapisan FIFO
  sisa positif, stok negatif 0, dan `Quantity` semua item sama dengan
  total `Sisa` FIFO. Keputusan memakai sisa FIFO akhir sebagai stok awal
  cutover tetap pada Dany/pemilik repo dan harus memakai potret beku final.
- Mekanik terisi per order: 0 mekanik 20.857, 1 mekanik 148.039,
  2 mekanik 92, 3 mekanik 5, 4 mekanik 5. Riwayat empat mekanik
  dipertahankan, tetapi multi-mekanik hanya 102 order.
- Transaksi terbuka menurut agregat: servis bukan Status 3 ada 6, hutang
  detail belum lunas 2, piutang detail belum lunas 1, pembelian pembayaran
  kurang 3.942, penjualan 28, order beli belum diterima penuh 21, dan
  order jual 418. Kolom pembayaran lama tidak dapat langsung dianggap
  saldo hutang/piutang cutover.

## Penghalang yang masih terbuka

1. Keunikan header + `NoBaris` belum terbukti.
2. 69.154 baris FIFO servis yang `NoItem`-nya tidak cocok ke master item
   belum dijelaskan.
3. Arti resmi Status servis 1/2/3/kosong, kode kas, `StsOrder -1`,
   `TipeTrs`, StatusItem/StatusProduk/JenisKomisi, dan `BiayaM1`–`BiayaM4`
   masih perlu konfirmasi Dany.
4. File front-end, daftar laporan yang masih dipakai, lokasi file dan
   keadaan backup, Database Documenter, dan diagram Relationships belum
   diinventarisasi.

## Usulan cutover

Sesudah manifest, pemeriksaan agregat, dry-run importer, dan rekonsiliasi
cocok, kedua program diusulkan berjalan bersama minimal satu siklus tutup
bulan sebelum Access menjadi arsip baca-saja. Ini usulan, bukan keputusan
final.

## Aturan keselamatan

- Pemeriksaan dilakukan pada salinan file, bukan file asli.
- Jangan menjalankan Compact and Repair pada file asli.
- Waspadai linked table yang mungkin masih menunjuk back-end operasional.
- File Access, folder CSV asli, dan backup tetap di komputer bengkel dan
  tidak masuk repo publik.
