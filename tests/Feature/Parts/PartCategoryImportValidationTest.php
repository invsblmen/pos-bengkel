<?php

namespace Tests\Feature\Parts;

use App\Models\Customer;
use App\Models\Part;
use App\Models\PartCategory;
use App\Models\PartPurchaseDetail;
use App\Models\PartSale;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Import\WorkshopImportManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PartCategoryImportValidationTest extends TestCase
{
    use RefreshDatabase;

    private function user(array $permissions): User
    {
        foreach ($permissions as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);
        return $user;
    }

    public function test_category_consistent_across_master_quick_create_and_filter(): void
    {
        $user = $this->user(['parts-create', 'parts-access']);
        $catA = PartCategory::create(['name' => 'Rem']);
        $catB = PartCategory::create(['name' => 'Matic']);

        // Form master: hanya category_ids (pivot).
        $this->actingAs($user)->post(route('parts.store'), [
            'name' => 'Kampas Master', 'category_ids' => [$catA->id, $catB->id],
            'buy_price' => 1000, 'sell_price' => 2000,
        ])->assertSessionHasNoErrors();
        $master = Part::where('name', 'Kampas Master')->sole();
        $this->assertSame($catA->id, $master->part_category_id);
        $this->assertSame([$catA->id, $catB->id], $master->categories()->pluck('part_categories.id')->all());

        // Quick-create: hanya part_category_id (kolom tunggal).
        $this->actingAs($user)->post(route('parts.store'), [
            'name' => 'Kampas Cepat', 'part_category_id' => $catB->id,
            'buy_price' => 1000, 'sell_price' => 2000,
        ])->assertSessionHasNoErrors();
        $quick = Part::where('name', 'Kampas Cepat')->sole();
        $this->assertSame([$catB->id], $quick->categories()->pluck('part_categories.id')->all());

        // Filter daftar menemukan keduanya lewat kategori B.
        $response = $this->actingAs($user)->get(route('parts.index', ['category_id' => $catB->id]));
        $names = collect($response->viewData('page')['props']['parts']['data'])->pluck('name')->all();
        $this->assertContains('Kampas Master', $names);
        $this->assertContains('Kampas Cepat', $names);
    }

    public function test_delete_category_used_only_via_pivot_is_rejected(): void
    {
        $user = $this->user(['part-categories-delete']);
        $cat = PartCategory::create(['name' => 'Rem']);
        $part = Part::create(['name' => 'Kampas', 'sell_price' => 2000]);
        $part->categories()->sync([$cat->id]);

        $this->actingAs($user)->delete(route('part-categories.destroy', $cat->id))
            ->assertSessionHasErrors();
        $this->assertDatabaseHas('part_categories', ['id' => $cat->id]);
    }

    public function test_import_requires_import_permission_not_reports(): void
    {
        $reportsOnly = $this->user(['reports-access']);
        // Handler izin aplikasi mengarahkan request non-JSON; yang penting bukan 200.
        $this->actingAs($reportsOnly)->get(route('imports.index'))->assertRedirect();

        $importer = $this->user(['imports-access', 'imports-create']);
        $this->actingAs($importer)->get(route('imports.index'))->assertOk();
    }

    public function test_import_name_only_does_not_overwrite_existing_part(): void
    {
        $existing = Part::create(['name' => 'Baut Generik', 'sell_price' => 5000, 'stock' => 7]);
        $csv = "name,sell_price,stock\nBaut Generik,9999,1\n";
        $file = UploadedFile::fake()->createWithContent('parts.csv', $csv);

        $result = app(WorkshopImportManager::class)->import('parts', $file);

        $this->assertSame(0, $result['created_rows'] + $result['updated_rows']);
        $this->assertNotEmpty($result['failures']);
        $this->assertSame(5000, $existing->fresh()->sell_price);
        $this->assertSame(7, $existing->fresh()->stock);
    }

    public function test_import_local_code_alias_and_vehicle_type(): void
    {
        $csv = "name,local_code,aliases,vehicle_types,sell_price,stock,part_category_name\n"
            . "Kampas Impor,GEN-IMP-1,kampas rem depan;cakram,Honda Beat,20000,3,Rem\n";
        $file = UploadedFile::fake()->createWithContent('parts.csv', $csv);

        $result = app(WorkshopImportManager::class)->import('parts', $file);

        $this->assertSame(1, $result['created_rows'], json_encode($result));
        $part = Part::where('local_code', 'GEN-IMP-1')->sole();
        $this->assertSame(['cakram', 'kampas rem depan'], $part->aliases()->orderBy('alias')->pluck('alias')->all());
        $this->assertSame('Beat', $part->vehicleTypes()->sole()->model);
        $this->assertNotNull($part->part_category_id);
        $this->assertSame([$part->part_category_id], $part->categories()->pluck('part_categories.id')->all());
    }

    public function test_sale_rejects_percent_over_100_inactive_part_and_negative_total(): void
    {
        $user = $this->user(['part-sales-create']);
        $customer = Customer::create(['name' => 'Pelanggan', 'phone' => '081200000001']);
        $part = Part::create(['name' => 'Kampas', 'sell_price' => 10000, 'stock' => 5, 'status' => 'active']);
        $base = [
            'customer_id' => $customer->id,
            'sale_date' => now()->toDateString(),
            'status' => 'draft',
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 10000]],
        ];

        $this->actingAs($user)->post(route('part-sales.store'), array_merge($base, [
            'discount_type' => 'percent', 'discount_value' => 150,
        ]))->assertSessionHasErrors();
        $this->assertSame(0, PartSale::count());

        $this->actingAs($user)->post(route('part-sales.store'), array_merge($base, [
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 10000,
                'discount_type' => 'fixed', 'discount_value' => 99999]],
            'audit_reason' => 'Diskon dummy',
        ]))->assertSessionHasNoErrors();
        $sale = PartSale::sole();
        $this->assertGreaterThanOrEqual(0, $sale->grand_total);
        $this->assertGreaterThanOrEqual(0, $sale->details()->sole()->final_amount);

        $inactive = Part::create(['name' => 'Part Mati', 'sell_price' => 10000, 'stock' => 5, 'status' => 'inactive']);
        $this->actingAs($user)->post(route('part-sales.store'), array_merge($base, [
            'items' => [['part_id' => $inactive->id, 'quantity' => 1, 'unit_price' => 10000]],
        ]))->assertSessionHasErrors();
    }

    public function test_purchase_rejects_percent_over_100_and_promo_never_negative_selling(): void
    {
        foreach (['cashier', 'super-admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }
        $user = $this->user(['part-purchases-create']);
        $supplier = Supplier::create(['name' => 'Supplier']);
        $part = Part::create(['name' => 'Kampas', 'sell_price' => 10000, 'status' => 'active']);
        $item = [
            'part_id' => $part->id, 'quantity' => 1, 'unit_price' => 10000,
            'margin_type' => 'percent', 'margin_value' => 10,
        ];

        $this->actingAs($user)->post(route('part-purchases.store'), [
            'supplier_id' => $supplier->id, 'purchase_date' => now()->toDateString(),
            'items' => [array_merge($item, ['promo_discount_type' => 'percent', 'promo_discount_value' => 150])],
        ])->assertSessionHasErrors();

        $this->actingAs($user)->post(route('part-purchases.store'), [
            'supplier_id' => $supplier->id, 'purchase_date' => now()->toDateString(),
            'items' => [array_merge($item, ['promo_discount_type' => 'fixed', 'promo_discount_value' => 999999])],
        ])->assertSessionHasNoErrors();
        $this->assertGreaterThanOrEqual(0, PartPurchaseDetail::sole()->selling_price);
    }

    public function test_edit_sale_total_below_paid_is_rejected(): void
    {
        $user = $this->user(['part-sales-create', 'part-sales-edit']);
        $customer = Customer::create(['name' => 'Pelanggan', 'phone' => '081200000002']);
        $part = Part::create(['name' => 'Kampas', 'sell_price' => 10000, 'stock' => 5, 'status' => 'active']);

        $this->actingAs($user)->post(route('part-sales.store'), [
            'customer_id' => $customer->id, 'sale_date' => now()->toDateString(),
            'status' => 'waiting_stock', 'applied_amount' => 10000,
            'payment_method' => 'credit', 'transfer_destination' => 'qris',
            'payment_meta' => ['non_cash_amount' => 10000, 'non_cash_method' => 'qris', 'total_paid' => 10000],
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 10000]],
        ])->assertSessionHasNoErrors();
        $sale = PartSale::sole();
        $this->assertSame(10000, (int) $sale->paid_amount);

        $resp = $this->actingAs($user)->from(route('part-sales.edit', $sale->id))->put(route('part-sales.update', $sale->id), [
            'customer_id' => $customer->id, 'sale_date' => now()->toDateString(),
            'status' => 'waiting_stock',
            'items' => [['part_id' => $part->id, 'quantity' => 1, 'unit_price' => 1000]],
        ]);
        $resp->assertSessionHasErrors();
        $this->assertSame(10000, (int) $sale->fresh()->grand_total);
    }
}
