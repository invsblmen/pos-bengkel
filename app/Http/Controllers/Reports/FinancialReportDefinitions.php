<?php

namespace App\Http\Controllers\Reports;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Definisi keuangan bersama dashboard dan laporan (disetujui pemilik
 * 2026-12-14). Satu tempat agar kartu, ringkasan, dan baris transaksi
 * tidak memakai definisi berbeda-beda.
 *
 * - Pendapatan: grand_total bersih service siap diambil/selesai (diakui
 *   saat siap diambil, keputusan pemilik 2026-12-17) dan part diserahkan
 *   (PartSale completed), dibayar atau belum. grand_total 0 sah (diskon
 *   100%); fallback ke total/subtotal hanya bila grand_total NULL.
 * - Penerimaan: uang benar diterima per payment_records.paid_at dan
 *   metode; DP termasuk, kembalian dicatat terpisah. paid_amount lama
 *   tanpa payment_records adalah penerimaan lama tak terperinci: tidak
 *   diberi tanggal/metode karangan dan tidak masuk penerimaan periode.
 * - Saldo laci fisik: lembar pecahan sebenarnya di laci saat ini.
 * - Tertunggak: sisa service siap diambil/selesai dan penjualan part
 *   siap diserahkan/selesai yang belum lunas.
 * - Uang muka: paid_amount pekerjaan/barang yang belum diserahkan.
 * - Utang supplier: pembelian diterima yang belum lunas.
 *
 * Semua ekspresi portabel MySQL dan SQLite (tanpa GREATEST/ORDER BY 0).
 * Tanggal memakai Asia/Jakarta; kolom datetime tersimpan waktu lokal.
 */
trait FinancialReportDefinitions
{
    private function jakartaToday(): Carbon
    {
        return Carbon::now('Asia/Jakarta')->startOfDay();
    }

    /**
     * Tanggal laporan hanya format tahun-bulan-tanggal yang nyata.
     * String relatif seperti "tomorrow" ditolak, bukan ditebak, agar
     * periode layar dan ekspor tidak berubah diam-diam.
     */
    private function parseReportDate(
        mixed $value,
        ?Carbon $fallback,
        string $field = 'start_date',
        string $label = 'Tanggal mulai',
    ): ?Carbon {
        if ($value === null || $value === '') {
            return $fallback?->copy()->startOfDay();
        }
        $date = is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1
            ? Carbon::createFromFormat('!Y-m-d', $value, 'Asia/Jakarta')
            : null;
        if (! $date || $date->format('Y-m-d') !== $value) {
            throw ValidationException::withMessages([
                $field => "{$label} harus berformat tahun-bulan-tanggal.",
            ]);
        }

        return $date->startOfDay();
    }

    /** @return array{0: Carbon, 1: Carbon, 2: Carbon} mulai, akhir, akhir eksklusif */
    private function reportDateRange(mixed $startValue, mixed $endValue, Carbon $defaultStart, Carbon $defaultEnd): array
    {
        $start = $this->parseReportDate($startValue, $defaultStart, 'start_date', 'Tanggal mulai');
        $end = $this->parseReportDate($endValue, $defaultEnd, 'end_date', 'Tanggal akhir');
        if ($end->lt($start)) {
            throw ValidationException::withMessages([
                'end_date' => 'Tanggal akhir tidak boleh sebelum tanggal mulai.',
            ]);
        }

        return [$start, $end, $end->copy()->addDay()];
    }

    /** Rentang opsional Laba Sparepart: kosong berarti semua tanggal. */
    private function optionalReportDateRange(mixed $startValue, mixed $endValue): array
    {
        $start = $this->parseReportDate($startValue, null, 'start_date', 'Tanggal mulai');
        $end = $this->parseReportDate($endValue, null, 'end_date', 'Tanggal akhir');
        if ($start && $end && $end->lt($start)) {
            throw ValidationException::withMessages([
                'end_date' => 'Tanggal akhir tidak boleh sebelum tanggal mulai.',
            ]);
        }

        return [$start, $end?->copy()->addDay()];
    }

    /** grand_total bersih; 0 sah, fallback hanya bila NULL. */
    private function grandTotalExpression(string $table, string $fallbackColumn): string
    {
        return "COALESCE({$table}.grand_total, {$table}.{$fallbackColumn}, 0)";
    }

    /** Status service yang pendapatannya sudah diakui (siap diambil). */
    private function serviceRevenueStatuses(): array
    {
        return ['ready_to_pickup', 'completed'];
    }

    private function remainingExpression(string $table, string $fallbackColumn): string
    {
        $remaining = $this->grandTotalExpression($table, $fallbackColumn)
            . " - COALESCE({$table}.paid_amount, 0)";

        return "CASE WHEN ({$remaining}) > 0 THEN ({$remaining}) ELSE 0 END";
    }

