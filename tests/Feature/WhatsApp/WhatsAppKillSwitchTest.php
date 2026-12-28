<?php

namespace Tests\Feature\WhatsApp;

use App\Jobs\SendWhatsAppMessageJob;
use App\Models\User;
use App\Models\WhatsAppOutboundMessage;
use App\Models\WhatsAppSetting;
use App\Services\WhatsAppClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Mockery;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Saklar utama WhatsApp mati harus menghentikan kiriman yang sudah
 * antre dan tombol Coba Lagi, bukan hanya antrean baru (audit
 * notifikasi 2026-12-28). Semua nomor dan pesan dummy.
 */
class WhatsAppKillSwitchTest extends TestCase
{
    use RefreshDatabase;

    private function outbound(string $status = 'queued'): WhatsAppOutboundMessage
    {
        return WhatsAppOutboundMessage::create([
            'event_type' => 'test.dummy',
            'phone' => '081200000099',
            'message' => 'Pesan dummy uji saklar.',
            'status' => $status,
        ]);
    }

    #[Test]
    public function job_saat_saklar_mati_tidak_mengirim_dan_menandai_gagal(): void
    {
        // Config boot masih hidup, baris pengaturan yang mematikan:
        // job harus membaca pengaturan segar, bukan config lama.
        config(['whatsapp.enabled' => true]);
        WhatsAppSetting::create(['enabled' => false]);
        $outbound = $this->outbound();

        $client = Mockery::mock(WhatsAppClient::class);
        $client->shouldNotReceive('checkNumber');
        $client->shouldNotReceive('sendText');

        (new SendWhatsAppMessageJob($outbound->id))->handle($client);

        $outbound->refresh();
        $this->assertSame('failed', $outbound->status);
        $this->assertStringContainsString('dimatikan', (string) $outbound->error_message);
        $this->assertNotNull($outbound->failed_at);
    }

    #[Test]
    public function job_saat_saklar_hidup_tetap_mengirim(): void
    {
        config(['whatsapp.enabled' => false]);
        WhatsAppSetting::create(['enabled' => true]);
        $outbound = $this->outbound();

        $client = Mockery::mock(WhatsAppClient::class);
        $client->shouldReceive('checkNumber')->once()
            ->andReturn(['is_on_whatsapp' => true, 'normalized_phone' => '6281200000099']);
        $client->shouldReceive('sendText')->once()
            ->andReturn(['message_id' => 'dummy-1', 'raw' => []]);

        (new SendWhatsAppMessageJob($outbound->id))->handle($client);

        $this->assertSame('sent', $outbound->refresh()->status);
    }

    #[Test]
    public function retry_saat_saklar_mati_ditolak(): void
    {
        WhatsAppSetting::create(['enabled' => false]);
        Permission::firstOrCreate(['name' => 'whatsapp-access']);
        $user = User::factory()->create();
        $user->givePermissionTo('whatsapp-access');
        $outbound = $this->outbound('failed');
        Queue::fake();

        $this->actingAs($user)
            ->postJson(route('whatsapp.logs.retry', $outbound))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('retry');

        $this->assertSame('failed', $outbound->refresh()->status);
        Queue::assertNothingPushed();
    }
}
