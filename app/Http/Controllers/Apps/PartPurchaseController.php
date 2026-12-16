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
    public function index(Request $request)
    {
        $query = PartPurchase::query()
            ->with(['supplier:id,name', 'details' => fn ($q) => $q->select('id', 'part_purchase_id', 'part_id', 'quantity')->with('part:id,name')])
            ->withCount('details');

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->input('queue') === 'unpaid') {
            $query->where('status', '!=', 'cancelled')->where('remaining_amount', '>', 0);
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
                    ->orWhereHas('supplier', fn ($supplier) => $supplier->where('name', 'like', "%{$q}%"));
            });
        }

        // Belum diterima dan utang diterima adalah antrean tindakan
        // tertua; pembelian lunas dan batal adalah riwayat terbaru.
        $purchases = $query
            ->orderByRaw("CASE WHEN status = 'ordered' THEN 0 WHEN status = 'pending' THEN 1 WHEN status = 'received' AND remaining_amount > 0 THEN 2 ELSE 3 END")
            ->orderByRaw("CASE WHEN status = 'cancelled' OR (status = 'received' AND remaining_amount <= 0) THEN created_at END DESC")
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(15)
            ->withQueryString();
        $purchases->getCollection()->transform(function (PartPurchase $purchase) {
            $names = $purchase->details->map(fn ($detail) => $detail->part?->name)->filter()->values();
            $purchase->setAttribute('items_count', (int) $purchase->details_count);
            $purchase->setAttribute('items_summary', $names->take(2)->implode(', ') . ($names->count() > 2 ? ' +' . ($names->count() - 2) . ' item lain' : ''));
            $purchase->unsetRelation('details');

            return $purchase;
        });

        $unpaid = PartPurchase::where('status', '!=', 'cancelled')->where('remaining_amount', '>', 0);
        $user = $request->user();

        return inertia('Dashboard/PartPurchases/Index', [
            'purchases' => $purchases,
            'queue' => [
                'ordered' => PartPurchase::where('status', 'ordered')->count(),
                'pending' => PartPurchase::where('status', 'pending')->count(),
                'unpaid' => (clone $unpaid)->count(),
                'unpaid_amount' => (int) (clone $unpaid)->sum('remaining_amount'),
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
            ],
        ]);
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
            'expected_delivery_date' => 'nullable|date',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:pending,ordered',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:0',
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
        ]);


        DiscountTaxService::assertPercentWithin100($validated, [
            ['discount_type', 'discount_value', 'Diskon'],
            ['tax_type', 'tax_value', 'Pajak'],
        ], [
            ['discount_type', 'discount_value', 'Diskon item'],
            ['promo_discount_type', 'promo_discount_value', 'Promo'],
        ]);

        Supplier::assertSelectable((int) $validated['supplier_id']);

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
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->errorResponse('Gagal membuat pembelian: ' . $e->getMessage(), ['error' => ['Gagal membuat pembelian: ' . $e->getMessage()]], 422);
        }
    }

    public function show($id)
    {
        $purchase = PartPurchase::with([
            'supplier',
            'details.part.category',
            'corrections.part',
            'corrections.creator',
        ])->findOrFail($id);

        $purchase->details->each(function ($detail) {
            $detail->setAttribute('remaining_quantity', $detail->getRemainingQuantity());
        });

        return inertia('Dashboard/PartPurchases/Show', [
            'purchase' => $purchase,
            'cashDenominations' => $this->getCashDenominations(),
            // Retur/koreksi pembelian diterima hanya super admin,
            // bukan permission biasa yang bisa diberikan ke kasir.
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
        $purchase = PartPurchase::with(['supplier', 'details.part.category'])
            ->findOrFail($id);

        return inertia('Dashboard/PartPurchases/Print', [
            'purchase' => $purchase,
            'businessProfile' => BusinessProfile::first(),
        ]);
    }

    public function edit($id)
    {
        $purchase = PartPurchase::with(['supplier', 'details.part.category'])
            ->findOrFail($id);

        // Only allow editing pending or ordered purchases
        if (!in_array($purchase->status, ['pending', 'ordered'])) {
            return $this->jsonOrRedirect('part-purchases.show', [$id], 'Cannot edit purchase with status: ' . $purchase->status, null, 302, 'error');
        }

        return inertia('Dashboard/PartPurchases/Edit', [
            'purchase' => $purchase,
            'cashDenominations' => $this->getCashDenominations(),
        ]);
    }

    public function update(Request $request, $id)
    {
        $purchase = PartPurchase::findOrFail($id);

        // Only allow updating pending or ordered purchases
        if (!in_array($purchase->status, ['pending', 'ordered'])) {
            throw ValidationException::withMessages(['error' => 'Cannot update purchase with status: ' . $purchase->status]);
        }

        $validated = $request->validate([
            'supplier_id' => 'required|exists:suppliers,id',
            'purchase_date' => 'required|date',
            'expected_delivery_date' => 'nullable|date',
            'notes' => 'nullable|string',
            'status' => 'nullable|in:pending,ordered',
            'payment_method' => 'nullable|in:cash,credit,mixed',
            'applied_amount' => 'nullable|integer|min:0',
            'paid_amount' => 'nullable|integer|min:0',
            'payment_meta' => 'nullable|array',
            'idempotency_key' => 'nullable|string|max:100',
            'items' => 'required|array|min:1',
            'items.*.part_id' => 'required|exists:parts,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'required|integer|min:0',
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
        ]);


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
            $previousPaymentMeta = is_array($purchase->payment_meta) ? $purchase->payment_meta : [];
            // Update purchase header
            $purchase->update([
                'status' => $validated['status'] ?? $purchase->status,
                'supplier_id' => $validated['supplier_id'],
                'purchase_date' => $validated['purchase_date'],
                'expected_delivery_date' => $validated['expected_delivery_date'] ?? null,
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

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,ordered,received,cancelled',
            'actual_delivery_date' => 'nullable|date',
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

            $purchase->status = $newStatus;
            if ($newStatus === 'received' && $request->filled('actual_delivery_date')) {
                $purchase->actual_delivery_date = $validated['actual_delivery_date'];
            }
            $purchase->save();

            if ($newStatus === 'received') {
                foreach ($details as $detail) {
                    $part = $parts->get($detail->part_id);
                    if (!$part) {
                        continue;
                    }
                    $beforeStock = (int) $part->stock;
                    $afterStock = $beforeStock + (int) $detail->quantity;
                    $priceAfterDiscount = $detail->getUnitCostPrice();

                    $part->stock = $afterStock;
                    $part->buy_price = $priceAfterDiscount;
                    $part->sell_price = (int) ($detail->selling_price ?: $part->sell_price ?: 0);
                    $part->save();

                    PartStockMovement::create([
                        'part_id' => $part->id,
                        'part_purchase_detail_id' => $detail->id,
                        'type' => 'purchase',
                        'qty' => $detail->quantity,
                        'before_stock' => $beforeStock,
                        'after_stock' => $afterStock,
                        'unit_price' => $priceAfterDiscount,
                        'supplier_id' => $purchase->supplier_id,
                        'reference_type' => 'App\\Models\\PartPurchase',
                        'reference_id' => $purchase->id,
                        'notes' => "Purchase from {$purchase->supplier->name} - {$purchase->purchase_number}",
                        'created_by' => Auth::id(),
                    ]);
                }

                // Barang yang baru diterima langsung memenuhi antrean
                // pre-order tertua; notifikasi dikirim sesudah commit.
                $readyToNotify = app(PartSaleWaitingStockService::class)->fulfillQueue(
                    $details->pluck('part_id')->all(),
                    null,
                    false
                );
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