    /**
     * Tanggal pengakuan pendapatan/gaji service: siap diambil. Data lama
     * tanpa ready_to_pickup_at memakai actual_finish_at (di-backfill ke
     * ready_to_pickup_at oleh migrasi 2026_12_17_220100), lalu
     * created_at sebagai cadangan terakhir yang stabil. updated_at
     * tidak dipakai: ia bergeser tiap order lama diedit, sehingga
     * pendapatan/gaji berpindah periode tanpa pekerjaan baru.
     */
    private function serviceRevenueAtExpression(string $table = 'service_orders'): string
    {
        // Kolom generated terindeks (migrasi kasir 2026-12-31),
        // isinya persis COALESCE di atas.
        return "{$table}.revenue_at";
    }

    private function partSaleDeliveredAtExpression(string $table = 'part_sales'): string
    {
        // Selesai berarti diserahkan. Data lama tanpa delivered_at
        // memakai sale_date, lalu created_at sebagai cadangan terakhir.
        return Schema::hasColumn('part_sales', 'delivered_at')
            ? "COALESCE({$table}.delivered_at, {$table}.sale_date, {$table}.created_at)"
            : "COALESCE({$table}.sale_date, {$table}.created_at)";
    }

    private function paymentRecordsAvailable(): bool
    {
        return Schema::hasTable('payment_records');
    }

    /**
     * Pendapatan periode [start, endExclusive): service siap
     * diambil/selesai pada tanggal siap diambil + part completed
     * (diserahkan) pada delivered_at.
     *
     * @return array{service:int, part:int, total:int}
     */
    private function pendapatanSummary(Carbon $start, Carbon $endExclusive): array
    {
        $serviceRow = DB::table('service_orders')
            ->whereNull('deleted_at')
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw($this->serviceRevenueAtExpression() . ' >= ?', [$start])
            ->whereRaw($this->serviceRevenueAtExpression() . ' < ?', [$endExclusive])
            ->selectRaw('COALESCE(SUM(' . $this->grandTotalExpression('service_orders', 'total') . '), 0) as total, COUNT(*) as cnt')
            ->first();

        $partRow = DB::table('part_sales')
            ->where('status', 'completed')
            ->whereRaw($this->partSaleDeliveredAtExpression() . ' >= ?', [$start->toDateString()])
            ->whereRaw($this->partSaleDeliveredAtExpression() . ' < ?', [$endExclusive->toDateString()])
            ->selectRaw('COALESCE(SUM(' . $this->grandTotalExpression('part_sales', 'subtotal') . '), 0) as total, COUNT(*) as cnt')
            ->first();

        $service = (int) ($serviceRow->total ?? 0);
        $part = (int) ($partRow->total ?? 0);

        return [
            'service' => $service, 'part' => $part, 'total' => $service + $part,
            'service_count' => (int) ($serviceRow->cnt ?? 0),
            'part_count' => (int) ($partRow->cnt ?? 0),
        ];
    }

