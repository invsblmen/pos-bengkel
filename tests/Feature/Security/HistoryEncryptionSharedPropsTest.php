<?php

namespace Tests\Feature\Security;

use App\Models\LowStockAlert;
use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class HistoryEncryptionSharedPropsTest extends TestCase
{
    use RefreshDatabase;

    public function test_history_encryption_enabled_and_logout_clears_history(): void
    {
        $this->assertTrue(config('inertia.history.encrypt'));

        $user = User::factory()->create();

        $this->actingAs($user)->post(route('logout'))->assertRedirect('/');

        $this->assertTrue(session('inertia.clear_history', false) || session()->has('inertia.clear_history'));
    }

    public function test_partial_reload_skips_shared_props_queries(): void
    {
        Permission::firstOrCreate(['name' => 'parts-access']);
        $user = User::factory()->create();
        $user->givePermissionTo('parts-access');
        $part = Part::create(['name' => 'Oli Uji', 'stock' => 10, 'minimal_stock' => 0]);
        LowStockAlert::create([
            'part_id' => $part->id,
            'current_stock' => 1,
            'minimal_stock' => 5,
            'is_read' => false,
        ]);

        // Muat penuh: bentuk props sama seperti sebelum closure.
        $this->actingAs($user)->get(route('profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('lowStockAlerts.count', 1)
                ->where('notifications.count', 0)
                ->has('auth.permissions'));

        DB::enableQueryLog();
        $response = $this->actingAs($user)
            ->withHeaders([
                'X-Inertia' => 'true',
                'X-Inertia-Version' => file_exists(public_path('build/manifest.json')) ? hash_file('xxh128', public_path('build/manifest.json')) : '',
                'X-Inertia-Partial-Component' => 'Profile/Edit',
                'X-Inertia-Partial-Data' => 'flash',
            ])
            ->get(route('profile.edit'));
        $queries = collect(DB::getQueryLog())->pluck('query')->implode("\n");
        DB::disableQueryLog();

        $response->assertOk();
        $this->assertTrue($response->json('encryptHistory'));
        $props = $response->json('props');
        $this->assertArrayHasKey('flash', $props);
        $this->assertArrayNotHasKey('lowStockAlerts', $props);
        $this->assertArrayNotHasKey('notifications', $props);
        $this->assertStringNotContainsString('low_stock_alerts', $queries);
        $this->assertStringNotContainsString('"notifications"', $queries);
    }
}
