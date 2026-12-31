<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Halaman data besar: arah mutasi generated, FIFO inventaris tanpa
 * batch historis Access, tertunggak satu lintasan, stats kendaraan
 * unik. Angka wajib sama dengan definisi lama.
 */
class PerfHalamanBesarTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['dashboard-access', 'reports-access', 'part-stock-history-access', 'vehicles-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['dashboard-access', 'reports-access', 'part-stock-history-access', 'vehicles-access']);
    }

    private function seedPart(): int
    {
        return DB::table('parts')->insertGetId([
            'name' => 'Part Dummy', 'part_number' => 'DUMMY-1', 'stock' => 10,
            'minimal_stock' => 0, 'sell_price' => 50000, 'status' => 'active',
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    #[Test]
    public function arah_mutasi_generated_dan_summary_sama(): void
    {
        $partId = $this->seedPart();
        foreach ([
            ['type' => 'in', 'qty' => 10, 'before_stock' => 0, 'after_stock' => 10],
            ['type' => 'out', 'qty' => 3, 'before_stock' => 10, 'after_stock' => 7],
            ['type' => 'adjustment', 'qty' => 2, 'before_stock' => 7, 'after_stock' => 7],
            ['type' => 'manual_in', 'qty' => 5, 'before_stock' => null, 'after_stock' => null],
        ] as $row) {
            DB::table('part_stock_movements')->insert($row + [
                'part_id' => $partId, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        $this->assertSame(['in', 'out', null, 'in'],
            DB::table('part_stock_movements')->orderBy('id')->pluck('stock_direction')->all());

        $this->actingAs($this->user)->get(route('part-stock-history.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 4)
                ->where('summary.qty_in', 15)
                ->where('summary.qty_out', 3)
                ->where('summary.qty_unknown', 2));
    }

    #[Test]
    public function inventaris_fifo_mengabaikan_batch_historis_access(): void
    {
        $partId = $this->seedPart();
        // Batch historis besar tidak boleh menutupi stok fisik.
        DB::table('part_purchase_details')->insert([
            'part_id' => $partId, 'quantity' => 100, 'received_quantity' => 100,
            'unit_price' => 1000, 'subtotal' => 100000, 'cost_known' => 1,
            'batch_source' => 'access_history',
            'created_at' => '2020-01-01 00:00:00', 'updated_at' => '2020-01-01 00:00:00',
        ]);
        DB::table('part_purchase_details')->insert([
            'part_id' => $partId, 'quantity' => 10, 'received_quantity' => 10,
            'unit_price' => 20000, 'subtotal' => 200000, 'cost_known' => 1,
            'batch_source' => 'purchase',
            'created_at' => '2026-12-01 00:00:00', 'updated_at' => '2026-12-01 00:00:00',
        ]);

        $this->actingAs($this->user)->get(route('reports.parts-inventory.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_fifo_cost_value', 200000)
                ->where('summary.unknown_cost_qty', 0));
    }

    #[Test]
    public function tertunggak_total_dan_kelompok_umur_satu_lintasan(): void
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081200000001',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 1 AA',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach ([
            ['SO-T1', 100000, now('Asia/Jakarta')->subDays(2)],
            ['SO-T2', 200000, now('Asia/Jakarta')->subDays(40)],
            ['SO-T3', 50000, now('Asia/Jakarta')->subDays(2)], // lunas, tidak tertunggak
        ] as [$number, $total, $since]) {
            DB::table('service_orders')->insert([
                'order_number' => $number, 'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
                'status' => 'completed', 'payment_status' => $number === 'SO-T3' ? 'paid' : 'unpaid',
                'total' => $total, 'grand_total' => $total,
                'paid_amount' => $number === 'SO-T3' ? $total : 0,
                'ready_to_pickup_at' => $since, 'actual_finish_at' => $since,
                'created_at' => $since, 'updated_at' => $since,
            ]);
        }

        $this->actingAs($this->user)->get(route('reports.outstanding-payments.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_outstanding', 300000)
                ->where('summary.count_outstanding', 2)
                ->where('summary.age_groups.0.count', 1)
                ->where('summary.age_groups.0.total', 100000)
                ->where('summary.age_groups.2.count', 1)
                ->where('summary.age_groups.2.total', 200000));
    }

    #[Test]
    public function stats_kendaraan_menghitung_kendaraan_unik(): void
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081200000001',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $vehicleIds = [];
        foreach (['AG 1 AA', 'AG 2 AA'] as $plate) {
            $vehicleIds[] = DB::table('vehicles')->insertGetId([
                'customer_id' => $customerId, 'plate_number' => $plate,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        foreach ([0, 0, 1] as $i => $vehicleIndex) {
            DB::table('service_orders')->insert([
                'order_number' => 'SO-V' . $i, 'customer_id' => $customerId,
                'vehicle_id' => $vehicleIds[$vehicleIndex], 'status' => 'completed',
                'payment_status' => 'paid', 'total' => 1000, 'grand_total' => 1000, 'paid_amount' => 1000,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        $this->actingAs($this->user)->get(route('vehicles.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.total', 2)
                ->where('stats.serviced', 2)
                ->where('stats.never_serviced', 0)
                ->where('stats.this_month', 2));
    }
}
