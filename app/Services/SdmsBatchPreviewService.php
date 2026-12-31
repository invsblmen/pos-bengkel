<?php

namespace App\Services;

use App\Models\ServiceOrder;
use Illuminate\Support\Carbon;

/**
 * Pratinjau batch PKB SDMS dari data lokal, kontrak tertulis Mek
 * 28 Desember 2026.
 *
 * Batch: PKB massal order hari berjalan berstatus PKB pending/failed,
 * bukan order batal, urut tertua; order yang PKB-nya sudah terbit hari
 * itu tampil sebagai already_active. Baris membawa service_order_id,
 * order_number, plate_number, customer_name, sdms_pkb_status,
 * preview_status (ready|skipped|already_active) dan preview_reason
 * bahasa manusia.
 *
 * Service ini tidak memanggil SDMS dan tidak mengubah data. Eksekusi
 * per baris berurutan menunggu backend Mek mengonfirmasi route usulan
 * service-orders.sdms-pkb-send; nama usulan tidak dianggap sudah ada.
 * Pemeriksaan "nama tidak cocok" butuh data pembanding SDMS, jadi
 * belum bisa dinilai dari data lokal dan tidak dikarang di sini.
 */
class SdmsBatchPreviewService
{
    public const READY = 'ready';

    public const SKIPPED = 'skipped';

    public const ACTIVE = 'already_active';

    private const MAX_ROWS = 500;

    public function preview(string $date): array
    {
        $orders = ServiceOrder::query()
            ->with([
                'customer:id,name,phone',
                'vehicle:id,plate_number,brand,model,chassis_number,engine_number',
            ])
            ->where('created_at', '>=', $date . ' 00:00:00')
            ->where('created_at', '<', date('Y-m-d', strtotime($date . ' +1 day')) . ' 00:00:00')
            ->where('status', '!=', ServiceOrder::STATUS_CANCELLED)
            ->whereIn('sdms_pkb_status', [
                ServiceOrder::SDMS_PKB_PENDING,
                ServiceOrder::SDMS_PKB_FAILED,
                ServiceOrder::SDMS_PKB_ISSUED,
            ])
            ->orderBy('created_at')
            ->orderBy('id')
            ->limit(self::MAX_ROWS + 1)
            ->get();

        $truncated = $orders->count() > self::MAX_ROWS;
        $orders = $orders->take(self::MAX_ROWS);

        // Kendaraan yang hari itu sudah punya PKB terbit: order lain
        // untuk kendaraan sama tidak dikirim lagi.
        $activeVehicleIds = $orders
            ->where('sdms_pkb_status', ServiceOrder::SDMS_PKB_ISSUED)
            ->pluck('vehicle_id')
            ->filter()
            ->all();

        $rows = $orders->map(fn (ServiceOrder $order) => $this->row($order, $activeVehicleIds))->all();

        $summary = ['ready' => 0, 'skipped' => 0, 'already_active' => 0, 'total' => count($rows)];
        foreach ($rows as $row) {
            $summary[$row['preview_status']]++;
        }

        return [
            'date' => $date,
            'summary' => $summary,
            'rows' => $rows,
            'truncated' => $truncated,
            'execution' => [
                'available' => true,
                'route_name' => 'sdms.batch-pkb.store',
                'sender_enabled' => (bool) config('sdms.sync_enabled'),
                'reason' => config('sdms.sync_enabled')
                    ? 'Eksekusi mengantrekan baris siap untuk dikirim ke SDMS.'
                    : 'Pengirim SDMS belum diaktifkan, jadi tombol Kirim nonaktif dan batch tidak diantrekan. Aktifkan pengirim dulu sebelum mengirim.',
            ],
            'result' => null,
        ];
    }

