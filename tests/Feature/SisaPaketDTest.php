<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Sisa uji live Paket D 2026-12-28: tanda hidup antrean WhatsApp bocor
 * UTC dengan umur negatif desimal, dan kartu ringkasan piutang harus
 * terbukti mengikuti saringan kelompok umur.
 */
class SisaPaketDTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 17, 7, 0, 'Asia/Jakarta'));
        foreach (['whatsapp-access', 'reports-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());
    }

    private function props(string $url): array
    {
        return $this->actingAs($this->user)->get($url)->assertOk()
            ->viewData('page')['props'];
    }

    #[Test]
    public function heartbeat_shows_jakarta_time_and_non_negative_integer_age(): void
    {
        // PC bisa ber-APP_TIMEZONE=UTC; tampilan tetap harus Jakarta.
        config(['app.timezone' => 'UTC']);
        $key = (string) config('whatsapp.monitoring.heartbeat_key', 'whatsapp:queue:heartbeat');
        Cache::put($key, ['timestamp' => now()->timestamp - 30, 'pid' => 123], 300);

        $monitoring = $this->props(route('whatsapp.queue-monitor.index'))['monitoring'];
        $this->assertSame('2026-12-28T17:06:30+07:00', $monitoring['worker_last_heartbeat']);
        $this->assertSame(30, $monitoring['worker_age_seconds']);
        $this->assertTrue($monitoring['worker_active']);

        // Tanda hidup lama tidak boleh lolos aktif karena umur negatif.
        Cache::put($key, ['timestamp' => now()->timestamp - 3600, 'pid' => 123], 300);
        $monitoring = $this->props(route('whatsapp.queue-monitor.index'))['monitoring'];
        $this->assertSame(3600, $monitoring['worker_age_seconds']);
        $this->assertFalse($monitoring['worker_active']);
    }

    #[Test]
    public function outstanding_summary_follows_age_group_filter(): void
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Sisa D Dummy', 'phone' => '081200001111',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 8888 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        // Umur 8 hari sisa 150 ribu; umur 40 hari sisa 400 ribu.
        foreach ([['SO-SD-1', '2026-12-20 09:00:00', 200000, 50000], ['SO-SD-2', '2026-11-18 09:00:00', 400000, 0]] as [$number, $at, $total, $paid]) {
            DB::table('service_orders')->insert([
                'order_number' => $number, 'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
                'status' => 'completed', 'total' => $total, 'labor_cost' => $total, 'material_cost' => 0,
                'grand_total' => $total, 'paid_amount' => $paid, 'ready_to_pickup_at' => $at,
                'created_at' => $at, 'updated_at' => $at,
            ]);
        }

        $summary = $this->props(route('reports.outstanding-payments.index', ['age_group' => '8_30']))['summary'];
        $this->assertSame(150000, $summary['total_outstanding']);
        $this->assertSame(1, $summary['count_outstanding']);

        $summary = $this->props(route('reports.outstanding-payments.index'))['summary'];
        $this->assertSame(550000, $summary['total_outstanding']);
        $this->assertSame(2, $summary['count_outstanding']);
    }
}
