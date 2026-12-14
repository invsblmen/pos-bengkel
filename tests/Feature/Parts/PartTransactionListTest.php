<?php

namespace Tests\Feature\Parts;

use App\Models\Customer;
use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\PartSaleDetail;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class PartTransactionListTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'part-sales-access', 'part-sales-show', 'part-sales-create', 'part-sales-edit', 'part-sales-delete',
        'part-purchases-access', 'part-purchases-create', 'part-purchases-update',
    ];

    private function userWith(string ...$permissions): User
    {
        foreach (self::PERMISSIONS as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    private function part(): Part
    {
        return Part::create([
            'name' => 'Kampas Dummy', 'part_number' => 'DUMMY-001',
            'buy_price' => 30000, 'sell_price' => 50000,
            'stock' => 10, 'status' => 'active',
        ]);
    }

    private function sale(Customer $customer, Part $part, string $number, string $status, string $createdAt, int $paid = 0): PartSale
    {
        $sale = PartSale::create([
            'sale_number' => $number, 'customer_id' => $customer->id,
            'sale_date' => '2026-12-14', 'status' => $status,
            'subtotal' => 50000, 'grand_total' => 50000,
            'paid_amount' => $paid, 'remaining_amount' => 50000 - $paid,
            'payment_status' => $paid >= 50000 ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'),
        ]);
        $sale->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt])->saveQuietly();
        PartSaleDetail::create([
            'part_sale_id' => $sale->id, 'part_id' => $part->id, 'quantity' => 1,
            'unit_price' => 50000, 'subtotal' => 50000, 'final_amount' => 50000,
        ]);

        return $sale;
    }

    private function purchase(Supplier $supplier, Part $part, string $number, string $status, string $createdAt, int $paid = 0): PartPurchase
    {
        $purchase = PartPurchase::create([
            'purchase_number' => $number, 'supplier_id' => $supplier->id,
            'purchase_date' => '2026-12-14', 'status' => $status,
            'total_amount' => 30000, 'grand_total' => 30000,
            'paid_amount' => $paid, 'remaining_amount' => 30000 - $paid,
            'payment_status' => $paid >= 30000 ? 'paid' : ($paid > 0 ? 'partial' : 'unpaid'),
        ]);
        $purchase->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt])->saveQuietly();
        PartPurchaseDetail::create([
            'part_purchase_id' => $purchase->id, 'part_id' => $part->id, 'quantity' => 1,
            'unit_price' => 30000, 'subtotal' => 30000, 'final_amount' => 30000,
            'margin_type' => 'percent', 'margin_value' => 20,
        ]);

        return $purchase;
    }

    #[Test]
    public function antrean_penjualan_satu_definisi_dengan_filter_dan_urutan_tindakan_tertua(): void
    {
        $part = $this->part();
        $part->update(['stock' => 0]);
        $customer = Customer::create(['name' => 'Pelanggan Antrean', 'phone' => '081200000001']);
        $this->sale($customer, $part, 'SALE-SELESAI-BARU', 'completed', '2026-12-14 10:00:00', 50000);
        $this->sale($customer, $part, 'SALE-TUNGGU-BARU', 'waiting_stock', '2026-12-14 09:00:00');
        $this->sale($customer, $part, 'SALE-TUNGGU-LAMA', 'waiting_stock', '2026-12-12 09:00:00');
        $this->sale($customer, $part, 'SALE-SIAP', 'ready_to_notify', '2026-12-13 09:00:00');
        $this->sale($customer, $part, 'SALE-AMBIL', 'waiting_pickup', '2026-12-11 09:00:00');
        $this->sale($customer, $part, 'SALE-SELESAI-LAMA', 'completed', '2026-12-10 09:00:00', 50000);

        $viewer = $this->userWith('part-sales-access');
        $this->actingAs($viewer)->get(route('part-sales.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('queue.waiting_stock', 2)
                ->where('queue.ready_to_notify', 1)
                ->where('queue.waiting_pickup', 1)
                ->where('sales.data.0.sale_number', 'SALE-TUNGGU-LAMA')
                ->where('sales.data.1.sale_number', 'SALE-TUNGGU-BARU')
                ->where('sales.data.2.sale_number', 'SALE-SIAP')
                ->where('sales.data.3.sale_number', 'SALE-AMBIL')
                ->where('sales.data.4.sale_number', 'SALE-SELESAI-BARU')
                ->where('sales.data.0.items_summary', 'Kampas Dummy')
                ->where('sales.data.0.items_count', 1)
                ->where('can.create', false)
                ->where('can.edit', false)
                ->where('can.delete', false)
                ->missing('customers'));

        $this->actingAs($viewer)->get(route('part-sales.index', ['status' => 'waiting_stock']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sales.total', 2)
                ->where('queue.waiting_stock', 2));

        $editor = $this->userWith('part-sales-access', 'part-sales-create', 'part-sales-edit', 'part-sales-delete');
        $this->actingAs($editor)->get(route('part-sales.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can.create', true)
                ->where('can.edit', true)
                ->where('can.delete', true));
    }

    #[Test]
    public function antrean_pembelian_dan_utang_satu_definisi_dengan_filter_dan_urutan_tindakan_tertua(): void
    {
        $part = $this->part();
        $supplier = Supplier::create(['name' => 'Supplier Antrean']);
        $this->purchase($supplier, $part, 'PUR-TERIMA-BARU', 'received', '2026-12-14 10:00:00', 30000);
        $this->purchase($supplier, $part, 'PUR-PESAN-BARU', 'ordered', '2026-12-14 09:00:00');
        $this->purchase($supplier, $part, 'PUR-PESAN-LAMA', 'ordered', '2026-12-12 09:00:00');
        $this->purchase($supplier, $part, 'PUR-TUNGGU', 'pending', '2026-12-11 09:00:00');
        $this->purchase($supplier, $part, 'PUR-UTANG', 'received', '2026-12-10 09:00:00', 10000);
        $this->purchase($supplier, $part, 'PUR-BATAL', 'cancelled', '2026-12-09 09:00:00');

        $viewer = $this->userWith('part-purchases-access');
        $this->actingAs($viewer)->get(route('part-purchases.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('queue.ordered', 2)
                ->where('queue.pending', 1)
                ->where('queue.unpaid', 4)
                ->where('queue.unpaid_amount', 110000)
                ->where('purchases.data.0.purchase_number', 'PUR-PESAN-LAMA')
                ->where('purchases.data.1.purchase_number', 'PUR-PESAN-BARU')
                ->where('purchases.data.2.purchase_number', 'PUR-TUNGGU')
                ->where('purchases.data.3.purchase_number', 'PUR-UTANG')
                ->where('purchases.data.0.items_summary', 'Kampas Dummy')
                ->where('purchases.data.0.items_count', 1)
                ->where('can.create', false)
                ->where('can.update', false)
                ->missing('suppliers'));

        $this->actingAs($viewer)->get(route('part-purchases.index', ['queue' => 'unpaid']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('purchases.total', 4)
                ->where('queue.unpaid', 4));

        $editor = $this->userWith('part-purchases-access', 'part-purchases-create', 'part-purchases-update');
        $this->actingAs($editor)->get(route('part-purchases.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can.create', true)
                ->where('can.update', true));
    }

    #[Test]
    public function daftar_transaksi_tetap_berpaginasi_server(): void
    {
        $part = $this->part();
        $customer = Customer::create(['name' => 'Pelanggan Halaman']);
        $supplier = Supplier::create(['name' => 'Supplier Halaman']);
        for ($i = 0; $i < 16; $i++) {
            $this->sale($customer, $part, "SALE-HALAMAN-{$i}", 'draft', '2026-12-14 09:00:00');
            $this->purchase($supplier, $part, "PUR-HALAMAN-{$i}", 'pending', '2026-12-14 09:00:00');
        }

        $user = $this->userWith('part-sales-access', 'part-purchases-access');
        $this->actingAs($user)->get(route('part-sales.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sales.total', 16)
                ->where('sales.per_page', 15)
                ->has('sales.data', 15));
        $this->actingAs($user)->get(route('part-purchases.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('purchases.total', 16)
                ->where('purchases.per_page', 15)
                ->has('purchases.data', 15));
    }
}
