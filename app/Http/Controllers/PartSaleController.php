<?php

namespace App\Http\Controllers;

use App\Events\PartSaleCreated;
use App\Models\BusinessProfile;
use App\Models\CashDenomination;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartSalesOrder;
use App\Models\Part;
use App\Models\Customer;
use App\Models\Service;
use App\Models\ServiceOrder;
use App\Models\WarrantyRegistration;
use App\Services\AuditLogger;
use App\Services\CashChangeSuggestionService;
use App\Services\PaymentRecordingService;
use App\Services\DiscountTaxService;
use App\Services\FIFOCostingService;
use App\Services\PartSaleWaitingStockService;
use App\Services\VoucherService;
use App\Services\VoucherApplier;
use App\Services\WarrantyRegistrationService;
use App\Services\WhatsAppMessageService;
use App\Support\DispatchesBroadcastSafely;
use App\Support\CsvExport;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class PartSaleController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    private function payments(): PaymentRecordingService
    {
        return app(PaymentRecordingService::class);
    }

    private function waitingStock(): PartSaleWaitingStockService
    {
        return app(PartSaleWaitingStockService::class);
    }

    private function saleValidationMessages(): array
    {
        return [
            'customer_id.exists' => 'Pelanggan yang dipilih tidak ditemukan.',
            'sale_date.required' => 'Tanggal penjualan wajib diisi.',
            'sale_date.date' => 'Tanggal penjualan tidak valid.',
            'items.required' => 'Tambahkan minimal satu item sparepart.',
            'items.min' => 'Tambahkan minimal satu item sparepart.',
            'items.*.part_id.required' => 'Sparepart pada setiap baris wajib dipilih.',
            'items.*.part_id.exists' => 'Sparepart pada salah satu baris tidak ditemukan.',
            'items.*.quantity.required' => 'Jumlah setiap item wajib diisi.',
            'items.*.quantity.integer' => 'Jumlah item harus bilangan bulat.',
            'items.*.quantity.min' => 'Jumlah item minimal 1.',
            'items.*.unit_price.required' => 'Harga jual setiap item wajib diisi.',
            'items.*.unit_price.min' => 'Harga jual tidak boleh negatif.',
            'items.*.warranty_period_days.max' => 'Garansi maksimal 3650 hari.',
            'applied_amount.min' => 'Pembayaran tidak boleh negatif.',
            'status.in' => 'Status penjualan tidak valid.',
        ];
    }

    // Draf murni tanpa uang; pembeli umum hanya penjualan langsung
    // lunas tanpa garansi. Kredit, pemesanan, garansi wajib pelanggan.
    private function assertDraftAndWalkIn(Request $request, string $status, ?int $grandTotal = null, ?PartSale $sale = null): void
    {
        $applied = (int) ($request->applied_amount ?? $request->paid_amount ?? 0);
        if ($status === PartSale::STATUS_DRAFT && ($applied > 0 || (int) ($sale->paid_amount ?? 0) > 0)) {
            throw ValidationException::withMessages([
                'applied_amount' => 'Draf murni tidak menerima DP. Kosongkan pembayaran, atau simpan sebagai Pemesanan.',
            ]);
        }
        if ($request->filled('customer_id')) {
            return;
        }
        $hasWarranty = collect($request->items ?? [])->contains(function ($item) {
            if ((int) ($item['warranty_period_days'] ?? 0) > 0) return true;
            $part = Part::find($item['part_id'] ?? null);
            return $part && $part->has_warranty && (int) ($part->warranty_duration_days ?? 0) > 0;
        });
        if ($status === PartSale::STATUS_WAITING_STOCK || $hasWarranty
            || ($grandTotal !== null && max($applied, (int) ($sale->paid_amount ?? 0)) < $grandTotal)) {
            throw ValidationException::withMessages([
                'customer_id' => 'Pembeli umum hanya untuk penjualan langsung yang lunas tanpa garansi. Pilih pelanggan untuk kredit, pemesanan, atau garansi.',
            ]);
        }
    }

    /**
     * Antrean lama yang bisa dipenuhi didahulukan sebelum penjualan
     * baru atau perubahan status mengambil stok yang sama.
     */
    private function fulfillWaitingQueueFirst(array $partIds, ?int $excludeSaleId = null): void
    {
        $this->waitingStock()->fulfillQueue($partIds, $excludeSaleId, true);
    }

    protected $discountTaxService;
    protected $cashChangeSuggestionService;
    protected $warrantyRegistrationService;
    protected $voucherService;

    public function __construct(
        DiscountTaxService $discountTaxService,
        CashChangeSuggestionService $cashChangeSuggestionService,
        WarrantyRegistrationService $warrantyRegistrationService,
        VoucherService $voucherService,
        VoucherApplier $voucherApplier
    )
    {
        $this->discountTaxService = $discountTaxService;
        $this->cashChangeSuggestionService = $cashChangeSuggestionService;
        $this->warrantyRegistrationService = $warrantyRegistrationService;
        $this->voucherService = $voucherService;
        $this->voucherApplier = $voucherApplier;
    }

    public function index(Request $request)
    {
        // GET daftar tidak mengubah antrean/stok. Pemenuhan antrean
        // dipicu terima pembelian dan perubahan status penjualan.
        $query = PartSale::query()
            ->select(['id', 'sale_number', 'customer_id', 'sale_date', 'subtotal', 'discount_amount', 'voucher_code', 'voucher_discount_amount', 'tax_amount', 'rounding_adjustment', 'grand_total', 'payment_method', 'paid_amount', 'remaining_amount', 'payment_status', 'transfer_destination', 'status', 'notes', 'created_by', 'delivered_at', 'cancellation_reason', 'created_at', 'updated_at'])
            ->with(['customer:id,name,phone', 'details' => fn ($q) => $q->select('id', 'part_sale_id', 'part_id', 'quantity', 'reserved_quantity', 'returned_quantity')->with('part:id,name')])
            ->withCount('details');

        if ($request->filled('status')) {
            if ($request->status === 'ready_or_waiting_pickup') {
                $query->whereIn('status', [PartSale::STATUS_READY_TO_NOTIFY, PartSale::STATUS_WAITING_PICKUP]);
            } else {
                $query->where('status', $request->status);
            }
        }
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }
        if ($request->filled('customer_id')) {
            $query->where('customer_id', $request->customer_id);
        }
        if ($request->filled('date_from')) {
            $query->whereDate('sale_date', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('sale_date', '<=', $request->date_to);
        }
        if ($request->filled('search')) {
            $search = trim((string) $request->search);
            $query->where(function ($sub) use ($search) {
                $sub->where('sale_number', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($customer) => $customer
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%"))
                    ->orWhereHas('details.part', fn ($part) => $part
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('part_number', 'like', "%{$search}%")
                        ->orWhere('local_code', 'like', "%{$search}%"));
            });
        }

        // Antrean tindakan tertua dulu, riwayat final terbaru dulu.
        $sales = $query
            ->orderByRaw("CASE status WHEN 'waiting_stock' THEN 0 WHEN 'ready_to_notify' THEN 1 WHEN 'waiting_pickup' THEN 2 WHEN 'draft' THEN 3 WHEN 'confirmed' THEN 4 ELSE 5 END")
            ->orderByRaw("CASE WHEN status IN ('completed', 'cancelled') THEN created_at END DESC")
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(in_array((int) $request->input('per_page'), [10, 15, 25, 50], true) ? (int) $request->input('per_page') : 15)
            ->withQueryString();
        $sales->getCollection()->transform(function (PartSale $sale) {
            $names = $sale->details->map(fn ($detail) => $detail->part?->name)->filter()->values();
            $sale->setAttribute('items_count', (int) $sale->details_count);
            $sale->setAttribute('items_summary', $names->take(2)->implode(', ') . ($names->count() > 2 ? ' +' . ($names->count() - 2) . ' item lain' : ''));
            $sale->setAttribute('reserved_quantity', (int) $sale->details->sum('reserved_quantity'));
            $sale->setAttribute('ordered_quantity', (int) $sale->details->sum('quantity'));
            $sale->setAttribute('waiting_age_days', $sale->status === PartSale::STATUS_WAITING_STOCK && $sale->created_at
                ? (int) $sale->created_at->diffInDays(now()) : null);
            $sale->unsetRelation('details');

            return $sale;
        });

        $user = $request->user();

        return Inertia::render('Dashboard/Parts/Sales/Index', [
            'sales' => $sales,
            'queue' => [
                'waiting_stock' => PartSale::where('status', PartSale::STATUS_WAITING_STOCK)->count(),
                'ready_to_notify' => PartSale::where('status', PartSale::STATUS_READY_TO_NOTIFY)->count(),
                'waiting_pickup' => PartSale::where('status', PartSale::STATUS_WAITING_PICKUP)->count(),
            ],
            'can' => [
                'create' => $user->can('part-sales-create'),
                'edit' => $user->can('part-sales-edit'),
                'delete' => $user->can('part-sales-delete'),
                'show' => $user->can('part-sales-show'),
            ],
            'filters' => $request->only(['status', 'payment_status', 'customer_id', 'search', 'date_from', 'date_to', 'per_page']),
        ]);
    }

    public function export(Request $request)
    {
        $query = PartSale::query()->with('customer:id,name');
        if ($request->filled('status')) $query->where('status', $request->status);
        if ($request->filled('payment_status')) $query->where('payment_status', $request->payment_status);
        if ($request->filled('customer_id')) $query->where('customer_id', $request->customer_id);
        if ($request->filled('date_from')) $query->whereDate('sale_date', '>=', $request->date_from);
        if ($request->filled('date_to')) $query->whereDate('sale_date', '<=', $request->date_to);
        if ($request->filled('search')) {
            $search = trim((string) $request->search);
            $query->where(fn ($sub) => $sub->where('sale_number', 'like', "%{$search}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"))
                ->orWhereHas('details.part', fn ($part) => $part->where('name', 'like', "%{$search}%")));
        }

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            CsvExport::bom($out);
            CsvExport::row($out, ['Nomor', 'Tanggal', 'Pelanggan', 'Status', 'Total', 'Dibayar', 'Sisa']);
            foreach ($query->orderBy('created_at')->cursor() as $sale) {
                CsvExport::row($out, [$sale->sale_number, optional($sale->sale_date)->format('Y-m-d'), $sale->customer?->name, $sale->status, (int) $sale->grand_total, (int) $sale->paid_amount, max(0, (int) $sale->grand_total - (int) $sale->paid_amount)]);
            }
            fclose($out);
        }, 'penjualan-sparepart.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    public function warranties(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $status = (string) $request->input('warranty_status', 'all');
        $sourceType = (string) $request->input('source_type', 'all');
        $itemType = (string) $request->input('item_type', 'all');
        $customerId = $request->filled('customer_id') ? (int) $request->input('customer_id') : null;
        $vehicleId = $request->filled('vehicle_id') ? (int) $request->input('vehicle_id') : null;
        $mechanicId = $request->filled('mechanic_id') ? (int) $request->input('mechanic_id') : null;
        $dateFrom = $request->input('date_from');
        $dateTo = $request->input('date_to');
        $expiringIn = (int) $request->input('expiring_in_days', 30);
        $expiringIn = max(1, min($expiringIn, 365));

        $today = now()->startOfDay();
        $expiringDate = (clone $today)->addDays($expiringIn)->endOfDay();

        $query = $this->applyUnifiedWarrantyFilters(
            WarrantyRegistration::query()->with(['customer:id,name', 'vehicle:id,plate_number,brand,model']),
            $search,
            $status,
            $sourceType,
            $itemType,
            $customerId,
            $vehicleId,
            $mechanicId,
            $dateFrom,
            $dateTo,
            $today,
            $expiringDate
        );

        $warranties = $query
            ->orderByRaw('CASE WHEN claimed_at IS NOT NULL THEN 2 WHEN warranty_end_date < ? THEN 1 ELSE 0 END ASC', [$today->toDateString()])
            ->orderBy('warranty_end_date')
            ->orderBy('id')
            ->paginate(in_array((int) $request->input('per_page'), [10, 15, 25, 50], true) ? (int) $request->input('per_page') : 15)
            ->withQueryString();

        $sourceIdsByType = [
            PartSale::class => [],
            ServiceOrder::class => [],
        ];

        foreach ($warranties->items() as $registration) {
            if (isset($sourceIdsByType[$registration->source_type])) {
                $sourceIdsByType[$registration->source_type][] = (int) $registration->source_id;
            }
        }

        $partSaleMap = PartSale::query()
            ->whereIn('id', array_values(array_unique($sourceIdsByType[PartSale::class])))
            ->with('customer:id,name')
            ->get(['id', 'sale_number', 'sale_date', 'customer_id'])
            ->keyBy('id');

        $serviceOrderMap = ServiceOrder::query()
            ->whereIn('id', array_values(array_unique($sourceIdsByType[ServiceOrder::class])))
            ->with(['customer:id,name', 'mechanic:id,name'])
            ->get(['id', 'order_number', 'customer_id', 'vehicle_id', 'mechanic_id', 'created_at'])
            ->keyBy('id');

        $warranties->getCollection()->transform(function (WarrantyRegistration $registration) use ($partSaleMap, $serviceOrderMap, $expiringIn, $today) {
            $source = null;
            if ($registration->source_type === PartSale::class) {
                $source = $partSaleMap->get((int) $registration->source_id);
            } elseif ($registration->source_type === ServiceOrder::class) {
                $source = $serviceOrderMap->get((int) $registration->source_id);
            }

            return [
                'id' => $registration->id,
                'source_type' => $registration->source_type,
                'source_id' => (int) $registration->source_id,
                'source_detail_id' => (int) $registration->source_detail_id,
                'reference_number' => $registration->source_type === PartSale::class
                    ? ($source->sale_number ?? '-')
                    : ($source->order_number ?? '-'),
                'source_date' => $registration->source_type === PartSale::class
                    ? optional($source?->sale_date)?->toDateString()
                    : optional($source?->created_at)?->toDateString(),
                'source_label' => $registration->source_type === PartSale::class ? 'Penjualan Sparepart' : 'Order Service',
                'customer_name' => $registration->customer?->name
                    ?? $source?->customer?->name
                    ?? '-',
                'vehicle_label' => $registration->vehicle
                    ? trim(($registration->vehicle->plate_number ?? '-') . ' ' . ($registration->vehicle->brand ?? '') . ' ' . ($registration->vehicle->model ?? ''))
                    : '-',
                'mechanic_name' => $registration->source_type === ServiceOrder::class
                    ? ($source?->mechanic?->name ?? '-')
                    : '-',
                'item_name' => $registration->metadata['item_name']
                    ?? $registration->metadata['part_name']
                    ?? '-',
                'item_number' => $registration->metadata['part_number'] ?? '-',
                'item_type' => $registration->warrantable_type === Service::class ? 'service' : 'part',
                'warranty_period_days' => (int) $registration->warranty_period_days,
                'warranty_start_date' => optional($registration->warranty_start_date)?->toDateString(),
                'warranty_end_date' => optional($registration->warranty_end_date)?->toDateString(),
                'quantity' => (int) ($registration->quantity ?? 1),
                'claimed_quantity' => (int) ($registration->claimed_quantity ?? ($registration->claimed_at ? ($registration->quantity ?? 1) : 0)),
                'remaining_quantity' => max(0, (int) ($registration->quantity ?? 1) - (int) ($registration->claimed_quantity ?? ($registration->claimed_at ? ($registration->quantity ?? 1) : 0))),
                'claimed_at' => optional($registration->claimed_at)?->toISOString(),
                'claim_notes' => $registration->claim_notes,
                'resolved_status' => $this->resolveUnifiedWarrantyStatus($registration, $expiringIn),
                'remaining_days' => $registration->warranty_end_date
                    ? (int) $today->diffInDays(Carbon::parse($registration->warranty_end_date)->startOfDay(), false)
                    : null,
            ];
        });

        $summaryBase = $this->applyUnifiedWarrantyFilters(
            WarrantyRegistration::query(),
            $search,
            'all',
            $sourceType,
            $itemType,
            $customerId,
            $vehicleId,
            $mechanicId,
            $dateFrom,
            $dateTo,
            $today,
            $expiringDate
        );

        $summary = [
            'all' => (clone $summaryBase)->count(),
            'active' => (clone $summaryBase)
                ->whereNull('claimed_at')
                ->whereDate('warranty_end_date', '>=', $today)
                ->count(),
            'expiring' => (clone $summaryBase)
                ->whereNull('claimed_at')
                ->whereBetween('warranty_end_date', [$today, $expiringDate])
                ->count(),
            'expired' => (clone $summaryBase)
                ->whereNull('claimed_at')
                ->whereDate('warranty_end_date', '<', $today)
                ->count(),
            'claimed' => (clone $summaryBase)
                ->whereNotNull('claimed_at')
                ->count(),
        ];

        return Inertia::render('Dashboard/Parts/Sales/Warranties/Index', [
            'warranties' => $warranties,
            'summary' => $summary,
            'filters' => [
                'search' => $search,
                'warranty_status' => $status,
                'source_type' => $sourceType,
                'item_type' => $itemType,
                'customer_id' => $customerId,
                'vehicle_id' => $vehicleId,
                'mechanic_id' => $mechanicId,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'expiring_in_days' => $expiringIn,
            ],
            'can' => [
                'claimPartSale' => $request->user()->can('part-sales-warranty-claim'),
                'claimServiceOrder' => $request->user()->can('service-orders-update'),
            ],
            'hasWarranties' => WarrantyRegistration::query()->where('warranty_period_days', '>', 0)->exists(),
            'customers' => Customer::query()->when($customerId, fn ($q) => $q->orWhere('id', $customerId))->orderBy('name')->limit(100)->get(['id', 'name']),
            'vehicles' => \App\Models\Vehicle::query()->when($vehicleId, fn ($q) => $q->orWhere('id', $vehicleId))->orderBy('plate_number')->limit(100)->get(['id', 'plate_number', 'brand', 'model']),
            'mechanics' => \App\Models\Mechanic::query()->when($mechanicId, fn ($q) => $q->orWhere('id', $mechanicId))->orderBy('name')->limit(100)->get(['id', 'name']),
        ]);
    }

    public function exportWarranties(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $status = (string) $request->input('warranty_status', 'all');
        $sourceType = (string) $request->input('source_type', 'all');
        $itemType = (string) $request->input('item_type', 'all');
        $customerId = $request->filled('customer_id') ? (int) $request->input('customer_id') : null;
        $vehicleId = $request->filled('vehicle_id') ? (int) $request->input('vehicle_id') : null;
        $mechanicId = $request->filled('mechanic_id') ? (int) $request->input('mechanic_id') : null;
        $dateFrom = $request->input('date_from');
        $dateTo = $request->input('date_to');
        $expiringIn = (int) $request->input('expiring_in_days', 30);
        $expiringIn = max(1, min($expiringIn, 365));

        $today = now()->startOfDay();
        $expiringDate = (clone $today)->addDays($expiringIn)->endOfDay();

        $warranties = $this->applyUnifiedWarrantyFilters(
            WarrantyRegistration::query()->with(['customer:id,name', 'vehicle:id,plate_number,brand,model']),
            $search,
            $status,
            $sourceType,
            $itemType,
            $customerId,
            $vehicleId,
            $mechanicId,
            $dateFrom,
            $dateTo,
            $today,
            $expiringDate
        )
            ->orderByRaw('CASE WHEN claimed_at IS NOT NULL THEN 2 WHEN warranty_end_date < ? THEN 1 ELSE 0 END ASC', [$today->toDateString()])
            ->orderBy('warranty_end_date')
            ->orderBy('id')
            ->get();

        $sourceIdsByType = [
            PartSale::class => [],
            ServiceOrder::class => [],
        ];

        foreach ($warranties as $registration) {
            if (isset($sourceIdsByType[$registration->source_type])) {
                $sourceIdsByType[$registration->source_type][] = (int) $registration->source_id;
            }
        }

        $partSaleMap = PartSale::query()
            ->whereIn('id', array_values(array_unique($sourceIdsByType[PartSale::class])))
            ->with('customer:id,name')
            ->get(['id', 'sale_number', 'sale_date', 'customer_id'])
            ->keyBy('id');

        $serviceOrderMap = ServiceOrder::query()
            ->whereIn('id', array_values(array_unique($sourceIdsByType[ServiceOrder::class])))
            ->with(['customer:id,name', 'mechanic:id,name'])
            ->get(['id', 'order_number', 'customer_id', 'mechanic_id', 'created_at'])
            ->keyBy('id');

        $filename = 'unified-warranties-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($warranties, $expiringIn, $partSaleMap, $serviceOrderMap) {
            $file = fopen('php://output', 'w');
            CsvExport::bom($file);

            CsvExport::row($file, [
                'Sumber',
                'No Referensi',
                'Tanggal Referensi',
                'Pelanggan',
                'Kendaraan',
                'Mekanik',
                'Item',
                'Tipe Item',
                'Periode Garansi (Hari)',
                'Mulai Garansi',
                'Akhir Garansi',
                'Status Garansi',
                'Tanggal Klaim',
                'Catatan Klaim',
            ]);

            foreach ($warranties as $registration) {
                $source = $registration->source_type === PartSale::class
                    ? $partSaleMap->get((int) $registration->source_id)
                    : $serviceOrderMap->get((int) $registration->source_id);

                $statusLabel = [
                    'active' => 'Aktif',
                    'expiring' => 'Akan Kedaluwarsa',
                    'expired' => 'Kedaluwarsa',
                    'claimed' => 'Sudah Diklaim',
                ][$this->resolveUnifiedWarrantyStatus($registration, $expiringIn)];
                $sourceLabel = $registration->source_type === PartSale::class ? 'Penjualan Sparepart' : 'Order Service';
                $referenceNumber = $registration->source_type === PartSale::class
                    ? ($source?->sale_number ?? '-')
                    : ($source?->order_number ?? '-');
                $referenceDate = $registration->source_type === PartSale::class
                    ? (optional($source?->sale_date)->format('Y-m-d') ?? '-')
                    : (optional($source?->created_at)->format('Y-m-d') ?? '-');
                $customerName = $registration->customer?->name ?? $source?->customer?->name ?? '-';
                $vehicleLabel = $registration->vehicle
                    ? trim(($registration->vehicle->plate_number ?? '-') . ' ' . ($registration->vehicle->brand ?? '') . ' ' . ($registration->vehicle->model ?? ''))
                    : '-';
                $mechanicName = $registration->source_type === ServiceOrder::class
                    ? ($source?->mechanic?->name ?? '-')
                    : '-';
                $itemName = $registration->metadata['item_name'] ?? $registration->metadata['part_name'] ?? '-';
                $itemType = $registration->warrantable_type === Service::class ? 'Service' : 'Sparepart';

                CsvExport::row($file, [
                    $sourceLabel,
                    $referenceNumber,
                    $referenceDate,
                    $customerName,
                    $vehicleLabel,
                    $mechanicName,
                    $itemName,
                    $itemType,
                    (int) ($registration->warranty_period_days ?? 0),
                    optional($registration->warranty_start_date)->format('Y-m-d') ?? '-',
                    optional($registration->warranty_end_date)->format('Y-m-d') ?? '-',
                    $statusLabel,
                    optional($registration->claimed_at)->format('Y-m-d H:i:s') ?? '-',
                    $registration->claim_notes ?? '-',
                ]);
            }

            fclose($file);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=utf-8',
        ]);
    }

    public function create(Request $request)
    {
        // If fulfilling from sales order
        $salesOrder = null;
        if ($request->filled('sales_order_id')) {
            $salesOrder = PartSalesOrder::with(['customer:id,name,phone,email', 'details.part:id,name,part_number,local_code,sell_price,stock'])
                ->findOrFail($request->sales_order_id);
        }

        return Inertia::render('Dashboard/Parts/Sales/Create', [
            'selectedCustomer' => $salesOrder?->customer,
            'salesOrder' => $salesOrder,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'customer_id' => 'nullable|exists:customers,id',
            'sale_date' => 'required|date',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'payment_meta' => 'nullable|array',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:0',
            'items.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.discount_value' => 'nullable|numeric|min:0',
            'items.*.warranty_period_days' => 'nullable|integer|min:0|max:3650',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'idempotency_key' => 'nullable|string|max:100',
            'status' => 'nullable|in:draft,confirmed,waiting_stock,completed',
            'notes' => 'nullable|string',
            'part_sales_order_id' => 'nullable|exists:part_sales_orders,id',
            'voucher_code' => 'nullable|string|max:50',
            'audit_reason' => 'nullable|string|max:500',
        ], $this->saleValidationMessages());


        if (DiscountTaxService::hasManualDiscount($request->all())) {
            AuditLogger::requireReason($request->input('audit_reason'));
        }
        DiscountTaxService::assertPercentWithin100($request->all(), [
            ['discount_type', 'discount_value', 'Diskon'],
            ['tax_type', 'tax_value', 'Pajak'],
        ], [['discount_type', 'discount_value', 'Diskon item']]);
        // Retry idempoten mengembalikan transaksi lama sebelum
        // pemeriksaan harga/part yang mungkin sudah berubah.
        $idempotencyKey = trim((string) ($request->idempotency_key ?? '')) ?: null;
        if ($idempotencyKey && ($existing = PartSale::where('idempotency_key', $idempotencyKey)->first())) {
            return $this->jsonOrRedirect('part-sales.show', [$existing->id], 'Penjualan sudah tersimpan sebelumnya', $existing);
        }
        $this->assertPartsSellable($request->items);
        $priceAudit = $this->assertPriceAuthority($request);

        $status = $request->status ?? 'confirmed';
        $this->assertDraftAndWalkIn($request, $status);
        if (in_array($status, ['confirmed', 'waiting_stock', 'ready_to_notify', 'waiting_pickup', 'completed'], true)) {
            $this->fulfillWaitingQueueFirst(collect($request->items)->pluck('part_id')->all());
        }

        DB::beginTransaction();
        try {

            // Check stock availability (for direct-sale style statuses)
            if (in_array($status, ['confirmed', 'ready_to_notify', 'waiting_pickup', 'completed'], true)) {
                foreach (collect($request->items)->groupBy('part_id') as $partId => $rows) {
                    $part = Part::findOrFail($partId);
                    $needed = (int) $rows->sum('quantity');
                    if ($part->stock < $needed) {
                        throw ValidationException::withMessages(['items' => "Stok {$part->name} tidak mencukupi. Tersedia {$part->stock}, diminta {$needed}. Kurangi jumlah atau simpan sebagai Pemesanan."]);
                    }
                }
            }

            // Create sale
            $sale = PartSale::create([
                'sale_number' => PartSale::generateSaleNumber(),
                'customer_id' => $request->customer_id,
                'sale_date' => $request->sale_date,
                'part_sales_order_id' => $request->part_sales_order_id,
                'payment_method' => $request->payment_method ?? 'cash',
                'discount_type' => $request->discount_type ?? 'none',
                'discount_value' => $request->discount_value ?? 0,
                'tax_type' => $request->tax_type ?? 'none',
                'tax_value' => $request->tax_value ?? 0,
                // Dibayar dicatat PaymentRecordingService sesudah total
                // final, agar DP masuk buku dan laci.
                'paid_amount' => 0,
                'transfer_destination' => $request->transfer_destination ?? null,
                'payment_meta' => null,
                'notes' => $request->notes,
                'status' => $status,
                'delivered_at' => $status === PartSale::STATUS_COMPLETED ? now() : null,
                'created_by' => Auth::id(),
                'idempotency_key' => $idempotencyKey,
                'price_audit' => $priceAudit ?: null,
            ]);

            // Create sale details and update stock
            $partIdsForVoucher = [];
            $partCategoryIdsForVoucher = [];
            $subtotalForVoucher = 0;

            foreach ($request->items as $item) {
                $part = Part::findOrFail($item['part_id']);

                $subtotal = $item['quantity'] * $item['unit_price'];

                // Calculate item discount
                $discountAmount = 0;
                $discountType = $item['discount_type'] ?? 'none';
                $discountValue = $item['discount_value'] ?? 0;

                if ($discountType !== 'none' && $discountValue > 0) {
                    $discountAmount = DiscountTaxService::calculateDiscount(
                        $subtotal,
                        $discountType,
                        $discountValue
                    );
                }

                $finalAmount = max(0, $subtotal - $discountAmount);
                $subtotalForVoucher += max(0, (int) $finalAmount);
                $partIdsForVoucher[] = (int) $part->id;
                if (!empty($part->part_category_id)) {
                    $partCategoryIdsForVoucher[] = (int) $part->part_category_id;
                }
                $warrantyData = $this->buildWarrantyData($item, $request->sale_date, $part);

                // Create detail
                $detail = PartSaleDetail::create([
                    'part_sale_id' => $sale->id,
                    'part_id' => $part->id,
                    'quantity' => $item['quantity'],
                    'reserved_quantity' => 0,
                    'unit_price' => $item['unit_price'],
                    'subtotal' => $subtotal,
                    'discount_type' => $discountType,
                    'discount_value' => $discountValue,
                    'discount_amount' => $discountAmount,
                    'final_amount' => $finalAmount,
                    'cost_price' => 0,
                    'selling_price' => $item['quantity'] > 0 ? (int) round($finalAmount / $item['quantity']) : $item['unit_price'],
                    'warranty_period_days' => $warrantyData['warranty_period_days'],
                    'warranty_start_date' => $warrantyData['warranty_start_date'],
                    'warranty_end_date' => $warrantyData['warranty_end_date'],
                    'warranty_claimed_at' => null,
                    'warranty_claim_notes' => null,
                ]);

                // Reserve stock based on FIFO batches after the detail exists.
                if (in_array($status, ['confirmed', 'ready_to_notify', 'waiting_pickup', 'completed'], true)) {
                    $pricing = FIFOCostingService::consumeStock(
                        $part,
                        (int) $item['quantity'],
                        PartSale::class,
                        (int) $sale->id,
                        "Penjualan #{$sale->sale_number}",
                        Auth::id(),
                        $detail,
                        null,
                        (int) $item['unit_price']
                    );
                    $detail->update([
                        'reserved_quantity' => (int) $item['quantity'],
                        'source_purchase_detail_id' => $pricing['source_purchase_detail_id'],
                        'cost_price' => $pricing['cost_price'],
                        'cost_known' => $pricing['cost_known'],
                    ]);
                }
                $this->warrantyRegistrationService->registerFromPartSaleDetail($sale, $detail, $part);

            }

            $this->voucherApplier->applyToPartSale($sale, $request->voucher_code ?? null);
            $sale->refresh();
            $this->assertDraftAndWalkIn($request, $status, (int) $sale->grand_total, $sale);

            $this->payments()->syncCumulative(
                $sale,
                (int) ($request->applied_amount ?? $request->paid_amount ?? 0),
                [
                    'payment_method' => $request->payment_method ?? 'cash',
                    'transfer_destination' => $request->transfer_destination,
                    'payment_meta' => is_array($request->payment_meta) ? $request->payment_meta : [],
                    'previous_payment_meta' => [],
                ],
                'in',
                Auth::id()
            );

            $readyToNotify = [];
            if ($sale->status === 'waiting_stock') {
                $claimed = $this->waitingStock()->fulfillSale((int) $sale->id);
                if ($claimed) {
                    $readyToNotify[] = $claimed;
                    $sale->refresh();
                }
            }

            // If fulfilling a sales order, update SO status
            if ($request->filled('part_sales_order_id')) {
                $salesOrder = PartSalesOrder::findOrFail($request->part_sales_order_id);
                $salesOrder->update(['status' => 'fulfilled']);
            }

            DB::commit();
            $this->waitingStock()->notifyReady($readyToNotify ?? []);

            $this->dispatchBroadcastSafely(
                fn () => event(new PartSaleCreated([
                    'id' => $sale->id,
                    'sale_number' => $sale->sale_number,
                    'status' => $sale->status,
                    'payment_status' => $sale->payment_status,
                    'grand_total' => $sale->grand_total,
                    'created_at' => $sale->created_at?->toISOString(),
                ])),
                'PartSaleCreated'
            );

            return $this->jsonOrRedirect('part-sales.show', [$sale->id], 'Penjualan berhasil dibuat', $sale, 201);

        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Illuminate\Database\QueryException $e) {
            DB::rollBack();
            if ($idempotencyKey && ($existing = PartSale::where('idempotency_key', $idempotencyKey)->first())) {
                return $this->jsonOrRedirect('part-sales.show', [$existing->id], 'Penjualan sudah tersimpan sebelumnya', $existing);
            }
            return $this->errorResponse('Gagal membuat penjualan: ' . $e->getMessage(), ['error' => [$e->getMessage()]], 500);
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal membuat penjualan: ' . $e->getMessage(), ['error' => [$e->getMessage()]], 500);
        }
    }

    public function show(Request $request, PartSale $partSale)
    {
        $partSale->load([
            'customer:id,name,phone,email,address',
            'salesOrder:id,customer_id,status',
            'details.part:id,name,part_number,local_code,sell_price,stock,status',
            'creator:id,name',
            'cancelledBy:id,name',
            'returns.creator:id,name',
            'paymentRecords' => fn ($q) => $q->orderBy('id'),
        ]);
        $this->attachWarrantyQuantities($partSale);
        $this->stripCostFromSale($partSale, $request);

        return Inertia::render('Dashboard/Parts/Sales/Show', [
            'sale' => $partSale,
            'can' => [
                'edit' => $request->user()->can('part-sales-edit'),
                'delete' => $request->user()->can('part-sales-delete'),
                'claim_warranty' => $request->user()->can('part-sales-warranty-claim'),
                'managerial' => $request->user()->can('reports-access') || $request->user()->isSuperAdmin(),
            ],
            'businessProfile' => BusinessProfile::first(),
            'cashDenominations' => CashDenomination::query()
                ->with('drawerStock')
                ->where('is_active', true)
                ->orderBy('value')
                ->get()
                ->map(function ($denomination) {
                    return [
                        'id' => $denomination->id,
                        'value' => (int) $denomination->value,
                        'quantity' => (int) ($denomination->drawerStock->quantity ?? 0),
                    ];
                })
                ->values(),
        ]);
    }

    public function print(Request $request, PartSale $partSale)
    {
        $partSale->load([
            'customer:id,name,phone,email,address',
            'details.part:id,name,part_number,local_code,sell_price',
            'creator:id,name',
            'cancelledBy:id,name',
            'returns.creator:id,name',
            'paymentRecords' => fn ($q) => $q->orderBy('id'),
        ]);
        $this->attachWarrantyQuantities($partSale);
        $this->stripCostFromSale($partSale, $request);

        return Inertia::render('Dashboard/Parts/Sales/Print', [
            'sale' => $partSale,
            'businessProfile' => BusinessProfile::first(),
        ]);
    }

    public function edit(PartSale $partSale)
    {
        // Only allow editing draft sales
        if ($partSale->status !== 'draft') {
            throw ValidationException::withMessages(['error' => 'Hanya penjualan draft yang bisa diedit']);
        }

        $partSale->load([
            'customer:id,name,phone,email',
            'details.part:id,name,part_number,local_code,sell_price,stock',
        ]);

        return Inertia::render('Dashboard/Parts/Sales/Edit', [
            'sale' => $partSale,
            'selectedCustomer' => $partSale->customer,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function update(Request $request, PartSale $partSale)
    {
        // Only allow updating draft sales
        if ($partSale->status !== 'draft') {
            throw ValidationException::withMessages(['error' => 'Hanya penjualan draft yang bisa diupdate']);
        }

        $request->validate([
            'customer_id' => 'nullable|exists:customers,id',
            'sale_date' => 'required|date',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'payment_meta' => 'nullable|array',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:0',
            'items.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.discount_value' => 'nullable|numeric|min:0',
            'items.*.warranty_period_days' => 'nullable|integer|min:0|max:3650',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'idempotency_key' => 'nullable|string|max:100',
            'status' => 'nullable|in:draft,confirmed,waiting_stock,completed',
            'expected_updated_at' => 'nullable|string|max:50',
            'notes' => 'nullable|string',
            'voucher_code' => 'nullable|string|max:50',
            'audit_reason' => 'nullable|string|max:500',
        ], $this->saleValidationMessages());


        if (DiscountTaxService::hasManualDiscount($request->all())) {
            AuditLogger::requireReason($request->input('audit_reason'));
        }
        DiscountTaxService::assertPercentWithin100($request->all(), [
            ['discount_type', 'discount_value', 'Diskon'],
            ['tax_type', 'tax_value', 'Pajak'],
        ], [['discount_type', 'discount_value', 'Diskon item']]);
        $this->assertPartsSellable($request->items);
        $priceAudit = $this->assertPriceAuthority($request, $partSale);

        if ($request->filled('expected_updated_at')
            && $request->expected_updated_at !== optional($partSale->updated_at)->toISOString()) {
            throw ValidationException::withMessages(['error' => 'Penjualan ini sudah diubah di tab atau perangkat lain. Muat ulang halaman agar isian lama tidak menimpa perubahan terbaru.']);
        }
        $status = $request->status ?? $partSale->status;
        $this->assertDraftAndWalkIn($request, $status, null, $partSale);
        if (in_array($status, ['confirmed', 'waiting_stock', 'ready_to_notify', 'waiting_pickup', 'completed'], true)) {
            $this->fulfillWaitingQueueFirst(collect($request->items)->pluck('part_id')->all(), (int) $partSale->id);
        }

        DB::beginTransaction();
        try {
            $previousPaymentMeta = is_array($partSale->payment_meta) ? $partSale->payment_meta : [];
            // Draf lama bisa masih membawa reservasi dari sebelum matriks
            // transisi ada; lepas dulu agar edit tidak memotong dua kali.
            $this->releaseReservedStock($partSale, "Edit Draf Penjualan #{$partSale->sale_number}");
            $this->warrantyRegistrationService->removeByPartSale($partSale->id);
            $oldVoucherCode = $partSale->voucher_code;
            $oldVoucherDiscountAmount = (int) $partSale->voucher_discount_amount;
            $this->voucherService->clearUsageBySource(PartSale::class, (int) $partSale->id);

            // Mutasi stok lama dipertahankan sebagai riwayat; tautan ke
            // detail yang akan diganti dilepas agar tidak menabrak FK.
            \App\Models\PartStockMovement::where('reference_type', PartSale::class)
                ->where('reference_id', $partSale->id)
                ->update(['part_sale_detail_id' => null]);

            // Delete old details
            // Hapus per model agar audit log mencatat detail lama.
            $partSale->details->each->delete();

            // Update sale
            $partSale->update([
                'customer_id' => $request->customer_id,
                'sale_date' => $request->sale_date,
                'transfer_destination' => $request->transfer_destination ?? $partSale->transfer_destination ?? null,
                'payment_method' => $request->payment_method ?? $partSale->payment_method ?? 'cash',
                'discount_type' => $request->discount_type ?? 'none',
                'discount_value' => $request->discount_value ?? 0,
                'tax_type' => $request->tax_type ?? 'none',
                'tax_value' => $request->tax_value ?? 0,
                // Target kumulatif diterapkan PaymentRecordingService
                // sesudah total final; dibayar lama dipertahankan dulu.
                'paid_amount' => (int) $partSale->paid_amount,
                'payment_meta' => $request->payment_meta ?? $partSale->payment_meta ?? null,
                'status' => $status,
                'delivered_at' => $status === PartSale::STATUS_COMPLETED ? ($partSale->delivered_at ?: now()) : $partSale->delivered_at,
                'ready_notified_at' => null,
                'notes' => $request->notes,
                'price_audit' => array_merge(is_array($partSale->price_audit) ? $partSale->price_audit : [], $priceAudit) ?: null,
            ]);

            // Create new details
            $partIdsForVoucher = [];
            $partCategoryIdsForVoucher = [];
            $subtotalForVoucher = 0;

            foreach ($request->items as $item) {
                $subtotal = $item['quantity'] * $item['unit_price'];

                $discountAmount = 0;
                $discountType = $item['discount_type'] ?? 'none';
                $discountValue = $item['discount_value'] ?? 0;

                if ($discountType !== 'none' && $discountValue > 0) {
                    $discountAmount = DiscountTaxService::calculateDiscount(
                        $subtotal,
                        $discountType,
                        $discountValue
                    );
                }

                $finalAmount = max(0, $subtotal - $discountAmount);
                $subtotalForVoucher += max(0, (int) $finalAmount);
                $part = Part::find($item['part_id']);
                if ($part) {
                    $partIdsForVoucher[] = (int) $part->id;
                    if (!empty($part->part_category_id)) {
                        $partCategoryIdsForVoucher[] = (int) $part->part_category_id;
                    }
                }
                $warrantyData = $this->buildWarrantyData($item, $request->sale_date, $part);

                $detail = PartSaleDetail::create([
                    'part_sale_id' => $partSale->id,
                    'part_id' => $item['part_id'],
                    'quantity' => $item['quantity'],
                    'reserved_quantity' => 0,
                    'unit_price' => $item['unit_price'],
                    'subtotal' => $subtotal,
                    'discount_type' => $discountType,
                    'discount_value' => $discountValue,
                    'discount_amount' => $discountAmount,
                    'final_amount' => $finalAmount,
                    'cost_price' => 0,
                    'selling_price' => $item['quantity'] > 0 ? (int) round($finalAmount / $item['quantity']) : $item['unit_price'],
                    'warranty_period_days' => $warrantyData['warranty_period_days'],
                    'warranty_start_date' => $warrantyData['warranty_start_date'],
                    'warranty_end_date' => $warrantyData['warranty_end_date'],
                    'warranty_claimed_at' => null,
                    'warranty_claim_notes' => null,
                ]);

                $this->warrantyRegistrationService->registerFromPartSaleDetail($partSale, $detail, $part);
            }

            $this->voucherApplier->applyToPartSale($partSale, $request->voucher_code ?? null, $oldVoucherCode, $oldVoucherDiscountAmount);

            $readyToNotify = [];
            if (in_array($status, ['confirmed', 'ready_to_notify', 'waiting_pickup', 'completed'], true)) {
                $this->reserveAllDetailsOrFail($partSale, "Konfirmasi Penjualan #{$partSale->sale_number}");
            } elseif ($status === 'waiting_stock') {
                $claimed = $this->waitingStock()->fulfillSale((int) $partSale->id);
                if ($claimed) {
                    $readyToNotify[] = $claimed;
                    $partSale->refresh();
                }
            }

            $partSale->refresh();
            $this->assertDraftAndWalkIn($request, $status, (int) $partSale->grand_total, $partSale);
            if ((int) $partSale->paid_amount > (int) $partSale->grand_total
                && (int) ($request->applied_amount ?? $request->paid_amount ?? $partSale->paid_amount) >= (int) $partSale->paid_amount) {
                throw ValidationException::withMessages([
                    'items' => 'Total baru lebih kecil dari yang sudah dibayar. Kurangi pembayaran dulu atau naikkan totalnya, agar tidak ada kelebihan bayar tersembunyi.',
                ]);
            }

            $this->payments()->syncCumulative(
                $partSale,
                (int) ($request->applied_amount ?? $request->paid_amount ?? $partSale->paid_amount ?? 0),
                [
                    'payment_method' => $request->payment_method ?? $partSale->payment_method ?? 'cash',
                    'transfer_destination' => $request->transfer_destination ?? $partSale->transfer_destination,
                    'payment_meta' => is_array($request->payment_meta) ? $request->payment_meta : $previousPaymentMeta,
                    'previous_payment_meta' => $previousPaymentMeta,
                ],
                'in',
                Auth::id()
            );

            if ($status === 'cancelled') {
                $this->voucherService->clearUsageBySource(PartSale::class, (int) $partSale->id);
                $this->payments()->reverseAll($partSale, Auth::id(), 'Penjualan dibatalkan');
            }

            DB::commit();
            $this->waitingStock()->notifyReady($readyToNotify ?? []);

            return $this->jsonOrRedirect('part-sales.show', [$partSale->id], 'Penjualan berhasil diupdate', $partSale);

        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal mengupdate penjualan: ' . $e->getMessage(), ['error' => [$e->getMessage()]], 500);
        }
    }


    private function attachWarrantyQuantities(PartSale $sale): void
    {
        $registrations = WarrantyRegistration::query()
            ->where('source_type', PartSale::class)
            ->where('source_id', $sale->id)
            ->get(['source_detail_id', 'quantity', 'claimed_quantity', 'claimed_at'])
            ->keyBy('source_detail_id');
        foreach ($sale->details as $detail) {
            $registration = $registrations->get($detail->id);
            $quantity = (int) ($registration->quantity ?? max(0, (int) $detail->quantity - (int) ($detail->returned_quantity ?? 0)));
            $claimed = (int) ($registration->claimed_quantity ?? (!empty($detail->warranty_claimed_at) ? $quantity : 0));
            $detail->setAttribute('warranty_quantity', $quantity);
            $detail->setAttribute('warranty_claimed_quantity', $claimed);
            $detail->setAttribute('warranty_remaining_quantity', max(0, $quantity - $claimed));
        }
    }

    private function stripCostFromSale(PartSale $sale, Request $request): void
    {
        $managerial = $request->user() && ($request->user()->can('reports-access') || $request->user()->isSuperAdmin());
        if ($managerial) {
            return;
        }
        foreach ($sale->details as $detail) {
            $detail->setAttribute('cost_price', null);
            $detail->part?->setAttribute('buy_price', null);
        }
        $sale->setAttribute('price_audit', null);
    }

    /** Harga di bawah modal hanya manajerial; perubahan tercatat. */
    private function assertPriceAuthority(Request $request, ?PartSale $existing = null): array
    {
        $managerial = $request->user() && ($request->user()->can('reports-access') || $request->user()->isSuperAdmin());
        $audit = [];
        $items = collect($request->items ?? []);
        $itemFinals = $items->map(function ($item) {
            $qty = max(1, (int) ($item['quantity'] ?? 1));
            $subtotal = $qty * (int) ($item['unit_price'] ?? 0);
            $discount = DiscountTaxService::calculateDiscount($subtotal, $item['discount_type'] ?? 'none', $item['discount_value'] ?? 0);
            return max(0, $subtotal - $discount);
        });
        $itemsSubtotal = max(1, (int) $itemFinals->sum());
        $headerDiscount = DiscountTaxService::calculateDiscount($itemsSubtotal, $request->discount_type ?? 'none', $request->discount_value ?? 0);
        // Nominal voucher dihitung server, bukan dipercaya dari klien,
        // agar voucher tidak menembus larangan di bawah modal.
        $voucherEstimate = 0;
        if (trim((string) ($request->voucher_code ?? '')) !== '') {
            $voucherItems = $items->map(fn ($item, $i) => [
                'amount' => (int) ($itemFinals[$i] ?? 0),
                'part_id' => (int) ($item['part_id'] ?? 0),
                'part_category_id' => Part::whereKey($item['part_id'] ?? null)->value('part_category_id'),
            ])->all();
            $voucherEstimate = (int) ($this->voucherService->validateForTransaction($request->voucher_code, [
                'customer_id' => (int) ($request->customer_id ?? 0),
                'subtotal' => $itemsSubtotal,
                'items' => $voucherItems,
                'transaction_discount_type' => $request->discount_type ?? 'none',
                'transaction_discount_value' => $request->discount_value ?? 0,
                'preserve_voucher_code' => $existing?->voucher_code,
                'preserve_discount_amount' => $existing ? (int) $existing->voucher_discount_amount : null,
                'exclude_source_type' => $existing ? PartSale::class : null,
                'exclude_source_id' => $existing?->id,
            ])['discount_amount'] ?? 0);
        }
        $headerShareRate = min(1, ($headerDiscount + $voucherEstimate) / $itemsSubtotal);

        foreach ($items as $index => $item) {
            $part = Part::find($item['part_id'] ?? null);
            if (!$part) continue;
            $qty = max(1, (int) ($item['quantity'] ?? 1));
            $subtotal = $qty * (int) ($item['unit_price'] ?? 0);
            $discount = DiscountTaxService::calculateDiscount($subtotal, $item['discount_type'] ?? 'none', $item['discount_value'] ?? 0);
            $allocatedHeader = (int) round(($itemFinals[$index] ?? 0) * $headerShareRate);
            $effectiveUnit = (int) floor(max(0, ($itemFinals[$index] ?? 0) - $allocatedHeader) / $qty);
            // Qty part yang sama di semua baris digabung agar alokasi
            // FIFO batch mahal tidak lolos lewat baris pertama.
            $groupQty = (int) $items->where('part_id', $item['part_id'])->sum(fn ($row) => max(1, (int) ($row['quantity'] ?? 1)));
            $costFloor = max((int) $part->buy_price, $this->fifoUnitCostFloor($part, $groupQty));
            // Draf belum dijual; larangan ditegakkan saat keluar draf.
            $isDraft = ($request->status ?? $existing?->status) === PartSale::STATUS_DRAFT;
            if (!$managerial && !$isDraft && $costFloor <= 0 && $effectiveUnit <= 0) {
                throw ValidationException::withMessages([
                    'items' => "Modal {$part->name} belum diketahui; harga nol hanya boleh ditetapkan pengguna manajerial.",
                ]);
            }
            if (!$managerial && !$isDraft && $costFloor > 0 && $effectiveUnit < $costFloor) {
                throw ValidationException::withMessages([
                    'items' => "Harga {$part->name} di bawah modal. Minta pengguna manajerial bila memang harus dijual rugi.",
                ]);
            }
            if ((int) ($item['unit_price'] ?? 0) !== (int) $part->sell_price || $discount > 0 || $allocatedHeader > 0) {
                $audit[] = [
                    'part_id' => (int) $part->id,
                    'part_name' => $part->name,
                    'master_price' => (int) $part->sell_price,
                    'charged_price' => (int) ($item['unit_price'] ?? 0),
                    'effective_unit_price' => $effectiveUnit,
                    'cost_floor' => $managerial ? $costFloor : null,
                    'changed_by' => Auth::id(),
                    'changed_at' => now()->toISOString(),
                ];
            }
        }

        return $audit;
    }

    private function fifoUnitCostFloor(Part $part, int $quantity): int
    {
        // Pakai alokasi FIFO yang sama dengan konsumsi stok. Sisa batch
        // dihitung dari detail pembelian dan movement, bukan kolom
        // remaining_quantity yang tidak ada di tabel movement.
        $allocation = FIFOCostingService::allocateStock((int) $part->id, max(1, $quantity));
        $weighted = 0;
        $covered = 0;
        foreach ($allocation['allocations'] ?? [] as $row) {
            $take = max(0, (int) ($row['quantity'] ?? 0));
            $weighted += $take * max(0, (int) ($row['cost_price'] ?? 0));
            $covered += $take;
        }

        return $covered > 0 ? (int) ceil($weighted / $covered) : 0;
    }

    private function assertPartsSellable(array $items): void
    {
        $inactive = Part::whereIn('id', collect($items)->pluck('part_id'))
            ->where('status', 'inactive')->pluck('name');
        if ($inactive->isNotEmpty()) {
            throw ValidationException::withMessages([
                'items' => 'Sparepart nonaktif tidak bisa dijual: ' . $inactive->implode(', ') . '. Aktifkan dulu di master sparepart bila memang masih dijual.',
            ]);
        }
    }

    public function destroy(Request $request, PartSale $partSale)
    {
        // Only allow deleting draft sales
        if ($partSale->status !== 'draft') {
            throw ValidationException::withMessages(['error' => 'Hanya penjualan draft yang bisa dihapus']);
        }

        $freedPartIds = $partSale->details()->pluck('part_id')->all();
        DB::beginTransaction();
        try {
            $this->releaseReservedStock($partSale, "Hapus Draf Penjualan #{$partSale->sale_number}");
            $this->payments()->reverseAll($partSale, Auth::id(), 'Penjualan dihapus');
            $this->warrantyRegistrationService->removeByPartSale($partSale->id);
            $this->voucherService->clearUsageBySource(PartSale::class, (int) $partSale->id);
            \App\Models\PartStockMovement::where('reference_type', PartSale::class)
                ->where('reference_id', $partSale->id)
                ->update(['part_sale_detail_id' => null]);

            // Hapus per model agar audit log mencatat detail lama.
            $partSale->details->each->delete();
            $partSale->delete();

            DB::commit();
            $this->waitingStock()->fulfillQueue($freedPartIds, null, true);

            return $this->jsonOrRedirect('part-sales.index', [], 'Penjualan berhasil dihapus');

        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal menghapus penjualan: ' . $e->getMessage(), ['error' => [$e->getMessage()]], 500);
        }
    }

    public function updatePayment(Request $request, PartSale $partSale)
    {
        $validated = $request->validate([
            'payment_amount' => 'nullable|integer|min:0',
            'applied_amount' => 'nullable|integer|min:0',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'payment_meta' => 'nullable|array',
            'received_denominations' => 'nullable|array',
            'received_denominations.*.denomination_id' => 'required_with:received_denominations|exists:cash_denominations,id',
            'received_denominations.*.quantity' => 'required_with:received_denominations|integer|min:0',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        $this->payments()->record($partSale, $validated, 'in', (int) $request->user()->id, $validated['idempotency_key'] ?? null);

        return $this->jsonOrRedirect(null, [], 'Pembayaran berhasil dicatat');
    }

    public function updateStatus(Request $request, PartSale $partSale)
    {
        $request->validate([
            'status' => 'required|in:draft,confirmed,waiting_stock,ready_to_notify,waiting_pickup,completed,cancelled',
            'cancellation_reason' => 'nullable|string|max:1000',
            'audit_reason' => 'nullable|string|max:500',
        ]);
        if ($request->status === 'cancelled' && $partSale->status !== 'cancelled') {
            AuditLogger::requireReason($request->input('cancellation_reason') ?: $request->input('audit_reason'), 'cancellation_reason');
        }

        $newStatus = $request->status;
        $currentStatus = $partSale->status;

        if ($newStatus === $currentStatus) {
            if ($newStatus === PartSale::STATUS_CANCELLED) {
                $this->voucherService->clearUsageBySource(PartSale::class, (int) $partSale->id);
            }
            return $this->jsonOrRedirect(null, [], 'Status tidak berubah');
        }

        if (!$partSale->canTransitionTo($newStatus)) {
            throw ValidationException::withMessages([
                'error' => in_array($currentStatus, [PartSale::STATUS_COMPLETED, PartSale::STATUS_CANCELLED], true)
                    ? 'Status sudah final dan tidak bisa diubah'
                    : 'Perubahan status penjualan itu tidak diperbolehkan dari status sekarang',
            ]);
        }

        if (in_array($newStatus, [PartSale::STATUS_CONFIRMED, PartSale::STATUS_WAITING_STOCK, PartSale::STATUS_READY_TO_NOTIFY, PartSale::STATUS_WAITING_PICKUP, PartSale::STATUS_COMPLETED], true)) {
            $this->fulfillWaitingQueueFirst($partSale->details()->pluck('part_id')->all(), (int) $partSale->id);
        }

        DB::beginTransaction();
        try {
            // Kunci baris penjualan agar dua perubahan status bersamaan
            // tidak melepas atau mereservasi stok dua kali.
            $partSale = PartSale::whereKey($partSale->id)->lockForUpdate()->firstOrFail();
            if (!$partSale->canTransitionTo($newStatus)) {
                throw ValidationException::withMessages(['error' => 'Perubahan status penjualan itu tidak diperbolehkan dari status sekarang']);
            }
            $partSale->load('details.part');

            // Keluar dari draf mengunci kuota voucher saat itu juga;
            // bila kuota sudah habis, perubahan status ditolak utuh.
            if ($currentStatus === PartSale::STATUS_DRAFT && !in_array($newStatus, [PartSale::STATUS_DRAFT, PartSale::STATUS_CANCELLED], true)
                && $partSale->voucher_code) {
                $partSale->update(['status' => $newStatus]);
                $this->voucherApplier->applyToPartSale($partSale, $partSale->voucher_code, $partSale->voucher_code, (int) $partSale->voucher_discount_amount);
                $partSale->refresh()->load('details.part');
            }

            if (in_array($newStatus, [PartSale::STATUS_DRAFT, PartSale::STATUS_CANCELLED], true)) {
                $this->releaseReservedStock($partSale, $newStatus === PartSale::STATUS_CANCELLED
                    ? "Pembatalan Penjualan #{$partSale->sale_number}"
                    : "Kembali ke Draf Penjualan #{$partSale->sale_number}");
            }

            $readyToNotify = [];
            if ($newStatus === PartSale::STATUS_WAITING_STOCK) {
                $this->releaseReservedStock($partSale, "Penyesuaian ke Pemesanan #{$partSale->sale_number}");
                $partSale->update(['status' => $newStatus, 'ready_notified_at' => null]);
                $claimed = $this->waitingStock()->fulfillSale((int) $partSale->id);
                if ($claimed) {
                    $readyToNotify[] = $claimed;
                    $partSale->refresh();
                }
            } elseif (in_array($newStatus, [PartSale::STATUS_CONFIRMED, PartSale::STATUS_READY_TO_NOTIFY, PartSale::STATUS_WAITING_PICKUP, PartSale::STATUS_COMPLETED], true)) {
                $this->reserveAllDetailsOrFail($partSale, "Update Status Penjualan #{$partSale->sale_number}");
                $partSale->update(['status' => $newStatus]);
            } else {
                $partSale->update([
                    'status' => $newStatus,
                    'ready_notified_at' => $newStatus === PartSale::STATUS_DRAFT ? null : $partSale->ready_notified_at,
                ]);
            }

            if ($newStatus === PartSale::STATUS_CANCELLED) {
                $partSale->update([
                    'cancellation_reason' => $request->cancellation_reason ?: $partSale->cancellation_reason,
                    'cancelled_by' => Auth::id(),
                ]);
                $this->warrantyRegistrationService->removeByPartSale($partSale->id);
                // Kuota voucher kembali; aman dipanggil ulang saat batal dua kali.
                $this->voucherService->clearUsageBySource(PartSale::class, (int) $partSale->id);
                $this->payments()->reverseAll($partSale, Auth::id(), 'Penjualan dibatalkan');
            }

            if ($newStatus === PartSale::STATUS_COMPLETED) {
                // Selesai berarti barang diserahkan; boleh belum lunas,
                // sisa tetap piutang dan garansi mulai dari sini.
                $partSale->update(['delivered_at' => $partSale->delivered_at ?: now()]);
                $this->warrantyRegistrationService->activateForPartSale($partSale->fresh());
            }

            DB::commit();
            if (in_array($newStatus, [PartSale::STATUS_DRAFT, PartSale::STATUS_CANCELLED], true)) {
                $this->waitingStock()->fulfillQueue($partSale->details()->pluck('part_id')->all(), (int) $partSale->id, true);
            }
            $this->waitingStock()->notifyReady($readyToNotify ?? []);
            return $this->jsonOrRedirect('part-sales.show', [$partSale->id], 'Status penjualan berhasil diperbarui', $partSale);
        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal memperbarui status: ' . $e->getMessage(), ['error' => [$e->getMessage()]], 500);
        }
    }

    /**
     * Kirim/ulang WhatsApp "pesanan siap" secara manual dari halaman
     * detail penjualan. Meniru ServiceOrderController::sendWhatsAppSummary.
     */
    public function sendWhatsAppReadyNotification($id, WhatsAppMessageService $whatsAppMessageService)
    {
        $sale = PartSale::with('customer', 'details.part')->findOrFail($id);

        if (!in_array($sale->status, [PartSale::STATUS_READY_TO_NOTIFY, PartSale::STATUS_WAITING_PICKUP], true)) {
            return $this->errorResponse(
                'WhatsApp pesanan siap hanya bisa dikirim saat penjualan siap diberitahu atau menunggu diambil.',
                ['status' => ['Status penjualan belum siap diberitahu.']],
                422
            );
        }

        $outbound = $whatsAppMessageService->sendPartSaleReadyNotification($sale);

        if (!$outbound) {
            return $this->errorResponse('Pelanggan belum memiliki nomor WhatsApp yang valid.', ['phone' => ['Nomor pelanggan kosong.']], 422);
        }

        if ($sale->status === PartSale::STATUS_READY_TO_NOTIFY && config('whatsapp.notifications.part_sale_auto_waiting_pickup', true)) {
            // Update per model agar perubahan status tercatat audit.
            if ($sale->status === PartSale::STATUS_READY_TO_NOTIFY) {
                $sale->update(['status' => PartSale::STATUS_WAITING_PICKUP]);
            }
        }

        return $this->jsonOrRedirect('part-sales.show', [$sale->id], 'Pesan WhatsApp berhasil di-queue ke konsumen.');
    }

    private function reserveAllDetailsOrFail(PartSale $sale, string $notePrefix): void
    {
        $sale->load('details.part');

        foreach ($sale->details as $detail) {
            $part = $detail->part;
            if (!$part) {
                throw ValidationException::withMessages(['items' => ['Sparepart tidak ditemukan']]);
            }

            $need = max(0, (int) $detail->quantity - (int) ($detail->reserved_quantity ?? 0));
            if ($need <= 0) {
                continue;
            }

            if ((int) $part->stock < $need) {
                throw ValidationException::withMessages([
                    'items' => ["Stok {$part->name} tidak mencukupi. Tersedia {$part->stock}, dibutuhkan tambahan {$need}. Kurangi jumlah atau simpan sebagai Pemesanan."],
                ]);
            }

            $pricing = FIFOCostingService::consumeStock(
                $part,
                $need,
                PartSale::class,
                (int) $sale->id,
                $notePrefix,
                Auth::id() ?? $sale->created_by,
                $detail,
                null,
                (int) $detail->unit_price
            );

            $detail->update([
                'reserved_quantity' => ((int) ($detail->reserved_quantity ?? 0)) + $need,
                'source_purchase_detail_id' => $detail->source_purchase_detail_id ?: $pricing['source_purchase_detail_id'],
                'cost_price' => FIFOCostingService::mergeWeightedCost(
                    (int) ($detail->reserved_quantity ?? 0),
                    (int) ($detail->cost_price ?? 0),
                    $need,
                    (int) $pricing['cost_price']
                ),
                'cost_known' => ((int) ($detail->reserved_quantity ?? 0) === 0 || (bool) $detail->cost_known) && $pricing['cost_known'],
            ]);
        }
    }

    private function releaseReservedStock(PartSale $sale, string $notePrefix): void
    {
        $sale->load('details.part');

        foreach ($sale->details as $detail) {
            $part = $detail->part;
            $reserved = (int) ($detail->reserved_quantity ?? 0);

            if (!$part || $reserved <= 0) {
                continue;
            }

            FIFOCostingService::releaseStockForReference(
                PartSale::class,
                (int) $sale->id,
                $notePrefix,
                Auth::id() ?? $sale->created_by,
                (int) $detail->id
            );
            $detail->update(['reserved_quantity' => 0]);
        }
    }

    public function createFromOrder(Request $request)
    {
        $request->validate([
            'sales_order_id' => 'required|exists:part_sales_orders,id',
        ]);

        return $this->jsonOrRedirect('part-sales.create', ['sales_order_id' => $request->sales_order_id]);
    }

    public function returnDetail(Request $request, PartSale $partSale, PartSaleDetail $detail)
    {
        if ((int) $detail->part_sale_id !== (int) $partSale->id) {
            throw ValidationException::withMessages(['error' => 'Detail retur tidak valid untuk transaksi ini.']);
        }
        $validated = $request->validate([
            'quantity' => 'required|integer|min:1',
            'reason' => 'required|string|max:1000',
            'idempotency_key' => 'nullable|string|max:100',
        ], ['reason.required' => 'Alasan retur wajib diisi.']);

        $key = trim((string) ($validated['idempotency_key'] ?? '')) ?: null;
        if ($key && \App\Models\PartSaleReturn::where('idempotency_key', $key)->exists()) {
            return $this->jsonOrRedirect(null, [], 'Retur sudah tercatat sebelumnya');
        }

        DB::transaction(function () use ($partSale, $detail, $validated, $key) {
            $sale = PartSale::whereKey($partSale->id)->lockForUpdate()->firstOrFail();
            $lockedDetail = PartSaleDetail::whereKey($detail->id)->lockForUpdate()->firstOrFail();
            if ($sale->status !== PartSale::STATUS_COMPLETED) {
                throw ValidationException::withMessages(['error' => 'Retur hanya untuk penjualan selesai yang sudah diserahkan.']);
            }
            $returnable = (int) $lockedDetail->quantity - (int) ($lockedDetail->returned_quantity ?? 0);
            if ((int) $validated['quantity'] > $returnable) {
                throw ValidationException::withMessages(['quantity' => "Jumlah retur melebihi sisa yang bisa diretur ({$returnable})."]);
            }
            $registration = WarrantyRegistration::query()
                ->where('source_type', PartSale::class)->where('source_id', $sale->id)
                ->where('source_detail_id', $lockedDetail->id)->lockForUpdate()->first();
            if ($registration && $returnable - (int) $validated['quantity'] < (int) $registration->claimed_quantity) {
                throw ValidationException::withMessages(['quantity' => 'Unit yang sudah diklaim garansi tidak bisa diretur.']);
            }
            $oldGrandTotal = (int) $sale->grand_total;

            FIFOCostingService::releaseQuantityForSaleDetail(
                $lockedDetail,
                (int) $validated['quantity'],
                "Retur Penjualan #{$sale->sale_number}: {$validated['reason']}",
                Auth::id()
            );
            $lockedDetail->increment('returned_quantity', (int) $validated['quantity']);
            $lockedDetail->update([
                'reserved_quantity' => max(0, (int) $lockedDetail->reserved_quantity - (int) $validated['quantity']),
            ]);
            // Hitung ulang keranjang tersisa: diskon header, voucher
            // (gugur bila item syarat diretur), pajak, pembulatan.
            // Nominal retur = selisih grand total lama dan baru.
            $sale->refresh();
            if ($sale->voucher_code) {
                $this->voucherApplier->applyToPartSale($sale, $sale->voucher_code, $sale->voucher_code, (int) $sale->voucher_discount_amount);
            } else {
                $sale->recalculateTotals()->save();
            }
            $sale->refresh();
            $amount = max(0, $oldGrandTotal - (int) $sale->grand_total);
            \App\Models\PartSaleReturn::create([
                'part_sale_id' => $sale->id,
                'part_sale_detail_id' => $lockedDetail->id,
                'quantity' => (int) $validated['quantity'],
                'amount' => $amount,
                'reason' => $validated['reason'],
                'refund_method' => $sale->payment_method ?: 'cash',
                'idempotency_key' => $key,
                'created_by' => Auth::id(),
            ]);
            WarrantyRegistration::query()
                ->where('source_type', PartSale::class)
                ->where('source_id', $sale->id)
                ->where('source_detail_id', $lockedDetail->id)
                ->update(['quantity' => max(0, (int) $lockedDetail->quantity - (int) $lockedDetail->fresh()->returned_quantity)]);
            $excess = max(0, (int) $sale->fresh()->paid_amount - (int) $sale->fresh()->grand_total);
            if ($excess > 0) {
                $this->payments()->reversePartial($sale, $excess, Auth::id(), 'Retur penjualan: ' . $validated['reason']);
            }
            $sale->refresh()->applyPaymentSettlementStatus();
            $sale->save();
        });
        // Stok yang bebas dari retur langsung ke antrean tertua.
        $this->waitingStock()->fulfillQueue([(int) $detail->part_id], null, true);

        return $this->jsonOrRedirect(null, [], 'Retur penjualan berhasil dicatat');
    }

    public function claimWarranty(Request $request, PartSale $partSale, PartSaleDetail $detail)
    {
        if ((int) $detail->part_sale_id !== (int) $partSale->id) {
            throw ValidationException::withMessages(['error' => ['Detail garansi tidak valid untuk transaksi ini.']]);
        }
        $validated = $request->validate([
            'quantity' => 'nullable|integer|min:1',
            'warranty_claim_notes' => 'nullable|string|max:1000',
        ]);
        $quantity = (int) ($validated['quantity'] ?? 1);

        DB::transaction(function () use ($partSale, $detail, $validated, $quantity) {
            $sale = PartSale::whereKey($partSale->id)->lockForUpdate()->firstOrFail();
            $lockedDetail = PartSaleDetail::whereKey($detail->id)->lockForUpdate()->firstOrFail();
            if ($sale->status !== PartSale::STATUS_COMPLETED) {
                throw ValidationException::withMessages(['error' => ['Garansi baru aktif sesudah penjualan selesai dan barang diserahkan.']]);
            }
            if ((int) ($lockedDetail->warranty_period_days ?? 0) <= 0 || empty($lockedDetail->warranty_end_date)) {
                throw ValidationException::withMessages(['error' => ['Item ini tidak memiliki garansi.']]);
            }
            if (now()->startOfDay()->gt(Carbon::parse($lockedDetail->warranty_end_date)->startOfDay())) {
                throw ValidationException::withMessages(['error' => ['Masa garansi item ini sudah berakhir.']]);
            }
            $registration = WarrantyRegistration::query()
                ->where('source_type', PartSale::class)
                ->where('source_id', $sale->id)
                ->where('source_detail_id', $lockedDetail->id)
                ->lockForUpdate()
                ->first();
            $totalUnits = (int) ($registration->quantity ?? max(1, (int) $lockedDetail->quantity - (int) ($lockedDetail->returned_quantity ?? 0)));
            $claimed = (int) ($registration->claimed_quantity ?? (!empty($lockedDetail->warranty_claimed_at) ? $totalUnits : 0));
            if ($quantity > max(0, $totalUnits - $claimed)) {
                throw ValidationException::withMessages(['quantity' => 'Jumlah klaim melebihi unit garansi yang tersisa.']);
            }

            // Antrean pre-order tertua didahulukan sebelum unit
            // pengganti garansi mengambil stok yang sama.
            $this->waitingStock()->fulfillQueue([(int) $lockedDetail->part_id], (int) $sale->id, true);
            // Unit pengganti mengurangi stok FIFO; stok habis menolak
            // klaim utuh, bukan mencatat klaim tanpa barang pengganti.
            $part = Part::whereKey($lockedDetail->part_id)->lockForUpdate()->firstOrFail();
            FIFOCostingService::consumeStock(
                $part,
                $quantity,
                PartSale::class,
                (int) $sale->id,
                "Pengganti garansi Penjualan #{$sale->sale_number}",
                Auth::id(),
                $lockedDetail,
                null,
                0,
                'out',
                ['source' => 'warranty']
            );

            $claimed += $quantity;
            $fullyClaimed = $claimed >= $totalUnits;
            $lockedDetail->update([
                'warranty_claimed_at' => $fullyClaimed ? now() : $lockedDetail->warranty_claimed_at,
                'warranty_claim_notes' => $validated['warranty_claim_notes'] ?? $lockedDetail->warranty_claim_notes,
            ]);
            if (!$registration) {
                $registration = WarrantyRegistration::create([
                    'source_type' => PartSale::class,
                    'source_id' => $sale->id,
                    'source_detail_id' => $lockedDetail->id,
                    'warrantable_type' => Part::class,
                    'warrantable_id' => $lockedDetail->part_id,
                    'warranty_period_days' => (int) $lockedDetail->warranty_period_days,
                    'customer_id' => $sale->customer_id,
                    'quantity' => $totalUnits,
                    'claimed_quantity' => 0,
                    'status' => 'active',
                    'warranty_start_date' => $lockedDetail->warranty_start_date,
                    'warranty_end_date' => $lockedDetail->warranty_end_date,
                ]);
            }
            if ($registration) {
                $registration->update([
                    'quantity' => $totalUnits,
                    'claimed_quantity' => $claimed,
                    'status' => $fullyClaimed ? 'claimed' : 'active',
                    'claimed_at' => $fullyClaimed ? now() : $registration->claimed_at,
                    'claimed_by' => Auth::id(),
                    'claim_notes' => $validated['warranty_claim_notes'] ?? $registration->claim_notes,
                ]);
            }
        });

        return $this->jsonOrRedirect(null, [], 'Klaim garansi berhasil dicatat');
    }

    private function applyUnifiedWarrantyFilters(
        $query,
        string $search,
        string $status,
        string $sourceType,
        string $itemType,
        ?int $customerId,
        ?int $vehicleId,
        ?int $mechanicId,
        ?string $dateFrom,
        ?string $dateTo,
        Carbon $today,
        Carbon $expiringDate
    )
    {
        $query->where('warranty_period_days', '>', 0);

        if ($sourceType === 'part_sale') {
            $query->where('source_type', PartSale::class);
        } elseif ($sourceType === 'service_order') {
            $query->where('source_type', ServiceOrder::class);
        }

        if ($itemType === 'part') {
            $query->where('warrantable_type', Part::class);
        } elseif ($itemType === 'service') {
            $query->where('warrantable_type', Service::class);
        }

        if ($customerId) {
            $query->where('customer_id', $customerId);
        }

        if ($vehicleId) {
            $query->where('vehicle_id', $vehicleId);
        }

        if ($mechanicId) {
            $serviceOrderIds = ServiceOrder::query()
                ->where('mechanic_id', $mechanicId)
                ->pluck('id');

            $query->where('source_type', ServiceOrder::class)
                ->whereIn('source_id', $serviceOrderIds);
        }

        if (!empty($dateFrom)) {
            $query->whereDate('warranty_start_date', '>=', $dateFrom);
        }

        if (!empty($dateTo)) {
            $query->whereDate('warranty_start_date', '<=', $dateTo);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('metadata->item_name', 'like', '%' . $search . '%')
                    ->orWhere('metadata->part_name', 'like', '%' . $search . '%')
                    ->orWhere('metadata->part_number', 'like', '%' . $search . '%')
                    ->orWhere('metadata->part_sale_number', 'like', '%' . $search . '%')
                    ->orWhere('metadata->service_order_number', 'like', '%' . $search . '%')
                    ->orWhereHas('customer', function ($customerQuery) use ($search) {
                        $customerQuery->where('name', 'like', '%' . $search . '%');
                    });
            });
        }

        if ($status === 'active') {
            $query->whereNull('claimed_at')
                ->whereDate('warranty_end_date', '>=', $today);
        } elseif ($status === 'expiring') {
            $query->whereNull('claimed_at')
                ->whereBetween('warranty_end_date', [$today, $expiringDate]);
        } elseif ($status === 'expired') {
            $query->whereNull('claimed_at')
                ->whereDate('warranty_end_date', '<', $today);
        } elseif ($status === 'claimed') {
            $query->whereNotNull('claimed_at');
        }

        return $query;
    }

    private function resolveUnifiedWarrantyStatus(WarrantyRegistration $registration, int $expiringInDays): string
    {
        if (!empty($registration->claimed_at)) {
            return 'claimed';
        }

        $today = now()->startOfDay();
        $endDate = $registration->warranty_end_date ? Carbon::parse($registration->warranty_end_date)->startOfDay() : null;

        if (!$endDate || $endDate->lt($today)) {
            return 'expired';
        }

        $threshold = (clone $today)->addDays(max(1, $expiringInDays));
        if ($endDate->lte($threshold)) {
            return 'expiring';
        }

        return 'active';
    }

    private function buildWarrantyData(array $item, string $saleDate, ?Part $part = null): array
    {
        $periodDays = (int) ($item['warranty_period_days'] ?? 0);

        if ($periodDays <= 0 && $part && $part->has_warranty) {
            $periodDays = (int) ($part->warranty_duration_days ?? 0);
        }

        if ($periodDays <= 0) {
            return [
                'warranty_period_days' => 0,
                'warranty_start_date' => null,
                'warranty_end_date' => null,
            ];
        }

        $startDate = Carbon::parse($saleDate)->startOfDay();
        $endDate = (clone $startDate)->addDays($periodDays);

        return [
            'warranty_period_days' => $periodDays,
            'warranty_start_date' => $startDate->toDateString(),
            'warranty_end_date' => $endDate->toDateString(),
        ];
    }

    private function getCashDenominations()
    {
        return CashDenomination::query()
            ->with('drawerStock')
            ->where('is_active', true)
            ->orderBy('value')
            ->get(['id', 'value'])
            ->map(function ($denomination) {
                return [
                    'id' => $denomination->id,
                    'value' => (int) $denomination->value,
                    'quantity' => (int) ($denomination->drawerStock->quantity ?? 0),
                ];
            })
            ->values();
    }
}
