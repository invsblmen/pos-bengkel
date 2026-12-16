<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Nomor transaksi harian dari baris penghitung terkunci, bukan dari
 * nomor terakhir yang dibaca tanpa kunci. Panggil di dalam transaksi
 * pembuatan agar dua kasir bersamaan tidak menghasilkan nomor sama.
 */
class TransactionNumberService
{
    public function next(string $scope, string $prefix): string
    {
        // Transaksi sendiri agar kunci baris tidak lepas di autocommit
        // bila pemanggil lupa membungkus; bersarang aman sebagai savepoint.
        return DB::transaction(fn () => $this->nextLocked($scope, $prefix));
    }

    private function nextLocked(string $scope, string $prefix): string
    {
        $date = now('Asia/Jakarta')->format('Ymd');
        $key = "{$scope}:{$date}";

        DB::table('transaction_number_counters')->insertOrIgnore([
            'scope' => $key,
            'last_number' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $row = DB::table('transaction_number_counters')
            ->where('scope', $key)
            ->lockForUpdate()
            ->first();

        // Data lama hari ini bisa sudah punya nomor sebelum penghitung
        // ada; mulai sesudah nomor terbesar yang tercatat.
        $existingMax = match ($scope) {
            'part-sale' => $this->existingMax('part_sales', 'sale_number', $prefix . $date),
            'part-purchase' => $this->existingMax('part_purchases', 'purchase_number', $prefix . $date . '-'),
            default => 0,
        };
        $next = max((int) ($row->last_number ?? 0), $existingMax) + 1;

        DB::table('transaction_number_counters')
            ->where('scope', $key)
            ->update(['last_number' => $next, 'updated_at' => now()]);

        return $scope === 'part-purchase'
            ? $prefix . $date . '-' . str_pad((string) $next, 4, '0', STR_PAD_LEFT)
            : $prefix . $date . str_pad((string) $next, 4, '0', STR_PAD_LEFT);
    }

    private function existingMax(string $table, string $column, string $prefix): int
    {
        $last = DB::table($table)
            ->where($column, 'like', $prefix . '%')
            ->orderByDesc($column)
            ->value($column);

        return $last ? (int) substr((string) $last, -4) : 0;
    }
}
