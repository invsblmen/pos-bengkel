<?php

namespace Tests\Feature\Notifications;

use App\Models\LowStockAlert;
use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class NotificationManagePageTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::firstOrCreate(['name' => 'parts-access']);
        $this->user = User::factory()->create();
        $this->user->givePermissionTo('parts-access');
    }

    private function systemNotification(string $id, array $data, bool $read = false): void
    {
        $this->user->notifications()->create([
            'id' => $id,
            'type' => 'uji',
            'data' => $data,
            'read_at' => $read ? now() : null,
            'created_at' => now()->subHours(2),
            'updated_at' => now()->subHours(2),
        ]);
    }

    private function lowStockAlert(bool $read = false): LowStockAlert
    {
        $part = Part::create(['name' => 'Oli Uji', 'stock' => 10, 'minimal_stock' => 0]);

        $alert = LowStockAlert::create([
            'part_id' => $part->id,
            'current_stock' => 1,
            'minimal_stock' => 5,
            'is_read' => $read,
        ]);
        $alert->forceFill(['created_at' => now()->subHours(2)])->save();

        return $alert;
    }

    public function test_status_and_source_filters_combine(): void
    {
        $this->systemNotification('00000000-0000-4000-8000-000000000011', ['title' => 'Sistem belum dibaca']);
        $this->systemNotification('00000000-0000-4000-8000-000000000012', ['title' => 'Sistem sudah dibaca'], read: true);
        $this->lowStockAlert();
        $this->lowStockAlert(read: true);

        // Kategori sistem + status belum dibaca: hanya satu yang cocok.
        $this->actingAs($this->user)
            ->get(route('notifications.index', ['source' => 'system', 'status' => 'unread']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.source', 'system')
                ->where('filters.status', 'unread')
                ->where('notificationList.total', 1)
                ->where('notificationList.data.0.title', 'Sistem belum dibaca'));

        // Kategori stok minimal + status sudah dibaca.
        $this->actingAs($this->user)
            ->get(route('notifications.index', ['source' => 'low_stock', 'status' => 'read']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.source', 'low_stock')
                ->where('filters.status', 'read')
                ->where('notificationList.total', 1)
                ->where('notificationList.data.0.source', 'low_stock'));

        // Semua kategori + belum dibaca menggabungkan kedua sumber.
        $this->actingAs($this->user)
            ->get(route('notifications.index', ['source' => 'all', 'status' => 'unread']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('notificationList.total', 2));
    }

    public function test_manage_page_carries_action_ids_for_service_order_and_warranty(): void
    {
        $this->systemNotification('00000000-0000-4000-8000-000000000021', [
            'title' => 'Garansi Akan Expired',
            'service_order_id' => 77,
            'warranty_registration_id' => 55,
            'context' => 'warranty-expiring-unified',
        ]);
        $this->systemNotification('00000000-0000-4000-8000-000000000022', [
            'title' => 'Garansi penjualan',
            'sale_id' => 88,
            'warranty_registration_id' => 56,
        ]);

        $this->actingAs($this->user)
            ->get(route('notifications.index', ['source' => 'system']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('notificationList.total', 2)
                ->where('notificationList.data', fn ($data) => collect($data)->contains(
                    fn ($item) => $item['service_order_id'] === 77 && $item['warranty_registration_id'] === 55
                ) && collect($data)->contains(
                    fn ($item) => $item['sale_id'] === 88 && $item['warranty_registration_id'] === 56
                )));
    }

    public function test_relative_time_is_indonesian(): void
    {
        $this->systemNotification('00000000-0000-4000-8000-000000000031', ['title' => 'Uji waktu']);
        $this->lowStockAlert();

        $this->actingAs($this->user)
            ->get(route('notifications.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('notificationList.data', fn ($data) => collect($data)->every(
                    fn ($item) => str_contains($item['created_at_human'], 'yang lalu')
                        && ! str_contains($item['created_at_human'], 'ago')
                )));
    }
}
