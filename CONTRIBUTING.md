# Kontribusi pos-bengkel

pos-bengkel adalah aplikasi operasional bengkel motor. Perubahan kecil yang
salah dapat mengganggu penerimaan motor, stok sparepart, kas, atau laporan.
Karena itu setiap perubahan harus jelas lingkupnya, teruji, dan dapat
ditelusuri kembali.

Baca dokumen berikut sebelum mengubah kode:

1. `AGENTS.md` untuk konvensi backend, frontend, permission, test, dan area
   sensitif.
2. `DESIGN.md` untuk tampilan dan komponen bersama.
3. `README.md` untuk instalasi lokal.
4. Panduan ini untuk alur branch, pull request, uji lapangan, dan rilis.

## Prinsip kerja

- `main` adalah versi yang siap dipasang di komputer bengkel. Jangan push
  langsung ke `main`.
- Satu branch dan satu pull request menangani satu masalah atau satu fase
  fitur yang jelas.
- Perubahan sekecil mungkin yang menyelesaikan tugas. Jangan refactor file di
  luar lingkup tanpa persetujuan pemilik.
- Fakta lapangan mengalahkan dugaan. Bila alur bengkel belum jelas, tanyakan
  dan catat jawabannya di issue atau pull request.
- Jangan mengarang data, angka, status fitur, atau hasil test.
- Repo ini publik. Data bengkel dan pelanggan tidak pernah masuk repo.

## Peran

### Pemilik repo

Pemilik repo menentukan prioritas, menyetujui keputusan produk dan data,
meninjau perubahan berisiko, dan melakukan merge ke `main`.

### Kolega di bengkel

Kolega di bengkel adalah sumber kebenaran alur lapangan. Tugasnya meliputi:

- menjelaskan cara kerja penerimaan, servis, kasir, stok, dan laporan yang
  sebenarnya terjadi;
- mengerjakan branch yang ditugaskan atau disepakati;
- menguji perubahan dengan data dummy sebelum merge;
- menguji versi yang sudah dirilis di komputer bengkel dan melaporkan hasil
  nyatanya;
- membantu inventaris program Access lama tanpa mengubah file aslinya.

### Peninjau

Peninjau memeriksa lingkup, keamanan, dampak data, test, dan kesesuaian dengan
`AGENTS.md` serta `DESIGN.md`. Penulis pull request tidak merge pekerjaannya
sendiri, kecuali pemilik repo memutuskan lain untuk keadaan darurat.

### Agent AI

Agent AI seperti GitHub Copilot, Muse, atau Hermes mengikuti aturan yang
sama dengan kontributor manusia. Agent wajib membaca `AGENTS.md` dan
`DESIGN.md`, bekerja dalam lingkup tugas, menjalankan verifikasi, dan
melaporkan hasil apa adanya. Agent tidak boleh memasukkan data asli,
kredensial, atau file di luar lingkup.

## Lingkungan kerja

### Pengembangan

Setiap kontributor bekerja pada clone sendiri dengan database pengembangan
terpisah dan data dummy. Samakan versi utama dengan CI agar hasil lokal dan
CI tidak berbeda:

- PHP 8.4;
- Composer;
- Node.js 24 dan npm;
- MySQL atau MariaDB lokal untuk pengembangan;
- Git.

README menyebut PHP 8.3+ dan Node.js 20+, tetapi CI memakai PHP 8.4 dan
Node.js 24. Untuk kerja bersama, ikuti versi CI.

Contoh setup awal di Windows PowerShell:

```powershell
git clone https://github.com/invsblmen/pos-bengkel.git
cd pos-bengkel
Copy-Item .env.example .env
composer install
npm ci
php artisan key:generate
php artisan storage:link
php artisan migrate --seed
npm run build
php artisan test
```

Sesudah menyalin `.env.example`, sesuaikan `.env` lokal:

