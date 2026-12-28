<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket D review browser 2026-12-28: pagination dan filter tidak boleh
 * membuang query, pengelompokan laporan mengikuti pilihan, aksi status
 * booking tidak menggeser jam janji, nomor opname jam Jakarta.
 */
class PaketDPaginationFilterTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 28, 10, 0, 0, 'Asia/Jakarta'));
        foreach ([
            'customers-access', 'customers-delete', 'vehicles-access',
            'vehicle-types-create', 'reports-access', 'appointments-update',
            'parts-stock-opname',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());
    }

    private function customer(string $name, string $phone): int
    {
        return DB::table('customers')->insertGetId([
            'name' => $name, 'phone' => $phone,
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
    }

    private function props(string $url): array
    {
        return $this->actingAs($this->user)->get($url)->assertOk()
            ->viewData('page')['props'];
    }

    #[Test]
    public function customer_and_vehicle_pagination_keep_per_page_and_search(): void
    {
        for ($i = 1; $i <= 15; $i++) {
            $id = $this->customer("Pelanggan Dummy {$i}", '0812000000' . $i);
            DB::table('vehicles')->insert([
                'customer_id' => $id, 'plate_number' => "AG {$i} XX",
                'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
            ]);
        }

        $props = $this->props(route('customers.index', ['per_page' => 12, 'search' => 'Dummy']));
        $this->assertSame(12, $props['customers']['per_page']);
        $next = collect($props['customers']['links'])->firstWhere('label', 'Next &raquo;')['url'];
        $this->assertStringContainsString('per_page=12', $next);
        $this->assertStringContainsString('search=Dummy', $next);

        $props = $this->props(route('vehicles.index', ['per_page' => 12, 'search' => 'AG']));
        $next = collect($props['vehicles']['links'])->firstWhere('label', 'Next &raquo;')['url'];
        $this->assertStringContainsString('per_page=12', $next);
        $this->assertStringContainsString('search=AG', $next);
    }

    #[Test]
    public function writes_from_filtered_index_redirect_back_with_query(): void
    {
        $filtered = route('vehicle-types.index', ['q' => 'beat', 'status' => 'active']);
        $this->actingAs($this->user)
            ->from($filtered)
            ->post(route('vehicle-types.store'), ['brand' => 'Honda', 'model' => 'Beat'])
            ->assertRedirect($filtered);

        $customerId = $this->customer('Pelanggan Hapus Dummy', '081299999999');
        $filtered = route('customers.index', ['search' => 'Hapus', 'per_page' => 12]);
        $this->actingAs($this->user)
            ->from($filtered)
            ->delete(route('customers.destroy', $customerId))
            ->assertRedirect($filtered);
    }

    #[Test]
    public function monthly_grouping_and_age_group_filter_apply(): void
    {
        $customerId = $this->customer('Pelanggan Laporan Dummy', '081288888888');
        $vehicleId = DB::table('vehicles')->insertGetId([
            'customer_id' => $customerId, 'plate_number' => 'AG 7777 XX',
            'created_at' => '2026-12-01 08:00:00', 'updated_at' => '2026-12-01 08:00:00',
        ]);
        foreach ([['SO-D-1', '2026-12-03 09:00:00', 100000, 100000], ['SO-D-2', '2026-12-20 09:00:00', 200000, 50000]] as [$number, $at, $total, $paid]) {
            DB::table('service_orders')->insert([
                'order_number' => $number, 'customer_id' => $customerId, 'vehicle_id' => $vehicleId,
                'status' => 'completed', 'total' => $total, 'labor_cost' => $total, 'material_cost' => 0,
                'grand_total' => $total, 'paid_amount' => $paid, 'ready_to_pickup_at' => $at,
                'created_at' => $at, 'updated_at' => $at,
            ]);
        }

        $props = $this->props(route('reports.service-revenue.index', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-31', 'period' => 'monthly',
        ]));
        $this->assertSame('monthly', $props['filters']['period']);
        $this->assertCount(1, $props['report_data']);
        $this->assertSame(12, $props['report_data'][0]['month']);
        $this->assertSame(300000, $props['report_data'][0]['revenue']);
        $this->assertSame(2, $props['report_data'][0]['count']);

        // SO-D-2 tertunggak umur 8 hari pada 28 Des: hanya muncul di 8_30.
        $props = $this->props(route('reports.outstanding-payments.index', ['age_group' => '8_30']));
        $this->assertSame(['SO-D-2'], collect($props['orders']['data'])->pluck('order_number')->all());
        $props = $this->props(route('reports.outstanding-payments.index', ['age_group' => '0_7']));
        $this->assertCount(0, $props['orders']['data']);
    }

    #[Test]
    public function booking_status_action_keeps_appointment_time(): void
    {
        $customerId = $this->customer('Pelanggan Booking Dummy', '081277777777');
        $id = DB::table('appointments')->insertGetId([
            'customer_id' => $customerId, 'scheduled_at' => '2026-12-29 07:30:00',
            'status' => 'scheduled',
            'created_at' => '2026-12-28 08:00:00', 'updated_at' => '2026-12-28 08:00:00',
        ]);

        $this->actingAs($this->user)
            ->patch(route('appointments.updateStatus', $id), ['status' => 'confirmed'])
            ->assertRedirect();

        $this->assertSame('2026-12-29 07:30:00', DB::table('appointments')->where('id', $id)->value('scheduled_at'));
    }

    #[Test]
    public function opname_number_uses_jakarta_time(): void
    {
        // 03.00 UTC = 10.00 Jakarta; nomor tidak boleh memakai jam UTC.
        $this->travelTo(Carbon::create(2026, 12, 28, 3, 0, 0, 'UTC'));

        $this->actingAs($this->user)
            ->post(route('part-stock-opname.store'), ['rack_location' => 'RAK-DUMMY'])
            ->assertRedirect();

        $this->assertStringStartsWith(
            'OPN-20261228100000-',
            DB::table('stock_opname_sessions')->value('opname_number')
        );
    }
}
