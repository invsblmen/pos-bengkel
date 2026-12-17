<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Reports\FinancialReportDefinitions;
use App\Models\CashTransaction;
use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartSale;
use App\Models\ServiceOrder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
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

    public function overall(Request $request)
    {
        $today = $this->jakartaToday();
        $startDate = $this->parseReportDate($request->get('start_date'), $today->copy()->firstOfMonth());
        $endDate = $this->parseReportDate($request->get('end_date'), $today);
        $endExclusive = $endDate->copy()->addDay();
        $source = $request->get('source', 'all');
        if (! in_array($source, ['all', 'service_order', 'part_sale', 'part_purchase', 'cash_transaction'], true)) {
            $source = 'all';
        }
        $status = (string) $request->get('status', 'all');
        $perPage = max(10, min((int) $request->get('per_page', 20), 100));
        $currentPage = max(1, (int) $request->get('page', 1));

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

        return inertia('Dashboard/Reports/Overall', [
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
                'source' => $source,
                'status' => $status,
                'per_page' => $perPage,
            ],
            'statusOptions' => $statusOptions,
            'statusSummary' => $statusSummary,
            'summary' => [
                // Pendapatan: grand_total selesai/diserahkan periode itu.
                'pendapatan_service' => $pendapatan['service'],
                'pendapatan_part' => $pendapatan['part'],
                'pendapatan' => $pendapatan['total'],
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
                'penerimaan_lama_tak_terperinci' => $this->penerimaanLamaTakTerperinci(),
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
            'transactions' => $paginatedTransactions,
        ]);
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
        $selectedDate = $this->parseReportDate($request->get('date'), $this->jakartaToday());
        $startDate = $selectedDate->copy()->startOfDay();
        $endExclusive = $startDate->copy()->addDay();
        $perPage = max(10, min((int) $request->get('per_page', 50), 100));
        $currentPage = max(1, (int) $request->get('page', 1));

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

        return inertia('Dashboard/Reports/DailyFinance', [
            'filters' => [
                'date' => $selectedDate->format('Y-m-d'),
                'per_page' => $perPage,
            ],
            'summary' => [
                'pendapatan' => $pendapatan['total'],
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
                'kas_manual_masuk' => $kasManual['masuk'],
                'kas_manual_keluar' => $kasManual['keluar'],
                'penerimaan_lama_tak_terperinci' => $this->penerimaanLamaTakTerperinci(),
                'saldo_laci_fisik' => $this->saldoLaciFisik(),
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
            'sourceSummary' => $sourceSummary,
            'transactions' => $paginatedTransactions,
        ]);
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
            ->whereRaw('COALESCE(cash_transactions.happened_at, cash_transactions.created_at) >= ?', [$startDate])
            ->whereRaw('COALESCE(cash_transactions.happened_at, cash_transactions.created_at) < ?', [$endExclusive])
            ->selectRaw("COALESCE(cash_transactions.happened_at, cash_transactions.created_at) as event_at, 'cash_transaction' as source, cash_transactions.id as source_id, {$this->cashReferenceExpression()} as reference, cash_transactions.description as description, CASE WHEN cash_transactions.transaction_type = 'income' THEN 'in' WHEN cash_transactions.transaction_type IN ('expense','change_given') THEN 'out' ELSE 'neutral' END as flow, cash_transactions.amount as amount, cash_transactions.transaction_type as status");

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
            ->whereRaw('COALESCE(happened_at, created_at) >= ?', [$startDate])
            ->whereRaw('COALESCE(happened_at, created_at) < ?', [$endExclusive]);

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
        $startDate = $this->parseReportDate($request->get('start_date'), $today->copy()->firstOfMonth());
        $endDate = $this->parseReportDate($request->get('end_date'), $today);
        $endExclusive = $endDate->copy()->addDay();
        $period = $request->get('period', 'daily');

        $finishedAt = $this->serviceRevenueAtExpression('service_orders');
        $grandTotal = $this->grandTotalExpression('service_orders', 'total');

        $baseQuery = ServiceOrder::query()
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->selectRaw("{$finishedAt} as event_at, {$grandTotal} as revenue_amount, COALESCE(labor_cost, 0) as labor_cost, COALESCE(material_cost, 0) as material_cost");

        $query = DB::query()->fromSub($baseQuery, 'service_order_rows');
        $aggregates = 'COUNT(*) as count, COALESCE(SUM(revenue_amount), 0) as revenue, '
            . 'COALESCE(SUM(labor_cost), 0) as labor_cost, COALESCE(SUM(material_cost), 0) as material_cost, '
            . 'COALESCE(SUM(labor_cost), 0) as nilai_jual_jasa, COALESCE(SUM(material_cost), 0) as nilai_jual_part';

        if ($period === 'weekly') {
            $year = $this->datePartExpression('year', 'event_at');
            $week = $this->datePartExpression('week', 'event_at');
            $data = $query->selectRaw("{$year} as year, {$week} as week, {$aggregates}")
                ->groupByRaw("{$year}, {$week}")->orderBy('year')->orderBy('week')->get();
        } elseif ($period === 'monthly') {
            $year = $this->datePartExpression('year', 'event_at');
            $month = $this->datePartExpression('month', 'event_at');
            $data = $query->selectRaw("{$year} as year, {$month} as month, {$aggregates}")
                ->groupByRaw("{$year}, {$month}")->orderBy('year')->orderBy('month')->get();
        } else {
            $period = 'daily';
            $data = $query->selectRaw("DATE(event_at) as date, {$aggregates}")
                ->groupByRaw('DATE(event_at)')->orderBy('date')->get();
        }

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

    public function mechanicProductivity(Request $request)
    {
        [$startDate, $endDate, $endExclusive] = $this->mechanicPeriod($request);

        $mechanics = $this->getMechanicAggregates($startDate, $endExclusive)
            ->map(fn ($mechanic) => [
                'id' => $mechanic->id,
                'name' => $mechanic->name,
                'specialty' => is_array($mechanic->specialization)
                    ? implode(', ', $mechanic->specialization)
                    : ($mechanic->specialization ?? '-'),
                'total_orders' => (int) $mechanic->total_orders,
                'total_revenue' => (int) $mechanic->total_revenue,
                'service_revenue' => (int) $mechanic->service_revenue,
                'total_auto_discount' => (int) $mechanic->total_auto_discount,
                'total_incentive' => (int) $mechanic->total_incentive,
                'estimated_work_minutes' => (int) $mechanic->estimated_work_minutes,
                'standard_minutes' => (int) $mechanic->estimated_work_minutes,
                'standard_minutes_snapshot' => (int) $mechanic->snapshot_minutes,
                'mechanic_rate_snapshot' => $mechanic->mechanic_rate_snapshot,
                'hourly_rate' => (int) $mechanic->hourly_rate,
                'base_salary' => (int) $mechanic->base_salary,
                'total_salary' => (int) $mechanic->base_salary + (int) $mechanic->total_incentive,
                'total_labor_cost' => (int) $mechanic->total_labor_cost,
                'total_material_cost' => (int) $mechanic->total_material_cost,
                'nilai_jual_jasa' => (int) $mechanic->total_labor_cost,
                'nilai_jual_part' => (int) $mechanic->total_material_cost,
                'estimasi_lama' => (bool) $mechanic->estimasi_lama,
                'snapshot_orders' => (int) $mechanic->snapshot_orders,
                'legacy_orders' => (int) $mechanic->legacy_orders,
                'average_order_value' => $mechanic->total_orders > 0
                    ? (int) round($mechanic->total_revenue / $mechanic->total_orders)
                    : 0,
            ])
            ->sortByDesc('total_revenue')->values();

        return inertia('Dashboard/Reports/MechanicProductivity', [
            'mechanics' => $mechanics,
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
            ],
            'summary' => [
                'total_mechanics' => $mechanics->count(),
                'total_revenue' => $mechanics->sum('total_revenue'),
                'total_orders' => $mechanics->sum('total_orders'),
                'total_incentive' => $mechanics->sum('total_incentive'),
                'total_salary' => $mechanics->sum('total_salary'),
                'definisi' => $this->mechanicDefinition(),
            ],
        ]);
    }

    public function mechanicPayroll(Request $request)
    {
        [$startDate, $endDate, $endExclusive] = $this->mechanicPeriod($request);

        $mechanics = $this->getMechanicAggregates($startDate, $endExclusive)
            ->map(fn ($mechanic) => [
                'id' => $mechanic->id,
                'name' => $mechanic->name,
                'employee_number' => $mechanic->employee_number,
                'total_orders' => (int) $mechanic->total_orders,
                'service_count' => (int) $mechanic->service_count,
                'estimated_work_minutes' => (int) $mechanic->estimated_work_minutes,
                'standard_minutes' => (int) $mechanic->estimated_work_minutes,
                'standard_minutes_snapshot' => (int) $mechanic->snapshot_minutes,
                'mechanic_rate_snapshot' => $mechanic->mechanic_rate_snapshot,
                'hourly_rate' => (int) $mechanic->hourly_rate,
                'base_salary' => (int) $mechanic->base_salary,
                'incentive_amount' => (int) $mechanic->total_incentive,
                'take_home_pay' => (int) $mechanic->base_salary + (int) $mechanic->total_incentive,
                'estimasi_lama' => (bool) $mechanic->estimasi_lama,
                'snapshot_orders' => (int) $mechanic->snapshot_orders,
                'legacy_orders' => (int) $mechanic->legacy_orders,
            ])
            ->sortByDesc('take_home_pay')->values();

        return inertia('Dashboard/Reports/MechanicPayroll', [
            'mechanics' => $mechanics,
            'filters' => [
                'start_date' => $startDate->format('Y-m-d'),
                'end_date' => $endDate->format('Y-m-d'),
            ],
            'summary' => [
                'total_mechanics' => $mechanics->count(),
                'total_base_salary' => $mechanics->sum('base_salary'),
                'total_incentive' => $mechanics->sum('incentive_amount'),
                'total_take_home_pay' => $mechanics->sum('take_home_pay'),
                'definisi' => $this->mechanicDefinition(),
            ],
        ]);
    }

    private function mechanicPeriod(Request $request): array
    {
        $today = $this->jakartaToday();
        $startDate = $this->parseReportDate($request->get('start_date'), $today->copy()->firstOfMonth());
        $endDate = $this->parseReportDate($request->get('end_date'), $today);

        return [$startDate, $endDate, $endDate->copy()->addDay()];
    }

    private function mechanicDefinition(): string
    {
        return 'Periode tanggal siap diambil order siap diambil/selesai. Gaji pokok dari menit standar dan tarif yang dikunci saat order siap diambil (standard_minutes_snapshot dan mechanic_rate_snapshot); order lama tanpa snapshot ditandai estimasi_lama dan dihitung dari master saat ini. Insentif dari detail order. Order lama tanpa mekanik tampil sebagai Tanpa Mekanik agar tidak hilang dari laporan.';
    }

    /**
     * Agregat mekanik per tanggal siap diambil. Snapshot per order
     * dipakai bila ada; order tanpa snapshot adalah estimasi lama dari
     * master (est_time_minutes layanan dan hourly_rate mekanik kini).
     */
    private function getMechanicAggregates(Carbon $startDate, Carbon $endExclusive)
    {
        $hasSnapshot = Schema::hasColumn('service_orders', 'standard_minutes_snapshot')
            && Schema::hasColumn('service_orders', 'mechanic_rate_snapshot');
        $finishedAt = $this->serviceRevenueAtExpression('service_orders');

        $orders = DB::table('service_orders')
            ->whereNull('deleted_at')
            ->whereIn('status', $this->serviceRevenueStatuses())
            ->whereRaw("{$finishedAt} >= ?", [$startDate])
            ->whereRaw("{$finishedAt} < ?", [$endExclusive])
            ->select([
                'id', 'mechanic_id', 'labor_cost', 'material_cost',
            ])
            ->selectRaw($this->grandTotalExpression('service_orders', 'total') . ' as revenue')
            ->selectRaw($hasSnapshot
                ? 'standard_minutes_snapshot, mechanic_rate_snapshot'
                : 'NULL as standard_minutes_snapshot, NULL as mechanic_rate_snapshot')
            ->get();

        $detailsByOrder = DB::table('service_order_details as sod')
            ->join('service_orders as so', 'sod.service_order_id', '=', 'so.id')
            ->leftJoin('services as s', 'sod.service_id', '=', 's.id')
            ->whereNull('so.deleted_at')
            ->whereIn('so.status', $this->serviceRevenueStatuses())
            ->whereNotNull('sod.service_id')
            ->whereRaw($this->serviceRevenueAtExpression('so') . ' >= ?', [$startDate])
            ->whereRaw($this->serviceRevenueAtExpression('so') . ' < ?', [$endExclusive])
            ->groupBy('sod.service_order_id')
            ->selectRaw('sod.service_order_id')
            ->selectRaw('COUNT(*) as service_count')
            ->selectRaw('COALESCE(SUM(s.est_time_minutes), 0) as master_minutes')
            ->selectRaw('COALESCE(SUM(sod.final_amount), 0) as service_revenue')
            ->selectRaw('COALESCE(SUM(sod.auto_discount_amount), 0) as total_auto_discount')
            ->selectRaw('COALESCE(SUM(sod.incentive_amount), 0) as total_incentive')
            ->get()->keyBy('service_order_id');

        $byMechanic = [];
        foreach ($orders as $order) {
            // 0 adalah ember Tanpa Mekanik untuk order lama.
            $mechanicId = (int) ($order->mechanic_id ?? 0);
            $byMechanic[$mechanicId] ??= [
                'total_orders' => 0, 'total_revenue' => 0,
                'total_labor_cost' => 0, 'total_material_cost' => 0,
                'service_count' => 0, 'service_revenue' => 0,
                'total_auto_discount' => 0, 'total_incentive' => 0,
                'estimated_work_minutes' => 0, 'snapshot_minutes' => 0,
                'base_salary' => 0, 'snapshot_orders' => 0, 'legacy_orders' => 0,
                'mechanic_rate_snapshot' => null,
            ];
            $agg = &$byMechanic[$mechanicId];
            $detail = $detailsByOrder->get($order->id);

            $agg['total_orders']++;
            $agg['total_revenue'] += (int) $order->revenue;
            $agg['total_labor_cost'] += (int) ($order->labor_cost ?? 0);
            $agg['total_material_cost'] += (int) ($order->material_cost ?? 0);
            $agg['service_count'] += (int) ($detail->service_count ?? 0);
            $agg['service_revenue'] += (int) ($detail->service_revenue ?? 0);
            $agg['total_auto_discount'] += (int) ($detail->total_auto_discount ?? 0);
            $agg['total_incentive'] += (int) ($detail->total_incentive ?? 0);

            if ($order->standard_minutes_snapshot !== null) {
                $minutes = (int) $order->standard_minutes_snapshot;
                $agg['snapshot_orders']++;
                $agg['snapshot_minutes'] += $minutes;
                $agg['estimated_work_minutes'] += $minutes;
                if ($order->mechanic_rate_snapshot !== null) {
                    $agg['base_salary'] += (int) round(($minutes / 60) * (int) $order->mechanic_rate_snapshot);
                    $agg['mechanic_rate_snapshot'] = max(
                        $agg['mechanic_rate_snapshot'] ?? 0,
                        (int) $order->mechanic_rate_snapshot,
                    );
                }
            } else {
                // Tarif master diterapkan sesudah mekanik dimuat.
                $agg['legacy_orders']++;
                $agg['estimated_work_minutes'] += (int) ($detail->master_minutes ?? 0);
                $agg['legacy_minutes'] = ($agg['legacy_minutes'] ?? 0) + (int) ($detail->master_minutes ?? 0);
            }
            unset($agg);
        }

        $mechanics = Mechanic::query()->get();
        if (isset($byMechanic[0])) {
            $tanpaMekanik = new Mechanic(['name' => 'Tanpa Mekanik']);
            $tanpaMekanik->id = 0;
            $tanpaMekanik->employee_number = null;
            $tanpaMekanik->hourly_rate = 0;
            $tanpaMekanik->specialization = null;
            $mechanics->push($tanpaMekanik);
        }

        return $mechanics->map(function ($mechanic) use ($byMechanic) {
            $agg = $byMechanic[$mechanic->id] ?? [
                'total_orders' => 0, 'total_revenue' => 0,
                'total_labor_cost' => 0, 'total_material_cost' => 0,
                'service_count' => 0, 'service_revenue' => 0,
                'total_auto_discount' => 0, 'total_incentive' => 0,
                'estimated_work_minutes' => 0, 'snapshot_minutes' => 0,
                'base_salary' => 0, 'snapshot_orders' => 0, 'legacy_orders' => 0,
                'mechanic_rate_snapshot' => null, 'legacy_minutes' => 0,
            ];
            $agg['base_salary'] += (int) round(
                (($agg['legacy_minutes'] ?? 0) / 60) * (int) ($mechanic->hourly_rate ?? 0)
            );

            foreach ($agg as $key => $value) {
                $mechanic->{$key} = $value;
            }
            $mechanic->estimasi_lama = $agg['legacy_orders'] > 0;

            return $mechanic;
        });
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

    private function datePartExpression(string $part, string $column): string
    {
        if ($this->isSqlite()) {
            $format = match ($part) {
                'year' => '%Y',
                'month' => '%m',
                'week' => '%W',
                default => '%Y',
            };

            return "CAST(strftime('{$format}', {$column}) AS INTEGER)";
        }

        return match ($part) {
            'year' => "YEAR({$column})",
            'month' => "MONTH({$column})",
            'week' => "WEEK({$column})",
            default => "YEAR({$column})",
        };
    }

    private function isSqlite(): bool
    {
        return DB::connection()->getDriverName() === 'sqlite';
    }

    public function partsInventory(Request $request)
    {
        $validated = $request->validate([
            'status' => 'nullable|in:all,low',
            'part_id' => 'nullable|integer|exists:parts,id',
        ]);
        $status = $validated['status'] ?? 'all';
        $partId = $validated['part_id'] ?? null;
        // Stok rendah mengikuti stok minimal master (0 = tanpa batas),
        // sama dengan daftar sparepart dan notifikasi stok minimal.
        $lowStock = fn ($query) => $query->where('minimal_stock', '>', 0)->whereColumn('stock', '<=', 'minimal_stock');

        $summaryQuery = Part::query();
        $summary = [
            'total_parts' => (clone $summaryQuery)->count(),
            'total_stock_value' => (int) (clone $summaryQuery)->sum(DB::raw('stock * sell_price')),
            'low_stock_items' => $lowStock(clone $summaryQuery)->count(),
        ];

        $parts = Part::query()
            ->with('category:id,name')
            ->select(['id', 'name', 'part_category_id', 'stock', 'minimal_stock', 'sell_price'])
            ->when($status === 'low', $lowStock)
            ->when($partId, fn ($query) => $query->whereKey($partId))
            ->orderBy('name')
            ->paginate(25)
            ->withQueryString()
            ->through(fn ($part) => [
                'id' => $part->id,
                'name' => $part->name,
                'category' => $part->category?->name,
                'stock' => $part->stock,
                'minimal_stock' => (int) ($part->minimal_stock ?? 0),
                'price' => $part->sell_price,
                'stock_value' => ($part->stock ?? 0) * ($part->sell_price ?? 0),
                'status' => ($part->minimal_stock ?? 0) > 0 && $part->stock <= $part->minimal_stock ? 'low' : 'good',
            ]);

        return inertia('Dashboard/Reports/PartsInventory', [
            'parts' => $parts,
            'selectedPart' => $partId
                ? Part::query()->find($partId, ['id', 'name', 'part_number', 'local_code', 'stock'])
                : null,
            'filters' => ['status' => $status, 'part_id' => $partId],
            'summary' => $summary,
        ]);
    }

    /**
     * Tertunggak definisi baru, dengan uang muka dan utang supplier
     * terpisah di props.
     */
    public function outstandingPayments(Request $request)
    {
        $remaining = $this->remainingExpression('service_orders', 'total');

        $orders = ServiceOrder::query()
            ->whereIn('status', ['ready_to_pickup', 'completed'])
            ->whereRaw("{$remaining} > 0")
            ->with('customer', 'vehicle')
            ->select('service_orders.*')
            ->selectRaw("{$remaining} as outstanding_amount")
            ->orderByDesc('created_at')
            ->paginate(20);

        $orders->getCollection()->transform(function ($order) {
            $daysOutstanding = Carbon::parse($order->created_at)->diffInDays(now('Asia/Jakarta'), false);

            return [
                'id' => $order->id,
                'source' => 'service_order',
                'order_number' => $order->order_number,
                'customer_name' => $order->customer?->name,
                'vehicle_plate' => $order->vehicle?->plate_number,
                'total' => $order->total,
                'grand_total' => $order->grand_total,
                'paid_amount' => (int) ($order->paid_amount ?? 0),
                'remaining_amount' => (int) $order->outstanding_amount,
                'outstanding_amount' => (int) $order->outstanding_amount,
                'payment_status' => ((int) ($order->paid_amount ?? 0) > 0) ? 'partial' : 'unpaid',
                'labor_cost' => $order->labor_cost ?? 0,
                'material_cost' => $order->material_cost ?? 0,
                'status' => $order->status,
                'status_label' => $this->formatReportStatus($order->status),
                'days_outstanding' => max(0, (int) floor($daysOutstanding)),
                'created_at' => $order->created_at,
            ];
        });

        $partRemaining = $this->remainingExpression('part_sales', 'subtotal');
        $partSales = PartSale::query()
            ->whereIn('status', ['ready_to_notify', 'waiting_pickup', 'completed'])
            ->whereRaw("{$partRemaining} > 0")
            ->with('customer')
            ->select('part_sales.*')
            ->selectRaw("{$partRemaining} as outstanding_amount")
            ->orderByDesc('created_at')
            ->paginate(20, ['*'], 'part_page')
            ->withQueryString();
        $partSales->getCollection()->transform(fn ($sale) => [
            'id' => $sale->id,
            'source' => 'part_sale',
            'sale_number' => $sale->sale_number,
            'customer_name' => $sale->customer?->name,
            'grand_total' => $sale->grand_total,
            'paid_amount' => (int) ($sale->paid_amount ?? 0),
            'remaining_amount' => (int) $sale->outstanding_amount,
            'outstanding_amount' => (int) $sale->outstanding_amount,
            'payment_status' => ((int) ($sale->paid_amount ?? 0) > 0) ? 'partial' : 'unpaid',
            'status' => $sale->status,
            'status_label' => $this->formatReportStatus($sale->status),
            'days_outstanding' => max(0, (int) floor(Carbon::parse($sale->created_at)->diffInDays(now('Asia/Jakarta'), false))),
            'created_at' => $sale->created_at,
        ]);

        $tertunggak = $this->tertunggakSummary();

        return inertia('Dashboard/Reports/OutstandingPayments', [
            'orders' => $orders,
            'partSales' => $partSales,
            'summary' => [
                'total_outstanding' => $tertunggak['total'],
                'count_outstanding' => $tertunggak['count'],
                'tertunggak' => $tertunggak,
                'uang_muka' => $this->uangMukaSummary(),
                'utang_supplier' => $this->utangSupplierSummary(),
                'definisi' => $this->definisiKeuangan(),
            ],
        ]);
    }

    public function exportCsv(Request $request)
    {
        $type = $request->get('type', 'revenue');
        $today = $this->jakartaToday();
        $startDate = $this->parseReportDate($request->get('start_date'), $today->copy()->firstOfMonth());
        $endDate = $this->parseReportDate($request->get('end_date'), $today);
        $endExclusive = $endDate->copy()->addDay();

        $filename = $type . '_report_' . now('Asia/Jakarta')->format('Y-m-d_His') . '.csv';
        $headers = [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=$filename",
        ];

        $callback = function () use ($request, $type, $startDate, $endExclusive) {
            $file = fopen('php://output', 'w');

            if ($type === 'revenue') {
                fputcsv($file, ['Tanggal Siap Diambil', 'Jumlah Pesanan', 'Pendapatan (Grand Total)', 'Nilai Jual Jasa', 'Nilai Jual Part']);
                $finishedAt = $this->serviceRevenueAtExpression('service_orders');
                $data = ServiceOrder::whereIn('status', $this->serviceRevenueStatuses())
                    ->whereRaw("{$finishedAt} >= ?", [$startDate])
                    ->whereRaw("{$finishedAt} < ?", [$endExclusive])
                    ->selectRaw("DATE({$finishedAt}) as date, COUNT(*) as count, "
                        . 'SUM(' . $this->grandTotalExpression('service_orders', 'total') . ') as revenue, '
                        . 'SUM(COALESCE(labor_cost, 0)) as labor_cost, SUM(COALESCE(material_cost, 0)) as material_cost')
                    ->groupByRaw("DATE({$finishedAt})")
                    ->orderBy('date')
                    ->get();

                foreach ($data as $row) {
                    fputcsv($file, [$row->date, $row->count, $row->revenue, $row->labor_cost, $row->material_cost]);
                }
            } elseif ($type === 'mechanic_productivity' || $type === 'mechanic_payroll') {
                $payroll = $type === 'mechanic_payroll';
                fputcsv($file, $payroll
                    ? ['Mekanik', 'No Pegawai', 'Total Order', 'Jumlah Layanan', 'Menit Standar', 'Tarif per Jam', 'Gaji Pokok', 'Insentif', 'Take Home Pay', 'Estimasi Lama']
                    : ['Mekanik', 'Total Order', 'Total Pendapatan', 'Auto Diskon', 'Insentif', 'Menit Standar', 'Tarif per Jam', 'Gaji Pokok', 'Total Gaji', 'Estimasi Lama']);

                foreach ($this->getMechanicAggregates($startDate, $endExclusive) as $mechanic) {
                    $baseSalary = (int) $mechanic->base_salary;
                    $incentive = (int) $mechanic->total_incentive;
                    $rate = $mechanic->mechanic_rate_snapshot ?? (int) $mechanic->hourly_rate;
                    $estimasi = $mechanic->estimasi_lama ? 'Ya' : 'Tidak';

                    fputcsv($file, $payroll
                        ? [$mechanic->name, $mechanic->employee_number, (int) $mechanic->total_orders,
                            (int) $mechanic->service_count, (int) $mechanic->estimated_work_minutes,
                            $rate, $baseSalary, $incentive, $baseSalary + $incentive, $estimasi]
                        : [$mechanic->name, (int) $mechanic->total_orders, (int) $mechanic->total_revenue,
                            (int) $mechanic->total_auto_discount, $incentive,
                            (int) $mechanic->estimated_work_minutes, $rate, $baseSalary,
                            $baseSalary + $incentive, $estimasi]);
                }
            } elseif ($type === 'overall') {
                $source = $request->get('source', 'all');
                if (! in_array($source, ['all', 'service_order', 'part_sale', 'part_purchase', 'cash_transaction'], true)) {
                    $source = 'all';
                }
                $status = (string) $request->get('status', 'all');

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

                fputcsv($file, ['Tanggal', 'Sumber', 'Referensi', 'Keterangan', 'Arus', 'Nominal', 'Status', 'Status Label', 'Saldo Buku Penerimaan']);
                foreach ($rows as $row) {
                    fputcsv($file, [
                        $row->event_at ?? '-',
                        $row->source ?? '-',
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
