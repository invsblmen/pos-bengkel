<?php

namespace Tests\Feature\SDMS;

use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class SdmsBatchPreviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::firstOrCreate(['name' => 'sdms-access']);
        Permission::firstOrCreate(['name' => 'sdms-pkb-manage']);
    }

    private int $sequence = 0;

    private function order(array $attributes = [], array $customer = [], array $vehicle = []): ServiceOrder
    {
        $this->sequence++;
        $customerModel = Customer::create(array_merge([
            'name' => 'TEST DUMMY Batch',
            'phone' => '0812345678' . str_pad((string) $this->sequence, 2, '0', STR_PAD_LEFT),
        ], $customer));

        $vehicleModel = Vehicle::create(array_merge([
            'customer_id' => $customerModel->id,
            'plate_number' => 'AG ' . (1000 + $this->sequence) . ' TEST',
            'brand' => 'Honda',
            'model' => 'Beat',
            'chassis_number' => 'MH1TESTDUMMY' . str_pad((string) $this->sequence, 5, '0', STR_PAD_LEFT),
            'engine_number' => 'JTESTDUMMY' . str_pad((string) $this->sequence, 4, '0', STR_PAD_LEFT),
        ], $vehicle));

        return ServiceOrder::create(array_merge([
            'order_number' => 'TEST-' . uniqid(),
            'customer_id' => $customerModel->id,
            'vehicle_id' => $vehicleModel->id,
            'status' => ServiceOrder::STATUS_PENDING,
            'sdms_pkb_status' => ServiceOrder::SDMS_PKB_PENDING,
            'total' => 0,
            'grand_total' => 0,
        ], $attributes));
    }

    public function test_guest_and_user_without_sdms_access_cannot_open_batch(): void
    {
        $this->get(route('sdms.pkb-batch'))->assertRedirect('/login');

        $this->actingAs(User::factory()->create());
        $this->getJson(route('sdms.pkb-batch'))->assertStatus(403);
    }

    public function test_preview_classifies_ready_skipped_and_already_active(): void
    {
        $ready = $this->order(['order_number' => 'TEST-READY']);
        $failed = $this->order(['order_number' => 'TEST-FAILED', 'sdms_pkb_status' => ServiceOrder::SDMS_PKB_FAILED]);
        $issued = $this->order([
            'order_number' => 'TEST-ISSUED',
            'sdms_pkb_status' => ServiceOrder::SDMS_PKB_ISSUED,
            'sdms_pkb_number' => 'TEST-PKB-001',
        ]);
        $badPhone = $this->order(['order_number' => 'TEST-PHONE'], ['phone' => '0']);
        $chassisPlate = $this->order(
            ['order_number' => 'TEST-CHASSIS'],
            [],
            ['plate_number' => 'AG 2000 TEST', 'chassis_number' => 'XXAG2000TESTYY'],
        );
        // Di luar batch: batal, tidak perlu PKB, dan order kemarin.
        $this->order(['order_number' => 'TEST-CANCELLED', 'status' => ServiceOrder::STATUS_CANCELLED]);
        $this->order(['order_number' => 'TEST-NOT-NEEDED', 'sdms_pkb_status' => ServiceOrder::SDMS_PKB_NOT_NEEDED]);
        $yesterday = $this->order(['order_number' => 'TEST-YESTERDAY']);
        $yesterday->forceFill(['created_at' => now()->subDay()])->save();

        $user = User::factory()->create();
        $user->givePermissionTo('sdms-access');
        $this->actingAs($user);

        $this->get(route('sdms.pkb-batch'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/SDMSBatch')
                ->where('batch.summary.ready', 2)
                ->where('batch.summary.skipped', 2)
                ->where('batch.summary.already_active', 1)
                ->where('batch.summary.total', 5)
                ->where('batch.execution.available', true)
                ->where('batch.execution.sender_enabled', false)
                ->where('batch.rows.0.service_order_id', $ready->id)
                ->where('batch.rows.0.preview_status', 'ready')
                ->where('batch.rows.1.service_order_id', $failed->id)
                ->where('batch.rows.1.preview_status', 'ready')
                ->where('batch.rows.2.service_order_id', $issued->id)
                ->where('batch.rows.2.preview_status', 'already_active')
                ->where('batch.rows.3.service_order_id', $badPhone->id)
                ->where('batch.rows.3.preview_status', 'skipped')
                ->where('batch.rows.3.preview_reason', 'Nomor telepon pelanggan kosong atau bukan nomor HP.')
                ->where('batch.rows.4.service_order_id', $chassisPlate->id)
                ->where('batch.rows.4.preview_status', 'skipped')
                ->where('batch.rows.4.preview_reason', 'Nomor rangka mengandung nomor plat, periksa data kendaraan dulu.')
            );
    }

    public function test_second_order_for_vehicle_with_issued_pkb_is_already_active(): void
    {
        $issued = $this->order([
            'order_number' => 'TEST-ACTIVE-1',
            'sdms_pkb_status' => ServiceOrder::SDMS_PKB_ISSUED,
            'sdms_pkb_number' => 'TEST-PKB-002',
        ]);
        $second = $this->order([
            'order_number' => 'TEST-ACTIVE-2',
            'customer_id' => $issued->customer_id,
            'vehicle_id' => $issued->vehicle_id,
        ]);

        $user = User::factory()->create();
        $user->givePermissionTo('sdms-access');
        $this->actingAs($user);

        $this->get(route('sdms.pkb-batch'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('batch.summary.already_active', 2)
                ->where('batch.rows.1.service_order_id', $second->id)
                ->where('batch.rows.1.preview_reason', 'Kendaraan ini sudah punya PKB aktif hari ini.')
            );
    }

    public function test_preview_is_strictly_oldest_first_and_columns_are_not_swapped(): void
    {
        $newer = $this->order(
            ['order_number' => 'TEST-NEWER'],
            ['name' => 'TEST Pelanggan Baru'],
            ['plate_number' => 'AG 3001 TEST', 'brand' => 'Honda', 'model' => 'Vario'],
        );
        $older = $this->order(
            ['order_number' => 'TEST-OLDER'],
            ['name' => 'TEST Pelanggan Lama'],
            ['plate_number' => 'AG 3002 TEST', 'brand' => 'Honda', 'model' => 'Beat'],
        );
        $newer->forceFill(['created_at' => now()->setTime(10, 0)])->save();
        $older->forceFill(['created_at' => now()->setTime(8, 0)])->save();

        $user = User::factory()->create();
        $user->givePermissionTo('sdms-access');
        $this->actingAs($user);

        $this->get(route('sdms.pkb-batch'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('batch.rows.0.order_number', 'TEST-OLDER')
                ->where('batch.rows.0.customer_name', 'TEST Pelanggan Lama')
                ->where('batch.rows.0.plate_number', 'AG 3002 TEST')
                ->where('batch.rows.0.vehicle_label', 'Honda Beat')
                ->where('batch.rows.1.order_number', 'TEST-NEWER')
                ->where('batch.rows.1.customer_name', 'TEST Pelanggan Baru')
                ->where('batch.rows.1.plate_number', 'AG 3001 TEST')
                ->where('batch.rows.1.vehicle_label', 'Honda Vario')
            );
    }

    public function test_csv_button_visible_in_preview_and_cancelled_order_not_sent_to_batch(): void
    {
        $batch = file_get_contents(__DIR__ . '/../../../resources/js/Pages/Dashboard/SDMSBatch.jsx');
        $panel = file_get_contents(__DIR__ . '/../../../resources/js/Components/Dashboard/SdmsStatusPanel.jsx');

        // Tombol CSV ada di kepala pratinjau, bukan hanya sesudah hasil
        // eksekusi, dan mengunduh baris pratinjau bila belum ada hasil.
        $this->assertStringContainsString('Unduh Rekap CSV', $batch);
        $this->assertStringContainsString('resultRows.length > 0 ? resultRows : rows.map', $batch);
        $this->assertLessThan(
            strpos($batch, 'Progres dan Rekap'),
            strpos($batch, 'Unduh Rekap CSV'),
        );
        $this->assertStringContainsString('Pelanggan</th>', $batch);
        $this->assertStringContainsString('Kendaraan (Plat / Model)</th>', $batch);
        $this->assertStringContainsString('Plat {row.plate_number', $batch);
        $this->assertStringContainsString('Model {row.vehicle_label', $batch);

        $this->assertStringContainsString("order?.status === 'cancelled'", $panel);
        $this->assertStringContainsString('Order ini batal, PKB tidak dikirim ke SDMS dan tidak masuk Batch PKB.', $panel);
        $this->assertStringContainsString("!cancelled && canManagePkb && route().has('sdms.pkb-batch')", $panel);
    }
}
