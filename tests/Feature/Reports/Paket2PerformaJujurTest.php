<?php

namespace Tests\Feature\Reports;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 2 audit laporan 2026-12-17 (keputusan Dany 1): Performa Mekanik
 * adalah papan beban kerja tanpa angka uang untuk siapa pun. Beban aktif
 * adalah keadaan saat ini; selesai/batal dihitung pada periode terpilih
 * (bawaan hari ini). Total kartu harus rekonsiliasi dengan baris mekanik
 * ditambah ember Tanpa Mekanik.
 */
class Paket2PerformaJujurTest extends TestCase
{
    use RefreshDatabase;

    private User $staff;

    private User $manager;

    private int $customerId;

    private int $vehicleId;

    /** @var array<string, int> */
    private array $mechanicIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 17, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['mechanics-access', 'reports-access'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->staff = User::factory()->create();
        $this->staff->givePermissionTo('mechanics-access');
        $this->manager = User::factory()->create();
        $this->manager->givePermissionTo(['mechanics-access', 'reports-access']);

        $this->customerId = DB::table('customers')->insertGetId([
            'name' => 'Pelanggan Dummy', 'phone' => '0812999888777',
            'address' => 'Alamat Rahasia Dummy', 'identity_number' => '3500000000000001',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        $this->vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $this->customerId, 'plate_number' => 'AG1234XX',
            'brand' => 'Honda', 'model' => 'Beat',
            'chassis_number' => 'RANGKA-RAHASIA-1', 'engine_number' => 'MESIN-RAHASIA-1',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        $this->mechanicIds['a'] = $this->mechanic('Mekanik A', 'active', ['Mesin', 'Kelistrikan']);
        $this->mechanicIds['b'] = $this->mechanic('Mekanik B Nonaktif', 'inactive', ['Rem']);
        $this->mechanicIds['c'] = $this->mechanic('Mekanik C Nonaktif Sepi', 'inactive', []);
        $this->mechanicIds['d'] = $this->mechanic('Mekanik D Sepi', 'active', []);

        $a = $this->mechanicIds['a'];
        // Beban aktif lama tetap beban saat ini, walau di luar periode.
        $pendingA = $this->order($a, 'pending', '2026-12-10 08:00:00');
        $this->order($a, 'in_progress', '2026-12-16 08:00:00');
        $this->order($a, 'ready_to_pickup', '2026-12-16 09:00:00', ['ready_to_pickup_at' => '2026-12-17 09:00:00']);
        $this->order($a, 'completed', '2026-12-16 10:00:00', ['actual_finish_at' => '2026-12-17 08:00:00']);
        $this->order($a, 'completed', '2026-11-30 10:00:00', ['actual_finish_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00']);
        $this->order($a, 'cancelled', '2026-12-17 07:00:00', ['updated_at' => '2026-12-17 07:30:00']);
        $this->order($a, 'cancelled', '2026-12-01 07:00:00', ['updated_at' => '2026-12-01 07:30:00']);

        $this->order($this->mechanicIds['b'], 'pending', '2026-12-15 08:00:00');
        $this->order(null, 'pending', '2026-12-17 08:00:00');
        $this->order(null, 'completed', '2026-12-16 08:00:00', ['actual_finish_at' => '2026-12-17 08:30:00']);
        $this->order(null, 'cancelled', '2026-12-17 06:00:00', ['updated_at' => '2026-12-17 06:30:00']);

        DB::table('service_order_details')->insert([
            'service_order_id' => $pendingA, 'qty' => 1, 'price' => 987654,
            'cost_price' => 876543, 'final_amount' => 987654,
            'incentive_percentage' => 44, 'incentive_amount' => 765432,
            'created_at' => '2026-12-10 08:00:00', 'updated_at' => '2026-12-10 08:00:00',
        ]);
    }

    private function mechanic(string $name, string $status, array $specialization): int
    {
        return DB::table('mechanics')->insertGetId([
            'name' => $name, 'phone' => '0811777666555', 'status' => $status,
            'specialization' => json_encode($specialization),
            'hourly_rate' => 777001, 'commission_percentage' => 33,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    private function order(?int $mechanicId, string $status, string $createdAt, array $extra = []): int
    {
        return DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => 'SO-P2-'.uniqid(),
            'customer_id' => $this->customerId, 'vehicle_id' => $this->vehicleId,
            'mechanic_id' => $mechanicId, 'status' => $status,
            'total' => 987654, 'labor_cost' => 654321, 'grand_total' => 987654,
            'created_at' => $createdAt, 'updated_at' => $createdAt,
        ], $extra));
    }

    private function assertPayloadBersih(array $props): void
    {
        $json = json_encode($props);
        foreach ([
            'total_earnings', 'labor_cost', 'grand_total', 'cost_price', 'incentive_',
            'final_amount', 'hourly_rate', 'commission_percentage', 'monthly_earnings',
            'can_view_managerial', 'specialty', 'identity_number', 'chassis_number',
            'engine_number', '0812999888777', '0811777666555', 'Alamat Rahasia Dummy',
            '3500000000000001', 'RANGKA-RAHASIA-1', 'MESIN-RAHASIA-1',
            '987654', '876543', '765432', '654321', '777001',
        ] as $forbidden) {
            $this->assertStringNotContainsString($forbidden, $json, "Payload bocor: {$forbidden}");
        }
    }

    #[Test]
    public function papan_beban_rekonsiliasi_tanpa_uang_untuk_staf_dan_manajerial(): void
    {
        foreach ([$this->staff, $this->manager] as $user) {
            $response = $this->actingAs($user)->get(route('mechanics.performance.dashboard'))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Dashboard/Mechanics/Dashboard')
                    ->where('filters.start_date', '2026-12-17')
                    ->where('filters.end_date', '2026-12-17')
                    ->where('summary.active_mechanics', 2)
                    ->where('summary.pending_orders', 3)
                    ->where('summary.in_progress_orders', 1)
                    ->where('summary.ready_orders', 1)
                    ->where('summary.active_orders', 5)
                    ->where('summary.completed_orders', 2)
                    ->where('summary.cancelled_orders', 2)
                    ->missing('summary.total_earnings')
                    ->missing('can_view_managerial')
                );
            $props = $response->viewData('page')['props'];
            $this->assertPayloadBersih($props);

            $rows = collect($props['mechanics'])->keyBy('name');
            $this->assertSame(['Mesin', 'Kelistrikan'], $rows['Mekanik A']['specialization']);
            $this->assertSame(3, $rows['Mekanik A']['active_orders']);
            $this->assertSame(1, $rows['Mekanik A']['ready_orders']);
            $this->assertSame(1, $rows['Mekanik A']['completed_orders']);
            $this->assertSame(1, $rows['Mekanik A']['cancelled_orders']);
            // Nonaktif berbeban tampil berpenanda; nonaktif sepi tidak tampil;
            // aktif sepi tetap tampil sebagai baris nol.
            $this->assertSame('inactive', $rows['Mekanik B Nonaktif']['status']);
            $this->assertArrayNotHasKey('Mekanik C Nonaktif Sepi', $rows->all());
            $this->assertSame(0, $rows['Mekanik D Sepi']['active_orders']);
            $this->assertNull($rows['Tanpa Mekanik']['id']);
            $this->assertSame(1, $rows['Tanpa Mekanik']['pending_orders']);

            foreach (['pending_orders', 'in_progress_orders', 'ready_orders', 'active_orders', 'completed_orders', 'cancelled_orders'] as $key) {
                $this->assertSame($props['summary'][$key], collect($props['mechanics'])->sum($key), "Kartu {$key} tidak rekonsiliasi");
            }
        }
    }

    #[Test]
    public function periode_mengatur_selesai_dan_batal_bukan_beban_aktif(): void
    {
        $response = $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-01',
        ]))->assertOk();
        $props = $response->viewData('page')['props'];
        $rows = collect($props['mechanics'])->keyBy('name');
        $this->assertSame(3, $rows['Mekanik A']['active_orders']);
        $this->assertSame(1, $rows['Mekanik A']['completed_orders']);
        $this->assertSame(1, $rows['Mekanik A']['cancelled_orders']);
        $this->assertSame(1, $props['summary']['completed_orders']);
        $this->assertSame(1, $props['summary']['cancelled_orders']);

        $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard', [
            'start_date' => '2026-12-17', 'end_date' => '2026-12-16',
        ]))->assertSessionHasErrors('end_date');
        $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard', [
            'start_date' => 'bukan-tanggal',
        ]))->assertSessionHasErrors('start_date');

        // Satu tanggal saja berarti periode satu hari itu.
        $props = $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard', [
            'end_date' => '2026-12-01',
        ]))->assertOk()->viewData('page')['props'];
        $this->assertSame('2026-12-01', $props['filters']['start_date']);
    }

    #[Test]
    public function detail_hanya_order_aktif_kolom_tampil_tanpa_uang(): void
    {
        foreach ([$this->staff, $this->manager] as $user) {
            $response = $this->actingAs($user)->get(route('mechanics.performance.show', $this->mechanicIds['a']))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Dashboard/Mechanics/Performance')
                    ->where('mechanic.name', 'Mekanik A')
                    ->where('mechanic.specialization', ['Mesin', 'Kelistrikan'])
                    ->where('stats.pending_orders', 1)
                    ->where('stats.in_progress_orders', 1)
                    ->where('stats.ready_orders', 1)
                    ->where('stats.active_orders', 3)
                    ->where('stats.completed_orders', 1)
                    ->where('stats.cancelled_orders', 1)
                    ->where('active_orders.total', 3)
                    ->missing('monthly_earnings')
                    ->missing('can_view_managerial')
                    ->missing('service_orders')
                );
            $props = $response->viewData('page')['props'];
            $this->assertPayloadBersih($props);
            $statuses = collect($props['active_orders']['data'])->pluck('status')->sort()->values()->all();
            $this->assertSame(['in_progress', 'pending', 'ready_to_pickup'], $statuses);
            foreach ($props['active_orders']['data'] as $row) {
                $this->assertSame(
                    ['id', 'order_number', 'status', 'plate_number', 'vehicle_type', 'created_at', 'ready_to_pickup_at'],
                    array_keys($row)
                );
                $this->assertSame('AG1234XX', $row['plate_number']);
                $this->assertSame('Honda Beat', $row['vehicle_type']);
            }
        }

        // Ember Tanpa Mekanik bisa dibuka agar beban tanpa pemilik terlihat.
        $this->actingAs($this->staff)->get(route('mechanics.performance.show', 'tanpa-mekanik'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanic.name', 'Tanpa Mekanik')
                ->where('stats.active_orders', 1)
                ->where('active_orders.total', 1)
            );
    }

    #[Test]
    public function detail_order_aktif_terpaginasi_server(): void
    {
        for ($i = 0; $i < 25; $i++) {
            $this->order($this->mechanicIds['d'], 'pending', '2026-12-17 08:00:00');
        }
        $page1 = $this->actingAs($this->staff)->get(route('mechanics.performance.show', $this->mechanicIds['d']))
            ->assertOk()->viewData('page')['props'];
        $this->assertCount(20, $page1['active_orders']['data']);
        $this->assertSame(25, $page1['active_orders']['total']);

        $page2 = $this->actingAs($this->staff)->get(route('mechanics.performance.show', [
            'id' => $this->mechanicIds['d'], 'page' => 2,
            'start_date' => '2026-12-17', 'end_date' => '2026-12-17',
        ]))->assertOk()->viewData('page')['props'];
        $this->assertCount(5, $page2['active_orders']['data']);
    }

    #[Test]
    public function ekspor_csv_beban_tanpa_uang_bom_dan_formula_dinetralkan(): void
    {
        $this->mechanic('=2+5', 'active', ['Mesin']);
        // Ekspor hanya manajerial sejak paket kasir 2026-12-31.
        $this->actingAs($this->staff)->getJson(route('mechanics.performance.export'))
            ->assertForbidden();
        foreach ([$this->manager] as $user) {
            $response = $this->actingAs($user)->get(route('mechanics.performance.export'))
                ->assertOk();
            $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
            $csv = $response->streamedContent();
            $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
            $this->assertStringContainsString('Nama Mekanik', $csv);
            $this->assertStringContainsString('Siap Diambil', $csv);
            $this->assertStringContainsString('Tanpa Mekanik', $csv);
            $this->assertStringContainsString("'=2+5", $csv);
            foreach (['Penghasilan', '987654', '777001', '0811777666555'] as $forbidden) {
                $this->assertStringNotContainsString($forbidden, $csv);
            }
        }
        // format=json tidak lagi mengembalikan JSON telanjang.
        $response = $this->actingAs($this->manager)->get(route('mechanics.performance.export', ['format' => 'json']))
            ->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
    }

    #[Test]
    public function tanpa_mechanics_access_ditolak(): void
    {
        $outsider = User::factory()->create();
        $this->actingAs($outsider)->getJson(route('mechanics.performance.dashboard'))->assertForbidden();
        $this->actingAs($outsider)->getJson(route('mechanics.performance.show', $this->mechanicIds['a']))->assertForbidden();
        $this->actingAs($outsider)->getJson(route('mechanics.performance.export'))->assertForbidden();
    }

    #[Test]
    public function spesialisasi_skalar_hasil_impor_tidak_membuat_500(): void
    {
        // Data impor lama bisa menyimpan specialization sebagai skalar JSON
        // (mis. 5), bukan array; papan dan detail harus tetap tampil.
        $id = DB::table('mechanics')->insertGetId([
            'name' => 'Mekanik Skalar', 'phone' => '0811000000000', 'status' => 'active',
            'specialization' => '5',
            'hourly_rate' => 0, 'commission_percentage' => 0,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);

        $this->actingAs($this->staff)->get(route('mechanics.performance.dashboard'))
            ->assertOk();
        $this->actingAs($this->staff)->get(route('mechanics.performance.show', $id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('mechanic.specialization', []));
        $this->actingAs($this->manager)->get(route('mechanics.performance.export'))
            ->assertOk();
    }
}
