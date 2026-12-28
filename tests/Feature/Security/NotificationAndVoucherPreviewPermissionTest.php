<?php

namespace Tests\Feature\Security;

use App\Models\LowStockAlert;
use App\Models\Part;
use App\Models\User;
use App\Models\Voucher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class NotificationAndVoucherPreviewPermissionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['parts-access', 'vouchers-access', 'service-orders-create', 'part-sales-create'] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }
    }

    private function userWith(?string $permission = null): User
    {
        $user = User::factory()->create();
        if ($permission) {
            $user->givePermissionTo($permission);
        }

        return $user;
    }

    private function lowStockAlert(): LowStockAlert
    {
        $part = Part::create(['name' => 'Oli Uji', 'stock' => 10, 'minimal_stock' => 0]);

        return LowStockAlert::create([
            'part_id' => $part->id,
            'current_stock' => 1,
            'minimal_stock' => 5,
            'is_read' => false,
        ]);
    }

    public function test_user_without_parts_access_cannot_see_or_touch_low_stock_alerts(): void
    {
        $alert = $this->lowStockAlert();
        $user = $this->userWith();

        $this->actingAs($user)->get(route('notifications.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 0)
                ->where('summary.unread', 0)
                ->where('lowStockAlerts.count', 0)
                ->where('lowStockAlerts.items', []));

        $this->actingAs($user)->postJson(route('notifications.read'), ['id' => $alert->id, 'source' => 'low_stock'])
            ->assertForbidden();
        $this->actingAs($user)->postJson(route('notifications.read-all'), ['source' => 'low_stock'])
            ->assertForbidden();
        $this->actingAs($user)->postJson(route('notifications.destroy'), ['id' => $alert->id, 'source' => 'low_stock'])
            ->assertForbidden();

        // Read-all campuran tetap jalan untuk notifikasi sendiri, alert tidak tersentuh.
        $this->actingAs($user)->postJson(route('notifications.read-all'), ['source' => 'all'])->assertOk();
        $this->assertFalse($alert->fresh()->is_read);
        $this->assertDatabaseHas('low_stock_alerts', ['id' => $alert->id]);
    }

    public function test_user_with_parts_access_can_see_and_manage_low_stock_alerts(): void
    {
        $alert = $this->lowStockAlert();
        $user = $this->userWith('parts-access');

        $this->actingAs($user)->get(route('notifications.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 1)
                ->where('notificationList.total', 1)
                // Shared props badge tidak tertimpa paginator halaman.
                ->where('notifications.count', 0)
                ->where('lowStockAlerts.count', 1));

        $this->actingAs($user)->postJson(route('notifications.read'), ['id' => $alert->id, 'source' => 'low_stock'])
            ->assertOk();
        $this->assertTrue($alert->fresh()->is_read);

        $this->actingAs($user)->postJson(route('notifications.destroy'), ['id' => $alert->id, 'source' => 'low_stock'])
            ->assertOk();
        $this->assertDatabaseMissing('low_stock_alerts', ['id' => $alert->id]);
    }

    public function test_voucher_preview_requires_cashier_or_voucher_permission(): void
    {
        Voucher::query()->create([
            'code' => 'PREVIEW2026',
            'name' => 'Preview Voucher',
            'is_active' => true,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'discount_type' => 'fixed',
            'discount_value' => 5000,
            'scope' => 'transaction',
            'min_purchase' => 0,
        ]);
        $payload = ['code' => 'PREVIEW2026', 'subtotal' => 100000];

        $this->postJson(route('vouchers.preview'), $payload)->assertUnauthorized();
        $this->actingAs($this->userWith())->postJson(route('vouchers.preview'), $payload)->assertForbidden();

        // Kasir penjualan part dan order service tetap bisa preview saat transaksi.
        foreach (['part-sales-create', 'service-orders-create', 'vouchers-access'] as $permission) {
            $this->actingAs($this->userWith($permission))
                ->postJson(route('vouchers.preview'), $payload)
                ->assertOk()
                ->assertJson(['success' => true, 'discount_amount' => 5000]);
        }
    }

    public function test_voucher_preview_route_no_longer_excludes_csrf(): void
    {
        $route = Route::getRoutes()->getByName('vouchers.preview');

        $this->assertNotContains(PreventRequestForgery::class, $route->excludedMiddleware());
    }

    public function test_shared_panel_items_put_unread_before_newer_read_items(): void
    {
        $user = $this->userWith('parts-access');

        // Terbaca lebih baru tidak boleh menggeser belum dibaca dari panel.
        $user->notifications()->create([
            'id' => '00000000-0000-4000-8000-000000000001',
            'type' => 'uji',
            'data' => ['title' => 'Belum dibaca lama'],
            'read_at' => null,
            'created_at' => now()->subDay(),
            'updated_at' => now()->subDay(),
        ]);
        $user->notifications()->create([
            'id' => '00000000-0000-4000-8000-000000000002',
            'type' => 'uji',
            'data' => ['title' => 'Terbaca baru'],
            'read_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $readAlert = $this->lowStockAlert();
        $readAlert->forceFill(['is_read' => true, 'created_at' => now()])->save();
        $unreadAlert = $this->lowStockAlert();
        $unreadAlert->forceFill(['created_at' => now()->subDay()])->save();

        $this->actingAs($user)->get(route('notifications.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('notifications.count', 1)
                ->where('notifications.items.0.title', 'Belum dibaca lama')
                ->where('lowStockAlerts.count', 1)
                ->where('lowStockAlerts.items.0.id', $unreadAlert->id));
    }
}
