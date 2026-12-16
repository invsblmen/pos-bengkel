# Status Inventaris Migrasi Access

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
- Rute impor direncanakan lewat ekspor CSV dan Artisan command yang dapat
  dilanjutkan dan aman dijalankan ulang. Transaksi historis diimpor sebagai
  catatan riwayat tanpa memicu mutasi stok atau FIFO ulang.

## Masih harus dilengkapi

- Identitas file Access, peran front-end/back-end/gabungan, dan linked table.
- Keadaan backup terakhir dan jadwalnya.
- Hasil Database Documenter dan diagram Relationships.
- Jumlah query, form, report, macro, dan module.
- Daftar laporan Access yang masih dipakai beserta baseline rekonsiliasi.
- Verifikasi jumlah baris dari manifest ekspor CSV sebelum logika parser
  pelanggan dimasukkan ke Artisan command.

## Aturan keselamatan

- Pemeriksaan dilakukan pada salinan file, bukan file asli.
- Jangan menjalankan Compact and Repair dan jangan mengaktifkan makro.
- Waspadai linked table yang mungkin masih menunjuk back-end operasional.
- File CSV asli tetap di komputer bengkel dan tidak masuk repo publik.
