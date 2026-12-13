<?php

namespace Tests\Feature\SDMS;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class SdmsTlsVerificationTest extends TestCase
{
    use RefreshDatabase;

    private array $capturedOptions = [];

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.sdms.base_url' => 'https://sdms.example.test:22000']);
        foreach (['sdms-pkb-manage', 'reports-access', 'parts-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }

        // Tangkap opsi Guzzle yang benar-benar dikirim tiap jalur SDMS.
        Http::fake(function ($request, $options) {
            $this->capturedOptions[] = $options;

            return Http::response(['access_token' => 'dummy-token'], 200);
        });
    }

    private function assertTlsVerificationNotDisabled(): void
    {
        $this->assertNotEmpty($this->capturedOptions);
        foreach ($this->capturedOptions as $options) {
            $this->assertNotSame(false, $options['verify'] ?? null);
        }
    }

    public function test_proxy_does_not_disable_tls_verification()
    {
        $user = User::factory()->create();
        $user->givePermissionTo('sdms-pkb-manage');

        $this->actingAs($user)
            ->getJson('/api/docs-proxy/lov/color?idVehicleType=FD1')
            ->assertStatus(200);

        $this->assertTlsVerificationNotDisabled();
    }

    public function test_sdms_login_does_not_disable_tls_verification()
    {
        $user = User::factory()->create();
        $user->givePermissionTo('reports-access');

        $this->actingAs($user)->post('/dashboard/sdms-auth', [
            'idInternal' => 'C0000',
            'username' => 'dummy',
            'password' => 'dummy',
        ]);

        $this->assertTlsVerificationNotDisabled();
    }

    public function test_sdms_price_check_does_not_disable_tls_verification()
    {
        $user = User::factory()->create();
        $user->givePermissionTo('parts-access');
        $part = Part::create([
            'name' => 'Part Dummy',
            'part_number' => 'DUMMY-001',
            'sell_price' => 1000,
        ]);

        $this->actingAs($user)
            ->withSession(['sdms' => ['access_token' => 'dummy-token']])
            ->getJson('/dashboard/parts/sdms-price-check?part_ids[]=' . $part->id)
            ->assertStatus(200);

        $this->assertTlsVerificationNotDisabled();
    }
}
