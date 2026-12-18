<?php

namespace Tests\Feature\WhatsApp;

use App\Services\WhatsAppClient;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class WhatsAppClientDeviceDetectionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'whatsapp.api.base_url' => 'http://127.0.0.1:3000',
            'whatsapp.api.device_id' => null,
            'whatsapp.api.username' => null,
            'whatsapp.api.password' => null,
        ]);
    }

    public function test_detects_connected_device_from_gowa_v10_paginated_results(): void
    {
        Http::fake([
            '127.0.0.1:3000/devices' => Http::response([
                'code' => 'SUCCESS',
                'results' => [
                    'data' => [
                        ['id' => 'device-offline', 'state' => 'disconnected'],
                        ['id' => 'device-online', 'state' => 'logged_in'],
                    ],
                    'pagination' => ['limit' => 0, 'offset' => 0, 'total' => 2],
                ],
            ]),
        ]);

        $this->assertSame('device-online', app(WhatsAppClient::class)->getActiveDeviceId());
    }

    public function test_detects_device_from_legacy_direct_results_list(): void
    {
        Http::fake([
            '127.0.0.1:3000/devices' => Http::response([
                'code' => 'SUCCESS',
                'results' => [
                    ['id' => 'device-legacy', 'state' => 'connected'],
                ],
            ]),
        ]);

        $this->assertSame('device-legacy', app(WhatsAppClient::class)->getActiveDeviceId());
    }

    public function test_empty_v10_device_list_throws_clear_error(): void
    {
        Http::fake([
            '127.0.0.1:3000/devices' => Http::response([
                'code' => 'SUCCESS',
                'results' => [
                    'data' => [],
                    'pagination' => ['limit' => 0, 'offset' => 0, 'total' => 0],
                ],
            ]),
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('No WhatsApp devices available');

        app(WhatsAppClient::class)->getActiveDeviceId();
    }
}
