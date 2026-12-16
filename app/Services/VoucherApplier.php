<?php

namespace App\Services;

use App\Models\PartSale;
use Illuminate\Support\Facades\DB;
use App\Services\VoucherService;

class VoucherApplier
{
    public function __construct(private readonly VoucherService $voucherService)
    {
    }

    public function applyToPartSale(PartSale $sale, ?string $voucherCode, ?string $preserveVoucherCode = null, ?int $preserveDiscountAmount = null): void
    {
        // Validasi berkunci dan pencatatan pemakaian satu transaksi,
        // termasuk pemanggil lama yang belum membungkus transaksinya.
        DB::transaction(fn () => $this->applyLocked($sale, $voucherCode, $preserveVoucherCode, $preserveDiscountAmount));
    }

    private function applyLocked(PartSale $sale, ?string $voucherCode, ?string $preserveVoucherCode = null, ?int $preserveDiscountAmount = null): void
    {
        $sale->load('details.part.category');

        $partIds = [];
        $partCategoryIds = [];

        foreach ($sale->details as $detail) {
            if ($detail->part_id) {
                $partIds[] = (int) $detail->part_id;
                if ($detail->part && $detail->part->part_category_id) {
                    $partCategoryIds[] = (int) $detail->part->part_category_id;
                }
            }
        }

        $subtotal = 0;
        $items = [];
        foreach ($sale->details as $detail) {
            $qty = max(1, (int) $detail->quantity);
            $net = max(0, $qty - (int) ($detail->returned_quantity ?? 0));
            $amount = (int) round(max(0, (int) ($detail->final_amount ?? $detail->subtotal ?? 0)) * $net / $qty);
            $subtotal += $amount;
            $items[] = [
                'amount' => $amount,
                'part_id' => $detail->part_id ? (int) $detail->part_id : null,
                'part_category_id' => $detail->part?->part_category_id ? (int) $detail->part->part_category_id : null,
            ];
        }

        $voucherResult = $this->voucherService->validateForTransaction($voucherCode, [
            'customer_id' => (int) ($sale->customer_id ?? 0),
            'subtotal' => (int) $subtotal,
            'part_ids' => array_values(array_unique($partIds)),
            'part_category_ids' => array_values(array_unique($partCategoryIds)),
            'service_ids' => [],
            'service_category_ids' => [],
            'transaction_discount_type' => $sale->discount_type ?? 'none',
            'transaction_discount_value' => $sale->discount_value ?? 0,
            'preserve_voucher_code' => $preserveVoucherCode,
            'preserve_discount_amount' => $preserveDiscountAmount,
            'items' => $items,
            'lock' => true,
            'exclude_source_type' => PartSale::class,
            'exclude_source_id' => (int) $sale->id,
        ]);

        $voucher = $voucherResult['voucher'];
        $voucherDiscountAmount = (int) ($voucherResult['discount_amount'] ?? 0);
        $keptCode = $voucher?->code ?? ($voucherResult['preserved_code'] ?? null);

        // Draf menyimpan kode/nominal pratinjau tanpa mengonsumsi
        // kuota; kuota terkunci saat keluar dari draf.
        if (!$keptCode || $sale->status === PartSale::STATUS_DRAFT) {
            $this->voucherService->clearUsageBySource(PartSale::class, (int) $sale->id);
        }

        $sale->update([
            'voucher_id' => $voucher?->id,
            'voucher_code' => $keptCode,
            'voucher_discount_amount' => $keptCode ? $voucherDiscountAmount : 0,
        ]);

        $sale->recalculateTotals()->save();

        if ($voucher && $sale->status !== PartSale::STATUS_DRAFT) {
            $this->voucherService->markUsed(
                $voucher,
                PartSale::class,
                (int) $sale->id,
                $sale->customer_id ? (int) $sale->customer_id : null,
                $voucherDiscountAmount,
                [
                    'reference' => $sale->sale_number ?? ($sale->invoice ?? null),
                ]
            );
        }
    }
}
