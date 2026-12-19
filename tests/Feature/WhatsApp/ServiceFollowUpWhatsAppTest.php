<?php

namespace Tests\Feature\WhatsApp;

use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\Vehicle;
use App\Models\WhatsAppSetting;
use App\Models\WhatsAppOutboundMessage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Queue;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

// Follow-up WhatsApp sesudah servis: H+5, seminggu, 3 bulan dari
// actual_finish_at, tanggal Asia/Jakarta, pesan per penerima.
class ServiceFollowUpWhatsAppTest extends TestCase
{
    use RefreshDatabase;

    private int $sequence = 0;

    private function completedOrder(string $finishedAt, array $overrides = []): ServiceOrder
    {
        $this->sequence++;
        $customer = Customer::create([
            'name' => 'Pelanggan Dummy '.$this->sequence,
            'phone' => '08120000010'.$this->sequence,
        ]);
        $vehicle = Vehicle::create([
            'customer_id' => $customer->id,
            'plate_number' => 'AG100'.$this->sequence.'XX',
            'brand' => 'Honda',
            'model' => 'Beat',
        ]);

        return ServiceOrder::create([
            'order_number' => 'SO-DUMMY-'.$this->sequence,
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'status' => ServiceOrder::STATUS_COMPLETED,
            'actual_finish_at' => $finishedAt,
            ...$overrides,
        ]);
    }

    #[Test]
    public function milestones_queue_personalized_messages_to_each_number_and_dedupe(): void
    {
        config(['whatsapp.enabled' => true]);
        Queue::fake();
        $this->travelTo(Carbon::create(2026, 12, 19, 8, 0, 0, 'Asia/Jakarta'));

        $hPlus5 = $this->completedOrder('2026-12-14 10:00:00');
        $oneWeek = $this->completedOrder('2026-12-12 10:00:00');
        $threeMonths = $this->completedOrder('2026-09-20 10:00:00');
        $this->completedOrder('2026-12-13 10:00:00'); // bukan tahap mana pun
        $this->completedOrder('2026-12-14 11:00:00', [
            'status' => ServiceOrder::STATUS_IN_PROGRESS,
        ]);

        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();
        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();

        $messages = WhatsAppOutboundMessage::query()->orderBy('id')->get();
        $this->assertCount(3, $messages);
        $this->assertSame(
            ['service_order.follow_up.h_plus_5', 'service_order.follow_up.one_week', 'service_order.follow_up.three_months'],
            $messages->pluck('event_type')->all()
        );
        $this->assertSame(
            [$hPlus5->customer->phone, $oneWeek->customer->phone, $threeMonths->customer->phone],
            $messages->pluck('phone')->all()
        );
        foreach ($messages as $message) {
            $this->assertSame('queued', $message->status);
            $this->assertStringContainsString(Customer::findOrFail($message->customer_id)->name, $message->message);
        }
        $this->assertStringContainsString('AG1001XX', $messages[0]->message);
        $this->assertStringContainsString('5 hari', $messages[0]->message);
        $this->assertStringContainsString('7 hari', $messages[1]->message);
        $this->assertStringContainsString('90 hari', $messages[2]->message);
    }

    #[Test]
    public function disabled_whatsapp_records_failed_without_queueing_job(): void
    {
        config(['whatsapp.enabled' => false]);
        Queue::fake();
        $this->travelTo(Carbon::create(2026, 12, 19, 8, 0, 0, 'Asia/Jakarta'));
        $this->completedOrder('2026-12-14 10:00:00');

        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();

        $message = WhatsAppOutboundMessage::firstOrFail();
        $this->assertSame('failed', $message->status);
        $this->assertStringContainsString('belum aktif', (string) $message->error_message);
        Queue::assertNothingPushed();
    }

    #[Test]
    public function jakarta_midnight_boundary_decides_the_milestone_day(): void
    {
        config(['whatsapp.enabled' => true]);
        Queue::fake();
        $this->completedOrder('2026-12-14 23:30:00');

        // 19 Des 23.59 WIB: H+5 sudah jatuh tempo hari ini.
        $this->travelTo(Carbon::create(2026, 12, 19, 23, 59, 0, 'Asia/Jakarta'));
        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();
        $this->assertSame(1, WhatsAppOutboundMessage::count());

        // Order lain selesai 15 Des: belum H+5 pada 19 Des 23.59 WIB,
        // baru jatuh tempo sesudah tengah malam 20 Des WIB.
        $this->completedOrder('2026-12-15 00:30:00');
        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();
        $this->assertSame(1, WhatsAppOutboundMessage::count());

        $this->travelTo(Carbon::create(2026, 12, 20, 0, 1, 0, 'Asia/Jakarta'));
        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();
        $this->assertSame(2, WhatsAppOutboundMessage::count());
    }

    #[Test]
    public function configured_days_and_disabled_stage_are_honoured(): void
    {
        config(['whatsapp.enabled' => true]);
        Queue::fake();
        WhatsAppSetting::create([
            'service_follow_up_1_enabled' => true, 'service_follow_up_1_days' => 3,
            'service_follow_up_2_enabled' => false, 'service_follow_up_2_days' => 7,
            'service_follow_up_3_enabled' => true, 'service_follow_up_3_days' => 30,
        ]);
        $this->travelTo(Carbon::create(2026, 12, 19, 8, 0, 0, 'Asia/Jakarta'));
        $this->completedOrder('2026-12-16 10:00:00'); // tahap 1 diubah jadi 3 hari
        $this->completedOrder('2026-12-12 10:00:00'); // tahap 2 mati
        $this->completedOrder('2026-11-19 10:00:00'); // tahap 3 diubah jadi 30 hari

        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();
        $this->artisan('whatsapp:send-service-follow-ups')->assertSuccessful();

        $messages = WhatsAppOutboundMessage::query()->orderBy('id')->get();
        $this->assertCount(2, $messages);
        $this->assertStringContainsString('3 hari', $messages[0]->message);
        $this->assertStringContainsString('30 hari', $messages[1]->message);
    }
}
