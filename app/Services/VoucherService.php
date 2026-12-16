<?php

namespace App\Services;

use App\Models\Voucher;
use App\Models\VoucherUsage;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VoucherService
{
    /**
     * Konteks: subtotal (sesudah diskon item dan potongan otomatis jasa,
     * sebelum diskon transaksi manual dan pajak), items (baris
     * ['amount' => nilai akhir baris, 'part_id', 'part_category_id',
     * 'service_id', 'service_category_id']), customer_id, serta
     * preserve_voucher_code + preserve_discount_amount untuk edit
     * transaksi lama yang mempertahankan voucher yang sama.
     */
    public function validateForTransaction(?string $voucherCode, array $context): array
    {
        $code = strtoupper(trim((string) $voucherCode));
        if ($code === '') {
            return [
                'voucher' => null,
                'discount_amount' => 0,
                'eligible_subtotal' => 0,
            ];
        }

        $subtotal = max(0, (int) ($context['subtotal'] ?? 0));

        // Edit transaksi lama yang mempertahankan voucher yang sama:
        // nominal potongan terkunci dari saat transaksi dibuat, walau
        // definisi voucher diubah, dinonaktifkan, atau kedaluwarsa
        // sesudahnya. Mengganti kode berarti menghitung ulang penuh.
        $isPreserved = strtoupper(trim((string) ($context['preserve_voucher_code'] ?? ''))) === $code;
        if ($isPreserved && ($context['preserve_discount_amount'] ?? null) !== null) {
            $voucher = Voucher::query()->with('eligibilities')->where('code', $code)->first();
            // Nominal lama terkunci, tetapi syarat item tetap hidup:
            // item syarat dibuang berarti voucher gugur, bukan tetap
            // memotong item lain.
            $eligible = $voucher
                ? $this->eligibleSubtotal($voucher, $this->normalizeItems($context), $subtotal, $context)
                : 0;
            if ($eligible <= 0) {
                return ['voucher' => null, 'discount_amount' => 0, 'eligible_subtotal' => 0];
            }

            return [
                'voucher' => $voucher,
                'preserved_code' => $code,
                'discount_amount' => max(0, min($eligible, (int) $context['preserve_discount_amount'])),
                'eligible_subtotal' => $eligible,
            ];
        }

        // Simpan final mengunci baris voucher di dalam transaksi
        // pemanggil sampai pemakaian tercatat, jadi dua kasir pada
        // kuota terakhir tidak sama-sama lolos. Pratinjau tanpa kunci.
        $voucher = Voucher::query()->with('eligibilities')->where('code', $code)
            ->when(!empty($context['lock']), fn ($query) => $query->lockForUpdate())
            ->first();
        if (!$voucher) {
            throw ValidationException::withMessages([
                'voucher_code' => "Kode voucher {$code} tidak ditemukan. Periksa kodenya atau hapus kode voucher untuk menyimpan tanpa voucher.",
            ]);
        }

        return $this->validateVoucher($voucher, $code, $context, $subtotal);
    }

    private function validateVoucher(Voucher $voucher, string $code, array $context, int $subtotal): array
    {

        if (!$voucher->is_active) {
            $this->reject($code, 'tidak aktif');
        }

        $now = now();
        if ($voucher->starts_at && $now->lt($voucher->starts_at)) {
            $this->reject($code, 'belum memasuki periode aktif');
        }

        if ($voucher->ends_at && $now->gt($voucher->ends_at)) {
            $this->reject($code, 'sudah kedaluwarsa');
        }

        if (!is_null($voucher->quota_total)
            && $this->quotaUsed($voucher, $context) >= (int) $voucher->quota_total) {
            $this->reject($code, 'kuotanya sudah habis');
        }

        if ($subtotal <= 0) {
            $this->reject($code, 'tidak dapat diterapkan pada transaksi kosong');
        }

        if ((int) $voucher->min_purchase > $subtotal) {
            $this->reject($code, 'minimal belanja Rp' . number_format((int) $voucher->min_purchase, 0, ',', '.') . ' belum tercapai');
        }

        $items = $this->normalizeItems($context);
        $eligibleSubtotal = $this->eligibleSubtotal($voucher, $items, $subtotal, $context);
        if ($eligibleSubtotal <= 0) {
            $this->reject($code, $voucher->scope === 'item_service'
                ? 'item jasa yang memenuhi syarat tidak ada pada transaksi ini'
                : ($voucher->scope === 'item_part'
                    ? 'item sparepart yang memenuhi syarat tidak ada pada transaksi ini'
                    : 'item yang memenuhi syarat tidak ada pada transaksi ini'));
        }

        $customerId = isset($context['customer_id']) ? (int) $context['customer_id'] : null;
        if ($voucher->limit_per_customer && $voucher->limit_per_customer > 0 && $customerId) {
            $usageCount = $this->usageCount($voucher, $context, $customerId);

            if ($usageCount >= (int) $voucher->limit_per_customer) {
                $this->reject($code, 'batas penggunaan untuk pelanggan ini sudah tercapai');
            }
        }

        // Keputusan lapangan: voucher boleh bertumpuk dengan diskon
        // manual dan potongan otomatis jasa, jadi can_combine tidak
        // lagi menolak kombinasi diskon transaksi manual.

        return [
            'voucher' => $voucher,
            'discount_amount' => $this->calculateDiscountAmount($voucher, $eligibleSubtotal),
            'eligible_subtotal' => $eligibleSubtotal,
        ];
    }

    /**
     * Saran untuk kasir: voucher aktif dinilai terhadap transaksi ini.
     * Yang layak tampil dengan nilai potongannya, yang tidak layak
     * tampil nonaktif dengan alasannya, bukan disarankan diam-diam.
     */
    public function suggestionsForTransaction(array $context, ?string $query = null, int $limit = 8): array
    {
        $needle = strtoupper(trim((string) $query));
        $like = '%' . addcslashes($needle, '%_\\') . '%';
        $vouchers = Voucher::query()
            ->with('eligibilities')
            ->where('is_active', true)
            ->when($needle !== '', fn ($q) => $q->where(fn ($sub) => $sub
                ->whereRaw('UPPER(code) LIKE ?', [$like])
                ->orWhereRaw('UPPER(name) LIKE ?', [$like])))
            ->orderBy('code')
            ->limit(50)
            ->get();

        $suggestions = [];
        foreach ($vouchers as $voucher) {
            // Voucher snapshot transaksi lama tetap layak dipertahankan
            // walau definisinya kini tidak lolos untuk transaksi baru.
            if (strtoupper(trim((string) ($context['preserve_voucher_code'] ?? ''))) === strtoupper($voucher->code)
                && ($context['preserve_discount_amount'] ?? null) !== null) {
                $eligible = $this->eligibleSubtotal($voucher, $this->normalizeItems($context), max(0, (int) ($context['subtotal'] ?? 0)), $context);
                $suggestions[] = [
                    'id' => $voucher->id,
                    'code' => $voucher->code,
                    'name' => $voucher->name,
                    'scope' => $voucher->scope,
                    'discount_type' => $voucher->discount_type,
                    'discount_value' => (float) $voucher->discount_value,
                    'eligible' => $eligible > 0,
                    'reason' => $eligible > 0 ? null : 'Item syarat voucher sudah tidak ada pada transaksi ini.',
                    'discount_amount' => $eligible > 0 ? max(0, min($eligible, (int) $context['preserve_discount_amount'])) : 0,
                    'eligible_subtotal' => $eligible,
                ];
                continue;
            }
            try {
                $result = $this->validateVoucher($voucher, strtoupper($voucher->code), $context, max(0, (int) ($context['subtotal'] ?? 0)));
                $suggestions[] = [
                    'id' => $voucher->id,
                    'code' => $voucher->code,
                    'name' => $voucher->name,
                    'scope' => $voucher->scope,
                    'discount_type' => $voucher->discount_type,
                    'discount_value' => (float) $voucher->discount_value,
                    'eligible' => true,
                    'reason' => null,
                    'discount_amount' => (int) $result['discount_amount'],
                    'eligible_subtotal' => (int) $result['eligible_subtotal'],
                ];
            } catch (ValidationException $e) {
                $suggestions[] = [
                    'id' => $voucher->id,
                    'code' => $voucher->code,
                    'name' => $voucher->name,
                    'scope' => $voucher->scope,
                    'discount_type' => $voucher->discount_type,
                    'discount_value' => (float) $voucher->discount_value,
                    'eligible' => false,
                    'reason' => $this->shortReason($voucher->code, $e),
                    'discount_amount' => 0,
                    'eligible_subtotal' => 0,
                ];
            }
        }

        // Yang layak dulu, sesudahnya yang tidak layak beralasan.
        usort($suggestions, fn ($a, $b) => ($b['eligible'] <=> $a['eligible']) ?: strcmp($a['code'], $b['code']));

        return array_slice($suggestions, 0, max(1, $limit));
    }

    public function markUsed(Voucher $voucher, string $sourceType, int $sourceId, ?int $customerId, int $discountAmount, array $metadata = []): void
    {
        DB::transaction(function () use ($voucher, $sourceType, $sourceId, $customerId, $discountAmount, $metadata) {
            // Gerbang atomik terakhir di bawah kunci baris voucher:
            // batas dicek ulang dari baris pemakaian nyata, bukan
            // kolom quota_used yang bisa basi.
            $locked = Voucher::query()->whereKey($voucher->id)->lockForUpdate()->first() ?? $voucher;
            $alreadyCounted = VoucherUsage::query()
                ->where('voucher_id', $locked->id)
                ->where('source_type', $sourceType)
                ->where('source_id', $sourceId)
                ->exists();
            if (!$alreadyCounted) {
                $context = ['exclude_source_type' => $sourceType, 'exclude_source_id' => $sourceId];
                if (!is_null($locked->quota_total)
                    && $this->quotaUsed($locked, $context) >= (int) $locked->quota_total) {
                    $this->reject(strtoupper($locked->code), 'kuotanya sudah habis');
                }
                if ($locked->limit_per_customer && $locked->limit_per_customer > 0 && $customerId
                    && $this->usageCount($locked, $context, $customerId) >= (int) $locked->limit_per_customer) {
                    $this->reject(strtoupper($locked->code), 'batas penggunaan untuk pelanggan ini sudah tercapai');
                }
            }

            $this->clearUsageBySource($sourceType, $sourceId);

            VoucherUsage::query()->create([
                'voucher_id' => $locked->id,
                'customer_id' => $customerId,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'discount_amount' => max(0, $discountAmount),
                'used_at' => now(),
                'metadata' => $metadata,
            ]);

            $this->syncQuotaUsed($locked->id);
        });
    }

    // Kuota terpakai adalah yang terbesar antara baris pemakaian
    // nyata dan kolom quota_used, agar voucher lama/impor yang
    // kolomnya terisi tanpa baris pemakaian tetap dihormati.
    private function quotaUsed(Voucher $voucher, array $context): int
    {
        return max((int) $voucher->quota_used, $this->usageCount($voucher, $context));
    }

    private function usageCount(Voucher $voucher, array $context, ?int $customerId = null): int
    {
        return VoucherUsage::query()
            ->where('voucher_id', $voucher->id)
            ->when($customerId, fn ($query) => $query->where('customer_id', $customerId))
            ->when(!empty($context['exclude_source_type']) && !empty($context['exclude_source_id']),
                fn ($query) => $query->where(fn ($sub) => $sub
                    ->where('source_type', '!=', $context['exclude_source_type'])
                    ->orWhere('source_id', '!=', (int) $context['exclude_source_id'])))
            ->count();
    }

    // Melepas pemakaian sumber ini dan menyinkronkan kuota dari jumlah
    // baris tersisa, jadi memanggilnya dua kali tidak mengembalikan
    // kuota dua kali.
    public function clearUsageBySource(string $sourceType, int $sourceId): void
    {
        DB::transaction(function () use ($sourceType, $sourceId) {
            $voucherIds = VoucherUsage::query()
                ->where('source_type', $sourceType)
                ->where('source_id', $sourceId)
                ->pluck('voucher_id')
                ->unique()
                ->sort()
                ->values();

            if ($voucherIds->isEmpty()) {
                return;
            }

            // Kunci baris voucher yang sama dengan jalur pemotongan
            // agar pengembalian dan pemotongan tidak saling mendahului.
            Voucher::query()->whereIn('id', $voucherIds)->orderBy('id')->lockForUpdate()->get();

            VoucherUsage::query()
                ->where('source_type', $sourceType)
                ->where('source_id', $sourceId)
                ->delete();

            foreach ($voucherIds as $voucherId) {
                $this->syncQuotaUsed((int) $voucherId);
            }
        });
    }

    private function reject(string $code, string $reason): never
    {
        throw ValidationException::withMessages([
            'voucher_code' => "Voucher {$code} {$reason}. Hapus kode voucher untuk menyimpan tanpa voucher ini.",
        ]);
    }

    private function shortReason(string $code, ValidationException $e): string
    {
        $message = (string) ($e->errors()['voucher_code'][0] ?? 'Tidak layak untuk transaksi ini.');
        $message = str_replace("Voucher {$code} ", '', $message);
        $message = str_replace('. Hapus kode voucher untuk menyimpan tanpa voucher ini.', '', $message);

        return ucfirst($message) . '.';
    }

    private function syncQuotaUsed(int $voucherId): void
    {
        $used = VoucherUsage::query()->where('voucher_id', $voucherId)->count();
        Voucher::query()->where('id', $voucherId)->update(['quota_used' => $used]);
    }

    private function calculateDiscountAmount(Voucher $voucher, int $eligibleSubtotal): int
    {
        if ($eligibleSubtotal <= 0) {
            return 0;
        }

        if ($voucher->discount_type === 'percent') {
            $discountAmount = (int) round($eligibleSubtotal * (min(100.0, (float) $voucher->discount_value) / 100));
        } else {
            $discountAmount = (int) round((float) $voucher->discount_value);
        }

        if (!is_null($voucher->max_discount)) {
            $discountAmount = min($discountAmount, (int) $voucher->max_discount);
        }

        return max(0, min($eligibleSubtotal, $discountAmount));
    }

    /**
     * Potongan hanya dari item yang memenuhi syarat: cakupan item
     * membatasi ke jasa/sparepart saja, daftar kelayakan membatasi
     * lebih jauh ke item/kategori yang disebut. Voucher transaksi
     * tanpa daftar kelayakan berlaku untuk seluruh subtotal.
     */
    private function eligibleSubtotal(Voucher $voucher, ?array $items, int $subtotal, array $context): int
    {
        if ($items === null) {
            // Pemanggil lama tanpa rincian item: kelayakan id tetap
            // diperiksa, basisnya seluruh subtotal seperti sebelumnya.
            return $this->legacyEligibilityMatched($voucher, $context) ? $subtotal : 0;
        }

        $eligible = 0;
        foreach ($items as $item) {
            if ($this->itemMatches($voucher, $item)) {
                $eligible += max(0, (int) $item['amount']);
            }
        }

        return min($subtotal, $eligible);
    }

    private function itemMatches(Voucher $voucher, array $item): bool
    {
        $isPart = !empty($item['part_id']);
        $isService = !empty($item['service_id']);

        if ($voucher->scope === 'item_part' && !$isPart) {
            return false;
        }
        if ($voucher->scope === 'item_service' && !$isService) {
            return false;
        }
        if ($voucher->eligibilities->isEmpty()) {
            return $isPart || $isService;
        }

        foreach ($voucher->eligibilities as $row) {
            // Cakupan item tetap menang atas daftar kelayakan basi
            // dari cakupan sebelumnya.
            if ($voucher->scope === 'item_part' && in_array($row->eligible_type, ['service', 'service_category'], true)) {
                continue;
            }
            if ($voucher->scope === 'item_service' && in_array($row->eligible_type, ['part', 'part_category'], true)) {
                continue;
            }
            $matched = match ($row->eligible_type) {
                'part' => $isPart && (int) $row->eligible_id === (int) $item['part_id'],
                'part_category' => $isPart && (int) $row->eligible_id === (int) ($item['part_category_id'] ?? 0),
                'service' => $isService && (int) $row->eligible_id === (int) $item['service_id'],
                'service_category' => $isService && (int) $row->eligible_id === (int) ($item['service_category_id'] ?? 0),
                default => false,
            };
            if ($matched) {
                return true;
            }
        }

        return false;
    }

    private function legacyEligibilityMatched(Voucher $voucher, array $context): bool
    {
        $partIds = $this->normalizeIntArray($context['part_ids'] ?? []);
        $partCategoryIds = $this->normalizeIntArray($context['part_category_ids'] ?? []);
        $serviceIds = $this->normalizeIntArray($context['service_ids'] ?? []);
        $serviceCategoryIds = $this->normalizeIntArray($context['service_category_ids'] ?? []);

        if ($voucher->scope === 'item_part' && empty($partIds) && empty($partCategoryIds)) {
            return false;
        }
        if ($voucher->scope === 'item_service' && empty($serviceIds) && empty($serviceCategoryIds)) {
            return false;
        }
        if ($voucher->eligibilities->isEmpty()) {
            return true;
        }

        foreach ($voucher->eligibilities as $row) {
            if ($voucher->scope === 'item_part' && in_array($row->eligible_type, ['service', 'service_category'], true)) {
                continue;
            }
            if ($voucher->scope === 'item_service' && in_array($row->eligible_type, ['part', 'part_category'], true)) {
                continue;
            }
            $matched = match ($row->eligible_type) {
                'part' => in_array((int) $row->eligible_id, $partIds, true),
                'part_category' => in_array((int) $row->eligible_id, $partCategoryIds, true),
                'service' => in_array((int) $row->eligible_id, $serviceIds, true),
                'service_category' => in_array((int) $row->eligible_id, $serviceCategoryIds, true),
                default => false,
            };
            if ($matched) {
                return true;
            }
        }

        return false;
    }

    /**
     * Mengembalikan null bila pemanggil tidak mengirim rincian item
     * sama sekali, agar basis lama tetap berlaku untuk pemanggil itu.
     */
    private function normalizeItems(array $context): ?array
    {
        if (!isset($context['items']) || !is_array($context['items'])) {
            return null;
        }

        return collect($context['items'])->map(fn ($item) => [
            'amount' => max(0, (int) ($item['amount'] ?? 0)),
            'part_id' => !empty($item['part_id']) ? (int) $item['part_id'] : null,
            'part_category_id' => !empty($item['part_category_id']) ? (int) $item['part_category_id'] : null,
            'service_id' => !empty($item['service_id']) ? (int) $item['service_id'] : null,
            'service_category_id' => !empty($item['service_category_id']) ? (int) $item['service_category_id'] : null,
        ])->all();
    }

    private function normalizeIntArray($value): array
    {
        return collect(Arr::wrap($value))
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();
    }
}
