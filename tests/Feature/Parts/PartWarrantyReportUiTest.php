<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartSale;
use App\Models\User;
use App\Models\WarrantyRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class PartWarrantyReportUiTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::create(2026, 12, 14, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['part-sales-access', 'part-sales-warranty-claim', 'service-orders-update', 'reports-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['part-sales-access', 'reports-access']);
        $this->actingAs($this->user);
    }

    private function makeWarranty(string $name, string $endDate, ?string $claimedAt = null): WarrantyRegistration
    {
        return WarrantyRegistration::create([
            'warrantable_type' => Part::class,
            'warrantable_id' => 1,
            'source_type' => PartSale::class,
            'source_id' => random_int(1000, 999999),
            'source_detail_id' => random_int(1000, 999999),
            'warranty_period_days' => 30,
            'warranty_start_date' => '2026-11-15',
            'warranty_end_date' => $endDate,
            'status' => $claimedAt ? 'claimed' : 'active',
            'claimed_at' => $claimedAt,
            'metadata' => [
                'item_name' => $name,
                'part_number' => 'DUMMY-' . $name,
                'part_sale_number' => 'SAL-' . $name,
            ],
        ]);
    }

    #[Test]
    public function garansi_aktif_terdekat_kedaluwarsa_tampil_dulu_dan_antrean_satu_definisi_dengan_filter(): void
    {
        $this->makeWarranty('Kedaluwarsa', '2026-12-13');
        $this->makeWarranty('Jauh', '2027-02-12');
        $this->makeWarranty('Segera', '2026-12-16');
        $this->makeWarranty('Dekat', '2026-12-24');
        $this->makeWarranty('Diklaim', '2026-12-15', '2026-12-14 09:00:00');

        $this->get(route('part-sales.warranties.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Parts/Sales/Warranties/Index')
                ->where('summary.expiring', 2)
                ->where('warranties.data.0.item_name', 'Segera')
                ->where('warranties.data.0.resolved_status', 'expiring')
                ->where('warranties.data.0.remaining_days', 2)
                ->where('warranties.data.1.item_name', 'Dekat')
                ->where('warranties.data.2.item_name', 'Jauh')
                ->where('warranties.data.3.item_name', 'Kedaluwarsa')
                ->where('warranties.data.4.item_name', 'Diklaim')
                ->where('can.claimPartSale', false)
                ->where('can.claimServiceOrder', false)
                ->where('hasWarranties', true)
            );

        $this->get(route('part-sales.warranties.index', ['warranty_status' => 'expiring']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.expiring', 2)
                ->has('warranties.data', 2)
                ->where('warranties.data.0.item_name', 'Segera')
                ->where('warranties.data.1.item_name', 'Dekat')
            );
    }

    #[Test]
    public function permission_klaim_dikirim_sebagai_prop_server(): void
    {
        $this->user->givePermissionTo(['part-sales-warranty-claim', 'service-orders-update']);

        $this->get(route('part-sales.warranties.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can.claimPartSale', true)
                ->where('can.claimServiceOrder', true)
                ->where('hasWarranties', false)
            );
    }

    #[Test]
    public function laporan_laba_mengirim_rentang_sebenarnya_untuk_keadaan_kosong(): void
    {
        $this->get(route('reports.part-sales-profit.index', [
            'start_date' => '2026-12-01',
            'end_date' => '2026-12-14',
        ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/PartSalesProfit')
                ->where('period.start_date', '2026-12-01')
                ->where('period.end_date', '2026-12-14')
                ->where('period.label', '1 Desember 2026 sampai 14 Desember 2026')
            );

        // Tanpa filter, bawaan bulan ini (keputusan Dany 2026-12-28).
        $now = now('Asia/Jakarta');
        $this->get(route('reports.part-sales-profit.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('period.start_date', $now->copy()->startOfMonth()->toDateString())
                ->where('period.end_date', $now->toDateString())
            );
    }
}
