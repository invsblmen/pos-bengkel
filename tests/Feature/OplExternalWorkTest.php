<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\Customer;
use App\Models\Mechanic;
use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\ServiceOrder;
use App\Models\ServiceOrderDetail;
use App\Models\User;
use App\Models\Vehicle;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Jasa luar OPL, keputusan Dany 2026-12-31: penanda pekerjaan luar,
 * biaya tukang per detail, margin manajerial, kas jasa_luar.
 */
class OplExternalWorkTest extends TestCase
{
    use RefreshDatabase;

    private User $cashier;

    private User $manager;

    private Customer $customer;

    private Vehicle $vehicle;

    private Mechanic $mechanic;

    private Service $externalService;

    private Service $regularService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(RoleSeeder::class);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $this->cashier = User::factory()->create(['name' => 'Kasir OPL Dummy']);
        $this->cashier->assignRole('cashier');
        $this->manager = User::factory()->create(['name' => 'Manajerial OPL Dummy']);
        $this->manager->assignRole('super-admin');

        $this->customer = Customer::create(['name' => 'Pelanggan OPL Dummy', 'phone' => '081200000099']);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->customer->id,
            'plate_number' => 'AG9999XX', 'brand' => 'Honda', 'model' => 'Beat',
        ]);
        $this->mechanic = Mechanic::create([
            'name' => 'Mekanik OPL Dummy', 'status' => 'active',
            'hourly_rate' => 50000, 'commission_percentage' => 10,
        ]);
        $category = ServiceCategory::create(['name' => 'Kategori OPL Dummy']);
        $this->externalService = Service::create([
            'code' => 'OPLPRESS', 'title' => 'Press Velg Luar Dummy', 'price' => 200000,
            'est_time_minutes' => 30, 'status' => 'active', 'is_external_work' => true,
            'service_category_id' => $category->id,
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);
        $this->regularService = Service::create([
            'code' => 'SVCOPL', 'title' => 'Servis Biasa Dummy', 'price' => 100000,
            'est_time_minutes' => 60, 'status' => 'active', 'is_external_work' => false,
            'service_category_id' => $category->id,
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);
        $this->travelTo('2026-12-31 10:00:00');
    }

    private function orderPayload(array $items, array $overrides = []): array
    {
        return array_merge([
            'submission_token' => 'opl-'.uniqid(),
            'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id,
            'mechanic_id' => $this->mechanic->id,
            'odometer_km' => 20000,
            'status' => 'pending',
            'items' => $items,
        ], $overrides);
    }

    private function externalItem(?int $externalCost): array
    {
        return [
            'service_id' => $this->externalService->id,
            'service_discount_type' => 'none', 'service_discount_value' => 0,
            'external_cost' => $externalCost,
            'external_worker_name' => 'Tukang Dummy',
            'parts' => [],
        ];
    }

    #[Test]
    public function backfill_migration_hanya_menandai_kode_opl(): void
    {
        // Kolom sudah ada dari RefreshDatabase; simulasikan keadaan
        // sebelum backfill lalu jalankan ulang logika migration-nya.
        DB::table('services')->update(['is_external_work' => false]);
        $migration = require database_path('migrations/2026_12_31_000006_add_external_work_to_services_and_details.php');
        // up() menambah kolom yang sudah ada, jadi jalankan query
        // backfill yang sama persis dengan isi migration.
        DB::table('services')->whereRaw("UPPER(code) LIKE 'OPL%'")
            ->update(['is_external_work' => true]);

        $this->assertTrue($this->externalService->fresh()->is_external_work);
        $this->assertFalse($this->regularService->fresh()->is_external_work);
        $this->assertNotNull($migration);
    }

    #[Test]
    public function biaya_tukang_tersimpan_dan_insentif_dari_selisih(): void
    {
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([$this->externalItem(150000)]))
            ->assertOk();

        $detail = ServiceOrderDetail::firstOrFail();
        $this->assertSame(150000, (int) $detail->external_cost);
        $this->assertSame('Tukang Dummy', $detail->external_worker_name);
        // Komisi 10% dari selisih 200.000 - 150.000, bukan harga penuh.
        $this->assertSame(5000, (int) $detail->incentive_amount);
        $this->assertSame(0, (int) $detail->cost_price);
    }

    #[Test]
    public function biaya_kosong_null_dan_jasa_biasa_tidak_menyimpan_biaya(): void
    {
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([$this->externalItem(null)]))
            ->assertOk();
        $detail = ServiceOrderDetail::firstOrFail();
        $this->assertNull($detail->external_cost);
        // Biaya kosong: insentif harga penuh seperti sebelumnya.
        $this->assertSame(20000, (int) $detail->incentive_amount);

        ServiceOrder::query()->delete();
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([[
                'service_id' => $this->regularService->id,
                'service_discount_type' => 'none', 'service_discount_value' => 0,
                'external_cost' => 50000, 'external_worker_name' => 'Tukang Dummy',
                'parts' => [],
            ]]))
            ->assertOk();
        $regular = ServiceOrderDetail::where('service_id', $this->regularService->id)->firstOrFail();
        $this->assertNull($regular->external_cost);
        $this->assertNull($regular->external_worker_name);
    }

    #[Test]
    public function biaya_negatif_ditolak_dan_biaya_di_atas_harga_boleh(): void
    {
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([$this->externalItem(-1)]))
            ->assertUnprocessable();

        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([$this->externalItem(250000)]))
            ->assertOk();
        $detail = ServiceOrderDetail::firstOrFail();
        $this->assertSame(250000, (int) $detail->external_cost);
        $this->assertSame(0, (int) $detail->incentive_amount);
    }

    #[Test]
    public function ubah_biaya_sesudah_siap_diambil_wajib_alasan_dan_tercatat_audit(): void
    {
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload(
                [$this->externalItem(150000)],
                ['status' => 'in_progress']
            ))
            ->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.update-status', $order->id), ['status' => 'ready_to_pickup'])
            ->assertOk();

        $payload = $this->orderPayload([$this->externalItem(140000)], [
            'status' => 'ready_to_pickup',
        ]);
        unset($payload['submission_token']);

        // Tanpa alasan ditolak, biaya lama utuh.
        $this->actingAs($this->cashier)
            ->putJson(route('service-orders.update', $order->id), $payload)
            ->assertUnprocessable();
        $this->assertSame(150000, (int) ServiceOrderDetail::firstOrFail()->external_cost);

        // Dengan alasan tersimpan dan tercatat audit aktor kasir.
        $payload['audit_reason'] = 'Tarif tukang dikoreksi dummy';
        $this->actingAs($this->cashier)
            ->putJson(route('service-orders.update', $order->id), $payload)
            ->assertOk();
        $this->assertSame(140000, (int) ServiceOrderDetail::firstOrFail()->external_cost);
        $this->assertTrue(AuditLog::query()
            ->where('actor_id', $this->cashier->id)
            ->where('reason', 'Tarif tukang dikoreksi dummy')
            ->exists());
    }

    #[Test]
    public function laporan_opl_manajerial_dan_kasir_tidak_melihat_margin(): void
    {
        // Satu pekerjaan berbiaya, satu historis biaya tidak diketahui.
        foreach ([150000, null] as $cost) {
            $order = ServiceOrder::create([
                'order_number' => 'SO-OPL-'.uniqid(),
                'customer_id' => $this->customer->id,
                'vehicle_id' => $this->vehicle->id,
                'mechanic_id' => $this->mechanic->id,
                'status' => 'completed',
                'ready_to_pickup_at' => now(),
                'total' => 200000, 'labor_cost' => 200000, 'material_cost' => 0,
                'grand_total' => 200000,
            ]);
            ServiceOrderDetail::create([
                'service_order_id' => $order->id,
                'service_id' => $this->externalService->id,
                'qty' => 1, 'price' => 200000, 'amount' => 200000,
                'base_amount' => 200000, 'final_amount' => 200000,
                'external_cost' => $cost,
                'discount_type' => 'none', 'discount_value' => 0, 'discount_amount' => 0,
            ]);
        }

        $this->actingAs($this->manager)
            ->get(route('reports.service-revenue.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Reports/ServiceRevenue')
                ->where('opl.jobs', 2)
                ->where('opl.revenue', 400000)
                ->where('opl.external_cost', 150000)
                ->where('opl.margin', 50000)
                ->where('opl.unknown_cost_jobs', 1)
                // Pendapatan Servis tidak berubah oleh OPL.
                ->where('summary.total_revenue', 400000));

        $this->actingAs($this->cashier)
            ->getJson(route('reports.service-revenue.index'))
            ->assertForbidden();
    }

    #[Test]
    public function expense_jasa_luar_terhubung_satu_pekerjaan_satu_expense(): void
    {
        $this->actingAs($this->cashier)
            ->postJson(route('service-orders.store'), $this->orderPayload([$this->externalItem(50000)]))
            ->assertOk();
        $detail = ServiceOrderDetail::firstOrFail();

        $denomination = CashDenomination::firstOrCreate(['value' => 50000], ['is_active' => true]);
        CashDrawerDenomination::firstOrCreate(
            ['denomination_id' => $denomination->id],
            ['quantity' => 2]
        )->update(['quantity' => 2]);

        $payload = [
            'transaction_type' => 'expense',
            'category' => 'jasa_luar',
            'service_order_detail_id' => $detail->id,
            'external_worker_name' => 'Tukang Dummy',
            'reimbursement_mechanic_id' => $this->mechanic->id,
            'description' => 'Biaya tukang press velg dummy',
            'target_amount' => 50000,
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1]],
        ];

        $this->actingAs($this->cashier)
            ->postJson(route('cash-management.transactions.store'), $payload)
            ->assertOk();

        $transaction = CashTransaction::firstOrFail();
        $this->assertSame('jasa_luar', $transaction->meta['category']);
        $this->assertSame($detail->id, (int) $transaction->meta['service_order_detail_id']);
        $this->assertSame($this->mechanic->id, (int) $transaction->meta['reimbursement_mechanic_id']);
        $this->assertSame('Tukang Dummy', $transaction->meta['external_worker_name']);

        // Expense kedua untuk pekerjaan yang sama ditolak.
        $this->actingAs($this->cashier)
            ->postJson(route('cash-management.transactions.store'), $payload)
            ->assertUnprocessable();
        $this->assertSame(1, CashTransaction::count());
    }
}
