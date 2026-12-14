<?php

namespace App\Models\Concerns;

trait HandlesPaymentSettlement
{
    /**
     * Pembulatan manual hanya sah bila klaim klien persis sama dengan
     * hitungan server: target = floor(total / 500) * 500, potongan
     * 0..499, dan total_due klaim sama dengan grand_total saat ini.
     * Klaim lain diabaikan di sini; PaymentRecordingService menolaknya
     * dengan pesan bila pembayaran benar-benar dicatat.
     */
    protected function manualRoundingClaim(): ?array
    {
        $grandTotal = max(0, (int) ($this->grand_total ?? 0));
        $meta = $this->payment_meta ?? [];

        if (is_string($meta)) {
            $meta = json_decode($meta, true) ?: [];
        }

        if (!is_array($meta) || empty($meta['manual_rounding_enabled'])) {
            return null;
        }

        if (!isset($meta['total_due'], $meta['payable_total_after_manual_rounding'])) {
            return null;
        }

        $totalDue = (int) $meta['total_due'];
        $payableAfter = (int) $meta['payable_total_after_manual_rounding'];
        $serverTarget = intdiv($grandTotal, 500) * 500;

        if ($totalDue !== $grandTotal || $payableAfter !== $serverTarget) {
            return null;
        }

        $discount = $grandTotal - $payableAfter;
        if ($discount < 0 || $discount > 499) {
            return null;
        }

        return ['target' => $payableAfter, 'discount' => $discount];
    }

    protected function applyManualPaymentRounding(): void
    {
        $claim = $this->manualRoundingClaim();
        if ($claim === null || $claim['discount'] === 0) {
            return;
        }

        $this->rounding_adjustment = (int) ($this->rounding_adjustment ?? 0) - $claim['discount'];
        $this->grand_total = $claim['target'];
    }

    public function getPaymentSettlementTotal(): int
    {
        $grandTotal = max(0, (int) ($this->grand_total ?? 0));
        $claim = $this->manualRoundingClaim();

        // Data lama yang grand_total-nya belum diturunkan: total pelunasan
        // adalah target pembulatan sah. Sesudah grand_total diturunkan,
        // klaim tidak lagi cocok dan grand_total sendiri yang berlaku.
        return $claim !== null ? $claim['target'] : $grandTotal;
    }

    public function applyPaymentSettlementStatus(): self
    {
        $paidAmount = max(0, (int) ($this->paid_amount ?? 0));
        $settlementTotal = $this->getPaymentSettlementTotal();

        $this->paid_amount = $paidAmount;
        $this->remaining_amount = max(0, $settlementTotal - $paidAmount);

        if ($paidAmount >= $settlementTotal) {
            $this->payment_status = 'paid';
            $this->remaining_amount = 0;
        } elseif ($paidAmount > 0) {
            $this->payment_status = 'partial';
        } else {
            $this->payment_status = 'unpaid';
        }

        return $this;
    }

    protected function syncPaymentSettlementStatus(): void
    {
        $this->applyPaymentSettlementStatus();
    }
}