- database pengembangan yang terpisah dari database operasional;
- `SESSION_COOKIE` diisi nama unik, tidak boleh kosong;
- integrasi WhatsApp dan SDMS dimatikan kecuali tugasnya memang menguji
  integrasi itu dan pemilik repo menyetujui;
- tidak ada kredensial operasional di clone pengembangan.

`php artisan migrate --seed` hanya untuk database pengembangan atau dummy.
Jangan menjalankan seeder secara membabi buta pada database operasional.
Akun bawaan seeder hanya untuk lokal dan wajib diganti atau dihapus pada
instalasi operasional.

Bila memakai Laravel Herd, daftarkan folder clone pengembangan sebagai site
Herd. Folder instalasi operasional, bila berada di komputer yang sama, harus
terpisah dari folder clone pengembangan.

### Komputer bengkel

Komputer bengkel menjalankan versi operasional dari `main`. Aturannya:

- tidak mengedit kode langsung di instalasi operasional;
- tidak menguji branch pada database operasional;
- tidak menjalankan `migrate`, seeder, atau importer tanpa catatan rilis dan
  backup;
- perubahan konfigurasi darurat dicatat dan dibawa kembali ke repo bila memang
  harus permanen;
- program Access lama dan file datanya tidak diubah selama masa transisi.

## Keamanan repo publik

Jangan pernah commit atau lampirkan ke issue/pull request:

- `.env` atau salinannya;
- password, token, API key, cookie, dan sesi login;
- file database Access `.mdb` atau `.accdb`;
- dump database MySQL/MariaDB/SQLite;
- ekspor pelanggan, kendaraan, transaksi, stok, atau keuangan asli;
- screenshot yang menampilkan nama, nomor telepon, plat nomor, nomor rangka,
  nomor mesin, atau data pelanggan lain;
- sesi WhatsApp/GOWA dan kredensial SDMS;
- backup operasional dalam bentuk apa pun.

Gunakan data dummy untuk test, fixture, screenshot, dan contoh. Bila data asli
tidak sengaja ter-commit, berhenti, jangan force-push sendiri, dan segera
laporkan ke pemilik repo. Menghapus file pada commit berikutnya tidak
menghapusnya dari histori Git.

## Alur tugas

### 1. Mulai dari issue atau tugas tertulis

Setiap pekerjaan mempunyai catatan tertulis yang menyebut:

- masalah lapangan atau hasil yang diinginkan;
- siapa penggunanya;
- lingkup yang dikerjakan;
- hal yang sengaja tidak dikerjakan;
- cara membuktikan pekerjaan selesai;
- dampak database, permission, uang, stok, SDMS, atau WhatsApp bila ada.

Perbaikan kecil yang jelas dapat langsung menjadi pull request, tetapi
deskripsinya tetap harus memuat informasi yang sama.

### 2. Buat branch dari `main` terbaru

```powershell
git switch main
git pull --ff-only
git switch -c feat/nama-singkat-tugas
```

Nama branch memakai awalan berikut:

- `feat/` untuk fitur;
- `fix/` untuk perbaikan bug;
- `chore/` untuk perawatan tanpa perubahan perilaku;
- `docs/` untuk dokumentasi;
- `refactor/` untuk penataan kode tanpa perubahan perilaku;
- `migrasi/` untuk pekerjaan pemindahan data.

Contoh:

```text
feat/pengantar-motor
fix/stok-part-negatif
docs/panduan-kerja-bareng
migrasi/inventaris-access
```

Jangan bekerja langsung di `main`. Jangan memakai branch orang lain tanpa
izin. Jangan force-push branch bersama tanpa koordinasi dengan semua orang
yang memakainya.

### 3. Kerjakan dalam lingkup kecil

- Ikuti pola modul terdekat dan aturan `AGENTS.md`.
- Permission baru masuk `PermissionSeeder` pada commit yang sama dengan
  route-nya.
