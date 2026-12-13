<?php

namespace Tests\Feature\WhatsApp;

use App\Events\WhatsAppWebhookReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class WhatsAppWebhookTest extends TestCase
{
    use RefreshDatabase;

    private string $body = '{"event":"message","device_id":"dummy"}';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'whatsapp.go_backend.use_webhook' => false,
            'whatsapp.webhook.verify_signature' => true,
            'whatsapp.webhook.secret' => 'dummy-test-secret',
        ]);
    }

    private function postWebhook(string $signature)
    {
        return $this->call(
            'POST',
            '/webhooks/whatsapp',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => $signature],
            $this->body,
        );
    }

    public function test_invalid_signature_is_rejected_before_storing_or_broadcasting(): void
    {
        Event::fake([WhatsAppWebhookReceived::class]);

        $this->postWebhook('sha256=' . str_repeat('0', 64))->assertUnauthorized();

        $this->assertDatabaseCount('whatsapp_webhook_events', 0);
        Event::assertNotDispatched(WhatsAppWebhookReceived::class);
    }

    public function test_valid_signature_is_stored_and_broadcast(): void
    {
        Event::fake([WhatsAppWebhookReceived::class]);
        $signature = 'sha256=' . hash_hmac('sha256', $this->body, 'dummy-test-secret');

        $this->postWebhook($signature)->assertOk();

        $this->assertDatabaseHas('whatsapp_webhook_events', [
            'event' => 'message',
            'signature_valid' => true,
        ]);
        Event::assertDispatched(WhatsAppWebhookReceived::class);
    }

    public function test_empty_secret_rejects_any_signature(): void
    {
        config(['whatsapp.webhook.secret' => null]);
        Event::fake([WhatsAppWebhookReceived::class]);
        // Signature yang akan sah bila secret bawaan lama masih dipakai.
        $signature = 'sha256=' . hash_hmac('sha256', $this->body, 'secret');

        $this->postWebhook($signature)->assertUnauthorized();

        $this->assertDatabaseCount('whatsapp_webhook_events', 0);
        Event::assertNotDispatched(WhatsAppWebhookReceived::class);
    }
}
