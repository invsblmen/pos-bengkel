<?php
namespace App\Http\Controllers\Apps;

use App\Events\PartPurchaseCreated;
use App\Events\PartPurchaseUpdated;
use App\Http\Controllers\Controller;
use App\Models\BusinessProfile;
use App\Models\CashDenomination;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartStockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\PartPurchasePendingNotification;
use App\Services\DiscountTaxService;
use App\Services\PartPurchaseCorrectionService;
use App\Services\PaymentRecordingService;
use App\Services\PartSaleWaitingStockService;
use App\Support\DispatchesBroadcastSafely;
use App\Support\CsvExport;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use Throwable;

class PartPurchaseController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    private function payments(): PaymentRecordingService
    {
        return app(PaymentRecordingService::class);
    }
    private function purchaseValidationMessages(): array
    {
        return [
            'supplier_id.required' => 'Supplier wajib dipilih.',
            'supplier_id.exists' => 'Supplier yang dipilih tidak ditemukan.',
            'purchase_date.required' => 'Tanggal pembelian wajib diisi.',
            'purchase_date.date' => 'Tanggal pembelian tidak valid.',
            'expected_delivery_date.after_or_equal' => 'Perkiraan tiba tidak boleh sebelum tanggal pembelian.',
            'due_date.after_or_equal' => 'Jatuh tempo tidak boleh sebelum tanggal pembelian.',
            'items.required' => 'Tambahkan minimal satu item sparepart.',
            'items.min' => 'Tambahkan minimal satu item sparepart.',
            'items.*.part_id.required' => 'Sparepart pada setiap baris wajib dipilih.',
            'items.*.quantity.min' => 'Jumlah item minimal 1.',
            'items.*.unit_price.required' => 'Harga beli setiap item wajib diisi.',
            'items.*.unit_price.min' => 'Harga beli harus lebih dari Rp0. Periksa faktur supplier.',
            'applied_amount.min' => 'Pembayaran tidak boleh negatif.',
        ];
    }

    public function index(Request $request)
    {
        $query = PartPurchase::query()->where('purchase_number', 'not like', 'STK-%')
            ->select(['id', 'purchase_number', 'supplier_id', 'purchase_date', 'expected_delivery_date', 'actual_delivery_date', 'due_date', 'first_received_at', 'status', 'total_amount', 'discount_amount', 'tax_amount', 'rounding_adjustment', 'grand_total', 'payment_method', 'paid_amount', 'remaining_amount', 'payment_status', 'transfer_destination', 'notes', 'created_at', 'updated_at'])
            ->with(['supplier:id,name', 'details' => fn ($q) => $q->select('id', 'part_purchase_id', 'part_id', 'quantity', 'received_quantity', 'final_amount', 'subtotal')->with('part:id,name')])
            ->withCount('details');

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }
        if ($request->filled('status')) {
            $this->applyStatusFilter($query, $request->status);
        }
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }
        if ($request->input('queue') === 'unpaid') {
            $debt = PartPurchase::supplierDebtExpression();
            $query->where('status', '!=', 'cancelled')->whereRaw("{$debt} > 0");
        }
        if ($request->input('queue') === 'due') {
            $debt = PartPurchase::supplierDebtExpression();
            $query->where('status', '!=', 'cancelled')->whereRaw("{$debt} > 0")
                ->whereNotNull('due_date')->whereDate('due_date', '<=', now('Asia/Jakarta')->addDays(7)->toDateString());
        }
        if ($request->filled('date_from')) {
            $query->whereDate('purchase_date', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('purchase_date', '<=', $request->date_to);
        }
        if ($request->filled('q')) {
            $q = trim((string) $request->q);
            $query->where(function ($sub) use ($q) {
                $sub->where('purchase_number', 'like', "%{$q}%")
                    ->orWhere('notes', 'like', "%{$q}%")
                    ->orWhereHas('supplier', fn ($supplier) => $supplier->where('name', 'like', "%{$q}%"))
                    ->orWhereHas('details.part', fn ($part) => $part->where('name', 'like', "%{$q}%")
                        ->orWhere('part_number', 'like', "%{$q}%")
                        ->orWhere('local_code', 'like', "%{$q}%"));
            });
        }

        // Belum diterima dan utang diterima adalah antrean tindakan
        // tertua; pembelian lunas dan batal adalah riwayat terbaru.
        $purchases = $query
            ->when($request->input('queue') === 'due', fn ($q) => $q->orderBy('due_date'))
            ->orderByRaw("CASE WHEN status = 'ordered' THEN 0 WHEN status = 'pending' THEN 1 WHEN status = 'received' AND remaining_amount > 0 THEN 2 ELSE 3 END")
            ->orderByRaw("CASE WHEN status = 'cancelled' OR (status = 'received' AND remaining_amount <= 0) THEN created_at END DESC")
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(in_array((int) $request->input('per_page'), [10, 15, 25, 50], true) ? (int) $request->input('per_page') : 15)
            ->withQueryString();
        $purchases->getCollection()->transform(function (PartPurchase $purchase) {
            $names = $purchase->details->map(fn ($detail) => $detail->part?->name)->filter()->values();
            $purchase->setAttribute('items_count', (int) $purchase->details_count);
            $purchase->setAttribute('items_summary', $names->take(2)->implode(', ') . ($names->count() > 2 ? ' +' . ($names->count() - 2) . ' item lain' : ''));
            $purchase->setAttribute('receiving_state', $purchase->receivingState());
            $purchase->setAttribute('received_quantity', (int) $purchase->details->sum('received_quantity'));
            $purchase->setAttribute('ordered_quantity', (int) $purchase->details->sum('quantity'));
            $purchase->setAttribute('supplier_debt_amount', $purchase->supplierDebtAmount());
            $purchase->setAttribute('received_amount', $purchase->receivedAmount());
            $purchase->unsetRelation('details');

            return $purchase;
        });

        $debtExpression = PartPurchase::supplierDebtExpression();
        $unpaid = PartPurchase::where('status', '!=', 'cancelled')->whereRaw("{$debtExpression} > 0");
        $user = $request->user();

        return inertia('Dashboard/PartPurchases/Index', [
            'purchases' => $purchases,
            'queue' => [
                'ordered' => PartPurchase::where('status', 'ordered')->count(),
                'pending' => PartPurchase::where('status', 'pending')->count(),
                'unpaid' => (clone $unpaid)->count(),
                'unpaid_amount' => (int) round((float) (clone $unpaid)->sum(DB::raw($debtExpression))),
                'due_soon' => (clone $unpaid)->whereNotNull('due_date')->whereDate('due_date', '<=', now('Asia/Jakarta')->addDays(7)->toDateString())->count(),
                'overdue' => (clone $unpaid)->whereNotNull('due_date')->whereDate('due_date', '<', now('Asia/Jakarta')->toDateString())->count(),
            ],
            'can' => [
                'create' => $user->can('part-purchases-create'),
                'update' => $user->can('part-purchases-update'),
            ],
            'filters' => [
                'q' => $request->q,
                'supplier_id' => $request->supplier_id,
                'status' => $request->status,
                'queue' => $request->queue,
                'date_from' => $request->date_from,
                'date_to' => $request->date_to,
                'payment_status' => $request->payment_status,
                'per_page' => $request->per_page,
            ],
        ]);
    }

    private function applyStatusFilter($query, string $status): void
    {
        if ($status === 'partially_received') {
            $query->whereIn('status', ['pending', 'ordered'])
                ->whereHas('details', fn ($d) => $d->where('received_quantity', '>', 0));
            return;
        }
        $query->where('status', $status);
    }


    public function export(Request $request)
    {
        $query = PartPurchase::query()->where('purchase_number', 'not like', 'STK-%')->with(['supplier:id,name', 'details']);
        if ($request->filled('supplier_id')) $query->where('supplier_id', $request->supplier_id);
        if ($request->filled('status')) $this->applyStatusFilter($query, $request->status);
        if (in_array($request->input('queue'), ['unpaid', 'due'], true)) {
            $debt = PartPurchase::supplierDebtExpression();
            $query->where('status', '!=', 'cancelled')->whereRaw("{$debt} > 0");
            if ($request->input('queue') === 'due') {
                $query->whereNotNull('due_date')->whereDate('due_date', '<=', now('Asia/Jakarta')->addDays(7)->toDateString());
            }
        }
        if ($request->filled('payment_status')) $query->where('payment_status', $request->payment_status);
        if ($request->filled('date_from')) $query->whereDate('purchase_date', '>=', $request->date_from);
        if ($request->filled('date_to')) $query->whereDate('purchase_date', '<=', $request->date_to);
        if ($request->filled('q')) {
            $q = trim((string) $request->q);
            $query->where(fn ($sub) => $sub->where('purchase_number', 'like', "%{$q}%")
                ->orWhereHas('supplier', fn ($supplier) => $supplier->where('name', 'like', "%{$q}%"))
                ->orWhereHas('details.part', fn ($part) => $part->where('name', 'like', "%{$q}%")
                    ->orWhere('part_number', 'like', "%{$q}%")->orWhere('local_code', 'like', "%{$q}%")));
        }

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            CsvExport::bom($out);
            CsvExport::row($out, ['Nomor', 'Tanggal', 'Supplier', 'Status', 'Jatuh Tempo', 'Total', 'Diterima', 'Dibayar', 'Utang Supplier']);
            foreach ($query->orderBy('created_at')->cursor() as $purchase) {
                CsvExport::row($out, [$purchase->purchase_number, optional($purchase->purchase_date)->format('Y-m-d'), $purchase->supplier?->name, $purchase->receivingState(), optional($purchase->due_date)->format('Y-m-d'), (int) $purchase->grand_total, $purchase->receivedAmount(), (int) $purchase->paid_amount, $purchase->supplierDebtAmount()]);
            }
            fclose($out);
        }, 'pembelian-sparepart.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    public function create()
    {
        return inertia('Dashboard/PartPurchases/Create', [
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'supplier_id' => 'required|exists:suppliers,id',
            'purchase_date' => 'required|date',
            'expected_delivery_date' => 'nullable|date|after_or_equal:purchase_date',
            'due_date' => 'nullable|date|after_or_equal:purchase_date',
            'idempotency_key' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:pending,ordered',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:1',
            'items.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.discount_value' => 'nullable|numeric|min:0',
            // Margin fields for profit calculation (per supplier per part)
            'items.*.margin_type' => 'required|in:percent,fixed',
            'items.*.margin_value' => 'required|numeric|min:0',
            // Promo discount
            'items.*.promo_discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.promo_discount_value' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
        ], $this->purchaseValidationMessages());


        DiscountTaxService::assertPercentWithin100($validated, [
            ['discount_type', 'discount_value', 'Diskon'],
            ['tax_type', 'tax_value', 'Pajak'],
        ], [
            ['discount_type', 'discount_value', 'Diskon item'],
            ['promo_discount_type', 'promo_discount_value', 'Promo'],
        ]);

        Supplier::assertSelectable((int) $validated['supplier_id']);

        $idempotencyKey = trim((string) ($validated['idempotency_key'] ?? '')) ?: null;
        if ($idempotencyKey && ($existing = PartPurchase::where('idempotency_key', $idempotencyKey)->first())) {
            return $this->jsonOrRedirect('part-purchases.show', [$existing->id], 'Pembelian sudah tersimpan sebelumnya', $existing->toArray());
        }

        DB::beginTransaction();
        try {
            // Calculate total with item discounts
            $totalAmount = 0;
            $itemsWithDetails = [];

            foreach ($validated['items'] as $item) {
                $subtotal = $item['quantity'] * $item['unit_price'];

                // Calculate item discount
                $finalAmount = DiscountTaxService::calculateAmountWithDiscount(
                    $subtotal,
                    $item['discount_type'] ?? 'none',
                    $item['discount_value'] ?? 0
                );

                $itemsWithDetails[] = array_merge($item, [
                    'subtotal' => $subtotal,
                    'final_amount' => $finalAmount
                ]);

                $totalAmount += $finalAmount;
            }

            // Create purchase
            $purchase = PartPurchase::create([
                'supplier_id' => $validated['supplier_id'],
                'purchase_date' => $validated['purchase_date'],
                'expected_delivery_date' => $validated['expected_delivery_date'] ?? null,
                'due_date' => $validated['due_date'] ?? null,
                'idempotency_key' => $idempotencyKey,
                'status' => $validated['status'] ?? 'pending',
                'total_amount' => $totalAmount,
                'notes' => $validated['notes'] ?? null,
                'payment_method' => $validated['payment_method'] ?? 'cash',
                // Dibayar dicatat PaymentRecordingService sesudah total
                // final, agar DP mengurangi laci dan masuk buku.
                'paid_amount' => 0,
                'transfer_destination' => $validated['transfer_destination'] ?? null,
                'payment_meta' => null,
                'discount_type' => $validated['discount_type'] ?? 'none',
                'discount_value' => $validated['discount_value'] ?? 0,
                'tax_type' => $validated['tax_type'] ?? 'none',
                'tax_value' => $validated['tax_value'] ?? 0,
                // Store first item's unit cost as reference (will use FIFO)
                'unit_cost' => $itemsWithDetails[0]['unit_price'] ?? 0,
                'margin_type' => $itemsWithDetails[0]['margin_type'] ?? 'percent',
                'margin_value' => $itemsWithDetails[0]['margin_value'] ?? 0,
                'promo_discount_type' => $itemsWithDetails[0]['promo_discount_type'] ?? 'none',
                'promo_discount_value' => $itemsWithDetails[0]['promo_discount_value'] ?? 0,
            ]);

            // Create purchase details with comprehensive price calculations
            foreach ($itemsWithDetails as $item) {
                $detail = PartPurchaseDetail::create([
                    'part_purchase_id' => $purchase->id,
                    'part_id' => $item['part_id'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'subtotal' => $item['subtotal'],
                    'discount_type' => $item['discount_type'] ?? 'none',
                    'discount_value' => $item['discount_value'] ?? 0,
                    'margin_type' => $item['margin_type'] ?? 'percent',
                    'margin_value' => $item['margin_value'] ?? 0,
                    'promo_discount_type' => $item['promo_discount_type'] ?? 'none',
                    'promo_discount_value' => $item['promo_discount_value'] ?? 0,
                    'created_by' => Auth::id(),
                ]);

                // Calculate all pricing fields comprehensively
                $detail->calculateAllPrices()->save();
            }

            // Calculate totals with discount and tax
            $purchase->recalculateTotals()->save();

            $this->payments()->syncCumulative(
                $purchase,
                (int) ($validated['applied_amount'] ?? $validated['paid_amount'] ?? 0),
                [
                    'payment_method' => $validated['payment_method'] ?? 'cash',
                    'transfer_destination' => $validated['transfer_destination'] ?? null,
                    'payment_meta' => $validated['payment_meta'] ?? [],
                    'previous_payment_meta' => [],
                ],
                'out',
                Auth::id()
            );

            DB::commit();

            $this->dispatchBroadcastSafely(fn () => broadcast(new PartPurchaseCreated($purchase->fresh()->toArray())), PartPurchaseCreated::class);

            $this->notifyPendingPurchase($purchase, 'created');

            return $this->jsonOrRedirect('part-purchases.show', [$purchase->id], 'Pembelian berhasil dibuat dengan nomor: ' . $purchase->purchase_number, $purchase->toArray());
        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Illuminate\Database\QueryException $e) {
            DB::rollBack();
            if ($idempotencyKey && ($existing = PartPurchase::where('idempotency_key', $idempotencyKey)->first())) {
                return $this->jsonOrRedirect('part-purchases.show', [$existing->id], 'Pembelian sudah tersimpan sebelumnya', $existing->toArray());
            }
            return $this->errorResponse('Gagal membuat pembelian: ' . $e->getMessage(), ['error' => ['Gagal membuat pembelian: ' . $e->getMessage()]], 422);
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal membuat pembelian: ' . $e->getMessage(), ['error' => ['Gagal membuat pembelian: ' . $e->getMessage()]], 422);
        }
    }

    public function show(Request $request, $id)
    {
        $purchase = PartPurchase::with([
            'supplier',
            'details.part.category',
            'corrections.part',
            'corrections.creator',
            'paymentRecords' => fn ($q) => $q->orderBy('id'),
        ])->findOrFail($id);
        $purchase->setAttribute('receiving_state', $purchase->receivingState());
        $purchase->setAttribute('received_amount', $purchase->receivedAmount());
        $purchase->setAttribute('supplier_debt_amount', $purchase->supplierDebtAmount());

        $purchase->details->each(function ($detail) {
            $detail->setAttribute('remaining_quantity', $detail->getRemainingQuantity());
        });

        return inertia('Dashboard/PartPurchases/Show', [
            'purchase' => $purchase,
            'cashDenominations' => $this->getCashDenominations(),
            'can' => [
                'update' => $request->user()->can('part-purchases-update'),
                'managerial' => $request->user()->can('reports-access') || $request->user()->isSuperAdmin(),
            ],
            // Retur boleh kasir beralasan; koreksi detail tetap
            // super-admin. Keduanya hanya pembelian diterima.
            'canReturnPurchase' => $request->user()->can('part-purchases-return')
                && $purchase->details->sum('received_quantity') > 0
                && !str_starts_with((string) $purchase->purchase_number, 'STK-'),
            'canCorrectPurchase' => Auth::user()?->isSuperAdmin() === true
                && $purchase->status === 'received'
                && !str_starts_with((string) $purchase->purchase_number, 'STK-'),
        ]);
    }

    public function returnDetail(Request $request, $id, $detailId)
    {
        $validated = $request->validate([
            'quantity' => 'required|integer|min:1',
            'reason' => 'required|string|max:1000',
            'idempotency_key' => 'required|string|max:100',
        ], [
            'quantity.required' => 'Jumlah retur wajib diisi.',
            'quantity.min' => 'Jumlah retur minimal 1.',
            'reason.required' => 'Alasan retur wajib diisi.',
        ]);

        \App\Services\AuditLogger::requireReason($validated['reason'], 'reason');
        app(PartPurchaseCorrectionService::class)->returnItem(
            $request->user(),
            (int) $id,
            (int) $detailId,
            (int) $validated['quantity'],
            $validated['reason'],
            $validated['idempotency_key']
        );

        return $this->jsonOrRedirect(null, [], 'Retur pembelian berhasil dicatat.');
    }

    public function correctDetail(Request $request, $id, $detailId)
    {
        $validated = $request->validate([
            'quantity' => 'required|integer|min:0',
            'unit_price' => 'required|integer|min:0',
            'reason' => 'required|string|max:1000',
            'idempotency_key' => 'required|string|max:100',
        ], [
            'quantity.required' => 'Jumlah koreksi wajib diisi.',
            'unit_price.required' => 'Harga beli koreksi wajib diisi.',
            'reason.required' => 'Alasan koreksi wajib diisi.',
        ]);

        app(PartPurchaseCorrectionService::class)->correctItem(
            $request->user(),
            (int) $id,
            (int) $detailId,
            (int) $validated['quantity'],
            (int) $validated['unit_price'],
            $validated['reason'],
            $validated['idempotency_key']
        );

        return $this->jsonOrRedirect(null, [], 'Koreksi pembelian berhasil dicatat.');
    }

    public function print($id)
    {
        $purchase = PartPurchase::with(['supplier', 'details.part.category', 'paymentRecords' => fn ($q) => $q->orderBy('id')])
            ->findOrFail($id);
        $purchase->setAttribute('receiving_state', $purchase->receivingState());
        $purchase->setAttribute('received_amount', $purchase->receivedAmount());
        $purchase->setAttribute('supplier_debt_amount', $purchase->supplierDebtAmount());

        return inertia('Dashboard/PartPurchases/Print', [
            'purchase' => $purchase,
            'businessProfile' => BusinessProfile::first(),
        ]);
    }

    public function edit($id)
    {
        $purchase = PartPurchase::with(['supplier', 'details.part.category'])
            ->findOrFail($id);

        if (!in_array($purchase->status, ['pending', 'ordered']) || $purchase->details->sum('received_quantity') > 0) {
            return $this->jsonOrRedirect('part-purchases.show', [$id], 'Pembelian yang sudah diterima sebagian tidak bisa diedit. Terima sisanya atau pakai retur/koreksi.', null, 302, 'error');
        }

        return inertia('Dashboard/PartPurchases/Edit', [
            'purchase' => $purchase,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function update(Request $request, $id)
    {
        $purchase = PartPurchase::findOrFail($id);

        $validated = $request->validate([
            'supplier_id' => 'required|exists:suppliers,id',
            'purchase_date' => 'required|date',
            'expected_delivery_date' => 'nullable|date|after_or_equal:purchase_date',
            'due_date' => 'nullable|date|after_or_equal:purchase_date',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:pending,ordered',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'idempotency_key' => 'nullable|string|max:100',
            'expected_updated_at' => 'nullable|string|max:50',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:1',
            'items.*.discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.discount_value' => 'nullable|numeric|min:0',
            'items.*.margin_type' => 'required|in:percent,fixed',
            'items.*.margin_value' => 'required|numeric|min:0',
            'items.*.promo_discount_type' => 'nullable|in:none,percent,fixed',
            'items.*.promo_discount_value' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:none,percent,fixed',
            'discount_value' => 'nullable|numeric|min:0',
            'tax_type' => 'nullable|in:none,percent,fixed',
            'tax_value' => 'nullable|numeric|min:0',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
        ], $this->purchaseValidationMessages());


        DiscountTaxService::assertPercentWithin100($validated, [
            ['discount_type', 'discount_value', 'Diskon'],
            ['tax_type', 'tax_value', 'Pajak'],
        ], [
            ['discount_type', 'discount_value', 'Diskon item'],
            ['promo_discount_type', 'promo_discount_value', 'Promo'],
        ]);

        Supplier::assertSelectable((int) $validated['supplier_id'], $purchase->supplier_id ? (int) $purchase->supplier_id : null);

        DB::beginTransaction();
        try {
            // Kunci baris yang sama dengan terima barang: edit dan
            // terima bersamaan tidak bisa saling menghidupkan final.
            $purchase = PartPurchase::whereKey($id)->lockForUpdate()->firstOrFail();
            if (!in_array($purchase->status, ['pending', 'ordered'], true)
                || $purchase->details()->lockForUpdate()->sum('received_quantity') > 0) {
                throw ValidationException::withMessages(['error' => 'Pembelian yang sudah diterima sebagian atau final tidak bisa diedit.']);
            }
            if (!empty($validated['expected_updated_at'])
                && $validated['expected_updated_at'] !== optional($purchase->updated_at)->toISOString()) {
                throw ValidationException::withMessages(['error' => 'Pembelian ini sudah diubah di tab atau perangkat lain. Muat ulang halaman agar isian lama tidak menimpa perubahan terbaru.']);
            }
            if ((int) $purchase->paid_amount > 0 && (int) $validated['supplier_id'] !== (int) $purchase->supplier_id) {
                throw ValidationException::withMessages(['supplier_id' => 'Supplier tidak bisa diganti sesudah ada pembayaran/DP. Batalkan pembayaran dulu atau buat pembelian baru.']);
            }
            $previousPaymentMeta = is_array($purchase->payment_meta) ? $purchase->payment_meta : [];
            // Update purchase header
            $purchase->update([
                'status' => $validated['status'] ?? $purchase->status,
                'supplier_id' => $validated['supplier_id'],
                'purchase_date' => $validated['purchase_date'],
                'expected_delivery_date' => $validated['expected_delivery_date'] ?? null,
                'due_date' => array_key_exists('due_date', $validated) ? $validated['due_date'] : $purchase->due_date,
                'notes' => $validated['notes'] ?? null,
                'transfer_destination' => $validated['transfer_destination'] ?? $purchase->transfer_destination ?? null,
                'payment_method' => $validated['payment_method'] ?? $purchase->payment_method ?? 'cash',
                // Target kumulatif diterapkan PaymentRecordingService
                // sesudah total final; dibayar lama dipertahankan dulu.
                'paid_amount' => (int) $purchase->paid_amount,
                'payment_meta' => $validated['payment_meta'] ?? $purchase->payment_meta ?? null,
                'discount_type' => $validated['discount_type'] ?? 'none',
                'discount_value' => $validated['discount_value'] ?? 0,
                'tax_type' => $validated['tax_type'] ?? 'none',
                'tax_value' => $validated['tax_value'] ?? 0,
                'updated_by' => Auth::id(),
            ]);

            // Delete old details and create new ones
            $purchase->details()->delete();

            // Create new details with comprehensive price calculations
            foreach ($validated['items'] as $itemData) {
                $subtotal = $itemData['quantity'] * $itemData['unit_price'];
                $detail = PartPurchaseDetail::create([
                    'part_purchase_id' => $purchase->id,
                    'part_id' => $itemData['part_id'],
                    'quantity' => $itemData['quantity'],
                    'unit_price' => $itemData['unit_price'],
                    'subtotal' => $subtotal,
                    'discount_type' => $itemData['discount_type'] ?? 'none',
                    'discount_value' => $itemData['discount_value'] ?? 0,
                    'margin_type' => $itemData['margin_type'] ?? 'percent',
                    'margin_value' => $itemData['margin_value'] ?? 0,
                    'promo_discount_type' => $itemData['promo_discount_type'] ?? 'none',
                    'promo_discount_value' => $itemData['promo_discount_value'] ?? 0,
                    'created_by' => Auth::id(),
                ]);

                // Calculate all pricing fields comprehensively (consistent with store)
                $detail->calculateAllPrices()->save();
            }

            // Recalculate totals (consistent with store)
            $purchase->recalculateTotals()->save();

            if ((int) $purchase->paid_amount > (int) $purchase->grand_total
                && (int) ($validated['applied_amount'] ?? $validated['paid_amount'] ?? $purchase->paid_amount) >= (int) $purchase->paid_amount) {
                throw ValidationException::withMessages([
                    'items' => 'Total baru lebih kecil dari yang sudah dibayar ke supplier. Kurangi pembayaran dulu atau naikkan totalnya.',
                ]);
            }

            $this->payments()->syncCumulative(
                $purchase,
                (int) ($validated['applied_amount'] ?? $validated['paid_amount'] ?? $purchase->paid_amount ?? 0),
                [
                    'payment_method' => $validated['payment_method'] ?? $purchase->payment_method ?? 'cash',
                    'transfer_destination' => $validated['transfer_destination'] ?? $purchase->transfer_destination,
                    'payment_meta' => $validated['payment_meta'] ?? $previousPaymentMeta,
                    'previous_payment_meta' => $previousPaymentMeta,
                ],
                'out',
                Auth::id()
            );

            DB::commit();

            $this->dispatchBroadcastSafely(fn () => broadcast(new PartPurchaseUpdated($purchase->fresh()->toArray())), PartPurchaseUpdated::class);

            return $this->jsonOrRedirect('part-purchases.show', [$purchase->id], 'Pembelian berhasil diperbarui.', $purchase->toArray());
        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal memperbarui pembelian: ' . $e->getMessage(), ['error' => ['Gagal memperbarui pembelian: ' . $e->getMessage()]], 422);
        }
    }

    // Jatuh tempo sering baru disepakati saat barang datang, jadi
    // tetap bisa diubah dari detail sesudah penerimaan sebagian.
    public function updateDueDate(Request $request, $id)
    {
        $purchase = PartPurchase::findOrFail($id);
        $validated = $request->validate([
            'due_date' => 'nullable|date|after_or_equal:' . $purchase->purchase_date->toDateString(),
        ], ['due_date.after_or_equal' => 'Jatuh tempo tidak boleh sebelum tanggal pembelian.']);
        if ($purchase->status === 'cancelled') {
            throw ValidationException::withMessages(['due_date' => 'Pembelian batal tidak punya jatuh tempo utang.']);
        }
        $purchase->update(['due_date' => $validated['due_date'] ?? null]);
        return $this->jsonOrRedirect('part-purchases.show', [$purchase->id], 'Jatuh tempo utang diperbarui.', $purchase->toArray());
    }

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,ordered,received,cancelled',
            'actual_delivery_date' => 'nullable|date|before_or_equal:today',
            'items' => 'nullable|array',
            'items.*.detail_id' => 'required_with:items|integer',
            'items.*.quantity' => 'required_with:items|integer|min:0',
            'items.*.expected_received_quantity' => 'nullable|integer|min:0',
        ]);

        DB::beginTransaction();
        try {
            // Kunci baris pembelian dan cek status final di bawah kunci,
            // agar dua terima bersamaan tidak menambah stok dua kali.
            $purchase = PartPurchase::whereKey($id)->lockForUpdate()->firstOrFail();
            $oldStatus = $purchase->status;
            $newStatus = $validated['status'];

            if (in_array($oldStatus, ['received', 'cancelled'], true)) {
                if ($newStatus !== $oldStatus) {
                    DB::rollBack();
                    return $this->errorResponse(
                        'Status pembelian yang sudah ' . $oldStatus . ' tidak dapat diubah lagi.',
                        ['status' => ['Status pembelian sudah final dan tidak dapat diubah.']],
                        422
                    );
                }

                DB::commit();
                return $this->jsonOrRedirect(null, [], 'Purchase status updated to: ' . $newStatus, $purchase->toArray());
            }

            $details = $purchase->details()->orderBy('part_id')->orderBy('id')->lockForUpdate()->get();
            $parts = Part::query()
                ->whereIn('id', $details->pluck('part_id')->unique())
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            $purchase->loadMissing('supplier');

            $shouldNotifyPending = $newStatus === 'pending' && $oldStatus !== 'pending';
            $readyToNotify = [];

            if ($newStatus === 'cancelled' && $details->sum('received_quantity') > 0) {
                throw ValidationException::withMessages(['status' => 'Pembelian yang sudah diterima sebagian tidak bisa dibatalkan. Pakai retur pembelian.']);
            }
            if ($newStatus === 'received' && !empty($validated['actual_delivery_date'])
                && $validated['actual_delivery_date'] < optional($purchase->purchase_date)->format('Y-m-d')) {
                throw ValidationException::withMessages(['actual_delivery_date' => 'Tanggal terima tidak boleh sebelum tanggal pembelian.']);
            }

            if ($newStatus === 'received') {
                $requested = collect($validated['items'] ?? [])->keyBy('detail_id');
                if ($requested->keys()->diff($details->pluck('id'))->isNotEmpty()) {
                    throw ValidationException::withMessages(['items' => 'Item terima tidak dikenal untuk pembelian ini.']);
                }
                $receivedAny = false;
                foreach ($details as $detail) {
                    $remainingQty = max(0, (int) $detail->quantity - (int) ($detail->received_quantity ?? 0));
                    $qty = $requested->isEmpty()
                        ? $remainingQty
                        : min($remainingQty, max(0, (int) ($requested->get($detail->id)['quantity'] ?? 0)));
                    if ($requested->isNotEmpty() && (int) ($requested->get($detail->id)['quantity'] ?? 0) > $remainingQty) {
                        throw ValidationException::withMessages(['items' => 'Jumlah terima melebihi sisa pesanan.']);
                    }
                    $expected = $requested->get($detail->id)['expected_received_quantity'] ?? null;
                    if ($expected !== null && (int) $expected !== (int) $detail->received_quantity) {
                        throw ValidationException::withMessages(['items' => 'Penerimaan ini sudah tercatat sebelumnya. Muat ulang halaman untuk melihat sisa terbaru.']);
                    }
                    if ($qty <= 0) {
                        continue;
                    }
                    $part = $parts->get($detail->part_id);
                    if (!$part) {
                        throw ValidationException::withMessages(['items' => 'Sparepart item terima tidak ditemukan.']);
                    }
                    $receivedAny = true;
                    $beforeStock = (int) $part->stock;
                    $afterStock = $beforeStock + $qty;
                    $priceAfterDiscount = $detail->getUnitCostPrice();

                    $part->stock = $afterStock;
                    // buy_price adalah harga faktur untuk pembelian
                    // berikutnya; modal FIFO sesudah diskon terpisah.
                    $part->buy_price = (int) $detail->unit_price;
                    if ((int) $detail->selling_price > (int) $part->sell_price) {
                        $part->sell_price = (int) $detail->selling_price;
                    }
                    $part->save();
                    $detail->update(['received_quantity' => (int) $detail->received_quantity + $qty, 'received_at' => $detail->received_at ?: now(), 'batch_source' => 'purchase', 'supplier_id' => $purchase->supplier_id]);

                    PartStockMovement::create([
                        'part_id' => $part->id,
                        'part_purchase_detail_id' => $detail->id,
                        'type' => 'purchase',
                        'qty' => $qty,
                        'before_stock' => $beforeStock,
                        'after_stock' => $afterStock,
                        'unit_price' => $priceAfterDiscount,
                        'supplier_id' => $purchase->supplier_id,
                        'reference_type' => 'App\\Models\\PartPurchase',
                        'reference_id' => $purchase->id,
                        'notes' => "Pembelian diterima dari {$purchase->supplier->name} - {$purchase->purchase_number}",
                        'created_by' => Auth::id(),
                        'source' => 'purchase',
                        'cost_price' => $priceAfterDiscount,
                        'cost_known' => $priceAfterDiscount > 0,
                        'rack_location' => $part->rack_location,
                    ]);
                }
                if (!$receivedAny) {
                    throw ValidationException::withMessages(['items' => 'Isi jumlah barang yang diterima, minimal satu item.']);
                }
                $details->each->refresh();
                $complete = $details->every(fn ($detail) => (int) $detail->received_quantity >= (int) $detail->quantity);
                $purchase->status = $complete ? 'received' : 'ordered';
                $purchase->first_received_at = $purchase->first_received_at ?: now();
                // Tanggal batch FIFO tahap pertama tidak bergeser oleh
                // penerimaan tahap berikutnya.
                $purchase->actual_delivery_date = $purchase->actual_delivery_date
                    ?: ($validated['actual_delivery_date'] ?? now('Asia/Jakarta')->toDateString());
                $purchase->save();

                $readyToNotify = app(PartSaleWaitingStockService::class)->fulfillQueue(
                    $details->pluck('part_id')->all(),
                    null,
                    false
                );
            } else {
                $purchase->status = $newStatus;
                $purchase->save();
            }

            if ($newStatus === 'cancelled') {
                $this->payments()->reverseAll($purchase, Auth::id(), 'Pembelian dibatalkan');
            }

            DB::commit();

            app(PartSaleWaitingStockService::class)->notifyReady($readyToNotify);
            if ($shouldNotifyPending) {
                $this->notifyPendingPurchase($purchase, 'status-change');
            }

            return $this->jsonOrRedirect(null, [], 'Purchase status updated to: ' . $newStatus, $purchase->toArray());
        } catch (ValidationException $e) {
            DB::rollBack();
            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal memperbarui status pembelian: ' . $e->getMessage(), ['error' => ['Gagal memperbarui status pembelian: ' . $e->getMessage()]], 422);
        }
    }

    public function updatePayment(Request $request, $id)
    {
        $purchase = PartPurchase::findOrFail($id);

        $validated = $request->validate([
            'payment_amount' => 'nullable|integer|min:0',
            'applied_amount' => 'nullable|integer|min:0',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'transfer_destination' => 'nullable|in:qris,transfer,edc,bni,bca,bri,edc_bri,transfer_bni,transfer_bca,transfer_bri',
            'payment_meta' => 'nullable|array',
            'given_denominations' => 'nullable|array',
            'given_denominations.*.denomination_id' => 'required_with:given_denominations|exists:cash_denominations,id',
            'given_denominations.*.quantity' => 'required_with:given_denominations|integer|min:0',
            'change_denominations' => 'nullable|array',
            'change_denominations.*.denomination_id' => 'required_with:change_denominations|exists:cash_denominations,id',
            'change_denominations.*.quantity' => 'required_with:change_denominations|integer|min:0',
            'idempotency_key' => 'nullable|string|max:100',
        ]);

        $this->payments()->record($purchase, $validated, 'out', (int) Auth::id(), $validated['idempotency_key'] ?? null);

        return $this->jsonOrRedirect(null, [], 'Pembayaran berhasil dicatat');
    }

    private function notifyPendingPurchase(PartPurchase $purchase, string $context): void
    {
        if ($purchase->status !== 'pending') {
            return;
        }

        $recipients = User::role(['cashier', 'super-admin'])->get();
        if ($recipients->isEmpty()) {
            return;
        }

        Notification::send($recipients, new PartPurchasePendingNotification($purchase, $context));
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

    // Broadcasting for PartPurchase is handled via DispatchesBroadcastSafely trait.
}