- Logika uang, stok, FIFO, dan transaksi disertai test.
- Migration database harus menjelaskan dampaknya terhadap data yang sudah ada.
- Dependency baru harus disebutkan dan disetujui sebelum ditambahkan.
- Area proxy SDMS, webhook WhatsApp, dan kontrak GOWA hanya diubah atas
  persetujuan eksplisit pemilik repo.
- Bila menemukan masalah lain, catat sebagai issue terpisah. Jangan
  menyelipkannya ke pull request yang sedang berjalan.

### 4. Perbarui branch bila `main` bergerak

Untuk menghindari force-push, gabungkan `main` terbaru ke branch tugas:

```powershell
git fetch origin
git merge origin/main
```

Selesaikan konflik dengan memahami kedua perubahan. Bila konflik menyentuh
uang, stok, migration, permission, SDMS, atau WhatsApp dan maksud perubahan
lain tidak jelas, berhenti dan tanyakan kepada penulisnya atau pemilik repo.

### 5. Verifikasi sebelum membuka pull request

Minimal jalankan:

```powershell
php artisan test --filter=NamaTestTerkait
npm run build
git status
git diff --stat origin/main...HEAD
```

Untuk perubahan uang, stok, transaksi, permission, route, migration, atau
area sensitif, jalankan test yang lebih luas. Bila ragu, jalankan seluruh
`php artisan test`.

Periksa diff sendiri sebelum meminta review:

- tidak ada file di luar lingkup;
- tidak ada `.env`, data asli, screenshot asli, atau file database;
- tidak ada debug, kode mati, atau perubahan format massal;
- pesan pengguna berbahasa Indonesia;
- langkah manual sesudah merge sudah dicatat.

### 6. Buka pull request

Pull request ditujukan ke `main` dan memuat:

- masalah atau kebutuhan lapangan;
- perubahan yang dibuat;
- file atau modul utama yang disentuh;
- dampak database dan data lama;
- test dan build yang benar-benar dijalankan beserta hasilnya;
- screenshot dummy untuk perubahan tampilan;
- hasil uji lapangan bila alur kerja berubah;
- langkah manual sesudah merge, misalnya `migrate`, seeder tertentu,
  perubahan `.env`, atau `npm run build`;
- risiko dan hal yang belum terverifikasi.

Tandai pull request sebagai draft selama masih dikerjakan atau belum siap
ditinjau. Ubah menjadi ready hanya sesudah verifikasi penulis selesai.

### 7. Review dan CI

Pull request siap merge bila:

- CI GitHub Actions hijau;
- lingkupnya sesuai tugas;
- review selesai dan komentar penting sudah ditangani;
- test yang wajib ada sudah ditambahkan atau alasan ketiadaannya diterima;
- perubahan alur lapangan sudah diuji kolega bengkel dengan data dummy;
- langkah rilis dan dampak datanya jelas;
- tidak ada data asli atau kredensial.

CI yang merah tidak boleh diabaikan. Perbaiki penyebabnya atau jelaskan bukti
bahwa kegagalan berasal dari luar perubahan dan pemilik repo menyetujui
pengecualian.

### 8. Merge dan bersihkan branch

Pemilik repo melakukan merge. Sesudah merge:

- catat commit hasil merge;
- hapus branch tugas yang sudah tidak diperlukan;
- perbarui issue terkait;
- sebutkan apakah versi ini langsung dirilis ke komputer bengkel atau
  menunggu paket rilis berikutnya.

## Uji lapangan

Uji lapangan menjawab pertanyaan: apakah perubahan ini bekerja dengan cara
bengkel benar-benar beroperasi?

Untuk perubahan penerimaan, order servis, kasir, stok, atau laporan, kolega
bengkel menguji skenario nyata dengan data dummy, misalnya:

- motor diantar bukan oleh pemilik tercatat;
- jasa ditentukan di awal dan sparepart menyusul;
- pembayaran DP, pelunasan, dan kembalian;
- motor siap diambil dan pelanggan perlu dikabari;
- part dicari dari kode, nama resmi, atau nama pasaran;
- stok tidak cukup atau harga jasa berbeda menurut tipe motor.

