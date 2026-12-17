<?php

namespace App\Services;

use App\Models\Mechanic;
use App\Models\Service;

class WorkshopPricingService
{
    public static function calculateAutoDiscount(Service $service, int $basePrice, array $selectedServiceIds): array
    {
        $adjustments = $service->priceAdjustments
            ->whereIn('trigger_service_id', $selectedServiceIds)
            ->values();

        $totalAutoDiscount = 0;
        $notes = [];

        foreach ($adjustments as $adjustment) {
            $rawValue = (float) $adjustment->discount_value;
            $discount = $adjustment->discount_type === 'percent'
                ? (int) round($basePrice * ($rawValue / 100))
                : (int) round($rawValue);

            if ($discount <= 0) {
                continue;
            }

            $totalAutoDiscount += $discount;

            if ($adjustment->triggerService) {
                $notes[] = $adjustment->triggerService->title;
            }
        }

        $totalAutoDiscount = min($basePrice, $totalAutoDiscount);

        return [
            'discount_amount' => $totalAutoDiscount,
            'adjusted_price' => max(0, $basePrice - $totalAutoDiscount),
            'notes' => empty($notes) ? null : 'Auto diskon karena: ' . implode(', ', array_unique($notes)),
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
}
