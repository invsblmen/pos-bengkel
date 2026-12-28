<?php
namespace App\Services\Sdms;
use App\Models\ServiceOrder;
// Pengirim produksi belum diaktifkan. Pemetaan API yang terbukti dari
// kode/HAR: daftar GET api/reception/Pkb (ringkasan idPkb/noPkb/date/
// status/customer/plate/market, tampaknya hanya PKB aktif, dipakai
// halaman List PKB), create POST reception/pkb/create, cancel PUT
// reception/pkb/cancel. Tidak ada Get PKB by Id; filter daftar per
// plat/IdPkb untuk cek status/duplikat belum terbukti. Payload create
// dari order lokal juga belum terverifikasi dummy. Kelas ini
// memastikan antrean tidak pernah menulis ke SDMS secara diam-diam.
class DisabledSdmsPkbSender implements SdmsPkbSender {
    public function send(ServiceOrder $order, string $idempotencyKey): array {
        throw new SdmsSyncException('Pengiriman PKB ke SDMS belum diaktifkan. Order tercatat di antrean lokal dan belum terkirim ke SDMS.', false);
    }
}
