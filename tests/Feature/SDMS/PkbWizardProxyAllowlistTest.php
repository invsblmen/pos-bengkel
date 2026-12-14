<?php

namespace Tests\Feature\SDMS;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use App\Models\User;
use Spatie\Permission\Models\Permission;

class PkbWizardProxyAllowlistTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.sdms.base_url' => 'https://sdms.example.test:22000']);
        Permission::firstOrCreate(['name' => 'sdms-pkb-manage']);
    }

    private function userWithPkbPermission(): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo('sdms-pkb-manage');

        return $user;
    }

    public function test_guest_cannot_use_wizard_proxy()
    {
        $this->getJson('/api/docs-proxy/lov/color?idVehicleType=FD1')
            ->assertStatus(401);
    }

    public function test_user_without_pkb_permission_is_forbidden()
    {
        $this->actingAs(User::factory()->create());

        $this->getJson('/api/docs-proxy/lov/color?idVehicleType=FD1')
            ->assertStatus(403);
    }

    public function test_color_endpoint_is_forwarded_with_query()
    {
        Http::fake([
            '*' => Http::response([['id' => '1', 'name' => 'Merah']], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/lov/color?idVehicleType=FD1')
            ->assertStatus(200)
            ->assertJsonFragment(['name' => 'Merah']);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/lov/color')
                && str_contains($request->url(), 'idVehicleType=FD1');
        });
    }

    public function test_sdms_timeout_returns_controlled_504_not_fatal()
    {
        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Operation timed out');
        });

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/vehicleidentification?page=1&size=5')
            ->assertStatus(504)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'SDMS tidak terjangkau atau terlalu lambat. Lanjut dengan data lokal atau isi manual.');
    }

    public function test_sdms_timeout_config_is_below_php_and_frontend_limits()
    {
        // SDMS memang lambat: 15 detik di server, frontend menunggu 20 detik.
        $this->assertSame(15, (int) config('services.sdms.timeout_seconds'));
        $this->assertLessThan(30, (int) config('services.sdms.timeout_seconds'));
        $this->assertLessThan(
            (int) config('services.sdms.timeout_seconds'),
            (int) config('services.sdms.connect_timeout_seconds') + 1
        );
    }

    public function test_loyalty_check_tier_is_forwarded_with_phone_number()
    {
        Http::fake([
            '*' => Http::response(['point' => 9300], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/loyalty/check-tier?phonenumber=081331354082')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/loyalty/check-tier')
                && str_contains($request->url(), 'phonenumber=081331354082');
        });
    }

    public function test_lcr_history_is_forwarded_with_frame_id()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/pkb/historyLCR?idframe=MH1JFU117GK720664')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/pkb/historyLCR')
                && str_contains($request->url(), 'idframe=MH1JFU117GK720664');
        });
    }

    public function test_parameterized_jobsuggest_endpoint_builds_upstream_path()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/pkb/jobsuggest/016e9bec-2a2f-44db-b39b-4c467a488b3d')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/pkb/jobsuggest/016e9bec-2a2f-44db-b39b-4c467a488b3d';
        });
    }

    public function test_qrcode_check_is_forwarded_as_form_post()
    {
        Http::fake([
            '*' => Http::response(['noPolice' => 'AG 3912 CH'], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->call('POST', '/api/docs-proxy/reception/qrcode/checkQrCode', [
            'code' => '3b59eac741631b99202091a3cb455c92',
            'activitydescription' => 'PKB',
            'flag' => 'IN',
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/qrcode/checkQrCode'
                && $request->method() === 'POST'
                && str_contains($request->body(), 'code=3b59eac741631b99202091a3cb455c92');
        });
    }

    public function test_cad_template_list_is_forwarded()
    {
        Http::fake([
            '*' => Http::response(['Result' => []], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/template-cad?size=100&page=1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/template-cad')
                && str_contains($request->url(), 'size=100');
        });
    }

    public function test_cad_template_for_vehicle_is_forwarded_with_id()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/Cad/getdatatemplate?idvehicle=HA1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/Cad/getdatatemplate')
                && str_contains($request->url(), 'idvehicle=HA1');
        });
    }

    public function test_parameterized_template_cad_detail_builds_upstream_path()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/template-cad-detail/016e9bec-2a2f-44db-b39b-4c467a488b3d?size=100&page=1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/template-cad-detail/016e9bec-2a2f-44db-b39b-4c467a488b3d')
                && str_contains($request->url(), 'size=100');
        });
    }

    public function test_rempart_oli_is_forwarded_with_vehicle_and_category()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/lov/RemPartOli?param=Oli&vehicleType=HA1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/lov/RemPartOli')
                && str_contains($request->url(), 'vehicleType=HA1');
        });
    }

    public function test_rempart_by_vehicle_is_forwarded_with_category()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/lov/RemPartByVehicle?idcategory=1101&vehicleType=HA1&param=Oli')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/lov/RemPartByVehicle')
                && str_contains($request->url(), 'idcategory=1101');
        });
    }

    public function test_part_list_by_category_is_forwarded()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/Part/GetListPartByCategory?category=1101&param=Oli&page=1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/Part/GetListPartByCategory')
                && str_contains($request->url(), 'category=1101');
        });
    }

    public function test_product_by_category_is_forwarded()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/master/MasterProduct/GetProductByCategory?idcategory=1101&param=Oli&page=1')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/master/MasterProduct/GetProductByCategory')
                && str_contains($request->url(), 'idcategory=1101');
        });
    }

    public function test_check_booking_brompit_is_forwarded_with_engine_number()
    {
        Http::fake([
            '*' => Http::response(['status' => 0, 'data' => ''], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/booking/brompit/check-booking-brompit?enginenumber=JFU1E1722156')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/booking/brompit/check-booking-brompit')
                && str_contains($request->url(), 'enginenumber=JFU1E1722156');
        });
    }

    public function test_deposit_endpoints_are_forwarded()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/part/deposit?idcustomer=DMS0006171/2021')
            ->assertStatus(200);
        $this->getJson('/api/docs-proxy/part/deposit/GetIsDeposit')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/part/deposit');
        });
    }

    public function test_parameterized_booking_amount_builds_upstream_path()
    {
        Http::fake([
            '*' => Http::response(null, 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/booking/brompit/GetDataBookingAmount/JFU1E1722156')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/booking/brompit/GetDataBookingAmount/JFU1E1722156';
        });
    }

    public function test_keluhanai_pull_is_forwarded_with_engine_number()
    {
        Http::fake([
            '*' => Http::response(null, 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/keluhanai/pull?noengine=JFU1E1722156')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/keluhanai/pull')
                && str_contains($request->url(), 'noengine=JFU1E1722156');
        });
    }

    public function test_part_blacklist_check_is_forwarded_with_product_id()
    {
        Http::fake([
            '*' => Http::response(['status' => 1, 'data' => []], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/reception/part/checkItemBlacklist?idproduct=HBF50ML')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/part/checkItemBlacklist')
                && str_contains($request->url(), 'idproduct=HBF50ML');
        });
    }

    public function test_insert_cad_print_post_is_forwarded_with_json_body()
    {
        Http::fake([
            '*' => Http::response('"fe5cae12-c3e4-458e-a03a-75e2beab1026"', 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->postJson('/api/docs-proxy/reception/Cad/insertCadPrint', [
            'customer' => 'DMS0006171/2021',
            'idvehicle' => '8138fe73-2e2a-41c3-bea0-9f1abdd728b4',
            'cad' => [],
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/Cad/insertCadPrint'
                && $request->method() === 'POST'
                && str_contains($request->body(), 'DMS0006171');
        });
    }

    public function test_read_pkb_list_get_is_forwarded()
    {
        Http::fake([
            '*' => Http::response(['Result' => [], 'Total' => 0], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->get('/api/docs-proxy/reception/Pkb/readPkb?page=1&size=50')->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/reception/Pkb/readPkb')
                && $request->method() === 'GET';
        });
    }

    public function test_act_prom_default_is_forwarded_with_settings()
    {
        Http::fake([
            '*' => Http::response(['status' => 1, 'data' => [['value1code' => 'AE02']]], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->getJson('/api/docs-proxy/master/ActPromotion/getActPromDefault?setting1=activity_promotion&setting2=PKB')
            ->assertStatus(200)
            ->assertJsonFragment(['value1code' => 'AE02']);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/master/ActPromotion/getActPromDefault')
                && str_contains($request->url(), 'setting1=activity_promotion')
                && str_contains($request->url(), 'setting2=PKB');
        });
    }

    public function test_pkb_create_post_is_forwarded_with_json_body()
    {
        Http::fake([
            '*' => Http::response(['ResponseCode' => 13, 'ResponseData' => ['IdPkb' => 233725]], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->postJson('/api/docs-proxy/reception/pkb/create', [
            'IdPkb' => null,
            'idcustomer' => 'DMS0006171/2021',
            'TabPekerjaan' => ['services' => []],
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/pkb/create'
                && $request->method() === 'POST'
                && str_contains($request->body(), 'DMS0006171');
        });
    }

    public function test_pkb_cancel_put_is_forwarded_with_json_body()
    {
        Http::fake([
            '*' => Http::response(['ResponseCode' => 23, 'ResponseMessage' => 'Update Data Success'], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->putJson('/api/docs-proxy/reception/pkb/cancel', [
            'IdPkb' => 233725,
            'Reason' => null,
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/pkb/cancel'
                && $request->method() === 'PUT'
                && str_contains($request->body(), '233725');
        });
    }

    public function test_vehicle_validate_put_is_forwarded_with_json_body()
    {
        Http::fake([
            '*' => Http::response(['isValid' => true, 'isqr' => true, 'message' => ''], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->putJson('/api/docs-proxy/reception/vehicleidentification/validate', [
            'idVehicle' => '8138fe73-2e2a-41c3-bea0-9f1abdd728b4',
            'noPolice' => 'AG 3912 CH',
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/vehicleidentification/validate'
                && $request->method() === 'PUT'
                && str_contains($request->body(), 'AG 3912 CH');
        });
    }

    public function test_cad_delete_is_forwarded()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->deleteJson('/api/docs-proxy/reception/Cad/f084ceb5-fc54-4ac7-a9b3-785bfa5ebc8c')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/Cad/f084ceb5-fc54-4ac7-a9b3-785bfa5ebc8c'
                && $request->method() === 'DELETE';
        });
    }

    public function test_pkb_save_lcr_post_stays_blocked()
    {
        Http::fake();

        $this->actingAs($this->userWithPkbPermission());

        $this->postJson('/api/docs-proxy/reception/pkb/saveLCR', [])->assertStatus(404);

        Http::assertNothingSent();
    }

    public function test_insert_new_customer_post_is_forwarded_with_json_body()
    {
        Http::fake([
            '*' => Http::response(['idcustomer' => 'DMS0006171/2021'], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->postJson('/api/docs-proxy/reception/Cad/insertNewCustomer', [
            'idvehicle' => '8138fe73-2e2a-41c3-bea0-9f1abdd728b4',
            'TabKendaraan' => ['noPolice' => 'AG 3912 CH'],
        ])->assertStatus(200);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://sdms.example.test:22000/api/reception/Cad/insertNewCustomer'
                && $request->method() === 'POST'
                && str_contains($request->body(), 'AG 3912 CH');
        });
    }

    public function test_cetak_cad_pdf_is_forwarded_with_idmpmcad()
    {
        Http::fake([
            '*' => Http::response('%PDF-1.5', 200, ['Content-Type' => 'application/pdf']),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        $this->get('/api/docs-proxy/print_CAD/CetakCAD?idmpmcad=fe5cae12-c3e4-458e-a03a-75e2beab1026')
            ->assertStatus(200);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://sdms.example.test:22000/api/print_CAD/CetakCAD')
                && str_contains($request->url(), 'idmpmcad=fe5cae12');
        });
    }

    public function test_non_allowlisted_docs_proxy_paths_stay_closed()
    {
        Http::fake([
            '*' => Http::response([], 200),
        ]);

        $this->actingAs($this->userWithPkbPermission());

        // Endpoint tulis wizard selain yang dibuka di atas tidak dibuka
        // (vehicleidentification/validate sudah dibuka tersendiri).
        $this->postJson('/api/docs-proxy/reception/pkb/jadwalservice', [])
            ->assertStatus(404);
        // POST VehicleServiceHistory polos tidak dibuka: path-nya hanya
        // terdaftar sebagai GET, jadi Laravel menjawab 405 dan tidak ada
        // yang diteruskan ke SDMS.
        $this->postJson('/api/docs-proxy/reception/VehicleServiceHistory', [])
            ->assertStatus(405);
        $this->postJson('/api/docs-proxy/reception/vehicleservicehistory/dwh/history', [])
            ->assertStatus(404);
        // Jalur SDMS lain di luar allowlist tetap tidak terjangkau.
        $this->getJson('/api/docs-proxy/part/Shipment')
            ->assertStatus(404);

        Http::assertNothingSent();
    }
}
