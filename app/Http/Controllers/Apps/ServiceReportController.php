<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Support\JakartaTime;
use App\Http\Controllers\Reports\FinancialReportDefinitions;
use App\Models\CashTransaction;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use App\Support\CsvExport;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Laporan keuangan memakai definisi bersama FinancialReportDefinitions:
 * pendapatan (grand_total selesai/diserahkan) dipisah dari penerimaan
 * (payment_records per paid_at/metode), saldo laci fisik dipisah dari
 * saldo buku penerimaan, dan paid_amount lama tanpa payment_records
 * dilaporkan sebagai penerimaan lama tak terperinci.
 */
class ServiceReportController extends Controller
{
    use FinancialReportDefinitions;

    private const REPORT_SOURCE_LABELS = [
        'service_order' => 'Order Servis',
        'part_sale' => 'Penjualan Part',
        'part_purchase' => 'Pembelian Part',
        'cash_transaction' => 'Transaksi Kas Manual',
        'payment_record' => 'Pembayaran',
    ];

    private const REPORT_STATUS_LABELS = [
        'unpaid' => 'Belum Dibayar',
        'partial' => 'Sebagian',
        'paid' => 'Lunas',
        'completed' => 'Selesai',
        'draft' => 'Draft',
        'confirmed' => 'Dikonfirmasi',
        'waiting_stock' => 'Menunggu Stok',
        'ready_to_notify' => 'Siap Diberitahu',
        'waiting_pickup' => 'Menunggu Diambil',
        'ready_to_pickup' => 'Siap Diambil',
        'cancelled' => 'Dibatalkan',
        'income' => 'Kas Masuk',
        'expense' => 'Kas Keluar',
        'change_given' => 'Kembalian',
        'adjustment' => 'Penyesuaian',
        'cash' => 'Tunai',
        'mixed' => 'Campuran',
        'qris' => 'QRIS',
        'transfer' => 'Transfer',
        'card' => 'Kartu',
        'ewallet' => 'E-Wallet',
        'non_cash' => 'Non-Tunai',
        'credit' => 'Non-Tunai',
    ];

    /** Sumber kas turunan pembayaran transaksi, bukan kas manual. */
    private const PAYMENT_CASH_SOURCES = [
        'part-sale-payment',
        'part-sale-change',
        'service-order-payment',
        'service-order-change',
        'part-purchase-payment',
        'part-purchase-change',
        'part-sale-payment-reversal',
        'service-order-payment-reversal',
        'part-purchase-payment-reversal',
    ];

    /**
     * Props laporan di-cache 60 detik (keputusan Dany 2026-12-28):
     * agregat memindai riwayat penuh dan kunjungan ulang halaman yang
     * sama tidak perlu membayarnya lagi. Kunci memuat route, filter
     * ternormalisasi (termasuk halaman), dan peran pengguna, jadi
     * filter/peran lain tidak pernah menerima angka filter ini.
     * Nilai cache wajib array polos: Collection/model dari cache
     * database kembali sebagai kelas tak lengkap dan JSON prop-nya
     * jadi objek, bukan array (regresi mechanics #129). Normalisasi
     * JSON di sini menjamin bentuknya persis seperti yang dikirim
     * Inertia ke frontend. Ekspor CSV tidak lewat cache ini.
     */
    private function cachedReportProps(Request $request, string $route, array $filters, callable $build): array
    {
        $roles = $request->user()?->getRoleNames()->sort()->values()->all() ?: ['tanpa-peran'];
        ksort($filters);
        $key = 'reports:v1:' . $route . ':' . sha1(json_encode([$filters, $roles]));

        return Cache::remember($key, 60, fn () => json_decode(
            json_encode($build(), JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE),
            true
        ));
    }

    public function overall(Request $request)
    {
        $today = $this->jakartaToday();
        [$startDate, $endDate, $endExclusive] = $this->reportDateRange(
            $request->get('start_date'), $request->get('end_date'), $today->copy()->firstOfMonth(), $today
        );
        $source = $request->get('source', 'all');
        if (! in_array($source, ['all', 'service_order', 'part_sale', 'part_purchase', 'cash_transaction', 'payment_record'], true)) {
            $source = 'all';
        }
        $status = (string) $request->get('status', 'all');
        $perPage = max(10, min((int) $request->get('per_page', 20), 100));
        $currentPage = max(1, (int) $request->get('page', 1));

        return inertia('Dashboard/Reports/Overall', $this->cachedReportProps(
            $request,
            'reports.overall.index',
            ['start_date' => $startDate->format('Y-m-d'), 'end_date' => $endDate->format('Y-m-d'),
                'source' => $source, 'status' => $status, 'per_page' => $perPage, 'page' => $currentPage],
            fn () => $this->overallProps($startDate, $endDate, $endExclusive, $source, $status, $perPage, $currentPage)
        ));
    }

