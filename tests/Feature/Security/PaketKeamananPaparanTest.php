<?php

namespace Tests\Feature\Security;

use App\Models\PaymentSetting;
use App\Models\User;
use App\Models\WhatsAppWebhookEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class PaketKeamananPaparanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['payment-settings-access', 'whatsapp-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }
    }

    private function userWith(string $permission): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permission);

        return $user;
    }

    public function test_payment_credentials_are_not_sent_to_browser_and_blank_keeps_old_value(): void
    {
        PaymentSetting::create([
            'default_gateway' => 'midtrans',
            'midtrans_enabled' => true,
            'midtrans_server_key' => 'dummy-server-key',
            'midtrans_client_key' => 'dummy-client-key',
        ]);

        $user = $this->userWith('payment-settings-access');

        $this->actingAs($user)
            ->get(route('settings.payments.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('setting.has_midtrans_server_key', true)
                ->missing('setting.midtrans_server_key')
                ->missing('setting.midtrans_client_key'));

        $this->actingAs($user)
            ->put(route('settings.payments.update'), [
                'default_gateway' => 'midtrans',
                'midtrans_enabled' => true,
                'midtrans_server_key' => '',
                'midtrans_client_key' => '',
            ])
            ->assertRedirect();

        $this->assertSame('dummy-server-key', PaymentSetting::first()->midtrans_server_key);
    }

    public function test_whatsapp_log_payload_is_redacted_before_reaching_browser(): void
    {
        WhatsAppWebhookEvent::create([
            'event' => 'message',
            'device_id' => '6281200000000@s.whatsapp.net',
            'signature_valid' => true,
            'received_at' => now(),
            'payload' => [
                'from' => '6281200000000@s.whatsapp.net',
                'phone' => '081200000000',
                'message' => 'halo dummy',
            ],
        ]);

        $this->actingAs($this->userWith('whatsapp-access'))
            ->get(route('whatsapp.logs.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('webhookLogs.data.0.device_id', '[teredaksi]')
                ->where('webhookLogs.data.0.payload.from', '[teredaksi]')
                ->where('webhookLogs.data.0.payload.phone', '[teredaksi]')
                ->where('webhookLogs.data.0.payload.message', 'halo dummy'));
    }

    public function test_swagger_default_server_is_relative_and_proxy_lab_presets_have_no_example_values(): void
    {
        $openapi = file_get_contents(public_path('api-docs/openapi.yaml'));
        $servers = substr($openapi, strpos($openapi, 'servers:'));
        $this->assertLessThan(
            strpos($servers, 'sdmsdealer-h23'),
            strpos($servers, 'url: "/"')
        );

        $proxyLab = file_get_contents(resource_path('js/Pages/Dashboard/SDMSProxyLab.jsx'));
        $this->assertStringNotContainsString('AG 8778', $proxyLab);
        $this->assertDoesNotMatchRegularExpression("/'code=[0-9a-f]{16,}'/", $proxyLab);
        $this->assertDoesNotMatchRegularExpression('/idmachine=[A-Z0-9]{6,}/', $proxyLab);
    }
}
