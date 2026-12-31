<?php

namespace App\Services;

use App\Models\Mechanic;
use App\Models\Service;

class WorkshopPricingService
{
    /**
     * Potongan otomatis paket jasa (keputusan Dany 2026-12-26):
     * pemicu jasa tertentu atau kategori/paket, hasil gratis/persen/
     * nominal/harga akhir khusus, beberapa pemicu mengenai jasa yang
     * sama ambil potongan terbesar saja. Pemicu kategori butuh jasa
     * LAIN berkategori itu di order yang sama, jasa ini tidak memicu
     * dirinya sendiri. Override kasir beralasan ditangani pemanggil:
     * bila override, fungsi ini tidak dipakai dan potongan nol.
     *
     * @param  array<int>  $selectedServiceIds
     * @param  array<int, ?int>  $selectedServiceCategoryIds  peta id jasa => id kategori
     */
    public static function calculateAutoDiscount(Service $service, int $basePrice, array $selectedServiceIds, array $selectedServiceCategoryIds = []): array
    {
        $bestDiscount = 0;
        $bestNote = null;

        foreach ($service->priceAdjustments as $adjustment) {
            $triggerLabel = null;
            if ($adjustment->trigger_service_id) {
                if (! in_array((int) $adjustment->trigger_service_id, $selectedServiceIds, true)) {
                    continue;
                }
                $triggerLabel = $adjustment->triggerService?->title;
            } elseif ($adjustment->trigger_service_category_id) {
                $categoryId = (int) $adjustment->trigger_service_category_id;
                $hasOtherInCategory = collect($selectedServiceCategoryIds)
                    ->contains(fn ($catId, $serviceId) => (int) $serviceId !== (int) $service->id && (int) $catId === $categoryId);
                if (! $hasOtherInCategory) {
                    continue;
                }
                $triggerLabel = $adjustment->triggerCategory?->name
                    ? 'paket '.$adjustment->triggerCategory->name
                    : 'paket servis';
            } else {
                continue;
            }

            $rawValue = (float) $adjustment->discount_value;
            $discount = match ($adjustment->discount_type) {
                'percent' => (int) round($basePrice * (min(100, $rawValue) / 100)),
                'fixed_price' => max(0, $basePrice - (int) round($rawValue)),
                default => (int) round($rawValue),
            };
            $discount = min($basePrice, max(0, $discount));

            if ($discount > $bestDiscount) {
                $bestDiscount = $discount;
                $bestNote = $triggerLabel;
            }
        }

        return [
            'discount_amount' => $bestDiscount,
            'adjusted_price' => max(0, $basePrice - $bestDiscount),
            'notes' => $bestDiscount > 0 && $bestNote ? 'Auto diskon karena: '.$bestNote : null,
        ];
    }

    public const INCENTIVE_BASIS_DEFAULT_JASA = 'default_jasa';

    public const INCENTIVE_BASIS_KOMISI_MEKANIK = 'komisi_mekanik';

    public const INCENTIVE_BASIS_KHUSUS_MEKANIK = 'khusus_mekanik';

    public static function resolveIncentivePercentage(Service $service, ?Mechanic $mechanic): float
    {
        return self::resolveIncentivePercentageWithBasis($service, $mechanic)['percentage'];
    }

    /**
     * Persen insentif beserta basisnya, agar laporan gaji bisa
     * menunjukkan persen itu berasal dari mana. Urutan: persen khusus
     * mekanik untuk jasa ini, lalu persen bawaan jasa, lalu komisi
     * mekanik. Persen bawaan jasa positif boleh mengalahkan komisi
     * mekanik sebagai pengecualian yang disengaja pemilik
     * (keputusan 2026-12-17); bawaan 0 berarti tidak diisi.
     *
     * @return array{percentage: float, basis: ?string}
     */
    public static function resolveIncentivePercentageWithBasis(Service $service, ?Mechanic $mechanic): array
    {
        if ($service->incentive_mode === 'by_mechanic' && $mechanic) {
            $override = $service->mechanicIncentives
                ->firstWhere('mechanic_id', $mechanic->id);

            if ($override) {
                return [
                    'percentage' => (float) $override->incentive_percentage,
                    'basis' => self::INCENTIVE_BASIS_KHUSUS_MEKANIK,
                ];
            }
        }

        if ((float) ($service->default_incentive_percentage ?? 0) > 0) {
            return [
                'percentage' => (float) $service->default_incentive_percentage,
                'basis' => self::INCENTIVE_BASIS_DEFAULT_JASA,
            ];
        }

        return [
            'percentage' => $mechanic ? (float) ($mechanic->commission_percentage ?? 0) : 0,
            'basis' => $mechanic ? self::INCENTIVE_BASIS_KOMISI_MEKANIK : null,
        ];
    }

    public static function incentiveBasisLabel(?string $basis): string
    {
        return match ($basis) {
            self::INCENTIVE_BASIS_DEFAULT_JASA => 'Bawaan jasa (mengalahkan komisi mekanik)',
            self::INCENTIVE_BASIS_KOMISI_MEKANIK => 'Komisi mekanik',
            self::INCENTIVE_BASIS_KHUSUS_MEKANIK => 'Khusus mekanik untuk jasa ini',
            default => 'Basis tidak tercatat (data lama)',
        };
    }

    public static function calculateIncentiveAmount(int $amount, float $percentage): int
    {
        if ($amount <= 0 || $percentage <= 0) {
            return 0;
        }

        return (int) round($amount * ($percentage / 100));
    }

    /**
     * Insentif satu detail jasa. Jasa luar (OPL) berbiaya tukang
     * tercatat memakai basis nilai tambah Pelita, yaitu harga
     * konsumen dikurangi biaya tukang, agar mekanik tidak menerima
     * persen dari uang yang diteruskan ke tukang luar. Biaya kosong
     * berarti tidak diketahui: basis harga penuh seperti sebelumnya
     * dan tidak dihitung ulang diam-diam bila biaya menyusul.
     */
    public static function calculateDetailIncentiveAmount(
        int $finalAmount,
        float $percentage,
        bool $isExternalWork = false,
        ?int $externalCost = null,
    ): int {
        $basis = $isExternalWork && $externalCost !== null
            ? max(0, $finalAmount - $externalCost)
            : $finalAmount;

        return self::calculateIncentiveAmount($basis, $percentage);
    }
}
