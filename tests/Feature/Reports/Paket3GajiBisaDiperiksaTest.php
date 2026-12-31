<?php

namespace Tests\Feature\Reports;

use App\Models\Customer;
use App\Models\Mechanic;
use App\Models\Service;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 3 audit laporan 2026-12-17: gaji bisa diperiksa. Snapshot
 * mengikuti edit order siap diambil/selesai, tarif tampil = tarif
 * snapshot, estimasi data lama dan basis komisi tampil per order,
 * produktivitas dari nilai jasa, total mekanik jujur, periode lama
 * tidak bergeser mengikuti updated_at.
 */
class Paket3GajiBisaDiperiksaTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Customer $customer;

    private Vehicle $vehicle;

    private Mechanic $mechanic;

    private Service $serviceA;

    private Service $serviceB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 12, 17, 10, 0, 0, 'Asia/Jakarta'));

        foreach (['reports-access', 'service-orders-create', 'service-orders-update'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['reports-access', 'service-orders-create', 'service-orders-update']);
        $this->actingAs($this->user);

        $this->customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '081200000001']);
        $this->vehicle = Vehicle::create([
            'customer_id' => $this->customer->id,
            'plate_number' => 'AG1234XX', 'brand' => 'Honda', 'model' => 'Beat',
        ]);
        $this->mechanic = Mechanic::create([
            'name' => 'Mekanik Dummy', 'status' => 'active',
            'hourly_rate' => 50000, 'commission_percentage' => 10,
        ]);
        // Jasa A: default 25% mengalahkan komisi mekanik 10% (keputusan 5).
        $this->serviceA = Service::create([
            'code' => 'SVC-P3-A', 'title' => 'Jasa A', 'price' => 100000,
            'est_time_minutes' => 60, 'status' => 'active',
            'incentive_mode' => 'same', 'default_incentive_percentage' => 25,
        ]);
        // Jasa B: tanpa default, komisi mekanik yang berlaku.
        $this->serviceB = Service::create([
            'code' => 'SVC-P3-B', 'title' => 'Jasa B', 'price' => 200000,
            'est_time_minutes' => 30, 'status' => 'active',
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);
    }

    private function orderPayload(array $serviceIds, array $overrides = []): array
    {
        return array_merge([
            'submission_token' => 'token-'.uniqid(),
            'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id,
            'mechanic_id' => $this->mechanic->id,
            'odometer_km' => 15000,
            'status' => 'pending',
            'items' => collect($serviceIds)->map(fn ($id) => [
                'service_id' => $id,
                'service_discount_type' => 'none', 'service_discount_value' => 0,
                'parts' => [],
            ])->all(),
        ], $overrides);
    }

    #[Test]
    public function edit_order_siap_diambil_memperbarui_snapshot_dan_basis_insentif(): void
    {
        $this->postJson(route('service-orders.store'), $this->orderPayload([$this->serviceA->id]))->assertOk();
        $order = ServiceOrder::firstOrFail();

        // Basis persen tercatat sejak detail dibuat.
        $detail = $order->details()->first();
        $this->assertSame('default_jasa', $detail->incentive_basis);
        $this->assertSame(25000, (int) $detail->incentive_amount);

        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'in_progress'])->assertOk();
        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'ready_to_pickup'])->assertOk();
        $order->refresh();
        $this->assertSame(60, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);

        // Master berubah sesudah kunci; edit menambah Jasa B dan memberi
        // diskon item 50% pada Jasa A.
        $this->mechanic->update(['hourly_rate' => 90000, 'commission_percentage' => 50]);
        $this->serviceA->update(['est_time_minutes' => 999, 'default_incentive_percentage' => 90]);

        $payload = $this->orderPayload([$this->serviceA->id, $this->serviceB->id]);
        $payload['items'][0]['service_discount_type'] = 'percent';
        $payload['items'][0]['service_discount_value'] = 50;
        $payload['audit_reason'] = 'Diskon dummy';
        $this->putJson(route('service-orders.update', $order->id), $payload)->assertOk();

        $order->refresh();
        // Menit lama tetap 60 (bukan 999 master kini), jasa baru menambah
        // 30 menit standarnya; tarif snapshot tidak berubah.
        $this->assertSame(90, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);

        $details = $order->details()->orderBy('service_id')->get()->keyBy('service_id');
        // Jasa lama: persen terkunci 25% dari nilai akhir baru 50.000.
        $this->assertSame('default_jasa', $details[$this->serviceA->id]->incentive_basis);
        $this->assertSame(12500, (int) $details[$this->serviceA->id]->incentive_amount);
        // Jasa baru: persen dari master saat edit (komisi mekanik kini 50%),
        // basisnya tercatat jelas.
        $this->assertSame('komisi_mekanik', $details[$this->serviceB->id]->incentive_basis);
        $this->assertSame(100000, (int) $details[$this->serviceB->id]->incentive_amount);

        // Menghapus jasa sesudah kunci mengurangi menit snapshot lagi.
        $this->putJson(route('service-orders.update', $order->id),
            $this->orderPayload([$this->serviceB->id]))->assertOk();
        $order->refresh();
        $this->assertSame(30, (int) $order->standard_minutes_snapshot);
        $this->assertSame(50000, (int) $order->mechanic_rate_snapshot);
    }

    #[Test]
    public function mekanik_order_siap_diambil_tidak_bisa_diganti_lewat_edit(): void
    {
        $other = Mechanic::create([
            'name' => 'Mekanik Lain', 'status' => 'active',
            'hourly_rate' => 70000, 'commission_percentage' => 20,
        ]);
        $this->postJson(route('service-orders.store'), $this->orderPayload([$this->serviceA->id]))->assertOk();
        $order = ServiceOrder::firstOrFail();
        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'in_progress'])->assertOk();
        $this->postJson(route('service-orders.update-status', $order->id), ['status' => 'ready_to_pickup'])->assertOk();

        $this->putJson(route('service-orders.update', $order->id),
            $this->orderPayload([$this->serviceA->id], ['mechanic_id' => $other->id]))
            ->assertUnprocessable()->assertJsonValidationErrors('mechanic_id');
        $this->assertSame($this->mechanic->id, (int) $order->fresh()->mechanic_id);
    }

    #[Test]
    public function tarif_tampil_adalah_tarif_snapshot_dan_estimasi_berpenanda(): void
    {
        // Dua order snapshot tarif berbeda + satu order lama tanpa snapshot.
        $this->insertOrder('SO-TARIF-1', [
            'mechanic_id' => $this->mechanic->id, 'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'standard_minutes_snapshot' => 60, 'mechanic_rate_snapshot' => 40000,
            'labor_cost' => 100000, 'grand_total' => 100000, 'total' => 100000,
        ], [['service_id' => $this->serviceA->id, 'final_amount' => 100000,
            'incentive_percentage' => 25, 'incentive_amount' => 25000, 'incentive_basis' => 'default_jasa']]);
        $this->insertOrder('SO-TARIF-2', [
            'mechanic_id' => $this->mechanic->id, 'ready_to_pickup_at' => '2026-12-17 09:30:00',
            'standard_minutes_snapshot' => 120, 'mechanic_rate_snapshot' => 60000,
            'labor_cost' => 200000, 'grand_total' => 200000, 'total' => 200000,
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 200000,
            'incentive_percentage' => 10, 'incentive_amount' => 20000, 'incentive_basis' => 'komisi_mekanik']]);
        // Lama: menit dari master (Jasa B 30) x tarif master kini 50.000.
        $this->insertOrder('SO-LAMA', [
            'mechanic_id' => $this->mechanic->id, 'status' => 'completed',
            'actual_finish_at' => '2026-12-17 08:00:00',
            'labor_cost' => 200000, 'grand_total' => 200000, 'total' => 200000,
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 200000,
            'incentive_percentage' => 10, 'incentive_amount' => 20000, 'incentive_basis' => null]]);

        $params = ['start_date' => '2026-12-17', 'end_date' => '2026-12-17'];
        $this->get(route('reports.mechanic-payroll.index', $params))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.0.estimasi_lama', true)
                ->where('mechanics.0.legacy_orders', 1)
                ->where('mechanics.0.snapshot_orders', 2)
                // Upah menit: 60/60x40rb + 120/60x60rb + 30/60x50rb.
                ->where('mechanics.0.base_salary', 185000)
                ->where('mechanics.0.estimated_work_minutes', 210)
                ->where('mechanics.0.rate_snapshots', [
                    ['rate' => 40000, 'minutes' => 60, 'orders' => 1, 'estimasi' => false],
                    ['rate' => 60000, 'minutes' => 120, 'orders' => 1, 'estimasi' => false],
                    ['rate' => 50000, 'minutes' => 30, 'orders' => 1, 'estimasi' => true],
                ])
                ->where('summary.total_mechanics', 1)
                // Rincian order menyusul deferred agar tabel tampil duluan.
                ->loadDeferredProps(fn (Assert $page) => $page
                    ->where('mechanicOrders.' . $this->mechanic->id . '.0.order_number', 'SO-LAMA')
                    ->where('mechanicOrders.' . $this->mechanic->id . '.0.estimasi_lama', true)
                    ->where('mechanicOrders.' . $this->mechanic->id . '.0.services.0.incentive_basis_label', 'Basis tidak tercatat (data lama)')
                    ->where('mechanicOrders.' . $this->mechanic->id . '.2.services.0.incentive_basis_label', 'Komisi mekanik')));

        $csv = $this->get(route('reports.export', ['type' => 'mechanic_payroll'] + $params))
            ->assertOk()->streamedContent();
        $rows = array_map('str_getcsv', array_filter(explode("\n", trim($csv))));
        $this->assertContains('Upah Menit Standar', $rows[0]);
        $this->assertContains('Total Upah + Insentif', $rows[0]);
        $this->assertNotContains('Gaji Pokok', $rows[0]);
        $this->assertNotContains('Take Home Pay', $rows[0]);
        $row = collect($rows)->first(fn ($r) => ($r[0] ?? '') === 'Mekanik Dummy');
        $this->assertNotNull($row);
        $joined = implode('|', $row);
        $this->assertStringContainsString('40000', $joined);
        $this->assertStringContainsString('60000', $joined);
        $this->assertStringContainsString('estimasi', $joined);
        $this->assertStringContainsString('185000', $joined);
    }

    #[Test]
    public function produktivitas_diurutkan_dari_nilai_jasa_dan_total_mekanik_jujur(): void
    {
        $partHeavy = Mechanic::create([
            'name' => 'Mekanik Part Mahal', 'status' => 'active',
            'hourly_rate' => 50000, 'commission_percentage' => 10,
        ]);
        Mechanic::create([
            'name' => 'Mekanik Nonaktif Kosong', 'status' => 'inactive',
            'hourly_rate' => 50000, 'commission_percentage' => 10,
        ]);
        // Mekanik utama: nilai jasa 300rb, part kecil.
        $this->insertOrder('SO-JASA', [
            'mechanic_id' => $this->mechanic->id, 'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'standard_minutes_snapshot' => 60, 'mechanic_rate_snapshot' => 50000,
            'labor_cost' => 300000, 'material_cost' => 50000,
            'grand_total' => 350000, 'total' => 350000,
        ], [['service_id' => $this->serviceA->id, 'final_amount' => 300000,
            'incentive_percentage' => 25, 'incentive_amount' => 75000, 'incentive_basis' => 'default_jasa']]);
        // Part mahal: grand total lebih besar, nilai jasa lebih kecil.
        $this->insertOrder('SO-PART', [
            'mechanic_id' => $partHeavy->id, 'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'standard_minutes_snapshot' => 60, 'mechanic_rate_snapshot' => 50000,
            'labor_cost' => 100000, 'material_cost' => 900000,
            'grand_total' => 1000000, 'total' => 1000000,
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 100000,
            'incentive_percentage' => 10, 'incentive_amount' => 10000, 'incentive_basis' => 'komisi_mekanik']]);
        // Tanpa mekanik dan mekanik yatim tidak hilang, tidak dihitung mekanik.
        $this->insertOrder('SO-TANPA', [
            'mechanic_id' => null, 'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'standard_minutes_snapshot' => 60, 'mechanic_rate_snapshot' => null,
            'labor_cost' => 100000, 'grand_total' => 100000, 'total' => 100000,
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 100000,
            'incentive_percentage' => 10, 'incentive_amount' => 10000, 'incentive_basis' => 'komisi_mekanik']]);
        DB::statement('PRAGMA defer_foreign_keys = ON');
        $this->insertOrder('SO-YATIM', [
            'mechanic_id' => 99999, 'ready_to_pickup_at' => '2026-12-17 09:00:00',
            'standard_minutes_snapshot' => 60, 'mechanic_rate_snapshot' => 45000,
            'labor_cost' => 100000, 'grand_total' => 100000, 'total' => 100000,
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 100000,
            'incentive_percentage' => 10, 'incentive_amount' => 10000, 'incentive_basis' => 'komisi_mekanik']]);
        DB::statement('PRAGMA defer_foreign_keys = OFF');

        $params = ['start_date' => '2026-12-17', 'end_date' => '2026-12-17'];
        $props = $this->get(route('reports.mechanic-productivity.index', $params))
            ->assertOk()->viewData('page')['props'];
        $mechanics = collect($props['mechanics']);
        // Urutan dari nilai jasa, bukan grand total termasuk part.
        $this->assertSame('Mekanik Dummy', $mechanics[0]['name']);
        $this->assertSame(300000, $mechanics[0]['service_revenue']);
        $this->assertSame(50000, $mechanics[0]['nilai_jual_part']);
        // Hanya dua mekanik nyata berorder yang dihitung.
        $this->assertSame(2, $props['summary']['total_mechanics']);
        $this->assertNull($mechanics->firstWhere('name', 'Mekanik Nonaktif Kosong'));
        $tanpa = $mechanics->firstWhere('name', 'Tanpa Mekanik');
        $this->assertNotNull($tanpa);
        $this->assertSame(1, $tanpa['total_orders']);
        $yatim = $mechanics->first(fn ($m) => str_contains($m['name'], 'Tidak Ditemukan'));
        $this->assertNotNull($yatim);
        $this->assertSame(1, $yatim['total_orders']);
        $this->assertSame(45000, $yatim['base_salary']);
    }

    #[Test]
    public function periode_order_lama_tidak_bergeser_mengikuti_updated_at(): void
    {
        // Lama tanpa ready/actual: dibuat November, terakhir diedit
        // Desember. Periode mengikuti tanggal dibuat yang stabil,
        // bukan updated_at yang bergeser tiap edit.
        $this->insertOrder('SO-PERIODE-LAMA', [
            'mechanic_id' => $this->mechanic->id, 'status' => 'completed',
            'labor_cost' => 100000, 'grand_total' => 100000, 'total' => 100000,
            'created_at' => '2026-11-20 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ], [['service_id' => $this->serviceB->id, 'final_amount' => 100000,
            'incentive_percentage' => 10, 'incentive_amount' => 10000, 'incentive_basis' => null]]);

        $december = $this->get(route('reports.mechanic-payroll.index', [
            'start_date' => '2026-12-01', 'end_date' => '2026-12-31',
        ]))->assertOk()->viewData('page')['props'];
        $this->assertSame(0, collect($december['mechanics'])->sum('total_orders'));

        $november = $this->get(route('reports.mechanic-payroll.index', [
            'start_date' => '2026-11-01', 'end_date' => '2026-11-30',
        ]))->assertOk()->viewData('page')['props'];
        $this->assertSame(1, collect($november['mechanics'])->sum('total_orders'));
    }

    private function insertOrder(string $number, array $overrides, array $details): int
    {
        $orderId = DB::table('service_orders')->insertGetId(array_merge([
            'order_number' => $number, 'customer_id' => $this->customer->id,
            'vehicle_id' => $this->vehicle->id, 'status' => 'ready_to_pickup',
            'total' => 0, 'labor_cost' => 0, 'material_cost' => 0,
            'grand_total' => 0, 'paid_amount' => 0,
            'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
        ], $overrides));

        foreach ($details as $detail) {
            DB::table('service_order_details')->insert(array_merge([
                'service_order_id' => $orderId, 'qty' => 1, 'price' => $detail['final_amount'],
                'amount' => $detail['final_amount'],
                'created_at' => '2026-12-17 08:00:00', 'updated_at' => '2026-12-17 08:00:00',
            ], $detail));
        }

        return $orderId;
    }
}