    private function overallProps(Carbon $startDate, Carbon $endDate, Carbon $endExclusive, string $source, string $status, int $perPage, int $currentPage): array
    {
        $rowsBaseQuery = DB::query()->fromSub($this->buildOverallRowsQuery($startDate, $endExclusive), 'rows');

        $statusValues = (clone $rowsBaseQuery)
            ->whereNotNull('status')->where('status', '!=', '')
            ->select('status')->distinct()->orderBy('status')->pluck('status');
        $statusOptions = $statusValues->map(fn ($value) => [
            'value' => $value,
            'label' => $this->formatReportStatus($value),
        ])->values();
        if ($status !== 'all' && ! $statusValues->contains($status)) {
            $status = 'all';
        }

        $sourceFilteredRows = clone $rowsBaseQuery;
        if ($source !== 'all') {
            $sourceFilteredRows->where('source', $source);
        }

        $statusSummary = DB::query()->fromSub($sourceFilteredRows, 'source_rows')
            ->whereNotNull('status')->where('status', '!=', '')
            ->selectRaw('status as value')
            ->selectRaw('COUNT(*) as count')
            ->selectRaw("SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END) as net_amount")
            ->groupBy('status')->orderByDesc('count')->get()
            ->map(fn ($row) => [
                'value' => $row->value,
                'label' => $this->formatReportStatus($row->value),
                'count' => (int) ($row->count ?? 0),
                'net_amount' => (int) ($row->net_amount ?? 0),
            ])->values();

        // Saldo buku berjalan adalah saldo buku utuh: bersaldo awal
        // sebelum periode dan tidak mengikuti filter sumber/status.
        // Filter hanya memilih baris yang ditampilkan.
        $saldoBukuAwal = $this->saldoBukuAwal($startDate);
        $rowsWithBalance = DB::query()->fromSub(clone $rowsBaseQuery, 'book_rows')
            ->selectRaw('event_at, source, source_id, reference, description, flow, amount, status')
            ->selectRaw("? + SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END) OVER (ORDER BY event_at ASC, reference ASC, source_id ASC) as running_balance", [$saldoBukuAwal]);

        $displayRows = DB::query()->fromSub($rowsWithBalance, 'rows_with_balance');
        if ($source !== 'all') {
            $displayRows->where('source', $source);
        }
        if ($status !== 'all') {
            $displayRows->where('status', $status);
        }

        $paginatedTransactions = $displayRows
            ->orderByDesc('event_at')->orderByDesc('reference')
            ->paginate($perPage, ['*'], 'page', $currentPage)
            ->withQueryString();

        $paginatedTransactions->getCollection()->transform(fn ($row) => $this->mapReportRow($row));

        // Ringkasan uang dari baris yang sama dengan tabel (tanpa filter
        // sumber/status) agar keduanya selalu cocok.
        $moneyIn = (int) ((clone $rowsBaseQuery)->where('flow', 'in')->sum('amount'));
        $moneyOut = (int) ((clone $rowsBaseQuery)->where('flow', 'out')->sum('amount'));
        $pendapatan = $this->pendapatanSummary($startDate, $endExclusive);
        $penerimaan = $this->penerimaanSummary($startDate, $endExclusive);
        $kasManual = $this->kasManualSummary($startDate, $endExclusive);
        $penerimaanLama = $this->penerimaanLamaTakTerperinci();

        return [
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
                'source' => $source,
                'status' => $status,
                'per_page' => $perPage,
            ],
            'statusOptions' => $statusOptions->all(),
            'statusSummary' => $statusSummary->all(),
            'summary' => [
                // Pendapatan: grand_total selesai/diserahkan periode itu.
                'pendapatan_service' => $pendapatan['service'],
                'pendapatan_part' => $pendapatan['part'],
                'pendapatan' => $pendapatan['total'],
                'pendapatan_service_count' => $pendapatan['service_count'],
                'pendapatan_part_count' => $pendapatan['part_count'],
                'service_revenue' => $pendapatan['service'],
                'part_revenue' => $pendapatan['part'],
                'total_revenue' => $pendapatan['total'],
                // Penerimaan: payment_records per paid_at/metode.
                'payment_records_available' => $penerimaan !== null,
                'penerimaan_tunai' => $penerimaan['tunai'] ?? null,
                'penerimaan_non_tunai' => $penerimaan['non_tunai'] ?? null,
                'penerimaan_total' => $penerimaan['total'] ?? null,
                'kembalian' => $penerimaan['kembalian'] ?? null,
                'tunai_diterima' => $penerimaan['cash_received'] ?? null,
                'pembulatan_manual' => $penerimaan['pembulatan_manual'] ?? null,
                'pembayaran_supplier' => $penerimaan['pembayaran_supplier'] ?? null,
                'pembayaran_lain' => $penerimaan['pembayaran_lain'] ?? null,
                'part_purchase_expense' => $penerimaan['pembayaran_supplier'] ?? 0,
                'kas_manual_masuk' => $kasManual['masuk'],
                'kas_manual_keluar' => $kasManual['keluar'],
                'penerimaan_lama_tak_terperinci' => $penerimaanLama,
                // Keadaan data impor: pendapatan/paid_amount historis ada
                // tetapi tidak ada payment_records/kas bertanggal, jadi
                // penerimaan periode dan tabel transaksi memang kosong.
                'data_historis_tanpa_rincian' => $penerimaanLama['total'] > 0
                    && ($penerimaan['total'] ?? 0) === 0,
                'saldo_laci_fisik' => $this->saldoLaciFisik(),
                'tertunggak' => $this->tertunggakSummary(),
                'uang_muka' => $this->uangMukaSummary(),
                'utang_supplier' => $this->utangSupplierSummary(),
                // Arus buku bertanggal, cocok dengan baris tabel.
                'money_in' => $moneyIn,
                'money_out' => $moneyOut,
                'cash_in' => $moneyIn,
                'cash_out' => $moneyOut,
                'net_cash_flow' => $moneyIn - $moneyOut,
                'saldo_buku_awal' => $saldoBukuAwal,
                'saldo_buku_akhir' => $saldoBukuAwal + $moneyIn - $moneyOut,
                'transaction_count' => (int) $paginatedTransactions->total(),
                'definisi' => $this->definisiKeuangan(),
            ],
            'transactions' => $paginatedTransactions->toArray(),
        ];
    }

    /** Saldo buku sebelum periode, dari seluruh baris bertanggal. */
    private function saldoBukuAwal(Carbon $startDate): int
    {
        $historyStartDate = Carbon::create(1970, 1, 1, 0, 0, 0, 'Asia/Jakarta');
        $openingRows = DB::query()
            ->fromSub($this->buildOverallRowsQuery($historyStartDate, $startDate), 'rows');

        return (int) ($openingRows
            ->selectRaw("COALESCE(SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END), 0) as balance")
            ->value('balance') ?? 0);
    }

    public function dailyFinance(Request $request)
    {
        $selectedDate = $this->parseReportDate($request->get('date'), $this->jakartaToday(), 'date', 'Tanggal');
        $startDate = $selectedDate->copy()->startOfDay();
        $endExclusive = $startDate->copy()->addDay();
        $perPage = max(10, min((int) $request->get('per_page', 50), 100));
        $currentPage = max(1, (int) $request->get('page', 1));

        return inertia('Dashboard/Reports/DailyFinance', $this->cachedReportProps(
            $request,
            'reports.daily-finance.index',
            ['date' => $selectedDate->format('Y-m-d'), 'per_page' => $perPage, 'page' => $currentPage],
            fn () => $this->dailyFinanceProps($selectedDate, $startDate, $endExclusive, $perPage, $currentPage)
        ));
    }

    private function dailyFinanceProps(Carbon $selectedDate, Carbon $startDate, Carbon $endExclusive, int $perPage, int $currentPage): array
    {
        $saldoBukuAwal = $this->saldoBukuAwal($startDate);

        $dailyRowsBase = DB::query()
            ->fromSub($this->buildOverallRowsQuery($startDate, $endExclusive), 'rows');
        $moneyIn = (int) ((clone $dailyRowsBase)->where('flow', 'in')->sum('amount'));
        $moneyOut = (int) ((clone $dailyRowsBase)->where('flow', 'out')->sum('amount'));
        $netMovement = $moneyIn - $moneyOut;
        $saldoBukuAkhir = $saldoBukuAwal + $netMovement;

        $sourceSummary = (clone $dailyRowsBase)
            ->select('source')
            ->selectRaw('COUNT(*) as transaction_count')
            ->selectRaw("COALESCE(SUM(CASE WHEN flow = 'in' THEN amount ELSE 0 END), 0) as money_in")
            ->selectRaw("COALESCE(SUM(CASE WHEN flow = 'out' THEN amount ELSE 0 END), 0) as money_out")
            ->selectRaw("COALESCE(SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END), 0) as net_amount")
            ->groupBy('source')->orderBy('source')->get()
            ->map(fn ($row) => [
                'source' => $row->source,
                'source_label' => self::REPORT_SOURCE_LABELS[$row->source] ?? ucwords(str_replace('_', ' ', $row->source)),
                'transaction_count' => (int) ($row->transaction_count ?? 0),
                'money_in' => (int) ($row->money_in ?? 0),
                'money_out' => (int) ($row->money_out ?? 0),
                'net_amount' => (int) ($row->net_amount ?? 0),
            ])->values();

        $rowsWithBalance = DB::query()->fromSub(clone $dailyRowsBase, 'filtered_rows')
            ->selectRaw('event_at, source, source_id, reference, description, flow, amount, status')
            ->selectRaw("? + SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END) OVER (ORDER BY event_at ASC, reference ASC, source_id ASC) as running_balance", [$saldoBukuAwal]);

        $paginatedTransactions = DB::query()->fromSub($rowsWithBalance, 'rows_with_balance')
            ->orderByDesc('event_at')->orderByDesc('reference')
            ->paginate($perPage, ['*'], 'page', $currentPage)
            ->withQueryString();
        $paginatedTransactions->getCollection()->transform(fn ($row) => $this->mapReportRow($row));

        $pendapatan = $this->pendapatanSummary($startDate, $endExclusive);
        $penerimaan = $this->penerimaanSummary($startDate, $endExclusive);
        $kasManual = $this->kasManualSummary($startDate, $endExclusive);
        $penerimaanLama = $this->penerimaanLamaTakTerperinci();

        return [
            'filters' => [
                'date' => $selectedDate->format('Y-m-d'),
                'per_page' => $perPage,
            ],
            'summary' => [
                'pendapatan' => $pendapatan['total'],
                'pendapatan_service_count' => $pendapatan['service_count'],
                'pendapatan_part_count' => $pendapatan['part_count'],
                'pendapatan_service' => $pendapatan['service'],
                'pendapatan_part' => $pendapatan['part'],
                'payment_records_available' => $penerimaan !== null,
                'penerimaan_tunai' => $penerimaan['tunai'] ?? null,
                'penerimaan_non_tunai' => $penerimaan['non_tunai'] ?? null,
                'penerimaan_total' => $penerimaan['total'] ?? null,
                'kembalian' => $penerimaan['kembalian'] ?? null,
                'tunai_diterima' => $penerimaan['cash_received'] ?? null,
                'pembayaran_supplier' => $penerimaan['pembayaran_supplier'] ?? null,
                'pembayaran_lain' => $penerimaan['pembayaran_lain'] ?? null,
                'pembulatan_manual' => $penerimaan['pembulatan_manual'] ?? null,
                'kas_manual_masuk' => $kasManual['masuk'],
                'kas_manual_keluar' => $kasManual['keluar'],
                'penerimaan_lama_tak_terperinci' => $penerimaanLama,
                'data_historis_tanpa_rincian' => $penerimaanLama['total'] > 0
                    && ($penerimaan['total'] ?? 0) === 0,
                'saldo_laci_fisik' => $this->saldoLaciFisik(),
                'tertunggak' => $this->tertunggakSummary(),
                'uang_muka' => $this->uangMukaSummary(),
                'utang_supplier' => $this->utangSupplierSummary(),
                // Saldo buku penerimaan, bukan isi laci dan bukan
                // "saldo akhir" tanpa penjelasan.
                'saldo_buku_penerimaan_awal' => $saldoBukuAwal,
                'saldo_buku_penerimaan_akhir' => $saldoBukuAkhir,
                'opening_balance' => $saldoBukuAwal,
                'closing_balance' => $saldoBukuAkhir,
                'money_in' => $moneyIn,
                'money_out' => $moneyOut,
                'net_movement' => $netMovement,
                'transaction_count' => (int) $paginatedTransactions->total(),
                'definisi' => $this->definisiKeuangan(),
            ],
            'sourceSummary' => $sourceSummary->all(),
            'transactions' => $paginatedTransactions->toArray(),
        ];
    }

    /**
     * Baris arus uang bertanggal: payment_records per paid_at/metode
     * (applied_amount bertanda, negatif adalah reversal) ditambah kas
     * manual. paid_amount lama tanpa record tidak dibuatkan baris
     * bertanggal; ia dilaporkan terpisah tak terperinci.
     */
    private function buildOverallRowsQuery(Carbon $startDate, Carbon $endExclusive)
    {
        $cashRows = DB::table('cash_transactions')
            ->whereNotIn('cash_transactions.source', self::PAYMENT_CASH_SOURCES)
            ->whereRaw(JakartaTime::cashEventAtExpression('cash_transactions.') . ' >= ?', [$startDate])
            ->whereRaw(JakartaTime::cashEventAtExpression('cash_transactions.') . ' < ?', [$endExclusive])
            ->selectRaw(JakartaTime::cashEventAtExpression('cash_transactions.') . " as event_at, 'cash_transaction' as source, cash_transactions.id as source_id, {$this->cashReferenceExpression()} as reference, cash_transactions.description as description, CASE WHEN cash_transactions.transaction_type = 'income' THEN 'in' WHEN cash_transactions.transaction_type IN ('expense','change_given') THEN 'out' ELSE 'neutral' END as flow, cash_transactions.amount as amount, cash_transactions.transaction_type as status");

        if (! $this->paymentRecordsAvailable()) {
            return $cashRows;
        }

        $paymentRows = DB::table('payment_records as pr')
            ->leftJoin('service_orders as so', function ($join) {
                $join->on('pr.payable_id', '=', 'so.id')
                    ->whereRaw("(pr.payable_type LIKE '%ServiceOrder%' OR pr.payable_type = 'service_order')")
                    ->whereNull('so.deleted_at');
            })
            ->leftJoin('part_sales as ps', function ($join) {
                $join->on('pr.payable_id', '=', 'ps.id')
                    ->whereRaw("(pr.payable_type LIKE '%PartSale%' OR pr.payable_type = 'part_sale')");
            })
            ->leftJoin('part_purchases as pp', function ($join) {
                $join->on('pr.payable_id', '=', 'pp.id')
                    ->whereRaw("(pr.payable_type LIKE '%PartPurchase%' OR pr.payable_type = 'part_purchase')");
            })
            ->leftJoin('customers', 'customers.id', '=', DB::raw('COALESCE(so.customer_id, ps.customer_id)'))
            ->leftJoin('vehicles', 'vehicles.id', '=', 'so.vehicle_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'pp.supplier_id')
            ->where('pr.paid_at', '>=', $startDate)
            ->where('pr.paid_at', '<', $endExclusive)
            ->selectRaw("pr.paid_at as event_at, CASE WHEN so.id IS NOT NULL THEN 'service_order' WHEN ps.id IS NOT NULL THEN 'part_sale' WHEN pp.id IS NOT NULL THEN 'part_purchase' ELSE 'payment_record' END as source, pr.payable_id as source_id, COALESCE(so.order_number, ps.sale_number, pp.purchase_number, {$this->paymentReferenceExpression()}) as reference, {$this->paymentDescriptionExpression()} as description, CASE WHEN pr.direction IN ('in','out') THEN pr.direction ELSE 'neutral' END as flow, COALESCE(pr.applied_amount, 0) as amount, pr.method as status");

        return $paymentRows->unionAll($cashRows);
    }

    /** Kas manual saja; kas turunan pembayaran transaksi dikecualikan. */
    private function kasManualSummary(Carbon $startDate, Carbon $endExclusive): array
    {
        $base = CashTransaction::query()
            ->whereNotIn('source', self::PAYMENT_CASH_SOURCES)
            ->whereRaw(JakartaTime::cashEventAtExpression() . ' >= ?', [$startDate])
            ->whereRaw(JakartaTime::cashEventAtExpression() . ' < ?', [$endExclusive]);

        return [
            'masuk' => (int) (clone $base)->where('transaction_type', 'income')->sum('amount'),
            'keluar' => (int) (clone $base)->whereIn('transaction_type', ['expense', 'change_given'])->sum('amount'),
        ];
    }

    private function mapReportRow(object $row): array
    {
        $source = (string) ($row->source ?? '');
        $sourceId = (int) ($row->source_id ?? 0);
        $reference = (string) ($row->reference ?? '');

        return [
            'id' => $source . '-' . ($sourceId ?: $reference) . '-' . ($row->event_at ?? ''),
            'date' => $row->event_at,
            'date_unix' => $row->event_at ? Carbon::parse($row->event_at)->timestamp : 0,
            'source' => $source,
            'source_label' => self::REPORT_SOURCE_LABELS[$source] ?? ucwords(str_replace('_', ' ', $source)),
            'source_id' => $sourceId,
            'reference' => $reference,
            'description' => $row->description,
            'flow' => $row->flow,
            'amount' => (int) ($row->amount ?? 0),
            'status' => $row->status,
            'status_label' => $this->formatReportStatus($row->status),
            'running_balance' => (int) ($row->running_balance ?? 0),
            'saldo_buku_penerimaan' => (int) ($row->running_balance ?? 0),
            'detail_url' => $this->resolveOverallTransactionUrl($source, $sourceId, $reference),
        ];
    }

    private function resolveOverallTransactionUrl(string $source, int $sourceId, string $reference): ?string
    {
        if ($sourceId <= 0) {
            return null;
        }

        return match ($source) {
            'service_order' => route('service-orders.show', $sourceId),
            'part_sale' => route('part-sales.show', $sourceId),
            'part_purchase' => route('part-purchases.show', $sourceId),
            'cash_transaction' => route('cash-management.index', [
                'transaction_id' => $sourceId,
                'reference' => $reference,
            ]),
            default => null,
        };
    }

    private function formatReportStatus(?string $status): string
    {
        if (empty($status)) {
            return '-';
        }

        return self::REPORT_STATUS_LABELS[$status] ?? ucwords(str_replace('_', ' ', $status));
    }

    /**
     * Pendapatan Servis: grand_total bersih order siap diambil/selesai
     * pada tanggal siap diambil. Komponen jasa/part nilai jual.
     */
    public function revenue(Request $request)
    {
        $today = $this->jakartaToday();
        [$startDate, $endDate, $endExclusive] = $this->reportDateRange(
            $request->get('start_date'), $request->get('end_date'), $today->copy()->firstOfMonth(), $today
        );
        $period = in_array($request->get('period'), ['daily', 'weekly', 'monthly'], true)
            ? $request->get('period') : 'daily';

        $data = $this->serviceRevenueData($startDate, $endExclusive, $period);
        $finishedAt = $this->serviceRevenueAtExpression('service_orders');
        $grandTotal = $this->grandTotalExpression('service_orders', 'total');
        $summaryData = ServiceOrder::query()
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->selectRaw("COALESCE(SUM({$grandTotal}), 0) as total_revenue")
            ->selectRaw('COUNT(*) as total_orders')
            ->selectRaw('COALESCE(SUM(labor_cost), 0) as total_labor_cost')
            ->selectRaw('COALESCE(SUM(material_cost), 0) as total_material_cost')
            ->first();

        $totalRevenue = (int) ($summaryData->total_revenue ?? 0);
        $totalOrders = (int) ($summaryData->total_orders ?? 0);

        return inertia('Dashboard/Reports/ServiceRevenue', [
            'report_data' => $data,
            'opl' => $this->externalWorkSummary($startDate, $endExclusive),
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
                'period' => $period,
            ],
            'summary' => [
                'total_revenue' => $totalRevenue,
                'pendapatan' => $totalRevenue,
                'total_orders' => $totalOrders,
                // Nilai jual komponen, bukan biaya/modal.
                'nilai_jual_jasa' => (int) ($summaryData->total_labor_cost ?? 0),
                'nilai_jual_part' => (int) ($summaryData->total_material_cost ?? 0),
                'total_labor_cost' => (int) ($summaryData->total_labor_cost ?? 0),
                'total_material_cost' => (int) ($summaryData->total_material_cost ?? 0),
                'average_order_value' => $totalOrders > 0 ? (int) round($totalRevenue / $totalOrders) : 0,
                'definisi' => 'Pendapatan adalah grand_total bersih order siap diambil/selesai, diakui pada tanggal siap diambil; komponen jasa/part adalah nilai jual sebelum diskon/pajak header, bukan modal.',
            ],
        ]);
    }

    /**
     * Ringkasan jasa luar (OPL) periode yang sama dengan Pendapatan
     * Servis. Margin hanya dari pekerjaan berbiaya tukang tercatat;
     * biaya kosong berarti tidak diketahui, dikeluarkan dari margin
     * dan dihitung terpisah, tidak dikarang dari tebakan.
     */
    private function externalWorkSummary(Carbon $startDate, Carbon $endExclusive): array
    {
        $finishedAt = $this->serviceRevenueAtExpression('service_orders');
        $row = DB::table('service_order_details')
            ->join('service_orders', 'service_orders.id', '=', 'service_order_details.service_order_id')
            ->join('services', 'services.id', '=', 'service_order_details.service_id')
            ->where('services.is_external_work', true)
            ->whereIn('service_orders.status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->selectRaw('COUNT(*) as jobs')
            ->selectRaw('COALESCE(SUM(service_order_details.final_amount), 0) as revenue')
            ->selectRaw('COALESCE(SUM(CASE WHEN service_order_details.external_cost IS NOT NULL THEN service_order_details.final_amount ELSE 0 END), 0) as revenue_with_cost')
            ->selectRaw('COALESCE(SUM(service_order_details.external_cost), 0) as external_cost')
            ->selectRaw('SUM(CASE WHEN service_order_details.external_cost IS NULL THEN 1 ELSE 0 END) as unknown_cost_jobs')
            ->first();

        $revenueWithCost = (int) ($row->revenue_with_cost ?? 0);
        $externalCost = (int) ($row->external_cost ?? 0);

        return [
            'jobs' => (int) ($row->jobs ?? 0),
            'revenue' => (int) ($row->revenue ?? 0),
            'revenue_with_cost' => $revenueWithCost,
            'external_cost' => $externalCost,
            'margin' => $revenueWithCost - $externalCost,
            'unknown_cost_jobs' => (int) ($row->unknown_cost_jobs ?? 0),
            'definisi' => 'Margin OPL adalah harga konsumen dikurangi biaya tukang tercatat; pekerjaan berbiaya kosong dikeluarkan dari margin.',
        ];
    }

    /**
     * Agregat pendapatan servis per hari lalu dikelompokkan di PHP:
     * minggu ISO Senin-Minggu tidak pecah di batas tahun dan sama di
     * MySQL/SQLite, layar, dan ekspor.
     */
    private function serviceRevenueData(Carbon $startDate, Carbon $endExclusive, string $period)
    {
        $finishedAt = $this->serviceRevenueAtExpression('service_orders');
        $grandTotal = $this->grandTotalExpression('service_orders', 'total');
        $daily = ServiceOrder::query()
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->selectRaw("DATE({$finishedAt}) as date, COUNT(*) as count, "
                . "COALESCE(SUM({$grandTotal}), 0) as revenue, "
                . 'COALESCE(SUM(labor_cost), 0) as labor_cost, '
                . 'COALESCE(SUM(material_cost), 0) as material_cost')
            ->groupByRaw("DATE({$finishedAt})")->orderBy('date')->get();

        $groups = [];
        foreach ($daily as $row) {
            $date = Carbon::createFromFormat('!Y-m-d', (string) $row->date, 'Asia/Jakarta');
            $key = match ($period) {
                'weekly' => $date->format('o-\WW'),
                'monthly' => $date->format('Y-m'),
                default => $date->format('Y-m-d'),
            };
            $groups[$key] ??= [
                'date' => $date->format('Y-m-d'),
                'year' => (int) ($period === 'weekly' ? $date->format('o') : $date->format('Y')),
                'week' => (int) $date->format('W'),
                'week_start' => $date->copy()->startOfWeek(Carbon::MONDAY)->format('Y-m-d'),
                'week_end' => $date->copy()->endOfWeek(Carbon::SUNDAY)->format('Y-m-d'),
                'month' => (int) $date->format('n'),
                'month_key' => $date->format('Y-m'),
                'count' => 0, 'revenue' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            ];
            $groups[$key]['count'] += (int) $row->count;
            $groups[$key]['revenue'] += (int) $row->revenue;
            $groups[$key]['labor_cost'] += (int) $row->labor_cost;
            $groups[$key]['material_cost'] += (int) $row->material_cost;
        }
        foreach ($groups as &$group) {
            $group['nilai_jual_jasa'] = $group['labor_cost'];
            $group['nilai_jual_part'] = $group['material_cost'];
        }
        unset($group);

        return collect(array_values($groups));
    }

    public function mechanicProductivity(Request $request)
    {
        [$startDate, $endDate, $endExclusive] = $this->mechanicPeriod($request);

        return inertia('Dashboard/Reports/MechanicProductivity', [
            ...$this->cachedReportProps(
                $request,
                'reports.mechanic-productivity.index',
                ['start_date' => $startDate->format('Y-m-d'), 'end_date' => $endDate->format('Y-m-d')],
                fn () => $this->mechanicProductivityProps($startDate, $endDate, $endExclusive)
            ),
            // Rincian per order ratusan KB: menyusul deferred, tabel
            // ringkasan tampil duluan.
            'mechanicOrders' => Inertia::defer(
                fn () => $this->mechanicOrdersMap($request, $startDate, $endDate, $endExclusive)
            ),
        ]);
    }

    private function mechanicProductivityProps(Carbon $startDate, Carbon $endDate, Carbon $endExclusive): array
    {
        // Diurutkan dari nilai jasa: mekanik yang memasang part mahal
        // tidak otomatis tampak terproduktif.
        $mechanics = $this->getMechanicAggregates($startDate, $endExclusive)
            ->map(fn ($mechanic) => $this->mechanicReportRow($mechanic))
            ->sortBy([
                ['service_revenue', 'desc'],
                ['total_revenue', 'desc'],
                ['name', 'asc'],
            ])->values();

        return [
            'mechanics' => $mechanics->all(),
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
            ],
            'summary' => [
                'total_mechanics' => $this->countRealMechanicsWithOrders($mechanics),
                'total_revenue' => (int) $mechanics->sum('total_revenue'),
                'total_service_revenue' => (int) $mechanics->sum('service_revenue'),
                'total_part_value' => (int) $mechanics->sum('nilai_jual_part'),
                'total_orders' => (int) $mechanics->sum('total_orders'),
                'total_incentive' => (int) $mechanics->sum('total_incentive'),
                'total_salary' => (int) $mechanics->sum('total_salary'),
                'definisi' => $this->mechanicDefinition(),
            ],
        ];
    }

    public function mechanicPayroll(Request $request)
    {
        [$startDate, $endDate, $endExclusive] = $this->mechanicPeriod($request);

        return inertia('Dashboard/Reports/MechanicPayroll', [
            ...$this->cachedReportProps(
                $request,
                'reports.mechanic-payroll.index',
                ['start_date' => $startDate->format('Y-m-d'), 'end_date' => $endDate->format('Y-m-d')],
                fn () => $this->mechanicPayrollProps($startDate, $endDate, $endExclusive)
            ),
            'mechanicOrders' => Inertia::defer(
                fn () => $this->mechanicOrdersMap($request, $startDate, $endDate, $endExclusive)
            ),
        ]);
    }

    private function mechanicPayrollProps(Carbon $startDate, Carbon $endDate, Carbon $endExclusive): array
    {
        $mechanics = $this->getMechanicAggregates($startDate, $endExclusive)
            ->map(fn ($mechanic) => $this->mechanicReportRow($mechanic))
            ->sortBy([
                ['take_home_pay', 'desc'],
                ['name', 'asc'],
            ])->values();

        return [
            'mechanics' => $mechanics->all(),
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
            ],
            'summary' => [
                'total_mechanics' => $this->countRealMechanicsWithOrders($mechanics),
                'total_base_salary' => (int) $mechanics->sum('base_salary'),
                'total_incentive' => (int) $mechanics->sum('incentive_amount'),
                'total_take_home_pay' => (int) $mechanics->sum('take_home_pay'),
                'definisi' => $this->mechanicDefinition(),
            ],
        ];
    }

    /** Rincian order per mekanik untuk prop deferred. */
    private function mechanicOrdersMap(Request $request, Carbon $startDate, Carbon $endDate, Carbon $endExclusive): array
    {
        return $this->cachedReportProps(
            $request,
            'reports.mechanic-orders',
            ['start_date' => $startDate->format('Y-m-d'), 'end_date' => $endDate->format('Y-m-d')],
            fn () => ['orders' => $this->getMechanicAggregates($startDate, $endExclusive)
                ->mapWithKeys(fn ($mechanic) => [$mechanic->id => $mechanic->orders])->all()]
        )['orders'];
    }

    /** Baris laporan mekanik bersama Produktivitas dan Gaji. */
    private function mechanicReportRow($mechanic): array
    {
        return [
            'id' => $mechanic->id,
            'name' => $mechanic->name,
            'employee_number' => $mechanic->employee_number,
            'status' => $mechanic->status,
            'is_real_mechanic' => (bool) $mechanic->is_real_mechanic,
            'is_orphan' => (bool) $mechanic->is_orphan,
            'specialty' => is_array($mechanic->specialization)
                ? implode(', ', $mechanic->specialization)
                : ($mechanic->specialization ?? '-'),
            'total_orders' => (int) $mechanic->total_orders,
            'service_count' => (int) $mechanic->service_count,
            'total_revenue' => (int) $mechanic->total_revenue,
            'service_revenue' => (int) $mechanic->service_revenue,
            'total_auto_discount' => (int) $mechanic->total_auto_discount,
            'total_incentive' => (int) $mechanic->total_incentive,
            'incentive_amount' => (int) $mechanic->total_incentive,
            'incentive_basis_summary' => $mechanic->incentive_basis_summary,
            'estimated_work_minutes' => (int) $mechanic->estimated_work_minutes,
            'standard_minutes' => (int) $mechanic->estimated_work_minutes,
            'standard_minutes_snapshot' => (int) $mechanic->snapshot_minutes,
            'legacy_minutes' => (int) $mechanic->legacy_minutes,
            // Tarif tampil adalah tarif snapshot yang benar-benar dipakai
            // menghitung, dikelompokkan per tarif; entri estimasi adalah
            // tarif master kini untuk order lama tanpa snapshot.
            'rate_snapshots' => $mechanic->rate_snapshots,
            'mechanic_rate_snapshot' => $mechanic->mechanic_rate_snapshot,
            'hourly_rate' => (int) $mechanic->hourly_rate,
            'base_salary' => (int) $mechanic->base_salary,
            'total_salary' => (int) $mechanic->base_salary + (int) $mechanic->total_incentive,
            'take_home_pay' => (int) $mechanic->base_salary + (int) $mechanic->total_incentive,
            'total_labor_cost' => (int) $mechanic->total_labor_cost,
            'total_material_cost' => (int) $mechanic->total_material_cost,
            'nilai_jual_jasa' => (int) $mechanic->total_labor_cost,
            'nilai_jual_part' => (int) $mechanic->total_material_cost,
            'estimasi_lama' => (bool) $mechanic->estimasi_lama,
            'snapshot_orders' => (int) $mechanic->snapshot_orders,
            'legacy_orders' => (int) $mechanic->legacy_orders,
            'orders' => [],
            'average_order_value' => $mechanic->total_orders > 0
                ? (int) round($mechanic->total_revenue / $mechanic->total_orders)
                : 0,
        ];
    }

    /**
     * Total Mekanik hanya mekanik nyata di master yang punya order pada
     * periode; ember Tanpa Mekanik, mekanik yatim, dan mekanik
     * nonaktif nol-order tidak dihitung sebagai mekanik.
     */
    private function countRealMechanicsWithOrders($mechanics): int
    {
        return $mechanics->filter(
            fn ($mechanic) => $mechanic['is_real_mechanic'] && $mechanic['total_orders'] > 0
        )->count();
    }

    private function mechanicPeriod(Request $request): array
    {
        $today = $this->jakartaToday();

        return $this->reportDateRange(
            $request->get('start_date'), $request->get('end_date'), $today->copy()->firstOfMonth(), $today
        );
    }

    private function mechanicDefinition(): string
    {
        return 'Periode tanggal siap diambil order siap diambil/selesai (data lama tanpa tanggal siap memakai tanggal selesai, lalu tanggal dibuat yang stabil). '
            . 'Upah menit standar dari menit standar dan tarif per jam yang dikunci saat order siap diambil, dibulatkan per order; order lama tanpa snapshot berpenanda estimasi dan dihitung dari menit standar serta tarif master saat ini. '
            . 'Insentif dari detail jasa; basis persennya (bawaan jasa yang boleh mengalahkan komisi mekanik, komisi mekanik, atau khusus mekanik) tampil pada rincian per order. '
            . 'Nilai jasa adalah nilai akhir jasa sesudah diskon item dan potongan otomatis, nilai part nilai akhir part; pendapatan bersih adalah grand total sesudah diskon/voucher/pajak header, jadi nilai jasa + part tidak selalu sama dengan pendapatan bersih. '
            . 'Total upah + insentif bukan gaji tetap dan tidak ada potongan di laporan ini. '
            . 'Order tanpa mekanik tampil sebagai Tanpa Mekanik dan order bermekanik yang tidak ada di master tampil sebagai mekanik tidak ditemukan, agar tidak hilang dari laporan; keduanya tidak dihitung dalam Total Mekanik.';
    }

    /**
     * Agregat mekanik per tanggal siap diambil, lengkap dengan rincian
     * per order agar setiap angka bisa diperiksa. Snapshot per order
     * dipakai bila ada; order tanpa snapshot adalah estimasi lama dari
     * master (est_time_minutes layanan dan hourly_rate mekanik kini).
     * Upah menit dibulatkan per order, sama untuk snapshot dan
     * estimasi, agar rincian menjumlah persis ke total baris.
     */
    private function getMechanicAggregates(Carbon $startDate, Carbon $endExclusive)
    {
        $hasSnapshot = Schema::hasColumn('service_orders', 'standard_minutes_snapshot')
            && Schema::hasColumn('service_orders', 'mechanic_rate_snapshot');
        $hasBasis = Schema::hasColumn('service_order_details', 'incentive_basis');
        $finishedAt = $this->serviceRevenueAtExpression('service_orders');

        $orders = DB::table('service_orders')
            ->whereNull('deleted_at')
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->select([
                'id', 'order_number', 'mechanic_id', 'status',
                'labor_cost', 'material_cost',
                'ready_to_pickup_at', 'actual_finish_at', 'created_at',
            ])
            ->selectRaw($this->grandTotalExpression('service_orders', 'total') . ' as revenue')
            ->selectRaw($hasSnapshot
                ? 'standard_minutes_snapshot, mechanic_rate_snapshot'
                : 'NULL as standard_minutes_snapshot, NULL as mechanic_rate_snapshot')
            ->orderByRaw("{$finishedAt} ASC")->orderBy('id')
            ->get();

        $detailsByOrder = DB::table('service_order_details as sod')
            ->join('service_orders as so', 'sod.service_order_id', '=', 'so.id')
            ->leftJoin('services as s', 'sod.service_id', '=', 's.id')
            ->whereNull('so.deleted_at')
            ->whereIn('so.status', $this->serviceRevenueStatuses())
            ->whereNotNull('sod.service_id')
            ->whereRaw($this->serviceRevenueAtExpression('so') . ' >= ?', [$startDate])
            ->whereRaw($this->serviceRevenueAtExpression('so') . ' < ?', [$endExclusive])
            ->orderBy('sod.id')
            ->select([
                'sod.service_order_id', 'sod.final_amount',
                'sod.auto_discount_amount', 'sod.incentive_percentage',
                'sod.incentive_amount', 's.title as service_title',
                's.est_time_minutes',
            ])
            ->selectRaw($hasBasis ? 'sod.incentive_basis' : 'NULL as incentive_basis')
            ->selectRaw(Schema::hasColumn('service_order_details', 'standard_minutes_snapshot')
                ? 'sod.standard_minutes_snapshot as detail_minutes_snapshot'
                : 'NULL as detail_minutes_snapshot')
            ->get()
            ->groupBy('service_order_id');

        $mechanics = Mechanic::query()->get()->keyBy('id');
        $byMechanic = [];
        foreach ($orders as $order) {
            // 0 adalah ember Tanpa Mekanik; id lain yang tidak ada di
            // master adalah ember mekanik yatim, bukan dibuang.
            $mechanicId = (int) ($order->mechanic_id ?? 0);
            $byMechanic[$mechanicId] ??= $this->emptyMechanicAggregate();
            $agg = &$byMechanic[$mechanicId];
            $details = $detailsByOrder->get($order->id, collect());

            $serviceRevenue = (int) $details->sum('final_amount');
            $incentive = (int) $details->sum('incentive_amount');
            $agg['total_orders']++;
            $agg['total_revenue'] += (int) $order->revenue;
            $agg['total_labor_cost'] += (int) ($order->labor_cost ?? 0);
            $agg['total_material_cost'] += (int) ($order->material_cost ?? 0);
            $agg['service_count'] += $details->count();
            $agg['service_revenue'] += $serviceRevenue;
            $agg['total_auto_discount'] += (int) $details->sum('auto_discount_amount');
            $agg['total_incentive'] += $incentive;

            $services = $details->map(function ($detail) use (&$agg) {
                $basis = $detail->incentive_basis ?: null;
                $agg['basis_counts'][$basis ?? ''] = ($agg['basis_counts'][$basis ?? ''] ?? 0) + 1;

                return [
                    'title' => $detail->service_title ?? 'Jasa tidak ditemukan',
                    'standard_minutes' => $detail->detail_minutes_snapshot !== null
                        ? (int) $detail->detail_minutes_snapshot
                        : (int) ($detail->est_time_minutes ?? 0),
                    'final_amount' => (int) $detail->final_amount,
                    'incentive_percentage' => (float) $detail->incentive_percentage,
                    'incentive_amount' => (int) $detail->incentive_amount,
                    'incentive_basis' => $basis,
                    'incentive_basis_label' => \App\Services\WorkshopPricingService::incentiveBasisLabel($basis),
                ];
            })->values()->all();

            if ($order->standard_minutes_snapshot !== null) {
                $minutes = (int) $order->standard_minutes_snapshot;
                $rate = $order->mechanic_rate_snapshot !== null
                    ? (int) $order->mechanic_rate_snapshot : null;
                $agg['snapshot_orders']++;
                $agg['snapshot_minutes'] += $minutes;
                $estimasi = false;
            } else {
                $minutes = (int) $details->sum('est_time_minutes');
                // Tarif master diterapkan sesudah mekanik dimuat.
                $rate = null;
                $agg['legacy_orders']++;
                $agg['legacy_minutes'] += $minutes;
                $estimasi = true;
            }
            $agg['estimated_work_minutes'] += $minutes;

            $agg['orders'][] = [
                'id' => (int) $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status,
                'recognized_at' => $order->ready_to_pickup_at
                    ?? $order->actual_finish_at ?? $order->created_at,
                'estimasi_lama' => $estimasi,
                'standard_minutes' => $minutes,
                'rate_per_hour' => $rate,
                'base_salary' => 0,
                'service_revenue' => $serviceRevenue,
                'part_value' => (int) ($order->material_cost ?? 0),
                'total_revenue' => (int) $order->revenue,
                'incentive_amount' => $incentive,
                'services' => $services,
            ];
            unset($agg);
        }

        // Baris: mekanik master yang berorder atau masih aktif/cuti,
        // ditambah ember Tanpa Mekanik dan mekanik yatim yang berorder.
        // Mekanik nonaktif nol-order tidak ditampilkan.
        $rows = collect();
        foreach ($mechanics as $mechanic) {
            $agg = $byMechanic[$mechanic->id] ?? $this->emptyMechanicAggregate();
            if ($agg['total_orders'] === 0 && $mechanic->status === 'inactive') {
                continue;
            }
            $rows->push($this->finishMechanicAggregate($mechanic, $agg, true, false));
        }
        foreach ($byMechanic as $mechanicId => $agg) {
            if ($mechanicId !== 0 && $mechanics->has($mechanicId)) {
                continue;
            }
            $bucket = new Mechanic([
                'name' => $mechanicId === 0
                    ? 'Tanpa Mekanik'
                    : "Mekanik Tidak Ditemukan (#{$mechanicId})",
            ]);
            $bucket->id = $mechanicId;
            $bucket->employee_number = null;
            $bucket->status = null;
            $bucket->hourly_rate = 0;
            $bucket->specialization = null;
            $rows->push($this->finishMechanicAggregate($bucket, $agg, false, $mechanicId !== 0));
        }

        return $rows;
    }

    private function emptyMechanicAggregate(): array
    {
        return [
            'total_orders' => 0, 'total_revenue' => 0,
            'total_labor_cost' => 0, 'total_material_cost' => 0,
            'service_count' => 0, 'service_revenue' => 0,
            'total_auto_discount' => 0, 'total_incentive' => 0,
            'estimated_work_minutes' => 0, 'snapshot_minutes' => 0,
            'legacy_minutes' => 0, 'base_salary' => 0,
            'snapshot_orders' => 0, 'legacy_orders' => 0,
            'basis_counts' => [], 'orders' => [],
        ];
    }

    /**
     * Terapkan tarif estimasi master kini pada order lama, hitung upah
     * menit per order, dan kelompokkan tarif yang benar-benar dipakai
     * agar menit x tarif tampil bisa memeriksa upah menit standar.
     */
    private function finishMechanicAggregate($mechanic, array $agg, bool $isReal, bool $isOrphan)
    {
        $rateGroups = [];
        foreach ($agg['orders'] as &$order) {
            if ($order['estimasi_lama']) {
                $order['rate_per_hour'] = (int) ($mechanic->hourly_rate ?? 0);
            }
            $order['base_salary'] = $order['rate_per_hour'] !== null
                ? (int) round(($order['standard_minutes'] / 60) * $order['rate_per_hour'])
                : 0;
            $agg['base_salary'] += $order['base_salary'];

            if ($order['rate_per_hour'] !== null) {
                $key = $order['rate_per_hour'] . '|' . ($order['estimasi_lama'] ? 'estimasi' : 'snapshot');
                $rateGroups[$key] ??= [
                    'rate' => $order['rate_per_hour'], 'minutes' => 0,
                    'orders' => 0, 'estimasi' => $order['estimasi_lama'],
                ];
                $rateGroups[$key]['minutes'] += $order['standard_minutes'];
                $rateGroups[$key]['orders']++;
            }
        }
        unset($order);

        $agg['rate_snapshots'] = collect($rateGroups)
            ->sortBy([['estimasi', 'asc'], ['rate', 'asc']])->values()->all();
        $snapshotRates = collect($agg['rate_snapshots'])
            ->where('estimasi', false)->pluck('rate')->unique();
        $agg['mechanic_rate_snapshot'] = $snapshotRates->count() === 1
            ? (int) $snapshotRates->first() : null;
        $agg['incentive_basis_summary'] = collect($agg['basis_counts'])
            ->map(fn ($count, $basis) => \App\Services\WorkshopPricingService::incentiveBasisLabel($basis ?: null) . ": {$count} jasa")
            ->implode('; ');
        unset($agg['basis_counts']);

        foreach ($agg as $key => $value) {
            $mechanic->{$key} = $value;
        }
        $mechanic->estimasi_lama = $agg['legacy_orders'] > 0;
        $mechanic->is_real_mechanic = $isReal;
        $mechanic->is_orphan = $isOrphan;

        return $mechanic;
    }

    private function paymentDescriptionExpression(): string
    {
        $method = "CASE WHEN pr.method = 'cash' THEN 'Tunai' "
            . "WHEN pr.method = 'mixed' THEN 'Campuran' "
            . "WHEN pr.method = 'credit' THEN COALESCE(pr.non_cash_method, 'Non-Tunai') "
            . "ELSE COALESCE(pr.non_cash_method, pr.method, 'Pembayaran') END";
        $party = 'COALESCE(customers.name, suppliers.name)';

        if ($this->isSqlite()) {
            return "TRIM({$method} || CASE WHEN {$party} IS NOT NULL THEN ' - ' || {$party} ELSE '' END "
                . "|| CASE WHEN vehicles.plate_number IS NOT NULL THEN ' | ' || vehicles.plate_number ELSE '' END)";
        }

        return "TRIM(CONCAT({$method}, IF({$party} IS NOT NULL, CONCAT(' - ', {$party}), ''), "
            . "IF(vehicles.plate_number IS NOT NULL, CONCAT(' | ', vehicles.plate_number), '')))";
    }

    private function paymentReferenceExpression(): string
    {
        return $this->isSqlite()
            ? "printf('PAY-%06d', pr.id)"
            : "CONCAT('PAY-', LPAD(pr.id, 6, '0'))";
    }

    private function cashReferenceExpression(): string
    {
        return $this->isSqlite()
            ? "printf('CASH-%06d', cash_transactions.id)"
            : "CONCAT('CASH-', LPAD(cash_transactions.id, 6, '0'))";
    }

    private function isSqlite(): bool
    {
        return DB::connection()->getDriverName() === 'sqlite';
    }

    public function partsInventory(Request $request)
    {
        [$status, $partStatus, $partId] = $this->inventoryFilters($request);
        $currentPage = max(1, (int) $request->get('page', 1));

        return inertia('Dashboard/Reports/PartsInventory', $this->cachedReportProps(
            $request,
            'reports.parts-inventory.index',
            ['status' => $status, 'part_status' => $partStatus, 'part_id' => $partId, 'page' => $currentPage],
            fn () => $this->partsInventoryProps($status, $partStatus, $partId, $currentPage)
        ));
    }

    private function partsInventoryProps(string $status, string $partStatus, $partId, int $currentPage): array
    {
        $base = $this->inventoryQuery($status, $partStatus, $partId);
        // Stok habis dan stok rendah adalah keadaan berbeda: stok 0
        // selalu Habis, Rendah hanya stok positif di bawah minimum.
        $lowStock = fn ($query) => $query->where('stock', '>', 0)
            ->where('minimal_stock', '>', 0)
            ->whereColumn('stock', '<=', 'minimal_stock');
        $fifo = $this->inventoryFifoTotals(clone $base);

        $summary = [
            'total_parts' => (clone $base)->count(),
            'total_stock_value' => (int) (clone $base)->sum(DB::raw('stock * sell_price')),
            'total_fifo_cost_value' => $fifo['fifo_cost_value'],
            'unknown_cost_qty' => $fifo['unknown_cost_qty'],
            'unknown_cost_sell_value' => $fifo['unknown_cost_sell_value'],
            'unknown_cost_parts' => $fifo['unknown_cost_parts'],
            'low_stock_items' => $lowStock(clone $base)->count(),
            'out_of_stock_items' => (clone $base)->where('stock', '<=', 0)->count(),
            'total_stock_qty' => (int) (clone $base)->sum('stock'),
            'unknown_sell_price_items' => (clone $base)
                ->where('stock', '>', 0)->where('sell_price', '<=', 0)->count(),
        ];

        $parts = (clone $base)
            ->with(['category:id,name', 'supplier:id,name', 'suppliers:id,name'])
            ->orderBy('name')
            ->paginate(25, ['*'], 'page', $currentPage)
            ->withQueryString();
        $fifoByPart = $this->inventoryFifoByPart($parts->getCollection());
        $parts->through(fn ($part) => $this->inventoryRow($part, $fifoByPart[$part->id] ?? null));

        return [
            'parts' => $parts->toArray(),
            'selectedPart' => $partId
                ? Part::query()->find($partId, ['id', 'name', 'part_number', 'local_code', 'stock'])?->toArray()
                : null,
            'filters' => ['status' => $status, 'part_status' => $partStatus, 'part_id' => $partId],
            'summary' => $summary,
        ];
    }

    private function inventoryFilters(Request $request): array
    {
        $validated = $request->validate([
            'status' => 'nullable|in:all,low,out',
            'part_status' => 'nullable|in:all,active,inactive',
            'part_id' => 'nullable|integer|exists:parts,id',
        ], [
            'status.in' => 'Saringan stok inventaris tidak dikenal.',
            'part_status.in' => 'Saringan status part tidak dikenal.',
            'part_id.exists' => 'Part yang dipilih tidak ditemukan.',
        ]);

        // Bawaan hanya part aktif agar part nonaktif tidak mengotori
        // total dan stok rendah; nonaktif tetap bisa dipilih eksplisit.
        return [$validated['status'] ?? 'all', $validated['part_status'] ?? 'active', $validated['part_id'] ?? null];
    }

    private function inventoryQuery(string $status, string $partStatus, $partId)
    {
        return Part::query()
            ->select(['id', 'name', 'part_number', 'local_code', 'rack_location', 'supplier_id',
                'part_category_id', 'stock', 'minimal_stock', 'sell_price', 'status'])
            ->when($status === 'low', fn ($q) => $q->where('stock', '>', 0)
                ->where('minimal_stock', '>', 0)
                ->whereColumn('stock', '<=', 'minimal_stock'))
            ->when($status === 'out', fn ($q) => $q->where('stock', '<=', 0))
            ->when($partStatus === 'active', fn ($q) => $q->where('status', 'active'))
            ->when($partStatus === 'inactive', fn ($q) => $q->where(fn ($w) => $w
                ->where('status', '!=', 'active')->orWhereNull('status')))
            ->when($partId, fn ($q) => $q->whereKey($partId));
    }

    /**
     * Modal FIFO tercatat untuk unit fisik: batch sisa tertua dialokasi
     * sampai stok fisik. Unit tanpa batch bermodal tercatat (batch
     * cost_known=false, modal nol, atau stok tanpa batch) dihitung
     * sebagai modal tidak diketahui, bukan dikarang dari harga beli.
     */
    private function inventoryFifoByPart($parts): array
    {
        $parts = collect($parts);
        if ($parts->isEmpty()) {
            return [];
        }
        $batches = PartPurchaseDetail::query()
            ->leftJoin('part_purchases', 'part_purchases.id', '=', 'part_purchase_details.part_purchase_id')
            ->whereIn('part_purchase_details.part_id', $parts->pluck('id'))
            // Batch historis Access hanya riwayat, bukan stok fisik
            // (sama dengan FIFOCostingService): jangan dihitung FIFO.
            ->where(function ($q) {
                $q->whereNull('part_purchase_details.batch_source')
                    ->orWhere('part_purchase_details.batch_source', '!=', 'access_history');
            })
            ->select('part_purchase_details.*')
            ->selectRaw('(' . PartPurchaseDetail::remainingExpression() . ') as remaining_qty', [PartPurchase::class])
            ->with('partPurchase:id,total_amount,discount_amount,tax_amount')
            ->orderByRaw('COALESCE(part_purchase_details.received_at, part_purchase_details.created_at) asc')
            ->orderBy('part_purchase_details.id')
            ->get()
            ->filter(fn ($batch) => (int) $batch->remaining_qty > 0)
            ->groupBy('part_id');

        $result = [];
        foreach ($parts as $part) {
            $stockLeft = max(0, (int) $part->stock);
            $fifoValue = 0;
            $unknownQty = 0;
            foreach ($batches->get($part->id, collect()) as $batch) {
                if ($stockLeft <= 0) {
                    break;
                }
                $take = min($stockLeft, (int) $batch->remaining_qty);
                $unitCost = $batch->cost_known ? $batch->getUnitCostPrice() : 0;
                if ($unitCost > 0) {
                    $fifoValue += $take * $unitCost;
                } else {
                    $unknownQty += $take;
                }
                $stockLeft -= $take;
            }
            $unknownQty += $stockLeft;
            $result[$part->id] = [
                'fifo_cost_value' => $fifoValue,
                'unknown_cost_qty' => $unknownQty,
                'unknown_cost_sell_value' => $unknownQty * (int) $part->sell_price,
            ];
        }

        return $result;
    }

    private function inventoryFifoTotals($baseQuery): array
    {
        $totals = ['fifo_cost_value' => 0, 'unknown_cost_qty' => 0,
            'unknown_cost_sell_value' => 0, 'unknown_cost_parts' => 0];
        (clone $baseQuery)->orderBy('id')->chunk(500, function ($parts) use (&$totals) {
            foreach ($this->inventoryFifoByPart($parts) as $row) {
                $totals['fifo_cost_value'] += $row['fifo_cost_value'];
                $totals['unknown_cost_qty'] += $row['unknown_cost_qty'];
                $totals['unknown_cost_sell_value'] += $row['unknown_cost_sell_value'];
                if ($row['unknown_cost_qty'] > 0) {
                    $totals['unknown_cost_parts']++;
                }
            }
        });

        return $totals;
    }

    private function inventoryRow($part, ?array $fifo): array
    {
        $fifo ??= ['fifo_cost_value' => 0, 'unknown_cost_qty' => max(0, (int) $part->stock),
            'unknown_cost_sell_value' => max(0, (int) $part->stock) * (int) $part->sell_price];
        $supplierNames = collect([$part->supplier?->name])
            ->merge($part->suppliers?->pluck('name') ?? [])
            ->filter()->unique()->values()->all();
        $isActive = $part->status === 'active';
        $isOut = $part->stock <= 0;
        $isLow = ! $isOut && ($part->minimal_stock ?? 0) > 0 && $part->stock <= $part->minimal_stock;
        $stockStatus = $isOut ? 'out' : ($isLow ? 'low' : 'good');

        return [
            'id' => $part->id,
            'name' => $part->name,
            'code' => $part->part_number ?: $part->local_code,
            'part_number' => $part->part_number,
            'local_code' => $part->local_code,
            'rack_location' => $part->rack_location,
            'supplier_name' => $supplierNames[0] ?? null,
            'supplier_names' => $supplierNames,
            'category' => $part->category?->name,
            'stock' => (int) $part->stock,
            'minimal_stock' => (int) ($part->minimal_stock ?? 0),
            'price' => (int) $part->sell_price,
            'stock_value' => (int) $part->stock * (int) $part->sell_price,
            'fifo_cost_value' => $fifo['fifo_cost_value'],
            'unknown_cost_qty' => $fifo['unknown_cost_qty'],
            'unknown_cost_sell_value' => $fifo['unknown_cost_sell_value'],
            'part_status' => $isActive ? 'active' : 'inactive',
            'part_status_label' => $isActive ? 'Aktif' : 'Nonaktif',
            'status' => $stockStatus,
            'stock_status' => $stockStatus,
        ];
    }

    public function outstandingPayments(Request $request)
    {
        [$search, $ageGroup] = $this->outstandingFilters($request);
        $currentPage = max(1, (int) $request->get('page', 1));
        $partPage = max(1, (int) $request->get('part_page', 1));

        return inertia('Dashboard/Reports/OutstandingPayments', $this->cachedReportProps(
            $request,
            'reports.outstanding-payments.index',
            ['q' => $search, 'age_group' => $ageGroup, 'page' => $currentPage, 'part_page' => $partPage],
            fn () => $this->outstandingPaymentsProps($search, $ageGroup, $currentPage, $partPage)
        ));
    }

    private function outstandingPaymentsProps(string $search, string $ageGroup, int $currentPage, int $partPage): array
    {
        $orders = $this->outstandingOrderQuery($search, $ageGroup)
            ->paginate(20, ['*'], 'page', $currentPage)->withQueryString();
        $orders->setCollection(collect($this->outstandingOrderRows($orders->getCollection())));

        $partSales = $this->outstandingPartSaleQuery($search, $ageGroup)
            ->paginate(20, ['*'], 'part_page', $partPage)->withQueryString();
        $partSales->setCollection(collect($this->outstandingPartSaleRows($partSales->getCollection())));

        [$filtered, $ageGroups] = $this->outstandingSummary($search, $ageGroup);

        return [
            'orders' => $orders->toArray(),
            'partSales' => $partSales->toArray(),
            'filters' => ['q' => $search, 'age_group' => $ageGroup],
            'summary' => [
                'total_outstanding' => $filtered['total'],
                'count_outstanding' => $filtered['count'],
                'tertunggak' => $filtered,
                'age_groups' => $ageGroups,
                'uang_muka' => $this->uangMukaSummary(),
                'utang_supplier' => $this->utangSupplierSummary(),
                'definisi' => $this->definisiKeuangan(),
            ],
        ];
    }

    private function outstandingFilters(Request $request): array
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
            'age_group' => 'nullable|in:all,0_7,8_30,over_30',
        ], [
            'age_group.in' => 'Kelompok umur tertunggak tidak dikenal.',
            'q.max' => 'Pencarian tertunggak terlalu panjang.',
        ]);

        return [trim((string) ($validated['q'] ?? '')), $validated['age_group'] ?? 'all'];
    }

    private function outstandingAgeGroup(int $days): string
    {
        return $days <= 7 ? '0_7' : ($days <= 30 ? '8_30' : 'over_30');
    }

    private function outstandingAgeLabel(string $group): string
    {
        return ['0_7' => '0-7 hari', '8_30' => '8-30 hari', 'over_30' => '>30 hari'][$group] ?? $group;
    }

    /** Saringan umur berdasarkan tanggal basis (siap diambil/selesai). */
    private function applyOutstandingAge($query, string $basis, string $ageGroup): void
    {
        if ($ageGroup === 'all') {
            return;
        }
        $today = $this->jakartaToday();
        if ($ageGroup === '0_7') {
            $query->whereRaw("{$basis} >= ?", [$today->copy()->subDays(7)->startOfDay()]);
        } elseif ($ageGroup === '8_30') {
            $query->whereRaw("{$basis} >= ? AND {$basis} < ?", [
                $today->copy()->subDays(30)->startOfDay(), $today->copy()->subDays(7)->startOfDay(),
            ]);
        } else {
            $query->whereRaw("{$basis} < ?", [$today->copy()->subDays(30)->startOfDay()]);
        }
    }

    private function outstandingOrderQuery(string $search, string $ageGroup)
    {
        $remaining = 'service_orders.outstanding_amount';
        $basis = $this->serviceRevenueAtExpression('service_orders');
        $query = ServiceOrder::query()
            ->whereIn('service_orders.status', ['ready_to_pickup', 'completed'])
            ->whereRaw("{$remaining} > 0")
            ->leftJoin('customers', 'customers.id', '=', 'service_orders.customer_id')
            ->leftJoin('vehicles', 'vehicles.id', '=', 'service_orders.vehicle_id')
            ->with('customer', 'vehicle')
            ->select('service_orders.*')
            ->selectRaw("{$remaining} as outstanding_amount")
            ->selectRaw("{$basis} as outstanding_since")
            ->orderByRaw("{$basis} asc")
            ->orderBy('service_orders.id');
        $this->applyOutstandingAge($query, $basis, $ageGroup);
        if ($search !== '') {
            $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $search) . '%';
            $plateLike = '%' . str_replace(['!', '%', '_', ' '], ['!!', '!%', '!_', ''], $search) . '%';
            $query->where(function ($w) use ($like, $plateLike) {
                foreach (['service_orders.order_number', 'customers.name', 'customers.phone'] as $column) {
                    $w->orWhereRaw("{$column} LIKE ? ESCAPE '!'", [$like]);
                }
                // Plat tampil berspasi; pencarian tanpa spasi tetap ketemu.
                $w->orWhereRaw("vehicles.plate_normalized LIKE ? ESCAPE '!'", [$plateLike]);
                $w->orWhereExists(function ($exists) use ($like) {
                    $exists->select(DB::raw(1))->from('appointments')
                        ->whereColumn('appointments.service_order_id', 'service_orders.id')
                        ->where(function ($a) use ($like) {
                            foreach (['deliverer_name', 'deliverer_phone', 'guest_name', 'guest_phone'] as $column) {
                                $a->orWhereRaw("appointments.{$column} LIKE ? ESCAPE '!'", [$like]);
                            }
                        });
                });
            });
        }

        return $query;
    }

    private function outstandingPartSaleQuery(string $search, string $ageGroup)
    {
        $remaining = 'part_sales.outstanding_amount';
        $basis = 'COALESCE(part_sales.delivered_at, part_sales.ready_notified_at, part_sales.sale_date, part_sales.created_at)';
        $query = PartSale::query()
            ->whereIn('part_sales.status', ['ready_to_notify', 'waiting_pickup', 'completed'])
            ->whereRaw("{$remaining} > 0")
            ->leftJoin('customers', 'customers.id', '=', 'part_sales.customer_id')
            ->with('customer')
            ->select('part_sales.*')
            ->selectRaw("{$remaining} as outstanding_amount")
            ->selectRaw("{$basis} as outstanding_since")
            ->orderByRaw("{$basis} asc")
            ->orderBy('part_sales.id');
        $this->applyOutstandingAge($query, $basis, $ageGroup);
        if ($search !== '') {
            $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $search) . '%';
            $query->where(function ($w) use ($like) {
                foreach (['part_sales.sale_number', 'customers.name', 'customers.phone'] as $column) {
                    $w->orWhereRaw("{$column} LIKE ? ESCAPE '!'", [$like]);
                }
            });
        }

        return $query;
    }

    private function outstandingDays($since): int
    {
        return max(0, (int) Carbon::parse($since, 'Asia/Jakarta')->startOfDay()
            ->diffInDays($this->jakartaToday(), false));
    }

    private function outstandingOrderRows($orders): array
    {
        $orders = collect($orders);
        $appointments = $orders->isEmpty() ? collect() : DB::table('appointments')
            ->whereIn('service_order_id', $orders->pluck('id'))
            ->orderBy('id')->get()->groupBy('service_order_id')
            ->map(fn ($rows) => $rows->last());

        return $orders->map(function ($order) use ($appointments) {
            $appointment = $appointments->get($order->id);
            $days = $this->outstandingDays($order->outstanding_since);
            $group = $this->outstandingAgeGroup($days);
            $paid = (int) ($order->paid_amount ?? 0);

            return [
                'id' => $order->id,
                'source' => 'service_order',
                'source_label' => 'Order Servis',
                'order_number' => $order->order_number,
                'number' => $order->order_number,
                'customer_name' => $order->customer?->name,
                'customer_phone' => $order->customer?->phone,
                'contact_name' => $appointment?->deliverer_name ?: ($appointment?->guest_name ?: $order->customer?->name),
                'contact_phone' => $appointment?->deliverer_phone ?: ($appointment?->guest_phone ?: $order->customer?->phone),
                'vehicle_plate' => $order->vehicle?->plate_number,
                'total' => $order->total,
                'grand_total' => (int) ($order->grand_total ?? $order->total ?? 0),
                'paid_amount' => $paid,
                'remaining_amount' => (int) $order->outstanding_amount,
                'outstanding_amount' => (int) $order->outstanding_amount,
                'payment_status' => $paid > 0 ? 'partial' : 'unpaid',
                'payment_status_label' => $paid > 0 ? 'Sebagian' : 'Belum Dibayar',
                'labor_cost' => $order->labor_cost ?? 0,
                'material_cost' => $order->material_cost ?? 0,
                'status' => $order->status,
                'status_label' => $this->formatReportStatus($order->status),
                'days_outstanding' => $days,
                'age_group' => $group,
                'age_group_label' => $this->outstandingAgeLabel($group),
                'outstanding_since' => Carbon::parse($order->outstanding_since)->toDateTimeString(),
                'created_at' => $order->created_at,
            ];
        })->all();
    }

    private function outstandingPartSaleRows($sales): array
    {
        return collect($sales)->map(function ($sale) {
            $days = $this->outstandingDays($sale->outstanding_since);
            $group = $this->outstandingAgeGroup($days);
            $paid = (int) ($sale->paid_amount ?? 0);

            return [
                'id' => $sale->id,
                'source' => 'part_sale',
                'source_label' => 'Penjualan Part',
                'sale_number' => $sale->sale_number,
                'number' => $sale->sale_number,
                'customer_name' => $sale->customer?->name,
                'customer_phone' => $sale->customer?->phone,
                'contact_name' => $sale->customer?->name,
                'contact_phone' => $sale->customer?->phone,
                'vehicle_plate' => null,
                'grand_total' => (int) ($sale->grand_total ?? $sale->subtotal ?? 0),
                'paid_amount' => $paid,
                'remaining_amount' => (int) $sale->outstanding_amount,
                'outstanding_amount' => (int) $sale->outstanding_amount,
                'payment_status' => $paid > 0 ? 'partial' : 'unpaid',
                'payment_status_label' => $paid > 0 ? 'Sebagian' : 'Belum Dibayar',
                'status' => $sale->status,
                'status_label' => $this->formatReportStatus($sale->status),
                'days_outstanding' => $days,
                'age_group' => $group,
                'age_group_label' => $this->outstandingAgeLabel($group),
                'outstanding_since' => Carbon::parse($sale->outstanding_since)->toDateTimeString(),
                'created_at' => $sale->created_at,
            ];
        })->all();
    }

    /**
     * Total tertunggak dan kelompok umur dalam satu lintasan per
     * sumber (agregat kondisional), bukan 24 query pindai riwayat.
     * Kelompok umur mengikuti pencarian, bukan saringan kelompok aktif.
     */
    private function outstandingSummary(string $search, string $ageGroup): array
    {
        $today = $this->jakartaToday();
        $cut7 = $today->copy()->subDays(7)->startOfDay()->toDateTimeString();
        $cut30 = $today->copy()->subDays(30)->startOfDay()->toDateTimeString();
        $sources = [
            'service' => [$this->outstandingOrderQuery($search, 'all'),
                'service_orders.outstanding_amount',
                $this->serviceRevenueAtExpression('service_orders')],
            'part' => [$this->outstandingPartSaleQuery($search, 'all'),
                'part_sales.outstanding_amount',
                'COALESCE(part_sales.delivered_at, part_sales.ready_notified_at, part_sales.sale_date, part_sales.created_at)'],
        ];
        $ageCase = fn (string $basis) => "CASE WHEN {$basis} >= '{$cut7}' THEN '0_7'"
            . " WHEN {$basis} >= '{$cut30}' THEN '8_30' ELSE 'over_30' END";
        $totals = ['total' => 0, 'count' => 0, 'service' => 0, 'service_count' => 0, 'part' => 0, 'part_count' => 0];
        $groups = ['0_7' => ['count' => 0, 'total' => 0], '8_30' => ['count' => 0, 'total' => 0],
            'over_30' => ['count' => 0, 'total' => 0]];
        foreach ($sources as $name => [$query, $remaining, $basis]) {
            // select() mengganti kolom bawaan query baris (service_orders.*):
            // MariaDB strict menolaknya bersama GROUP BY.
            $rows = $query->withoutEagerLoads()->reorder()
                ->select(\Illuminate\Support\Facades\DB::raw(
                    "({$ageCase($basis)}) as age_group, COUNT(*) as cnt, COALESCE(SUM({$remaining}),0) as amount"))
                ->groupByRaw($ageCase($basis))->get();
            foreach ($rows as $row) {
                $groups[$row->age_group]['count'] += (int) $row->cnt;
                $groups[$row->age_group]['total'] += (int) $row->amount;
                if ($ageGroup === 'all' || $ageGroup === $row->age_group) {
                    $totals[$name] += (int) $row->amount;
                    $totals[$name . '_count'] += (int) $row->cnt;
                }
            }
        }
        $totals['total'] = $totals['service'] + $totals['part'];
        $totals['count'] = $totals['service_count'] + $totals['part_count'];
        $ageGroups = [];
        foreach ($groups as $value => $group) {
            $ageGroups[] = ['value' => $value, 'label' => $this->outstandingAgeLabel($value),
                'count' => $group['count'], 'total' => $group['total']];
        }

        return [$totals, $ageGroups];
    }

    private function exportPartsInventoryCsv(Request $request)
    {
        [$status, $partStatus, $partId] = $this->inventoryFilters($request);
        $parts = $this->inventoryQuery($status, $partStatus, $partId)
            ->with(['category:id,name', 'supplier:id,name', 'suppliers:id,name'])
            ->orderBy('name')->get();
        $fifoByPart = $this->inventoryFifoByPart($parts);

        return response()->streamDownload(function () use ($parts, $fifoByPart) {
            $file = fopen('php://output', 'w');
            CsvExport::bom($file);
            CsvExport::row($file, ['Kode Part', 'Nama Part', 'Kategori', 'Rak', 'Supplier',
                'Status Part', 'Stok', 'Stok Minimal', 'Status Stok', 'Harga Jual',
                'Nilai Harga Jual', 'Nilai Modal FIFO Tercatat', 'Qty Modal Tidak Diketahui',
                'Nilai Harga Jual Porsi Modal Tidak Diketahui']);
            foreach ($parts as $part) {
                $row = $this->inventoryRow($part, $fifoByPart[$part->id] ?? null);
                CsvExport::row($file, [
                    $row['code'], $row['name'], $row['category'], $row['rack_location'],
                    implode(', ', $row['supplier_names']), $row['part_status_label'],
                    $row['stock'], $row['minimal_stock'],
                    $row['stock_status'] === 'out' ? 'Habis' : ($row['stock_status'] === 'low' ? 'Stok Rendah' : 'Normal'),
                    $row['price'], $row['stock_value'], $row['fifo_cost_value'],
                    $row['unknown_cost_qty'], $row['unknown_cost_sell_value'],
                ]);
            }
            fclose($file);
        }, 'inventaris-sparepart.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    private function exportOutstandingCsv(Request $request)
    {
        [$search, $ageGroup] = $this->outstandingFilters($request);
        $rows = collect($this->outstandingOrderRows($this->outstandingOrderQuery($search, $ageGroup)->get()))
            ->merge($this->outstandingPartSaleRows($this->outstandingPartSaleQuery($search, $ageGroup)->get()))
            ->sortBy(fn ($row) => [$row['outstanding_since'], $row['source'], $row['id']])
            ->values();

        return response()->streamDownload(function () use ($rows) {
            $file = fopen('php://output', 'w');
            CsvExport::bom($file);
            CsvExport::row($file, ['Jenis', 'Nomor', 'Pelanggan', 'Telepon Pelanggan',
                'Kontak yang Dikabari', 'Telepon Kontak', 'Plat', 'Tanggal Siap/Selesai',
                'Umur (hari)', 'Kelompok Umur', 'Total Tagihan', 'Sudah Dibayar', 'Sisa',
                'Status Pembayaran', 'Status Transaksi']);
            foreach ($rows as $row) {
                CsvExport::row($file, [
                    $row['source_label'], $row['number'], $row['customer_name'],
                    $row['customer_phone'], $row['contact_name'], $row['contact_phone'],
                    $row['vehicle_plate'], $row['outstanding_since'], $row['days_outstanding'],
                    $row['age_group_label'], $row['grand_total'], $row['paid_amount'],
                    $row['remaining_amount'], $row['payment_status_label'], $row['status_label'],
                ]);
            }
            fclose($file);
        }, 'tertunggak.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    public function exportCsv(Request $request)
    {
        $validated = $request->validate([
            'type' => ['nullable', 'in:revenue,mechanic_productivity,mechanic_payroll,overall,daily_finance,parts_inventory,outstanding_payments'],
            'period' => ['nullable', 'in:daily,weekly,monthly'],
        ], [
            'type.in' => 'Jenis ekspor laporan tidak dikenal.',
            'period.in' => 'Periode ekspor tidak dikenal.',
        ]);
        $type = $validated['type'] ?? 'revenue';
        if ($type === 'parts_inventory') {
            return $this->exportPartsInventoryCsv($request);
        }
        if ($type === 'outstanding_payments') {
            return $this->exportOutstandingCsv($request);
        }
        $period = $validated['period'] ?? 'daily';
        $today = $this->jakartaToday();
        if ($type === 'daily_finance') {
            $startDate = $this->parseReportDate($request->get('date'), $today, 'date', 'Tanggal');
            $endExclusive = $startDate->copy()->addDay();
        } else {
            [$startDate, , $endExclusive] = $this->reportDateRange(
                $request->get('start_date'), $request->get('end_date'), $today->copy()->firstOfMonth(), $today
            );
        }

        $filename = $type . '_report_' . now('Asia/Jakarta')->format('Y-m-d_His') . '.csv';
        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=$filename",
        ];

        $callback = function () use ($request, $type, $period, $startDate, $endExclusive) {
            $file = fopen('php://output', 'w');
            CsvExport::bom($file);

            if ($type === 'revenue') {
                $data = $this->serviceRevenueData($startDate, $endExclusive, $period);
                if ($period === 'weekly') {
                    CsvExport::row($file, ['Minggu Mulai', 'Minggu Selesai', 'Minggu ISO', 'Pendapatan (Grand Total)', 'Jumlah Pesanan', 'Nilai Jual Jasa', 'Nilai Jual Part']);
                    foreach ($data as $row) {
                        CsvExport::row($file, [$row['week_start'], $row['week_end'],
                            $row['year'] . '-W' . str_pad((string) $row['week'], 2, '0', STR_PAD_LEFT),
                            $row['revenue'], $row['count'], $row['labor_cost'], $row['material_cost']]);
                    }
                } elseif ($period === 'monthly') {
                    CsvExport::row($file, ['Bulan', 'Jumlah Pesanan', 'Pendapatan (Grand Total)', 'Nilai Jual Jasa', 'Nilai Jual Part']);
                    foreach ($data as $row) {
                        CsvExport::row($file, [$row['month_key'], $row['count'], $row['revenue'], $row['labor_cost'], $row['material_cost']]);
                    }
                } else {
                    CsvExport::row($file, ['Tanggal Siap Diambil', 'Jumlah Pesanan', 'Pendapatan (Grand Total)', 'Nilai Jual Jasa', 'Nilai Jual Part']);
                    foreach ($data as $row) {
                        CsvExport::row($file, [$row['date'], $row['count'], $row['revenue'], $row['labor_cost'], $row['material_cost']]);
                    }
                }
            } elseif ($type === 'mechanic_productivity' || $type === 'mechanic_payroll') {
                $payroll = $type === 'mechanic_payroll';
                CsvExport::row($file, $payroll
                    ? ['Mekanik', 'No Pegawai', 'Total Order', 'Jumlah Layanan', 'Menit Standar', 'Tarif per Jam (Snapshot)', 'Upah Menit Standar', 'Insentif', 'Basis Insentif', 'Total Upah + Insentif', 'Estimasi Lama']
                    : ['Mekanik', 'Total Order', 'Nilai Jasa', 'Nilai Part', 'Pendapatan Bersih (Grand Total)', 'Insentif', 'Basis Insentif', 'Menit Standar', 'Tarif per Jam (Snapshot)', 'Upah Menit Standar', 'Total Upah + Insentif', 'Estimasi Lama']);

                // Baris dan urutan sama dengan layar; tarif yang ditulis
                // adalah tarif snapshot yang dipakai menghitung.
                $rows = $this->getMechanicAggregates($startDate, $endExclusive)
                    ->map(fn ($mechanic) => $this->mechanicReportRow($mechanic));
                $rows = $payroll
                    ? $rows->sortBy([['take_home_pay', 'desc'], ['name', 'asc']])
                    : $rows->sortBy([['service_revenue', 'desc'], ['total_revenue', 'desc'], ['name', 'asc']]);

                foreach ($rows as $mechanic) {
                    $tarif = collect($mechanic['rate_snapshots'])
                        ->map(fn ($group) => $group['rate'] . ' (' . $group['minutes'] . ' menit'
                            . ($group['estimasi'] ? ', estimasi tarif kini' : '') . ')')
                        ->implode('; ');
                    $estimasi = $mechanic['estimasi_lama']
                        ? "Ya ({$mechanic['legacy_orders']} dari {$mechanic['total_orders']} order)"
                        : 'Tidak';

                    CsvExport::row($file, $payroll
                        ? [$mechanic['name'], $mechanic['employee_number'], $mechanic['total_orders'],
                            $mechanic['service_count'], $mechanic['estimated_work_minutes'],
                            $tarif, $mechanic['base_salary'], $mechanic['incentive_amount'],
                            $mechanic['incentive_basis_summary'], $mechanic['take_home_pay'], $estimasi]
                        : [$mechanic['name'], $mechanic['total_orders'], $mechanic['service_revenue'],
                            $mechanic['nilai_jual_part'], $mechanic['total_revenue'],
                            $mechanic['total_incentive'], $mechanic['incentive_basis_summary'],
                            $mechanic['estimated_work_minutes'], $tarif, $mechanic['base_salary'],
                            $mechanic['total_salary'], $estimasi]);
                }
            } elseif ($type === 'overall' || $type === 'daily_finance') {
                $source = $type === 'daily_finance' ? 'all' : $request->get('source', 'all');
                if (! in_array($source, ['all', 'service_order', 'part_sale', 'part_purchase', 'cash_transaction', 'payment_record'], true)) {
                    $source = 'all';
                }
                $status = $type === 'daily_finance' ? 'all' : (string) $request->get('status', 'all');

                // Sama dengan layar: saldo buku utuh bersaldo awal,
                // filter hanya memilih baris yang diekspor.
                $saldoBukuAwal = $this->saldoBukuAwal($startDate);
                $bookRows = DB::query()->fromSub($this->buildOverallRowsQuery($startDate, $endExclusive), 'rows');
                $rowsWithBalance = DB::query()->fromSub($bookRows, 'book_rows')
                    ->selectRaw('event_at, source, reference, description, flow, amount, status')
                    ->selectRaw("? + SUM(CASE WHEN flow = 'in' THEN amount WHEN flow = 'out' THEN -amount ELSE 0 END) OVER (ORDER BY event_at ASC, reference ASC, source_id ASC) as running_balance", [$saldoBukuAwal]);

                $finalRows = DB::query()->fromSub($rowsWithBalance, 'final_rows');
                if ($source !== 'all') {
                    $finalRows->where('source', $source);
                }
                if ($status !== 'all') {
                    $finalRows->where('status', $status);
                }

                $rows = $finalRows
                    ->orderByDesc('event_at')->orderByDesc('reference')->cursor();

                CsvExport::row($file, ['Tanggal', 'Sumber', 'Referensi', 'Keterangan', 'Arus', 'Nominal', 'Status', 'Status Label', 'Saldo Buku Penerimaan']);
                foreach ($rows as $row) {
                    CsvExport::row($file, [
                        $row->event_at ?? '-',
                        self::REPORT_SOURCE_LABELS[$row->source] ?? $row->source ?? '-',
                        $row->reference ?? '-',
                        $row->description ?? '-',
                        $row->flow ?? '-',
                        (int) ($row->amount ?? 0),
                        $row->status ?? '-',
                        $this->formatReportStatus($row->status ?? null),
                        (int) ($row->running_balance ?? 0),
                    ]);
                }
            }

            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }
}
