<?php

namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\User;
use App\Models\Supplier;
use App\Models\Part;
use App\Models\PartPurchase;
use Spatie\Permission\Models\Permission;

class PartPurchaseStatusGuardTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private Supplier $supplier;
    private Part $part;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create();
        Permission::firstOrCreate(['name' => 'part-purchases-update']);
        $this->user->givePermissionTo('part-purchases-update');
        $this->actingAs($this->user);

        $this->supplier = Supplier::create(['name' => 'Guard Supplier']);
        $this->part = Part::create([
            'part_number' => 'GUARD-001',
            'name' => 'Guard Part',
            'stock' => 5,
            'buy_price' => 1000,
            'sell_price' => 2000,
        ]);
    }

    private function makePurchase(string $status): PartPurchase
    {
        $purchase = PartPurchase::create([
            'supplier_id' => $this->supplier->id,
            'purchase_date' => now(),
            'status' => $status,
            'total_amount' => 10000,
            'grand_total' => 10000,
            'paid_amount' => 0,
        ]);

        $purchase->details()->create([
            'part_id' => $this->part->id,
            'quantity' => 3,
            'unit_price' => 1000,
            'subtotal' => 3000,
        ]);

        return $purchase;
    }

    public function test_received_purchase_cannot_go_back_to_pending_and_stock_stays()
    {
        $purchase = $this->makePurchase('received');

        $this->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'pending',
        ])->assertStatus(422);

        $this->assertSame('received', $purchase->fresh()->status);
        $this->assertSame(5, $this->part->fresh()->stock);
    }

    public function test_cancelled_purchase_cannot_be_reopened()
    {
        $purchase = $this->makePurchase('cancelled');

        $this->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'pending',
        ])->assertStatus(422);

        $this->assertSame('cancelled', $purchase->fresh()->status);
    }

    public function test_pending_to_received_still_works_and_adds_stock_once()
    {
        $purchase = $this->makePurchase('pending');

        $this->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
            'actual_delivery_date' => now()->toDateString(),
        ])->assertStatus(200);

        $this->assertSame('received', $purchase->fresh()->status);
        $this->assertSame(8, $this->part->fresh()->stock);

        // Repeating the same received status is a no-op and must not add stock again.
        $this->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'received',
        ])->assertStatus(200);

        $this->assertSame(8, $this->part->fresh()->stock);
    }

    public function test_pending_to_cancelled_still_works()
    {
        $purchase = $this->makePurchase('pending');

        $this->postJson(route('part-purchases.update-status', $purchase->id), [
            'status' => 'cancelled',
        ])->assertStatus(200);

        $this->assertSame('cancelled', $purchase->fresh()->status);
        $this->assertSame(5, $this->part->fresh()->stock);
    }
}
