<?php

namespace Tests\Feature;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket percepat Kendaraan, Mutasi Stok, dan Laba Sparepart sesudah
 * impor riwayat penuh: cache agregat/stats/summary 60 detik berkunci
 * filter+peran berisi array polos, baris halaman dan ekspor tetap
 * live, definisi angka tidak berubah.
 */
class PerfKendaraanMutasiLabaTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        foreach (['vehicles-access', 'part-stock-history-access', 'part-stock-history-export', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['vehicles-access', 'part-stock-history-access', 'part-stock-history-export', 'reports-access']);
        Cache::flush();
    }

    private function customerVehicle(string $plate, ?string $brand, ?int $year, string $createdAt): array
    {
        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy ' . $plate,
            'created_at' => '2026-01-01 08:00:00', 'updated_at' => '2026-01-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => $plate,
            'brand' => $brand, 'year' => $year,
            'created_at' => $createdAt, 'updated_at' => $createdAt,
        ]);

        return [$customerId, $vehicleId];
    }

    private function order(int $customerId, int $vehicleId, string $number, array $overrides = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number,
            'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
            'status' => 'completed', 'payment_status' => 'paid',
            'total' => 150, 'grand_total' => 150, 'paid_amount' => 150,
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-10 08:00:00',
        ], $overrides));
    }

    #[Test]
    public function stats_kendaraan_di_cache_dan_tanggal_servis_batch_benar(): void
    {
        [$custA, $vehA] = $this->customerVehicle('AG 1 PA', 'Honda', 2020, '2026-01-03 08:00:00');
        [, $vehB] = $this->customerVehicle('AG 2 PB', 'Yamaha', 2021, '2026-01-02 08:00:00');
        [$custC, $vehC] = $this->customerVehicle('AG 3 PC', 'Honda', 2019, '2026-01-01 08:00:00');

        $this->order($custA, $vehA, 'PERF-A1', [
            'odometer_km' => 900, 'actual_finish_at' => '2026-11-02 09:00:00',
            'created_at' => '2026-11-01 08:00:00', 'updated_at' => '2026-11-02 09:00:00',
        ]);
        $this->order($custA, $vehA, 'PERF-A2', [
            'odometer_km' => 1000, 'actual_finish_at' => '2026-12-11 09:00:00',
            'next_service_date' => '2027-01-10',
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-11 09:00:00',
        ]);
        // Order mendatang mengalahkan next_service_date order selesai.
        $this->order($custA, $vehA, 'PERF-A3', [
            'status' => 'pending', 'next_service_date' => '2027-02-01',
            'created_at' => '2026-12-20 08:00:00', 'updated_at' => '2026-12-20 08:00:00',
        ]);
        $this->order($custC, $vehC, 'PERF-C1', [
            'odometer_km' => 500, 'actual_finish_at' => '2026-11-16 09:00:00',
            'created_at' => '2026-11-15 08:00:00', 'updated_at' => '2026-11-16 09:00:00',
        ]);

        $this->actingAs($this->user)->get(route('vehicles.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.total', 3)
                ->where('stats.serviced', 2)
                ->where('stats.never_serviced', 1)
                ->where('stats.this_month', 1)
                ->where('filterOptions.brands', ['Honda', 'Yamaha'])
                ->where('vehicles.data.0.id', $vehA)
                ->where('vehicles.data.0.last_service_date', '2026-12-11')
                ->where('vehicles.data.0.next_service_date', '2027-02-01')
                ->where('vehicles.data.1.id', $vehB)
                ->where('vehicles.data.1.last_service_date', null)
            );

        $cached = Cache::get('vehicles:index-stats:2026-12');
        $this->assertIsArray($cached);
        $this->assertIsArray($cached['filterOptions']['brands']);
        $this->assertTrue(array_is_list($cached['filterOptions']['brands']));

        // Kendaraan + order baru sesudah cache terisi: stats boleh telat
        // semenit, daftar tetap live.
        [$custD, $vehD] = $this->customerVehicle('AG 4 PD', 'Suzuki', 2022, '2026-12-27 08:00:00');
        $this->order($custD, $vehD, 'PERF-D1', ['odometer_km' => 100]);
        $this->actingAs($this->user)->get(route('vehicles.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.total', 3)
                ->where('vehicles.total', 4)
                ->where('vehicles.data.0.id', $vehD)
            );
    }

    #[Test]
    public function summary_mutasi_di_cache_total_dari_summary_ekspor_live(): void
    {
        $part = Part::factory()->create(['name' => 'Part Mutasi Dummy']);
        $movement = fn (array $row) => DB::table('part_stock_movements')->insert(array_merge([
            'part_id' => $part->id, 'type' => 'purchase', 'source' => 'purchase',
            'qty' => 10, 'before_stock' => 0, 'after_stock' => 10,
            'created_at' => '2026-12-20 08:00:00', 'updated_at' => '2026-12-20 08:00:00',
        ], $row));
        $movement([]);
        $movement(['type' => 'sale', 'source' => 'sale', 'qty' => 3, 'before_stock' => 10, 'after_stock' => 7,
            'created_at' => '2026-12-21 08:00:00', 'updated_at' => '2026-12-21 08:00:00']);
        $movement(['type' => 'transaction', 'source' => null, 'qty' => 2, 'before_stock' => 7, 'after_stock' => 7,
            'created_at' => '2026-12-22 08:00:00', 'updated_at' => '2026-12-22 08:00:00']);

        $this->actingAs($this->user)->get(route('part-stock-history.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 3)
                ->where('summary.qty_in', 10)
                ->where('summary.qty_out', 3)
                ->where('summary.qty_unknown', 2)
                ->where('summary.net', 7)
                ->where('movements.total', 3)
                ->where('movements.data.0.qty', 2)
            );

        // Mutasi baru: summary/total boleh telat semenit, baris live.
        $movement(['qty' => 5, 'before_stock' => 7, 'after_stock' => 12,
            'created_at' => '2026-12-27 08:00:00', 'updated_at' => '2026-12-27 08:00:00']);
        $this->actingAs($this->user)->get(route('part-stock-history.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 3)
                ->where('movements.total', 3)
                ->where('movements.data.0.qty', 5)
            );

        // Filter lain kunci lain: dihitung segar dan benar.
        $this->actingAs($this->user)->get(route('part-stock-history.index', ['direction' => 'out']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 1)
                ->where('summary.qty_out', 3)
                ->where('movements.total', 1)
            );

        // Ekspor tidak di-cache: keempat mutasi ikut.
        $export = $this->actingAs($this->user)->get(route('part-stock-history.export'))->assertOk();
        $lines = array_filter(explode("\n", trim($export->streamedContent())));
        $this->assertCount(5, $lines); // header + 4 mutasi
    }

    #[Test]
    public function agregat_laba_di_cache_cabang_tanggal_pengakuan_benar_ekspor_live(): void
    {
        $part = Part::factory()->create(['name' => 'Part Laba Dummy', 'part_number' => 'LABA-1']);
        [$customerId, $vehicleId] = $this->customerVehicle('AG 9 PL', 'Honda', 2020, '2026-01-01 08:00:00');

        $sale = function (string $number, array $overrides) use ($part) {
            $saleId = DB::table('part_sales')->insertGetId(array_merge([
                'sale_number' => $number, 'status' => 'completed',
                'subtotal' => 150, 'grand_total' => 150, 'paid_amount' => 150,
                'sale_date' => '2026-12-20', 'delivered_at' => '2026-12-20 09:00:00',
                'created_at' => '2026-12-20 09:00:00', 'updated_at' => '2026-12-20 09:00:00',
            ], $overrides));
            DB::table('part_sale_details')->insert([
                'part_sale_id' => $saleId, 'part_id' => $part->id,
                'quantity' => 1, 'cost_price' => 100, 'selling_price' => 150,
                'created_at' => '2026-12-20 09:00:00', 'updated_at' => '2026-12-20 09:00:00',
            ]);

            return $saleId;
        };
        $orderWithPart = function (string $number, array $overrides) use ($part, $customerId, $vehicleId) {
            $orderId = $this->order($customerId, $vehicleId, $number, $overrides);
            DB::table('service_order_details')->insert([
                'service_order_id' => $orderId, 'part_id' => $part->id,
                'qty' => 1, 'cost_price' => 100, 'selling_price' => 150,
                'price' => 150, 'amount' => 150, 'final_amount' => 150,
                'created_at' => '2026-12-20 08:00:00', 'updated_at' => '2026-12-20 08:00:00',
            ]);

            return $orderId;
        };

        // Cabang sale_date: delivered_at kosong.
        $sale('LABA-PS-1', ['delivered_at' => null, 'created_at' => '2026-12-21 09:00:00']);
        // Di luar periode bawaan bulan ini: tidak masuk.
        $sale('LABA-PS-LAMA', ['sale_date' => '2026-11-20', 'delivered_at' => '2026-11-20 09:00:00',
            'created_at' => '2026-11-20 09:00:00', 'updated_at' => '2026-11-20 09:00:00']);
        // Cabang actual_finish_at: ready_to_pickup_at kosong.
        $orderWithPart('LABA-SO-1', [
            'ready_to_pickup_at' => null, 'actual_finish_at' => '2026-12-22 09:00:00',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-22 09:00:00',
        ]);
        // Cabang ready_to_pickup_at.
        $orderWithPart('LABA-SO-2', [
            'status' => 'ready_to_pickup', 'ready_to_pickup_at' => '2026-12-23 09:00:00',
            'actual_finish_at' => null,
            'created_at' => '2026-12-02 08:00:00', 'updated_at' => '2026-12-23 09:00:00',
        ]);
        // Cabang created_at: kedua tanggal pengakuan kosong.
        $orderWithPart('LABA-SO-3', [
            'ready_to_pickup_at' => null, 'actual_finish_at' => null,
            'created_at' => '2026-12-24 08:00:00', 'updated_at' => '2026-12-24 08:00:00',
        ]);

        $this->actingAs($this->user)->get(route('reports.part-sales-profit.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_revenue', 600)
                ->where('summary.total_cost', 400)
                ->where('summary.total_profit', 200)
                ->where('summary.orders_count', 4)
                ->where('transactions.total', 4)
                ->where('topParts.0.part_name', 'Part Laba Dummy')
                ->where('topParts.0.total_quantity', 4)
            );

        $cached = Cache::get('reports:part-sales-profit:' . md5(json_encode([
            'start_date' => '2026-12-01', 'end_date' => '2026-12-28', 'invoice' => null,
        ])));
        $this->assertIsArray($cached);
        $this->assertIsArray($cached['topParts']);
        $this->assertTrue(array_is_list($cached['topParts']));

        // Penjualan baru: agregat boleh telat semenit, baris live dan
        // ekspor tetap memuatnya dengan total segar.
        $sale('LABA-PS-2', ['sale_date' => '2026-12-25', 'delivered_at' => '2026-12-25 09:00:00',
            'created_at' => '2026-12-25 09:00:00', 'updated_at' => '2026-12-25 09:00:00']);
        $this->actingAs($this->user)->get(route('reports.part-sales-profit.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total_revenue', 600)
                ->where('transactions.total', 4)
                ->where('transactions.data.0.reference', 'LABA-PS-2')
            );

        $export = $this->actingAs($this->user)->get(route('reports.part-sales-profit.export'))->assertOk();
        $content = $export->streamedContent();
        $this->assertStringContainsString('LABA-PS-2', $content);
        $this->assertStringContainsString('Totals,,,,,5,,,500,750,250', $content);
    }
}
