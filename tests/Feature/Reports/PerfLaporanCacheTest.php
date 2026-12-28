<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use ReflectionProperty;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket percepat laporan >1 detik (ukur PC 2026-12-28: overall 1,35
 * dtk, daily-finance 1,27, mechanic-productivity 1,93,
 * mechanic-payroll 1,99, parts-inventory 6,74, outstanding 4,80):
 * props keenam halaman di-cache 60 detik berkunci route + filter +
 * peran, isinya array polos, dan ekspor CSV tetap membaca data segar.
 */
class PerfLaporanCacheTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private int $orderId;

    private int $partId;

    /** @var array<string, string> route => url filter bawaan uji */
    private array $urls;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        Permission::create(['name' => 'reports-access', 'guard_name' => 'web']);
        $this->user = User::factory()->create();
        $this->user->givePermissionTo('reports-access');

        $customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '081234567890',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 0000 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $mechanicId = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Dummy', 'status' => 'active', 'hourly_rate' => 60000,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->orderId = DB::table('service_orders')->insertGetId([
            'order_number' => 'SO-CACHE-1', 'customer_id' => $customerId,
            'vehicle_id' => $vehicleId, 'mechanic_id' => $mechanicId,
            'status' => 'completed', 'total' => 200000, 'labor_cost' => 200000,
            'material_cost' => 0, 'grand_total' => 200000, 'paid_amount' => 50000,
            'ready_to_pickup_at' => '2026-12-10 09:00:00',
            'actual_finish_at' => '2026-12-10 09:00:00',
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-10 09:00:00',
        ]);
        $this->partId = Part::factory()->create([
            'name' => 'Part Cache Dummy', 'stock' => 10, 'minimal_stock' => 5,
            'sell_price' => 50000, 'buy_price' => 0, 'status' => 'active',
        ])->id;

        $periode = ['start_date' => '2026-12-01', 'end_date' => '2026-12-28'];
        $this->urls = [
            'overall' => route('reports.overall.index', $periode),
            'daily' => route('reports.daily-finance.index', ['date' => '2026-12-10']),
            'productivity' => route('reports.mechanic-productivity.index', $periode),
            'payroll' => route('reports.mechanic-payroll.index', $periode),
            'inventory' => route('reports.parts-inventory.index'),
            'outstanding' => route('reports.outstanding-payments.index'),
        ];
    }

    #[Test]
    public function keenam_laporan_di_cache_60_detik_sebagai_array_polos(): void
    {
        Cache::flush();
        $this->assertSame(200000, $this->props($this->urls['overall'])['summary']['pendapatan']);
        $this->assertSame(200000, $this->props($this->urls['daily'])['summary']['pendapatan']);
        $this->assertSame(200000, $this->props($this->urls['productivity'])['summary']['total_revenue']);
        $this->assertSame(1, $this->props($this->urls['payroll'])['summary']['total_mechanics']);
        $this->assertSame(10, $this->props($this->urls['inventory'])['summary']['total_stock_qty']);
        $this->assertSame(150000, $this->props($this->urls['outstanding'])['summary']['total_outstanding']);

        // Nilai tersimpan wajib array polos tanpa Collection/model/
        // Carbon di dalamnya: cache database mengembalikan objek
        // sebagai kelas tak lengkap dan JSON prop jadi objek.
        $entries = $this->reportCacheEntries();
        $this->assertCount(6, $entries);
        foreach ($entries as $key => $entry) {
            $this->assertIsArray($entry['value'], $key);
            $this->assertPlain($entry['value'], $key);
            $this->assertEqualsWithDelta(now()->timestamp + 60, $entry['expiresAt'], 5, $key);
        }

        // Data berubah sesudah cache terisi: kunjungan ulang filter
        // yang sama boleh telat semenit, bentuk prop tetap sama.
        $this->mutateData();
        $this->assertSame(200000, $this->props($this->urls['overall'])['summary']['pendapatan']);
        $this->assertSame(200000, $this->props($this->urls['daily'])['summary']['pendapatan']);
        $productivity = $this->props($this->urls['productivity']);
        $this->assertSame(200000, $productivity['summary']['total_revenue']);
        $this->assertTrue(array_is_list($productivity['mechanics']));
        $payroll = $this->props($this->urls['payroll']);
        $this->assertSame(200000, collect($payroll['mechanics'])->sum('total_revenue'));
        $inventory = $this->props($this->urls['inventory']);
        $this->assertSame(10, $inventory['summary']['total_stock_qty']);
        $this->assertTrue(array_is_list($inventory['parts']['data']));
        $outstanding = $this->props($this->urls['outstanding']);
        $this->assertSame(150000, $outstanding['summary']['total_outstanding']);
        $this->assertTrue(array_is_list($outstanding['orders']['data']));
    }

    #[Test]
    public function kunci_cache_membedakan_filter_dan_peran(): void
    {
        Cache::flush();
        $this->assertSame(200000, $this->props($this->urls['overall'])['summary']['pendapatan']);
        $this->assertSame(10, $this->props($this->urls['inventory'])['summary']['total_stock_qty']);
        $this->mutateData();

        // Filter lain adalah kunci lain: angka segar, bukan cache
        // filter sebelumnya.
        $overallLain = $this->props(route('reports.overall.index', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-27',
        ]));
        $this->assertSame(999000, $overallLain['summary']['pendapatan']);
        $inventoryOut = $this->props(route('reports.parts-inventory.index', ['status' => 'out']));
        $this->assertSame(0, $inventoryOut['summary']['total_parts']);

        // Peran lain adalah kunci lain walau filter sama persis.
        $manager = User::factory()->create();
        $manager->givePermissionTo('reports-access');
        $manager->assignRole(Role::create(['name' => 'manajer', 'guard_name' => 'web']));
        $this->assertSame(999000, $this->props($this->urls['overall'], $manager)['summary']['pendapatan']);

        // Pengguna awal tetap membaca cache filternya sendiri.
        $this->assertSame(200000, $this->props($this->urls['overall'])['summary']['pendapatan']);
    }

    #[Test]
    public function ekspor_csv_tidak_ikut_cache_halaman(): void
    {
        Cache::flush();
        foreach ($this->urls as $url) {
            $this->props($url);
        }
        $this->mutateData();
        DB::table('cash_transactions')->insert([
            'transaction_type' => 'income', 'amount' => 12345, 'source' => 'manual-entry',
            'description' => 'Kas segar dummy', 'happened_at' => '2026-12-10 10:00:00',
            'created_at' => '2026-12-10 10:00:00', 'updated_at' => '2026-12-10 10:00:00',
        ]);

        $outstanding = $this->csv(['type' => 'outstanding_payments']);
        $this->assertStringContainsString('999000', $outstanding);
        $this->assertStringNotContainsString('150000', $outstanding);

        $productivity = $this->csv([
            'type' => 'mechanic_productivity',
            'start_date' => '2026-12-01', 'end_date' => '2026-12-28',
        ]);
        $this->assertStringContainsString('999000', $productivity);

        $inventory = $this->csv(['type' => 'parts_inventory']);
        $this->assertStringContainsString('Part Cache Dummy', $inventory);
        $this->assertStringContainsString(',99,', $inventory);

        $overall = $this->csv([
            'type' => 'overall',
            'start_date' => '2026-12-01', 'end_date' => '2026-12-28',
        ]);
        $this->assertStringContainsString('12345', $overall);
    }

    private function mutateData(): void
    {
        DB::table('service_orders')->where('id', $this->orderId)->update([
            'total' => 999000, 'grand_total' => 999000, 'paid_amount' => 0,
        ]);
        DB::table('parts')->where('id', $this->partId)->update(['stock' => 99]);
    }

    private function props(string $url, ?User $user = null): array
    {
        $response = $this->actingAs($user ?? $this->user)->get($url)->assertOk();

        return $response->viewData('page')['props'];
    }

    private function csv(array $params): string
    {
        return $this->actingAs($this->user)
            ->get(route('reports.export', $params))
            ->assertOk()->streamedContent();
    }

    /** Entri cache laporan dari array store test, apa pun prefiksnya. */
    private function reportCacheEntries(): array
    {
        $store = Cache::getStore();
        $storage = (new ReflectionProperty($store, 'storage'))->getValue($store);

        return array_filter(
            $storage,
            fn ($key) => str_contains((string) $key, 'reports:v1:'),
            ARRAY_FILTER_USE_KEY
        );
    }

    private function assertPlain(mixed $value, string $path): void
    {
        $this->assertFalse(is_object($value), "Objek di cache pada {$path}");
        if (is_array($value)) {
            foreach ($value as $key => $item) {
                $this->assertPlain($item, "{$path}.{$key}");
            }
        }
    }
}
