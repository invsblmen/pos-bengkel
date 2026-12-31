<?php

namespace Tests\Feature\Parts;

use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\Customer;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\PartSaleReturn;
use App\Models\PartStockMovement;
use App\Models\PaymentRecord;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Voucher;
use App\Models\VoucherEligibility;
use App\Models\VoucherUsage;
use App\Models\WarrantyRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Lima paket audit penjualan/pembelian sparepart 2026-12-16.
 * Semua fixture dummy; uang, stok, FIFO, dan permission dibuktikan
 * lewat route yang benar-benar dipakai kasir/manajerial.
 */
class PartTransactionPackagesTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'dashboard-access', 'reports-access',
        'part-sales-access', 'part-sales-show', 'part-sales-create',
        'part-sales-edit', 'part-sales-delete', 'part-sales-warranty-claim',
        'part-purchases-access', 'part-purchases-create', 'part-purchases-update', 'part-purchases-export', 'part-sales-export',
        'suppliers-access',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        foreach (self::PERMISSIONS as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->travelTo('2026-12-16 10:00:00');
    }

    private function userWith(string ...$permissions): User
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function part(array $overrides = []): Part
    {
        return Part::create(array_merge([
            'part_number' => 'DUMMY-'.uniqid(),
            'name' => 'Sparepart Dummy',
            'buy_price' => 30000,
            'sell_price' => 50000,
            'stock' => 0,
            'status' => 'active',
        ], $overrides));
    }

    private function batch(Part $part, Supplier $supplier, int $quantity, int $unitCost, string $number, array $purchase = []): PartPurchaseDetail
    {
        $header = PartPurchase::create(array_merge([
            'purchase_number' => $number,
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-01',
            'actual_delivery_date' => '2026-12-01',
            'status' => 'received',
            'total_amount' => $quantity * $unitCost,
            'grand_total' => $quantity * $unitCost,
            'paid_amount' => $quantity * $unitCost,
            'remaining_amount' => 0,
            'payment_status' => 'paid',
        ], $purchase));

        return PartPurchaseDetail::create([
            'part_purchase_id' => $header->id,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'received_quantity' => $quantity,
            'unit_price' => $unitCost,
            'subtotal' => $quantity * $unitCost,
            'final_amount' => $quantity * $unitCost,
            'selling_price' => (int) $part->sell_price,
        ]);
    }

    private function sale(Customer $customer, Part $part, array $header = [], array $detail = []): PartSale
    {
        $quantity = (int) ($detail['quantity'] ?? 1);
        $unitPrice = (int) ($detail['unit_price'] ?? 50000);
        $sale = PartSale::create(array_merge([
            'sale_number' => 'SAL-DUMMY-'.uniqid(),
            'customer_id' => $customer->id,
            'sale_date' => '2026-12-16',
            'status' => 'confirmed',
            'subtotal' => $quantity * $unitPrice,
            'grand_total' => $quantity * $unitPrice,
            'paid_amount' => 0,
            'remaining_amount' => $quantity * $unitPrice,
            'payment_status' => 'unpaid',
        ], $header));
        PartSaleDetail::create(array_merge([
            'part_sale_id' => $sale->id,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'reserved_quantity' => $quantity,
            'unit_price' => $unitPrice,
            'subtotal' => $quantity * $unitPrice,
            'final_amount' => $quantity * $unitPrice,
            'selling_price' => $unitPrice,
            'cost_price' => 30000,
        ], $detail));

        return $sale->fresh('details');
    }

    private function purchase(Supplier $supplier, Part $part, array $header = [], array $detail = []): PartPurchase
    {
        $quantity = (int) ($detail['quantity'] ?? 1);
        $unitPrice = (int) ($detail['unit_price'] ?? 30000);
        $purchase = PartPurchase::create(array_merge([
            'purchase_number' => 'PUR-DUMMY-'.uniqid(),
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-16',
            'status' => 'ordered',
            'total_amount' => $quantity * $unitPrice,
            'grand_total' => $quantity * $unitPrice,
            'paid_amount' => 0,
            'remaining_amount' => $quantity * $unitPrice,
            'payment_status' => 'unpaid',
        ], $header));
        PartPurchaseDetail::create(array_merge([
            'part_purchase_id' => $purchase->id,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'received_quantity' => 0,
            'unit_price' => $unitPrice,
            'subtotal' => $quantity * $unitPrice,
            'final_amount' => $quantity * $unitPrice,
            'selling_price' => 50000,
            'margin_type' => 'percent',
            'margin_value' => 20,
        ], $detail));

        return $purchase->fresh('details');
    }

    #[Test]
    public function reversal_pembayaran_tidak_dobel_di_laporan_keseluruhan_dan_harian(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Laporan Dummy']);
        $part = $this->part();
        $sale = $this->sale($customer, $part, [
            'status' => 'cancelled', 'grand_total' => 100000, 'subtotal' => 100000,
            'paid_amount' => 0, 'remaining_amount' => 100000,
        ], ['quantity' => 2]);
        $original = PaymentRecord::create([
            'payable_type' => PartSale::class, 'payable_id' => $sale->id,
            'direction' => 'in', 'method' => 'cash', 'applied_amount' => 100000,
            'cash_received' => 100000, 'paid_at' => '2026-12-16 09:00:00',
        ]);
        PaymentRecord::create([
            'payable_type' => PartSale::class, 'payable_id' => $sale->id,
            'direction' => 'in', 'method' => 'cash', 'applied_amount' => -100000,
            'cash_received' => -100000, 'reversal_of_id' => $original->id,
            'paid_at' => '2026-12-16 09:30:00',
        ]);
        foreach ([
            ['income', 100000, 'part-sale-payment'],
            ['expense', 100000, 'part-sale-payment-reversal'],
            ['income', 5000, 'manual'],
        ] as [$type, $amount, $source]) {
            CashTransaction::create([
                'transaction_type' => $type, 'amount' => $amount, 'source' => $source,
                'description' => 'Dummy laporan', 'happened_at' => '2026-12-16 09:00:00',
            ]);
        }

        $manager = $this->userWith('reports-access');
        $this->actingAs($manager)
            ->get(route('reports.overall.index', ['start_date' => '2026-12-16', 'end_date' => '2026-12-16']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.money_in', 5000)
                ->where('summary.money_out', 0)
                ->where('summary.net_cash_flow', 5000)
                ->where('summary.penerimaan_total', 0));
        $this->actingAs($manager)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-16']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.money_in', 5000)
                ->where('summary.money_out', 0)
                ->where('summary.net_movement', 5000)
                ->where('summary.saldo_buku_penerimaan_akhir', 5000));
    }

    #[Test]
    public function simpan_penjualan_idempoten_stok_voucher_dan_pembayaran_sekali(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Idempoten Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Idempoten Dummy']);
        $part = $this->part(['stock' => 5, 'buy_price' => 50000, 'sell_price' => 100000]);
        $this->batch($part, $supplier, 5, 50000, 'PUR-IDEMPOTEN-SALE');
        $voucher = Voucher::create([
            'code' => 'DUMMY10', 'name' => 'Voucher Dummy', 'is_active' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'quota_total' => 5, 'quota_used' => 0, 'limit_per_customer' => 5,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'item_part', 'min_purchase' => 0,
            'can_combine_with_discount' => true,
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id, 'eligible_type' => 'part', 'eligible_id' => $part->id,
        ]);
        $payload = [
            'customer_id' => $customer->id,
            'sale_date' => '2026-12-16',
            'status' => 'confirmed',
            'payment_method' => 'credit',
            'transfer_destination' => 'qris',
            'applied_amount' => 40000,
            'voucher_code' => 'DUMMY10',
            'idempotency_key' => 'sale-form-dummy-1',
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 100000]],
        ];
        $cashier = $this->userWith('part-sales-create');

        $this->actingAs($cashier)->postJson(route('part-sales.store'), $payload)->assertSuccessful();
        $this->actingAs($cashier)->postJson(route('part-sales.store'), $payload)->assertSuccessful();

        $sale = PartSale::firstOrFail();
        $this->assertSame(1, PartSale::count());
        $this->assertSame(1, PartSaleDetail::count());
        $this->assertSame(90000, (int) $sale->grand_total);
        $this->assertSame(40000, (int) $sale->paid_amount);
        $this->assertSame(4, (int) $part->fresh()->stock);
        $this->assertSame(1, PaymentRecord::where('payable_type', PartSale::class)->count());
        $this->assertSame(1, VoucherUsage::count());
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
    }

    #[Test]
    public function simpan_pembelian_idempoten_dan_jatuh_tempo_tersimpan(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Pembelian Dummy']);
        $part = $this->part();
        $payload = [
            'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-16',
            'due_date' => '2026-12-30',
            'status' => 'ordered',
            'payment_method' => 'credit',
            'applied_amount' => 0,
            'idempotency_key' => 'purchase-form-dummy-1',
            'items' => [[
                'part_id' => $part->id, 'quantity' => 2, 'unit_price' => 30000,
                'margin_type' => 'percent', 'margin_value' => 20,
            ]],
        ];
        $buyer = $this->userWith('part-purchases-create');

        $this->actingAs($buyer)->postJson(route('part-purchases.store'), $payload)->assertSuccessful();
        $this->actingAs($buyer)->postJson(route('part-purchases.store'), $payload)->assertSuccessful();

        $this->assertSame(1, PartPurchase::count());
        $this->assertSame(1, PartPurchaseDetail::count());
        $this->assertSame('2026-12-30', PartPurchase::firstOrFail()->due_date->toDateString());
        $this->assertSame(0, (int) $part->fresh()->stock);
    }

    #[Test]
    public function nomor_transaksi_melanjutkan_nomor_legacy_dan_terus_naik(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Nomor Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Nomor Dummy']);
        $part = $this->part();
        $this->sale($customer, $part, ['sale_number' => 'SAL202612160007']);
        $this->purchase($supplier, $part, ['purchase_number' => 'PUR-20261216-0009']);

        $this->assertSame('SAL202612160008', PartSale::generateSaleNumber());
        $this->assertSame('SAL202612160009', PartSale::generateSaleNumber());
        $this->assertSame('PUR-20261216-0010', PartPurchase::generatePurchaseNumber());
        $this->assertSame('PUR-20261216-0011', PartPurchase::generatePurchaseNumber());
    }

    #[Test]
    public function cetak_jujur_dan_modal_tidak_bocor_ke_kasir(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Cetak Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Cetak Dummy']);
        $part = $this->part(['buy_price' => 30000]);
        $sale = $this->sale($customer, $part, [
            'status' => 'completed', 'delivered_at' => '2026-12-16 09:00:00',
            'subtotal' => 100000, 'voucher_code' => 'DUMMY10',
            'voucher_discount_amount' => 10000, 'tax_amount' => 9900,
            'grand_total' => 99900, 'paid_amount' => 40000,
            'remaining_amount' => 59900, 'payment_status' => 'partial',
            'payment_method' => 'credit', 'transfer_destination' => 'qris',
            'price_audit' => [['part_id' => $part->id, 'cost_floor' => 30000]],
        ], ['quantity' => 2, 'cost_price' => 30000]);
        PaymentRecord::create([
            'payable_type' => PartSale::class, 'payable_id' => $sale->id,
            'direction' => 'in', 'method' => 'credit', 'non_cash_method' => 'qris',
            'applied_amount' => 40000, 'non_cash_amount' => 40000,
            'paid_at' => '2026-12-16 09:00:00',
        ]);
        $purchase = $this->purchase($supplier, $part, [
            'status' => 'ordered', 'due_date' => '2026-12-15',
            'total_amount' => 60000, 'grand_total' => 60000,
            'paid_amount' => 10000, 'remaining_amount' => 50000,
            'payment_status' => 'partial', 'payment_method' => 'credit',
            'transfer_destination' => 'transfer',
        ], ['quantity' => 2, 'received_quantity' => 1]);
        PaymentRecord::create([
            'payable_type' => PartPurchase::class, 'payable_id' => $purchase->id,
            'direction' => 'out', 'method' => 'credit', 'non_cash_method' => 'transfer',
            'applied_amount' => 10000, 'non_cash_amount' => 10000,
            'paid_at' => '2026-12-16 09:00:00',
        ]);

        $viewer = $this->userWith('part-sales-show', 'part-purchases-access');
        $this->actingAs($viewer)->get(route('part-sales.show', $sale))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can.edit', false)
                ->where('can.claim_warranty', false)
                ->where('can.managerial', false)
                ->where('sale.price_audit', null)
                ->where('sale.details.0.cost_price', null)
                ->where('sale.details.0.part.buy_price', null)
                ->where('sale.voucher_discount_amount', 10000)
                ->where('sale.tax_amount', 9900)
                ->where('sale.remaining_amount', 59900)
                ->where('sale.payment_records.0.non_cash_method', 'qris'));
        $this->actingAs($viewer)->get(route('part-sales.print', $sale))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sale.details.0.cost_price', null)
                ->where('sale.payment_records.0.applied_amount', 40000)
                ->where('sale.remaining_amount', 59900));
        $this->actingAs($viewer)->get(route('part-purchases.print', $purchase->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('purchase.receiving_state', 'partially_received')
                ->where('purchase.received_amount', 30000)
                ->where('purchase.supplier_debt_amount', 20000)
                ->where('purchase.due_date', '2026-12-15T00:00:00.000000Z')
                ->where('purchase.payment_records.0.non_cash_method', 'transfer'));
    }

    #[Test]
    public function dashboard_utang_dan_saldo_laci_hanya_manajerial(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Dashboard Dummy']);
        $part = $this->part();
        $this->purchase($supplier, $part, [
            'status' => 'received', 'remaining_amount' => 30000,
        ], ['received_quantity' => 1]);
        $denomination = CashDenomination::firstOrCreate(['value' => 100000], ['is_active' => true]);
        CashDrawerDenomination::updateOrCreate(['denomination_id' => $denomination->id], ['quantity' => 2]);

        $cashier = $this->userWith('dashboard-access');
        $this->actingAs($cashier)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->missing('workshop.canViewManagerial')
                ->where('workshop.saldoLaciFisik', null)
                ->missing('workshop.utangSupplier')
                ->where('workshop.utangSupplierAmount', null));

        $manager = $this->userWith('dashboard-access', 'reports-access');
        $this->actingAs($manager)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('workshop.saldoLaciFisik', 200000)
                ->where('workshop.utangSupplierAmount', 30000));
    }

    #[Test]
    public function terima_pembelian_sebagian_per_item_utang_dan_kunci_edit(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Terima Dummy']);
        $partA = $this->part(['name' => 'Part Terima A Dummy']);
        $partB = $this->part(['name' => 'Part Terima B Dummy']);
        $purchase = $this->purchase($supplier, $partA, [
            'due_date' => '2026-12-20', 'total_amount' => 100000,
            'grand_total' => 100000, 'remaining_amount' => 100000,
        ], ['quantity' => 2, 'unit_price' => 30000]);
        $detailA = $purchase->details->first();
        $detailB = PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $partB->id,
            'quantity' => 1, 'received_quantity' => 0, 'unit_price' => 40000,
            'subtotal' => 40000, 'final_amount' => 40000, 'selling_price' => 60000,
            'margin_type' => 'percent', 'margin_value' => 20,
        ]);
        $buyer = $this->userWith('part-purchases-access', 'part-purchases-update', 'reports-access');

        $this->actingAs($buyer)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received', 'actual_delivery_date' => '2026-12-16',
            'items' => [['detail_id' => $detailA->id, 'quantity' => 1]],
        ])->assertSuccessful();

        $purchase->refresh();
        $this->assertSame('ordered', $purchase->status);
        $this->assertSame('partially_received', $purchase->receivingState());
        $this->assertSame(1, (int) $detailA->fresh()->received_quantity);
        $this->assertSame(0, (int) $detailB->fresh()->received_quantity);
        $this->assertSame(1, (int) $partA->fresh()->stock);
        $this->assertSame(0, (int) $partB->fresh()->stock);
        $this->assertSame(30000, $purchase->receivedAmount());
        $this->assertSame(30000, $purchase->supplierDebtAmount());
        $this->assertNotNull($purchase->first_received_at);
        $this->assertSame(1, PartStockMovement::where('reference_id', $purchase->id)
            ->where('type', 'purchase')->count());

        $this->actingAs($buyer)->putJson(route('part-purchases.update', $purchase->id), [
            'supplier_id' => $supplier->id, 'purchase_date' => '2026-12-16',
            'status' => 'ordered', 'applied_amount' => 0,
            'items' => [[
                'part_id' => $partA->id, 'quantity' => 2, 'unit_price' => 30000,
                'margin_type' => 'percent', 'margin_value' => 20,
            ]],
        ])->assertUnprocessable();
        $this->actingAs($buyer)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'cancelled',
        ])->assertUnprocessable();
        $this->actingAs($buyer)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
            'items' => [['detail_id' => $detailA->id, 'quantity' => 2]],
        ])->assertUnprocessable();
        $this->assertSame(1, (int) $partA->fresh()->stock);

        $this->actingAs($buyer)->get(route('reports.overall.index', [
            'start_date' => '2026-12-16', 'end_date' => '2026-12-16',
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('summary.utang_supplier.total', 30000));

        $this->actingAs($buyer)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received', 'actual_delivery_date' => '2026-12-16',
        ])->assertSuccessful();
        $purchase->refresh();
        $this->assertSame('received', $purchase->status);
        $this->assertSame(100000, $purchase->supplierDebtAmount());
        $this->assertSame(2, (int) $partA->fresh()->stock);
        $this->assertSame(1, (int) $partB->fresh()->stock);
    }

    #[Test]
    public function kembalian_supplier_wajib_pecahan_fisik_pas(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Kembalian Dummy']);
        $part = $this->part();
        $purchase = $this->purchase($supplier, $part, [
            'status' => 'received', 'total_amount' => 75000, 'grand_total' => 75000,
            'remaining_amount' => 75000,
        ], ['received_quantity' => 1, 'unit_price' => 75000, 'subtotal' => 75000, 'final_amount' => 75000]);
        $d100 = CashDenomination::firstOrCreate(['value' => 100000], ['is_active' => true]);
        $d25 = CashDenomination::firstOrCreate(['value' => 25000], ['is_active' => true]);
        CashDrawerDenomination::updateOrCreate(['denomination_id' => $d100->id], ['quantity' => 10]);
        CashDrawerDenomination::updateOrCreate(['denomination_id' => $d25->id], ['quantity' => 10]);
        $buyer = $this->userWith('part-purchases-update');
        $payload = [
            'payment_amount' => 100000, 'applied_amount' => 75000,
            'payment_method' => 'cash',
            'given_denominations' => [['denomination_id' => $d100->id, 'quantity' => 1]],
            'payment_meta' => [
                'cash_given_total' => 100000, 'cash_change_amount' => 25000,
                'cash_breakdown' => [['denomination_id' => $d100->id, 'quantity' => 1]],
            ],
        ];

        $this->actingAs($buyer)->postJson(route('part-purchases.update-payment', $purchase->id), $payload)
            ->assertUnprocessable();
        $this->actingAs($buyer)->postJson(route('part-purchases.update-payment', $purchase->id), array_merge($payload, [
            'change_denominations' => [['denomination_id' => $d25->id, 'quantity' => 2]],
        ]))->assertUnprocessable();
        $this->assertSame(0, (int) $purchase->fresh()->paid_amount);
        $this->assertSame(10, (int) CashDrawerDenomination::where('denomination_id', $d100->id)->value('quantity'));
        $this->assertSame(10, (int) CashDrawerDenomination::where('denomination_id', $d25->id)->value('quantity'));

        $this->actingAs($buyer)->postJson(route('part-purchases.update-payment', $purchase->id), array_merge($payload, [
            'change_denominations' => [['denomination_id' => $d25->id, 'quantity' => 1]],
        ]))->assertSuccessful();
        $this->assertSame(75000, (int) $purchase->fresh()->paid_amount);
        $this->assertSame(9, (int) CashDrawerDenomination::where('denomination_id', $d100->id)->value('quantity'));
        $this->assertSame(11, (int) CashDrawerDenomination::where('denomination_id', $d25->id)->value('quantity'));
    }

    #[Test]
    public function jatuh_tempo_antrean_dan_detail_supplier_satu_urutan(): void
    {
        $supplier = Supplier::create(['name' => 'Supplier Jatuh Tempo Dummy']);
        $part = $this->part();
        $overdue = $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-DUE-OVERDUE', 'status' => 'received',
            'due_date' => '2026-12-15',
        ], ['received_quantity' => 1]);
        $soon = $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-DUE-SOON', 'status' => 'ordered',
            'due_date' => '2026-12-20', 'total_amount' => 60000,
            'grand_total' => 60000, 'remaining_amount' => 60000,
        ], ['quantity' => 2, 'received_quantity' => 1]);
        $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-DUE-NULL', 'status' => 'received', 'due_date' => null,
        ], ['received_quantity' => 1]);
        $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-DUE-FUTURE', 'status' => 'received',
            'due_date' => '2027-01-16',
        ], ['received_quantity' => 1]);

        $manager = $this->userWith('part-purchases-access', 'suppliers-access', 'reports-access');
        $this->actingAs($manager)->get(route('part-purchases.index', ['queue' => 'due']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('purchases.total', 2)
                ->where('queue.due_soon', 2)
                ->where('queue.overdue', 1));
        $this->actingAs($manager)->get(route('suppliers.show', $supplier->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('debt_total', 120000)
                ->where('debts.0.purchase_number', $overdue->purchase_number)
                ->where('debts.0.is_overdue', true)
                ->where('debts.1.purchase_number', $soon->purchase_number)
                ->where('debts.1.remaining_amount', 30000)
                ->where('debts.3.due_date', null));
    }

    #[Test]
    public function reservasi_parsial_ditahan_antrean_tertua_dan_umur_terlihat(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Antrean Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Antrean Dummy']);
        $part = $this->part(['stock' => 0]);
        $oldest = $this->sale($customer, $part, [
            'sale_number' => 'SAL-ANTRE-LAMA', 'status' => 'waiting_stock',
        ], ['quantity' => 3, 'reserved_quantity' => 0]);
        $younger = $this->sale($customer, $part, [
            'sale_number' => 'SAL-ANTRE-BARU', 'status' => 'waiting_stock',
        ], ['quantity' => 2, 'reserved_quantity' => 0]);
        DB::table('part_sales')->where('id', $oldest->id)->update([
            'created_at' => '2026-12-13 10:00:00', 'updated_at' => '2026-12-13 10:00:00',
        ]);
        DB::table('part_sales')->where('id', $younger->id)->update([
            'created_at' => '2026-12-15 10:00:00', 'updated_at' => '2026-12-15 10:00:00',
        ]);
        $purchase = $this->purchase($supplier, $part, [
            'total_amount' => 90000, 'grand_total' => 90000, 'remaining_amount' => 90000,
        ], ['quantity' => 3]);
        $user = $this->userWith('part-sales-access', 'part-purchases-update');

        $this->actingAs($user)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
            'items' => [['detail_id' => $purchase->details->first()->id, 'quantity' => 2]],
        ])->assertSuccessful();

        $this->assertSame('waiting_stock', $oldest->fresh()->status);
        $this->assertSame(2, (int) $oldest->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $younger->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $part->fresh()->stock);
        $this->actingAs($user)->get(route('part-sales.index', ['status' => 'waiting_stock']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sales.data.0.sale_number', 'SAL-ANTRE-LAMA')
                ->where('sales.data.0.reserved_quantity', 2)
                ->where('sales.data.0.ordered_quantity', 3)
                ->where('sales.data.0.waiting_age_days', 3));

        $this->actingAs($user)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
        ])->assertSuccessful();
        $this->assertSame('ready_to_notify', $oldest->fresh()->status);
        $this->assertSame(3, (int) $oldest->details()->first()->reserved_quantity);
        $this->assertSame(0, (int) $younger->details()->first()->reserved_quantity);
    }

    #[Test]
    public function voucher_terkunci_gugur_bila_item_syarat_dibuang_dan_kuota_kembali_saat_batal(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Voucher Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Voucher Dummy']);
        $eligible = $this->part(['name' => 'Part Syarat Dummy', 'stock' => 5]);
        $other = $this->part(['name' => 'Part Lain Dummy', 'stock' => 5]);
        $this->batch($eligible, $supplier, 5, 30000, 'PUR-VOUCHER-A');
        $this->batch($other, $supplier, 5, 30000, 'PUR-VOUCHER-B');
        $voucher = Voucher::create([
            'code' => 'SYARAT10', 'name' => 'Voucher Syarat Dummy', 'is_active' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'quota_total' => 5, 'quota_used' => 0, 'limit_per_customer' => 5,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'item_part', 'min_purchase' => 0,
            'can_combine_with_discount' => true,
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id, 'eligible_type' => 'part', 'eligible_id' => $eligible->id,
        ]);
        $cashier = $this->userWith('part-sales-create', 'part-sales-edit');
        $base = [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-16',
            'status' => 'draft', 'payment_method' => 'credit', 'applied_amount' => 0,
            'voucher_code' => 'SYARAT10',
        ];

        $this->actingAs($cashier)->postJson(route('part-sales.store'), array_merge($base, [
            'items' => [
                ['part_id' => $eligible->id, 'quantity' => 1, 'unit_price' => 50000],
                ['part_id' => $other->id, 'quantity' => 1, 'unit_price' => 50000],
            ],
        ]))->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(5000, (int) $sale->voucher_discount_amount);
        // Draf belum mengonsumsi kuota.
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        $this->actingAs($cashier)->putJson(route('part-sales.update', $sale), array_merge($base, [
            'items' => [['part_id' => $other->id, 'quantity' => 1, 'unit_price' => 50000]],
        ]))->assertSuccessful();
        $sale->refresh();
        $this->assertNull($sale->voucher_code);
        $this->assertSame(0, (int) $sale->voucher_discount_amount);
        $this->assertSame(50000, (int) $sale->grand_total);
        $this->assertSame(0, VoucherUsage::count());
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);

        $this->actingAs($cashier)->postJson(route('part-sales.store'), array_merge($base, [
            'items' => [['part_id' => $eligible->id, 'quantity' => 1, 'unit_price' => 50000]],
        ]))->assertSuccessful();
        $draft = PartSale::latest('id')->firstOrFail();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->actingAs($cashier)->postJson(route('part-sales.update-status', $draft), [
            'status' => 'cancelled', 'cancellation_reason' => 'Pelanggan batal dummy',
        ])->assertSuccessful();
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->assertSame('Pelanggan batal dummy', $draft->fresh()->cancellation_reason);
        $this->assertSame($cashier->id, (int) $draft->fresh()->cancelled_by);
    }

    #[Test]
    public function katalog_penjualan_menyembunyikan_part_nonaktif_dan_harga_modal(): void
    {
        $active = $this->part(['name' => 'Kampas Aktif Dummy', 'stock' => 2]);
        $this->part(['name' => 'Kampas Nonaktif Dummy', 'stock' => 2, 'status' => 'inactive']);
        $cashier = $this->userWith('part-sales-create');

        $response = $this->actingAs($cashier)->getJson(route('catalog.search.parts', [
            'q' => 'Kampas', 'context' => 'sale',
        ]))->assertOk();
        $rows = collect($response->json('data'));
        $this->assertSame([$active->id], $rows->pluck('id')->all());
        $this->assertArrayNotHasKey('buy_price', $rows->first());
        $this->assertArrayNotHasKey('supplier_options', $rows->first());

        $buyer = $this->userWith('part-purchases-create');
        $purchaseRows = collect($this->actingAs($buyer)->getJson(route('catalog.search.parts', [
            'q' => 'Kampas Aktif', 'context' => 'purchase',
        ]))->assertOk()->json('data'));
        $this->assertSame(30000, $purchaseRows->first()['buy_price']);
        $this->assertArrayHasKey('supplier_options', $purchaseRows->first());
    }

    #[Test]
    public function daftar_filter_ekspor_server_payload_ramping_dan_csv_aman(): void
    {
        $formulaCustomer = Customer::create(['name' => '=SUM(A1:A2) Dummy']);
        $otherCustomer = Customer::create(['name' => 'Pelanggan Biasa Dummy']);
        $supplier = Supplier::create(['name' => '@Supplier Formula Dummy']);
        $part = $this->part(['name' => 'Rantai Filter Dummy']);
        $included = $this->sale($formulaCustomer, $part, [
            'sale_number' => 'SAL-FILTER-MASUK', 'sale_date' => '2026-12-16',
            'payment_meta' => ['secret' => 'dummy'],
        ]);
        $this->sale($otherCustomer, $part, [
            'sale_number' => 'SAL-FILTER-KELUAR', 'sale_date' => '2026-12-01',
        ]);
        $purchase = $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-FILTER-MASUK', 'status' => 'received',
            'payment_status' => 'partial', 'paid_amount' => 10000,
            'remaining_amount' => 20000, 'payment_meta' => ['secret' => 'dummy'],
        ], ['received_quantity' => 1]);
        $this->purchase($supplier, $part, [
            'purchase_number' => 'PUR-FILTER-KELUAR', 'status' => 'received',
            'payment_status' => 'paid', 'paid_amount' => 30000, 'remaining_amount' => 0,
        ], ['received_quantity' => 1]);
        $viewer = $this->userWith('part-sales-access', 'part-purchases-access', 'part-sales-export', 'part-purchases-export');

        $this->actingAs($viewer)->get(route('part-sales.index', [
            'search' => 'Rantai Filter', 'date_from' => '2026-12-16',
            'date_to' => '2026-12-16', 'per_page' => 10,
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('sales.total', 1)
            ->where('sales.per_page', 10)
            ->where('sales.data.0.sale_number', $included->sale_number)
            ->missing('sales.data.0.payment_meta'));
        $this->actingAs($viewer)->get(route('part-purchases.index', [
            'q' => 'Rantai Filter', 'payment_status' => 'partial', 'per_page' => 25,
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('purchases.total', 1)
            ->where('purchases.per_page', 25)
            ->where('purchases.data.0.purchase_number', $purchase->purchase_number)
            ->missing('purchases.data.0.payment_meta'));

        $saleCsv = $this->actingAs($viewer)->get(route('part-sales.export', [
            'search' => 'Rantai Filter', 'date_from' => '2026-12-16', 'date_to' => '2026-12-16',
        ]))->assertOk()->streamedContent();
        $this->assertStringContainsString('SAL-FILTER-MASUK', $saleCsv);
        $this->assertStringNotContainsString('SAL-FILTER-KELUAR', $saleCsv);
        $this->assertStringContainsString("'=SUM(A1:A2) Dummy", $saleCsv);

        $purchaseCsv = $this->actingAs($viewer)->get(route('part-purchases.export', [
            'q' => 'Rantai Filter', 'payment_status' => 'partial',
        ]))->assertOk()->streamedContent();
        $this->assertStringContainsString('PUR-FILTER-MASUK', $purchaseCsv);
        $this->assertStringNotContainsString('PUR-FILTER-KELUAR', $purchaseCsv);
        $this->assertStringContainsString("'@Supplier Formula Dummy", $purchaseCsv);
    }

    #[Test]
    public function harga_di_bawah_fifo_ditolak_kasir_boleh_manajerial_dan_tercatat(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Harga Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Harga Dummy']);
        $part = $this->part(['buy_price' => 30000, 'sell_price' => 50000, 'stock' => 5]);
        $this->batch($part, $supplier, 5, 40000, 'PUR-HARGA-FIFO');
        $cashier = $this->userWith('part-sales-create');
        $payload = [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-16',
            'status' => 'confirmed', 'payment_method' => 'credit', 'applied_amount' => 0,
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 35000]],
        ];

        $this->actingAs($cashier)->postJson(route('part-sales.store'), $payload)
            ->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->actingAs($cashier)->postJson(route('part-sales.store'), array_merge($payload, [
            'discount_type' => 'fixed', 'discount_value' => 30000, 'audit_reason' => 'Diskon dummy',
            'items' => [['part_id' => $part->id, 'quantity' => 2, 'unit_price' => 50000]],
        ]))->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->assertSame(0, PartSale::count());
        $this->assertSame(5, (int) $part->fresh()->stock);

        $manager = $this->userWith('part-sales-create', 'reports-access');
        $this->actingAs($manager)->postJson(route('part-sales.store'), $payload)->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(35000, (int) $sale->grand_total);
        $this->assertSame(50000, $sale->price_audit[0]['master_price']);
        $this->assertSame(35000, $sale->price_audit[0]['charged_price']);
        $this->assertSame(35000, $sale->price_audit[0]['effective_unit_price']);
        $this->assertSame(40000, $sale->price_audit[0]['cost_floor']);
        $this->assertSame($manager->id, $sale->price_audit[0]['changed_by']);
    }

    #[Test]
    public function selesai_diserahkan_boleh_belum_lunas_garansi_dan_pendapatan_mulai_serah(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Serah Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Serah Dummy']);
        $part = $this->part(['stock' => 2, 'has_warranty' => true, 'warranty_duration_days' => 30]);
        $this->batch($part, $supplier, 2, 30000, 'PUR-SERAH');
        $user = $this->userWith('part-sales-create', 'part-sales-edit', 'reports-access');

        $this->actingAs($user)->postJson(route('part-sales.store'), [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-01',
            'status' => 'confirmed', 'payment_method' => 'credit',
            'transfer_destination' => 'qris', 'applied_amount' => 20000,
            'items' => [[
                'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 50000,
                'warranty_period_days' => 30,
            ]],
        ])->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(0, WarrantyRegistration::count());

        $this->actingAs($user)->postJson(route('part-sales.update-status', $sale), [
            'status' => 'completed',
        ])->assertSuccessful();
        $sale->refresh();
        $this->assertSame('2026-12-16', $sale->delivered_at->toDateString());
        $this->assertSame(30000, (int) $sale->remaining_amount);
        $this->assertSame('partial', $sale->payment_status);
        $registration = WarrantyRegistration::firstOrFail();
        $this->assertSame('2026-12-16', $registration->warranty_start_date->toDateString());
        $this->assertSame(1, (int) $registration->quantity);

        $this->actingAs($user)->get(route('reports.overall.index', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-01',
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('summary.part_revenue', 0));
        $this->actingAs($user)->get(route('reports.overall.index', [
            'start_date' => '2026-12-16', 'end_date' => '2026-12-16',
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('summary.part_revenue', 50000)
            ->where('summary.tertunggak.part', 30000));
    }

    #[Test]
    public function retur_selesai_parsial_idempoten_stok_fifo_uang_dan_garansi(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Retur Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Retur Dummy']);
        $part = $this->part(['stock' => 0, 'has_warranty' => true, 'warranty_duration_days' => 30]);
        $batch = $this->batch($part, $supplier, 3, 30000, 'PUR-RETUR');
        $sale = $this->sale($customer, $part, [
            'status' => 'completed', 'delivered_at' => '2026-12-16 09:00:00',
            'subtotal' => 150000, 'grand_total' => 150000, 'paid_amount' => 150000,
            'remaining_amount' => 0, 'payment_status' => 'paid',
            'payment_method' => 'credit', 'transfer_destination' => 'qris',
        ], [
            'quantity' => 3, 'reserved_quantity' => 3,
            'warranty_period_days' => 30,
            'warranty_start_date' => '2026-12-16', 'warranty_end_date' => '2027-01-15',
        ]);
        $detail = $sale->details->first();
        PartStockMovement::create([
            'part_id' => $part->id, 'part_purchase_detail_id' => $batch->id,
            'part_sale_detail_id' => $detail->id, 'reference_type' => PartSale::class,
            'reference_id' => $sale->id, 'type' => 'out', 'qty' => 3,
            'before_stock' => 3, 'after_stock' => 0, 'unit_price' => 50000,
            'notes' => 'Penjualan dummy',
        ]);
        PaymentRecord::create([
            'payable_type' => PartSale::class, 'payable_id' => $sale->id,
            'direction' => 'in', 'method' => 'credit', 'non_cash_method' => 'qris',
            'applied_amount' => 150000, 'non_cash_amount' => 150000,
            'paid_at' => '2026-12-16 09:00:00',
        ]);
        WarrantyRegistration::create([
            'warrantable_type' => Part::class, 'warrantable_id' => $part->id,
            'source_type' => PartSale::class, 'source_id' => $sale->id,
            'source_detail_id' => $detail->id, 'customer_id' => $customer->id,
            'warranty_period_days' => 30, 'warranty_start_date' => '2026-12-16',
            'warranty_end_date' => '2027-01-15', 'status' => 'active',
            'quantity' => 3, 'claimed_quantity' => 0,
        ]);
        $cashier = $this->userWith('part-sales-edit');
        $url = route('part-sales.details.return', [$sale, $detail]);

        $this->actingAs($cashier)->postJson($url, [
            'quantity' => 1, 'reason' => 'Salah tipe dummy', 'idempotency_key' => 'return-dummy-1',
        ])->assertSuccessful();
        $this->actingAs($cashier)->postJson($url, [
            'quantity' => 1, 'reason' => 'Salah tipe dummy', 'idempotency_key' => 'return-dummy-1',
        ])->assertSuccessful();

        $sale->refresh();
        $this->assertSame(1, PartSaleReturn::count());
        $this->assertSame(1, (int) $part->fresh()->stock);
        $this->assertSame(100000, (int) $sale->grand_total);
        $this->assertSame(100000, (int) $sale->paid_amount);
        $this->assertSame(1, (int) $detail->fresh()->returned_quantity);
        $this->assertSame(2, (int) WarrantyRegistration::firstOrFail()->quantity);
        $this->assertSame(-50000, (int) PaymentRecord::where('applied_amount', '<', 0)->value('applied_amount'));

        $this->actingAs($cashier)->postJson($url, [
            'quantity' => 3, 'reason' => 'Melebihi sisa dummy',
        ])->assertUnprocessable();
        $this->actingAs($cashier)->postJson($url, [
            'quantity' => 2, 'reason' => 'Sisa retur dummy', 'idempotency_key' => 'return-dummy-2',
        ])->assertSuccessful();
        $sale->refresh();
        $this->assertSame(3, (int) $part->fresh()->stock);
        $this->assertSame(0, (int) $sale->grand_total);
        $this->assertSame(0, (int) $sale->paid_amount);
        $this->assertSame(0, (int) WarrantyRegistration::firstOrFail()->quantity);
        $this->assertSame(3, (int) PartStockMovement::where('part_sale_detail_id', $detail->id)
            ->where('type', 'in')->sum('qty'));
    }

    #[Test]
    public function garansi_klaim_per_unit_pengganti_mengurangi_stok(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Garansi Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Garansi Dummy']);
        $part = $this->part(['stock' => 2, 'has_warranty' => true, 'warranty_duration_days' => 30]);
        $this->batch($part, $supplier, 5, 30000, 'PUR-GARANSI-UNIT');
        $sale = $this->sale($customer, $part, [
            'status' => 'completed', 'delivered_at' => '2026-12-16 09:00:00',
        ], [
            'quantity' => 3, 'reserved_quantity' => 3,
            'warranty_period_days' => 30,
            'warranty_start_date' => '2026-12-16', 'warranty_end_date' => '2027-01-15',
        ]);
        $detail = $sale->details->first();
        WarrantyRegistration::create([
            'warrantable_type' => Part::class, 'warrantable_id' => $part->id,
            'source_type' => PartSale::class, 'source_id' => $sale->id,
            'source_detail_id' => $detail->id, 'customer_id' => $customer->id,
            'warranty_period_days' => 30, 'warranty_start_date' => '2026-12-16',
            'warranty_end_date' => '2027-01-15', 'status' => 'active',
            'quantity' => 3, 'claimed_quantity' => 0,
        ]);
        $user = $this->userWith('part-sales-warranty-claim');
        $url = route('part-sales.details.claim-warranty', [$sale, $detail]);

        $this->actingAs($user)->postJson($url, ['quantity' => 2])->assertSuccessful();
        $registration = WarrantyRegistration::firstOrFail();
        $this->assertSame(0, (int) $part->fresh()->stock);
        $this->assertSame(2, (int) $registration->claimed_quantity);
        $this->assertSame('active', $registration->status);
        $this->assertNull($detail->fresh()->warranty_claimed_at);

        $this->actingAs($user)->postJson($url, ['quantity' => 1])->assertUnprocessable();
        $this->assertSame(2, (int) $registration->fresh()->claimed_quantity);

        $part->update(['stock' => 1]);
        $this->actingAs($user)->postJson($url, ['quantity' => 1])->assertSuccessful();
        $registration->refresh();
        $this->assertSame(0, (int) $part->fresh()->stock);
        $this->assertSame(3, (int) $registration->claimed_quantity);
        $this->assertSame('claimed', $registration->status);
        $this->assertNotNull($detail->fresh()->warranty_claimed_at);
        $this->actingAs($user)->postJson($url, ['quantity' => 1])->assertUnprocessable();
    }

    #[Test]
    public function get_detail_dan_cetak_tidak_memenuhi_antrean(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan GET Dummy']);
        $part = $this->part(['stock' => 2]);
        $sale = $this->sale($customer, $part, ['status' => 'waiting_stock'], [
            'quantity' => 2, 'reserved_quantity' => 0,
        ]);
        $viewer = $this->userWith('part-sales-access', 'part-sales-show');

        $this->actingAs($viewer)->get(route('part-sales.index'))->assertOk();
        $this->actingAs($viewer)->get(route('part-sales.show', $sale))->assertOk();
        $this->actingAs($viewer)->get(route('part-sales.print', $sale))->assertOk();

        $this->assertSame('waiting_stock', $sale->fresh()->status);
        $this->assertSame(0, (int) $sale->details()->first()->reserved_quantity);
        $this->assertSame(2, (int) $part->fresh()->stock);
        $this->assertSame(0, DB::table('notifications')->count());
    }

    #[Test]
    public function aksi_detail_tanpa_permission_ditolak_server(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Permission Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Permission Dummy']);
        $part = $this->part(['stock' => 1]);
        $sale = $this->sale($customer, $part, ['status' => 'completed']);
        $detail = $sale->details->first();
        $purchase = $this->purchase($supplier, $part);
        $viewer = $this->userWith('part-sales-show', 'part-purchases-access');

        $this->actingAs($viewer)->postJson(route('part-sales.update-status', $sale), [
            'status' => 'cancelled',
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('part-sales.update-payment', $sale), [
            'applied_amount' => 1000, 'payment_method' => 'credit',
            'transfer_destination' => 'qris',
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('part-sales.details.return', [$sale, $detail]), [
            'quantity' => 1, 'reason' => 'Dummy',
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('part-sales.details.claim-warranty', [$sale, $detail]), [
            'quantity' => 1,
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('part-purchases.update-payment', $purchase->id), [
            'applied_amount' => 1000, 'payment_method' => 'credit',
            'transfer_destination' => 'transfer',
        ])->assertForbidden();
    }

    #[Test]
    public function voucher_tidak_menembus_modal_dan_retur_menghitung_ulang_voucher(): void
    {
        $customer = Customer::create(['name' => 'Pelanggan Voucher Modal Dummy']);
        $supplier = Supplier::create(['name' => 'Supplier Voucher Modal Dummy']);
        $eligible = $this->part(['name' => 'Part Syarat Modal Dummy', 'stock' => 5, 'buy_price' => 45000]);
        $other = $this->part(['name' => 'Part Lain Modal Dummy', 'stock' => 5, 'buy_price' => 30000]);
        $this->batch($eligible, $supplier, 5, 45000, 'PUR-VM-A');
        $this->batch($other, $supplier, 5, 30000, 'PUR-VM-B');
        $voucher = Voucher::create([
            'code' => 'MODAL10', 'name' => 'Voucher Modal Dummy', 'is_active' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'quota_total' => 5, 'quota_used' => 0, 'limit_per_customer' => 5,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'item_part', 'min_purchase' => 0, 'can_combine_with_discount' => true,
        ]);
        VoucherEligibility::create(['voucher_id' => $voucher->id, 'eligible_type' => 'part', 'eligible_id' => $eligible->id]);
        $cashier = $this->userWith('part-sales-create', 'part-sales-edit');
        $payload = [
            'customer_id' => $customer->id, 'sale_date' => '2026-12-16',
            'status' => 'confirmed', 'payment_method' => 'credit', 'applied_amount' => 0,
            'voucher_code' => 'MODAL10',
            'items' => [['part_id' => $eligible->id, 'quantity' => 1, 'unit_price' => 50000]],
        ];
        // 50000 - voucher 5000 = 45000 = modal, lolos; harga 49000
        // sesudah voucher di bawah modal 45000, ditolak kasir.
        $this->actingAs($cashier)->postJson(route('part-sales.store'),
            array_merge($payload, ['items' => [['part_id' => $eligible->id, 'quantity' => 1, 'unit_price' => 49000]]]))
            ->assertUnprocessable();
        $this->actingAs($cashier)->postJson(route('part-sales.store'), array_merge($payload, [
            'items' => [
                ['part_id' => $eligible->id, 'quantity' => 1, 'unit_price' => 50000],
                ['part_id' => $other->id, 'quantity' => 1, 'unit_price' => 50000],
            ],
        ]))->assertSuccessful();
        $sale = PartSale::firstOrFail();
        $this->assertSame(95000, (int) $sale->grand_total);
        $this->assertSame(1, (int) $voucher->fresh()->quota_used);
        $sale->update(['status' => 'completed', 'delivered_at' => now()]);
        $detail = $sale->details()->where('part_id', $eligible->id)->firstOrFail();
        $this->actingAs($cashier)->postJson(route('part-sales.details.return', [$sale, $detail]), [
            'quantity' => 1, 'reason' => 'Salah part dummy', 'idempotency_key' => 'ret-vm-1',
        ])->assertSuccessful();
        $sale->refresh();
        // Item syarat diretur: voucher gugur, sisa item lain utuh 50000,
        // kuota kembali, header menjumlah.
        $this->assertNull($sale->voucher_code);
        $this->assertSame(50000, (int) $sale->subtotal);
        $this->assertSame(50000, (int) $sale->grand_total);
        $this->assertSame(0, (int) $voucher->fresh()->quota_used);
        $this->assertSame(45000, (int) \App\Models\PartSaleReturn::firstOrFail()->amount);
    }
}