    /** Validasi pra-kirim satu order, aturan sama dengan pratinjau batch. */
    public function validateOrder(ServiceOrder $order): array
    {
        $order->loadMissing(['customer:id,name,phone', 'vehicle:id,plate_number,brand,model,chassis_number,engine_number']);
        if ($order->status === ServiceOrder::STATUS_CANCELLED) {
            return ['status' => self::SKIPPED, 'reasons' => ['Order batal, PKB tidak dikirim ke SDMS.']];
        }
        if ($order->sdms_pkb_status === ServiceOrder::SDMS_PKB_NOT_NEEDED) {
            return ['status' => self::SKIPPED, 'reasons' => ['Order ditandai tidak perlu PKB SDMS.']];
        }
        $activeVehicleIds = $order->vehicle_id ? ServiceOrder::query()
            ->where('vehicle_id', $order->vehicle_id)
            ->where('id', '!=', $order->id)
            ->where('created_at', '>=', $order->created_at?->toDateString() . ' 00:00:00')
            ->where('created_at', '<', $order->created_at?->copy()->addDay()->toDateString() . ' 00:00:00')
            ->where('sdms_pkb_status', ServiceOrder::SDMS_PKB_ISSUED)
            ->pluck('vehicle_id')->all() : [];
        [$status, $reason] = $this->classify($order, $activeVehicleIds);

        return ['status' => $status === self::SKIPPED ? 'invalid' : $status, 'reasons' => [$reason]];
    }

    private function row(ServiceOrder $order, array $activeVehicleIds): array
    {
        [$status, $reason] = $this->classify($order, $activeVehicleIds);

        return [
            'service_order_id' => $order->id,
            'order_number' => $order->order_number,
            'plate_number' => $order->vehicle?->plate_number,
            'vehicle_label' => trim(($order->vehicle?->brand ?? '') . ' ' . ($order->vehicle?->model ?? '')) ?: null,
            'customer_name' => $order->customer?->name,
            'created_at' => $order->created_at?->toIso8601String(),
            'sdms_pkb_status' => $order->sdms_pkb_status ?: ServiceOrder::SDMS_PKB_PENDING,
            'sdms_pkb_number' => $order->sdms_pkb_number,
            'preview_status' => $status,
            'preview_reason' => $reason,
            'status' => $status === self::SKIPPED ? 'invalid' : $status,
            'reasons' => [$reason],
        ];
    }

    private function classify(ServiceOrder $order, array $activeVehicleIds): array
    {
        if ($order->sdms_pkb_status === ServiceOrder::SDMS_PKB_ISSUED) {
            return [self::ACTIVE, 'PKB SDMS sudah terbit untuk order ini.'];
        }

        if ($order->vehicle_id && in_array($order->vehicle_id, $activeVehicleIds, true)) {
            return [self::ACTIVE, 'Kendaraan ini sudah punya PKB aktif hari ini.'];
        }

        $plate = $this->normalizePlate($order->vehicle?->plate_number);
        if ($plate === '') {
            return [self::SKIPPED, 'Plat nomor kendaraan belum tercatat.'];
        }

        if (! $order->customer?->name) {
            return [self::SKIPPED, 'Nama pelanggan belum tercatat.'];
        }

        foreach (['chassis_number' => 'Nomor rangka', 'engine_number' => 'Nomor mesin'] as $field => $label) {
            $value = $this->normalizePlate($order->vehicle?->{$field});
            if ($value !== '' && str_contains($value, $plate)) {
                return [self::SKIPPED, "{$label} mengandung nomor plat, periksa data kendaraan dulu."];
            }
        }

        if (! $this->isMobilePhone($order->customer?->phone)) {
            return [self::SKIPPED, 'Nomor telepon pelanggan kosong atau bukan nomor HP.'];
        }

        if ($order->sdms_pkb_status === ServiceOrder::SDMS_PKB_FAILED) {
            return [self::READY, 'PKB sebelumnya gagal, siap dicoba lagi.'];
        }

        return [self::READY, 'Data lokal lengkap, siap dikirim.'];
    }

    private function normalizePlate(?string $value): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $value));
    }

    private function isMobilePhone(?string $phone): bool
    {
        $digits = preg_replace('/\D/', '', (string) $phone);
        if (str_starts_with($digits, '62')) {
            $digits = '0' . substr($digits, 2);
        }

        return (bool) preg_match('/^08\d{8,12}$/', $digits);
    }

    public static function normalizeDate(?string $date): string
    {
        try {
            return $date ? Carbon::parse($date)->toDateString() : now()->toDateString();
        } catch (\Throwable) {
            return now()->toDateString();
        }
    }
}