Hasil uji ditulis singkat: skenario, hasil yang diharapkan, hasil nyata, dan
keputusan lanjut atau perbaiki. Screenshot hanya memakai data dummy atau data
yang sudah disensor sepenuhnya.

## Rilis ke komputer bengkel

Rilis adalah pekerjaan terpisah dari merge. Versi yang dipasang harus berasal
dari commit `main` yang diketahui, bukan branch tugas.

Checklist rilis:

1. Tentukan commit `main` yang akan dipasang dan baca catatan pull request
   yang termasuk di dalamnya.
2. Jadwalkan di luar jam sibuk bengkel.
3. Backup database pos-bengkel operasional dan pastikan file backup dapat
   dibaca.
4. Selama masa transisi, backup juga file Access lama tanpa mengubah aslinya.
5. Periksa folder operasional bersih dari perubahan kode lokal yang tidak
   tercatat.
6. Ambil versi yang disetujui dengan fast-forward.
7. Jalankan instalasi dependency dan build sesuai catatan rilis.
8. Jalankan migration hanya bila catatan rilis memintanya.
9. Jalankan seeder hanya yang disebut namanya secara eksplisit. Jangan
   menjalankan seluruh seeder pada database operasional tanpa persetujuan.
10. Bersihkan cache konfigurasi/route/view bila diperlukan.
11. Lakukan smoke test: login, dashboard, pencarian pelanggan/kendaraan,
    daftar order, daftar part, dan laporan dasar. Jangan membuat transaksi
    palsu pada data operasional hanya untuk pengujian.
12. Catat tanggal, commit, orang yang memasang, migration/seeder yang
    dijalankan, dan hasil smoke test.
13. Pantau pemakaian pertama dan siapkan jalan kembali.

Contoh perintah dasar, disesuaikan dengan catatan rilis:

```powershell
git status
git switch main
git pull --ff-only
composer install --no-dev --optimize-autoloader
npm ci
npm run build
php artisan migrate --force
php artisan config:clear
php artisan route:clear
php artisan view:clear
```

Jangan menjalankan semua perintah itu secara otomatis. Migration, seeder, dan
perubahan `.env` mengikuti catatan rilis masing-masing versi.

### Jalan kembali bila rilis bermasalah

- Hentikan pemakaian fitur yang bermasalah bila dapat mengganggu data.
- Catat gejala, waktu, pengguna, dan commit yang terpasang.
- Kembali ke commit sebelumnya hanya bila skema database masih kompatibel.
- Bila migration mengubah data dan versi lama tidak kompatibel, pemulihan
  memakai backup database yang dibuat sebelum rilis atas keputusan pemilik
  repo.
- Perbaikan dibuat sebagai branch `fix/...` dan pull request, bukan edit
  langsung di komputer bengkel.

## Data Microsoft Access dan migrasi

Program Access lama adalah sumber data operasional sampai cutover dinyatakan
selesai. Perlakukan file-nya sebagai data produksi.

### Inventaris sebelum migrasi

Kolega bengkel membantu mencatat tanpa mengubah file asli:

- nama file, lokasi, ukuran, dan tanggal modifikasi terakhir;
- apakah program dan data berada dalam satu file atau terpisah;
- daftar tabel dan jumlah baris tiap tabel;
- nama kolom, tipe data, kunci utama, dan relasi;
- tabel pelanggan, kendaraan, sparepart, jasa, stok, pembelian, penjualan,
  servis, pembayaran, piutang, hutang, dan pengguna bila ada;
- rentang tanggal transaksi;
- kolom yang sering kosong, duplikat, atau tidak konsisten;
- laporan Access yang masih dipakai bengkel;
- cara backup yang berjalan sekarang.