    /**
     * Penerimaan dan pembayaran periode dari payment_records. Null bila
     * tabel belum ada (jalur backend paralel belum mendarat): jujur
     * tidak diketahui, bukan nol karangan.
     *
     * Porsi tunai = applied_amount dikurangi porsi non-tunai pada metode
     * cash/mixed; metode selain cash seluruhnya non-tunai. applied_amount
     * negatif adalah reversal dan mengurangi penerimaan periodenya.
     */
    private function penerimaanSummary(Carbon $start, Carbon $endExclusive): ?array
    {
        if (! $this->paymentRecordsAvailable()) {
            return null;
        }

        $cashPortion = "CASE WHEN method IN ('cash', 'mixed') "
            . 'THEN COALESCE(applied_amount, 0) - COALESCE(non_cash_amount, 0) ELSE 0 END';
        $nonCashPortion = "CASE WHEN method = 'cash' THEN COALESCE(non_cash_amount, 0) "
            . 'WHEN COALESCE(non_cash_amount, 0) <> 0 THEN non_cash_amount '
            . 'ELSE COALESCE(applied_amount, 0) END';
        $supplierPayable = "(payable_type LIKE '%PartPurchase%' OR payable_type = 'part_purchase')";

        $row = DB::table('payment_records')
            ->where('paid_at', '>=', $start)
            ->where('paid_at', '<', $endExclusive)
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN {$cashPortion} ELSE 0 END), 0) as tunai")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN {$nonCashPortion} ELSE 0 END), 0) as non_tunai")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'out' THEN {$nonCashPortion} ELSE 0 END), 0) as non_tunai_keluar")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN COALESCE(applied_amount, 0) ELSE 0 END), 0) as total_applied")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN COALESCE(cash_received, 0) ELSE 0 END), 0) as cash_received")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN COALESCE(change_amount, 0) ELSE 0 END), 0) as kembalian")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'in' THEN COALESCE(manual_rounding_amount, 0) ELSE 0 END), 0) as pembulatan_manual")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'out' AND {$supplierPayable} THEN COALESCE(applied_amount, 0) ELSE 0 END), 0) as pembayaran_supplier")
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'out' AND NOT {$supplierPayable} THEN COALESCE(applied_amount, 0) ELSE 0 END), 0) as pembayaran_lain")
            ->first();

        return [
            'tunai' => (int) ($row->tunai ?? 0),
            'non_tunai' => (int) ($row->non_tunai ?? 0),
            'non_tunai_keluar' => (int) ($row->non_tunai_keluar ?? 0),
            'total' => (int) ($row->total_applied ?? 0),
            'cash_received' => (int) ($row->cash_received ?? 0),
            'kembalian' => (int) ($row->kembalian ?? 0),
            'pembulatan_manual' => (int) ($row->pembulatan_manual ?? 0),
            'pembayaran_supplier' => (int) ($row->pembayaran_supplier ?? 0),
            'pembayaran_lain' => (int) ($row->pembayaran_lain ?? 0),
        ];
    }

    /**
     * paid_amount yang belum terwakili payment_records, per kelompok.
     * Tanpa tanggal dan metode; dilaporkan terpisah dari penerimaan
     * periode. Bila tabel payment_records belum ada, seluruh paid_amount
     * non-batal adalah tak terperinci.
     *
     * @return array{service:int, part:int, purchase:int, total_masuk:int}
     */
    private function penerimaanLamaTakTerperinci(): array
    {
        $service = $this->unrecordedPaidAmount('service_orders', 'in', 'ServiceOrder', 'service_order', true);
        $part = $this->unrecordedPaidAmount('part_sales', 'in', 'PartSale', 'part_sale', false);
        $purchase = $this->unrecordedPaidAmount('part_purchases', 'out', 'PartPurchase', 'part_purchase', false);

        return [
            'service' => $service,
            'part' => $part,
            'purchase' => $purchase,
            'total_masuk' => $service + $part,
            // Kunci total yang sama dengan ringkasan lain agar UI tidak
            // membaca undefined dan menampilkannya sebagai Rp0.
            'total' => $service + $part,
        ];
    }

    private function unrecordedPaidAmount(
        string $table,
        string $direction,
        string $typeLike,
        string $typeSlug,
        bool $softDeletes,
    ): int {
        // Agregat payment_records di-join sekali, bukan subquery
        // korelasi per baris (169 ribu order lama membuatnya lambat).
        $recorded = $this->paymentRecordsAvailable()
            ? DB::table('payment_records')
                ->where('direction', $direction)
                ->where(fn ($q) => $q->where('payable_type', 'like', "%{$typeLike}%")
                    ->orWhere('payable_type', $typeSlug))
                ->groupBy('payable_id')
                ->selectRaw('payable_id, COALESCE(SUM(applied_amount), 0) as recorded_amount')
            : null;
        $unrecorded = $recorded
            ? "COALESCE({$table}.paid_amount, 0) - COALESCE(pr.recorded_amount, 0)"
            : "COALESCE({$table}.paid_amount, 0)";

        return (int) DB::table($table)
            ->when($recorded, fn ($q) => $q->leftJoinSub($recorded, 'pr', 'pr.payable_id', '=', "{$table}.id"))
            ->when($softDeletes, fn ($q) => $q->whereNull("{$table}.deleted_at"))
            ->where("{$table}.status", '!=', 'cancelled')
            ->whereRaw("({$unrecorded}) > 0")
            ->sum(DB::raw($unrecorded));
    }

    /** Saldo laci fisik saat ini dari stok pecahan sebenarnya. */
    private function saldoLaciFisik(): int
    {
        if (! Schema::hasTable('cash_drawer_denominations') || ! Schema::hasTable('cash_denominations')) {
            return 0;
        }

        return (int) DB::table('cash_drawer_denominations')
            ->join('cash_denominations', 'cash_denominations.id', '=', 'cash_drawer_denominations.denomination_id')
            ->sum(DB::raw('COALESCE(cash_drawer_denominations.quantity, 0) * COALESCE(cash_denominations.value, 0)'));
    }

    /**
     * Tertunggak: sisa service siap diambil/selesai + penjualan part
     * siap diserahkan (ready_to_notify/waiting_pickup)/selesai.
     *
     * @return array{total:int, count:int, service:int, service_count:int, part:int, part_count:int}
     */
    private function tertunggakSummary(): array
    {
        $service = $this->remainingSummary(
            'service_orders', 'total', ['ready_to_pickup', 'completed'], true,
        );
        $part = $this->remainingSummary(
            'part_sales', 'subtotal', ['ready_to_notify', 'waiting_pickup', 'completed'], false,
        );

        return [
            'total' => $service['total'] + $part['total'],
            'count' => $service['count'] + $part['count'],
            'service' => $service['total'],
            'service_count' => $service['count'],
            'part' => $part['total'],
            'part_count' => $part['count'],
        ];
    }

    /**
     * Uang muka: paid_amount pekerjaan/barang yang belum diserahkan,
     * termasuk DP yang sudah siap diambil/diserahkan tetapi belum
     * diambil pelanggan.
     *
     * @return array{total:int, count:int, service:int, part:int}
     */
    private function uangMukaSummary(): array
    {
        $service = DB::table('service_orders')
            ->whereNull('deleted_at')
            ->whereIn('status', ['pending', 'in_progress', 'ready_to_pickup'])
            ->where('paid_amount', '>', 0)
            ->selectRaw('COALESCE(SUM(paid_amount), 0) as total, COUNT(*) as cnt')
            ->first();
        $part = DB::table('part_sales')
            ->whereIn('status', ['confirmed', 'waiting_stock', 'ready_to_notify', 'waiting_pickup'])
            ->where('paid_amount', '>', 0)
            ->selectRaw('COALESCE(SUM(paid_amount), 0) as total, COUNT(*) as cnt')
            ->first();

        return [
            'total' => (int) ($service->total ?? 0) + (int) ($part->total ?? 0),
            'count' => (int) ($service->cnt ?? 0) + (int) ($part->cnt ?? 0),
            'service' => (int) ($service->total ?? 0),
            'part' => (int) ($part->total ?? 0),
        ];
    }

    /**
     * Utang supplier: pembelian yang sudah diterima belum lunas.
     *
     * @return array{total:int, count:int}
     */
    private function utangSupplierSummary(): array
    {
        $debt = \App\Models\PartPurchase::supplierDebtExpression();
        $row = DB::table('part_purchases')
            ->where('status', '!=', 'cancelled')
            ->whereRaw("{$debt} > 0")
            ->selectRaw("COALESCE(SUM({$debt}), 0) as total, COUNT(*) as cnt")
            ->first();

        return ['total' => (int) round((float) ($row->total ?? 0)), 'count' => (int) ($row->cnt ?? 0)];
    }

    /** @return array{total:int, count:int} */
    private function remainingSummary(string $table, string $fallbackColumn, array $statuses, bool $softDeletes): array
    {
        $remaining = $this->remainingExpression($table, $fallbackColumn);

        $row = DB::table($table)
            ->when($softDeletes, fn ($q) => $q->whereNull('deleted_at'))
            ->whereIn('status', $statuses)
            ->whereRaw("{$remaining} > 0")
            ->selectRaw("COALESCE(SUM({$remaining}), 0) as total, COUNT(*) as cnt")
            ->first();

        return ['total' => (int) ($row->total ?? 0), 'count' => (int) ($row->cnt ?? 0)];
    }

    private function definisiKeuangan(): array
    {
        return [
            'pendapatan' => 'Grand total bersih service siap diambil/selesai (diakui saat siap diambil) dan part diserahkan pada periode itu, dibayar atau belum.',
            'penerimaan_tunai' => 'Porsi tunai payment_records direction in per paid_at (Asia/Jakarta), neto sesudah kembalian; kembalian dicatat terpisah.',
            'penerimaan_non_tunai' => 'Porsi non-tunai payment_records direction in per paid_at, termasuk DP.',
            'pembayaran_non_tunai' => 'Porsi non-tunai payment_records direction out per paid_at dengan rumus porsi yang sama; reversal bertanda negatif mengurangi periodenya.',
            'penerimaan_lama_tak_terperinci' => 'paid_amount lama tanpa payment_records; tanggal dan metode tidak diketahui, tidak masuk penerimaan periode.',
            'saldo_laci_fisik' => 'Nilai lembar pecahan sebenarnya di laci saat ini.',
            'saldo_buku_penerimaan' => 'Saldo berjalan buku dari baris penerimaan, pembayaran, dan kas manual bertanggal; bukan isi laci fisik.',
            'tertunggak' => 'Sisa service siap diambil/selesai dan penjualan part siap diserahkan/selesai yang belum lunas.',
            'uang_muka' => 'Pembayaran untuk pekerjaan/barang yang belum diserahkan, termasuk DP siap diambil yang belum diambil pelanggan.',
            'utang_supplier' => 'Sisa pembelian part yang sudah diterima dan belum lunas.',
        ];
    }
}
