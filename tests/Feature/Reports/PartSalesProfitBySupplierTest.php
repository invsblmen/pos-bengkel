<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class PartSalesProfitBySupplierTest extends TestCase
{
    use RefreshDatabase;

    private User $authorizedUser;

    protected function setUp(): void
    {
        parent::setUp();

        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Permission::firstOrCreate(['name' => 'reports-access', 'guard_name' => 'web']);
        $this->authorizedUser = User::factory()->create();
        $this->authorizedUser->givePermissionTo('reports-access');
    }

    #[Test]
    public function authorized_user_receives_aggregated_supplier_profit_data(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Supplier A']);
        $this->createSupplierSale($supplier, 'INV-100', '2026-04-10 09:30:00', 2, 100, 150);
        $this->createSupplierSale($supplier, 'INV-101', '2026-04-10 14:15:00', 1, 200, 300);

        $this->actingAs($this->authorizedUser)
            ->getJson(route('reports.part-sales-profit.by-supplier', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']))
            ->assertOk()
            ->assertJsonStructure([
                'supplier_performance' => [[
                    'supplier_id',
                    'supplier_name',
                    'total_profit',
                    'total_cost',
                    'total_revenue',
                    'sales_count',
                    'items_sold',
                    'profit_margin',
                ]],
                'filters' => ['start_date', 'end_date', 'invoice'],
            ])
            ->assertJsonPath('supplier_performance.0.supplier_id', $supplier->id)
            ->assertJsonPath('supplier_performance.0.supplier_name', 'Supplier A')
            ->assertJsonPath('supplier_performance.0.total_profit', 200)
            ->assertJsonPath('supplier_performance.0.total_cost', 400)
            ->assertJsonPath('supplier_performance.0.total_revenue', 600)
            ->assertJsonPath('supplier_performance.0.sales_count', 2)
            ->assertJsonPath('supplier_performance.0.items_sold', 3)
            ->assertJsonPath('supplier_performance.0.profit_margin', 33.33);
    }

    #[Test]
    public function date_filters_limit_supplier_performance_data(): void
    {
        $includedSupplier = Supplier::factory()->create(['name' => 'Included Supplier']);
        $excludedSupplier = Supplier::factory()->create(['name' => 'Excluded Supplier']);
        $this->createSupplierSale($includedSupplier, 'INV-200', '2026-04-10 09:30:00', 1, 100, 150);
        $this->createSupplierSale($excludedSupplier, 'INV-201', '2026-04-11 09:30:00', 1, 200, 300);

        $this->actingAs($this->authorizedUser)
            ->getJson(route('reports.part-sales-profit.by-supplier', [
                'start_date' => '2026-04-10',
                'end_date' => '2026-04-10',
            ]))
            ->assertOk()
            ->assertJsonCount(1, 'supplier_performance')
            ->assertJsonPath('supplier_performance.0.supplier_name', 'Included Supplier')
            ->assertJsonPath('filters.start_date', '2026-04-10')
            ->assertJsonPath('filters.end_date', '2026-04-10');
    }

    #[Test]
    public function user_without_reports_permission_is_forbidden(): void
    {
        $this->actingAs(User::factory()->create())
            ->getJson(route('reports.part-sales-profit.by-supplier', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']))
            ->assertForbidden();
    }

    private function createSupplierSale(
        Supplier $supplier,
        string $invoice,
        string $createdAt,
        int $quantity,
        int $costPrice,
        int $sellingPrice
    ): void {
        $createdAt = Carbon::parse($createdAt);
        $part = Part::factory()->create();
        $purchaseId = DB::table('part_purchases')->insertGetId([
            'purchase_number' => 'PUR-' . $invoice,
            'supplier_id' => $supplier->id,
            'purchase_date' => $createdAt->toDateString(),
            'status' => 'received',
            'total_amount' => $costPrice * $quantity,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
        $purchaseDetailId = DB::table('part_purchase_details')->insertGetId([
            'part_purchase_id' => $purchaseId,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'unit_price' => $costPrice,
            'subtotal' => $costPrice * $quantity,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
        $saleId = DB::table('part_sales')->insertGetId([
            'sale_number' => $invoice,
            'status' => 'completed',
            'subtotal' => $sellingPrice * $quantity,
            'grand_total' => $sellingPrice * $quantity,
            'sale_date' => $createdAt->toDateString(),
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);

        DB::table('part_sale_details')->insert([
            'part_sale_id' => $saleId,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'cost_price' => $costPrice,
            'selling_price' => $sellingPrice,
            'source_purchase_detail_id' => $purchaseDetailId,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
    }
}