Jangan mengirim file Access asli, ekspor data pelanggan, atau password Access
lewat repo, issue, pull request, atau chat biasa. Untuk perancangan awal,
struktur tabel dan jumlah baris biasanya cukup. Contoh data, bila benar-benar
diperlukan, harus dianonimkan terlebih dahulu.

### Pembangunan importer

Importer data Access dikerjakan seperti fitur berisiko tinggi:

- branch khusus `migrasi/...`;
- fixture test hanya data dummy atau anonim;
- pemetaan tabel dan kolom Access ke pos-bengkel ditulis dan ditinjau;
- ID lama disimpan sebagai penanda asal agar impor dapat dilacak dan tidak
  menggandakan data saat dijalankan ulang;
- mode dry-run menghasilkan laporan jumlah diterima, ditolak, duplikat, dan
  alasan penolakan tanpa menulis database tujuan;
- duplikat pelanggan, kendaraan, plat nomor, nomor telepon, dan kode part
  dilaporkan untuk diputuskan, bukan digabung diam-diam;
- stok awal, piutang, hutang, dan saldo awal direkonsiliasi dengan laporan
  Access dan kondisi fisik;
- riwayat keuangan lama tidak diimpor mentah sebelum definisinya cocok dengan
  definisi pendapatan, penerimaan, laci, laba FIFO, dan gaji mekanik di
  pos-bengkel;
- hasil impor uji diperiksa kolega bengkel sebelum cutover.

### Cutover

Cutover dilakukan pada waktu yang disepakati:

1. Bekukan perubahan data pada program Access selama jendela cutover.
2. Backup file Access dan database pos-bengkel.
3. Jalankan importer pada salinan data, bukan file Access asli.
4. Rekonsiliasi jumlah master, stok, saldo, piutang, dan hutang.
5. Kolega bengkel memeriksa contoh pelanggan, kendaraan, part, dan riwayat
   yang dikenalnya.
6. Pemilik repo menyetujui hasil sebelum pos-bengkel menjadi sumber data
   utama.
7. Simpan program dan data Access sebagai arsip baca-saja sesudah cutover.
   Jangan menghapusnya sampai masa pemeriksaan selesai dan pemilik repo
   menyetujui.

## Laporan bug dari lapangan

Laporan bug yang baik memuat:

- tanggal dan jam kejadian;
- versi atau commit pos-bengkel;
- pengguna dan peran yang dipakai, tanpa password;
- langkah yang dilakukan;
- hasil yang diharapkan;
- hasil nyata dan pesan error;
- apakah masalah menghalangi operasional;
- screenshot dummy atau tersensor;
- apakah data sudah tersimpan, berubah sebagian, atau belum berubah.

Jangan mencoba memperbaiki data operasional langsung di database sebelum
penyebabnya dipahami dan pemilik repo menyetujui.

## Label issue yang diusulkan

- `lapangan` — kebutuhan atau temuan dari operasional bengkel;
- `bug` — perilaku salah;
- `fitur` — kemampuan baru;
- `migrasi-access` — inventaris, pemetaan, importer, dan cutover Access;
- `butuh-keputusan` — menunggu keputusan pemilik repo;
- `siap-uji-bengkel` — menunggu uji kolega di bengkel;
- `berisiko-data` — menyentuh uang, stok, migration, atau data lama;
- `sdms` — integrasi SDMS;
- `whatsapp` — integrasi WhatsApp/GOWA.

## Definisi selesai

Pekerjaan dianggap selesai bila:

- perubahan sudah merge ke `main`;
- CI hijau;
- test dan build yang relevan sudah dijalankan;
- uji lapangan yang diperlukan sudah dicatat;
- langkah rilis dan dampak data sudah jelas;
- issue terkait diperbarui;
- bila sudah dirilis, commit dan hasil smoke test di komputer bengkel dicatat.

Merge saja belum berarti sudah terpasang di bengkel. Sebutkan statusnya dengan
tepat: masih branch, sudah pull request, sudah merge, sudah dirilis, atau
sudah terverifikasi di lapangan.
