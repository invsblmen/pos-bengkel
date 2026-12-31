<?php

namespace App\Services;

class DiscountTaxService
{
    /**
     * Ada diskon manual (header/item/jasa/part) bernilai > 0 di payload?
     * Diskon otomatis dan voucher tidak dihitung: keduanya bukan
     * keputusan kasir yang wajib beralasan.
     */
    public static function hasManualDiscount(array $payload): bool
    {
        foreach ($payload as $key => $value) {
            if (is_array($value) && self::hasManualDiscount($value)) {
                return true;
            }
            if (in_array($key, ['discount_type', 'service_discount_type'], true)
                && in_array($value, ['percent', 'fixed'], true)) {
                $valueKey = $key === 'discount_type' ? 'discount_value' : 'service_discount_value';
                if ((float) ($payload[$valueKey] ?? 0) > 0) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Calculate discount amount based on discount type and value
     *
     * @param float|int $subtotal The base amount to apply discount to
     * @param string $discountType 'none', 'percent', or 'fixed'
     * @param float|int $discountValue The discount percentage or fixed amount
        * @return int The discount amount in rupiah
     */
    public static function calculateDiscount($subtotal, $discountType = 'none', $discountValue = 0)
    {
        if ($discountType === 'none' || !$discountValue) {
            return 0;
        }

        $subtotal = max(0, (int) $subtotal);
        $discountValue = max(0.0, (float) $discountValue);

        if ($discountType === 'percent') {
            return (int) round($subtotal * (min(100.0, $discountValue) / 100));
        }

        if ($discountType === 'fixed') {
            // Diskon tetap tidak pernah melebihi nilai yang didiskon,
            // agar total dan harga jual tidak negatif.
            return min($subtotal, (int) round($discountValue));
        }

        return 0;
    }

    /**
     * Calculate tax amount based on tax type and value
     *
     * @param float|int $amount The base amount to apply tax to
     * @param string $taxType 'none', 'percent', or 'fixed'
     * @param float|int $taxValue The tax percentage or fixed amount
        * @return int The tax amount in rupiah
     */
    public static function calculateTax($amount, $taxType = 'none', $taxValue = 0)
    {
        if ($taxType === 'none' || !$taxValue) {
            return 0;
        }

        $amount = max(0, (int) $amount);
        $taxValue = max(0.0, (float) $taxValue);

        if ($taxType === 'percent') {
            return (int) round($amount * (min(100.0, $taxValue) / 100));
        }

        if ($taxType === 'fixed') {
            return (int) round($taxValue);
        }

        return 0;
    }

    /**
     * Calculate final amount with discount
     *
     * @param float|int $subtotal The base amount
     * @param string $discountType 'none', 'percent', or 'fixed'
     * @param float|int $discountValue The discount percentage or fixed amount
     * @return int The final amount after discount
     */
    public static function calculateAmountWithDiscount($subtotal, $discountType = 'none', $discountValue = 0)
    {
        $subtotal = (int) $subtotal;
        $discount = self::calculateDiscount($subtotal, $discountType, $discountValue);
        // Ensure result is never negative
        return max(0, $subtotal - $discount);
    }

    /**
     * Calculate grand total with discount and tax
     *
     * @param float|int $subtotal The base amount
     * @param string $discountType 'none', 'percent', or 'fixed'
     * @param float|int $discountValue The discount percentage or fixed amount
     * @param string $taxType 'none', 'percent', or 'fixed'
     * @param float|int $taxValue The tax percentage or fixed amount
     * @return array Array with keys: discount_amount, tax_amount, raw_total, rounding_adjustment, grand_total
     */
    public static function calculateTotal($subtotal, $discountType = 'none', $discountValue = 0, $taxType = 'none', $taxValue = 0, bool $roundCash = true)
    {
        $subtotal = (int) $subtotal;

        $discountAmount = self::calculateDiscount($subtotal, $discountType, $discountValue);
        $amountAfterDiscount = $subtotal - $discountAmount;
        $taxAmount = self::calculateTax($amountAfterDiscount, $taxType, $taxValue);
        $rawTotal = max(0, $amountAfterDiscount + $taxAmount);
        $rounding = $roundCash ? CashRoundingService::roundToCashDenomination($rawTotal) : ['rounding_adjustment' => 0, 'grand_total' => $rawTotal];

        return [
            'discount_amount' => $discountAmount,
            'tax_amount' => $taxAmount,
            'raw_total' => $rawTotal,
            'rounding_adjustment' => $rounding['rounding_adjustment'],
            'grand_total' => $rounding['grand_total'],
        ];
    }

    // Persen di atas 100 ditolak di batas permintaan, bukan diam-diam
    // dijepit, agar kasir sadar salah ketik. $fields: [kunci tipe, kunci
    // nilai, label] dan $items untuk baris item.
    public static function assertPercentWithin100(array $data, array $fields, array $itemFields = []): void
    {
        $errors = [];
        foreach ($fields as [$typeKey, $valueKey, $label]) {
            if (($data[$typeKey] ?? 'none') === 'percent' && (float) ($data[$valueKey] ?? 0) > 100) {
                $errors[$valueKey] = $label . ' persen tidak boleh lebih dari 100%.';
            }
        }
        foreach (($data['items'] ?? []) as $index => $item) {
            foreach ($itemFields as [$typeKey, $valueKey, $label]) {
                if (($item[$typeKey] ?? 'none') === 'percent' && (float) ($item[$valueKey] ?? 0) > 100) {
                    $errors["items.{$index}.{$valueKey}"] = $label . ' persen tidak boleh lebih dari 100%.';
                }
            }
        }
        if ($errors) {
            throw \Illuminate\Validation\ValidationException::withMessages($errors);
        }
    }

    /**
     * Validate discount and tax parameters
     *
     * @param array $data The data to validate
     * @return bool True if valid, throws exception if invalid
     */
    public static function validate($data)
    {
        $discountType = $data['discount_type'] ?? 'none';
        $taxType = $data['tax_type'] ?? 'none';

        $validTypes = ['none', 'percent', 'fixed'];

        if (!in_array($discountType, $validTypes)) {
            throw new \InvalidArgumentException("Invalid discount_type: {$discountType}");
        }

        if (!in_array($taxType, $validTypes)) {
            throw new \InvalidArgumentException("Invalid tax_type: {$taxType}");
        }

        if ($discountType === 'percent' && (($data['discount_value'] ?? 0) < 0 || ($data['discount_value'] ?? 0) > 100)) {
            throw new \InvalidArgumentException("Discount percentage must be between 0 and 100");
        }

        if ($taxType === 'percent' && (($data['tax_value'] ?? 0) < 0 || ($data['tax_value'] ?? 0) > 100)) {
            throw new \InvalidArgumentException("Tax percentage must be between 0 and 100");
        }

        return true;
    }
}
