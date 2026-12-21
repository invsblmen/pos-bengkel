<?php

namespace Tests\Feature\WhatsApp;

use App\Models\Appointment;
use App\Models\User;
use App\Models\WhatsAppOutboundMessage;
use App\Models\WhatsAppSetting;
use App\Services\WhatsAppMessageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Kabar booking WhatsApp otomatis bawaan mati (temuan tes Mek
 * 2026-12-21): dibuat/jadwal berubah/batal/H-1 tidak mengantre
 * sampai toggle dinyalakan; pengingat manual tetap jalan.
 */
class BookingNotificationToggleTest extends TestCase
{
    use RefreshDatabase;

    private function appointment(): Appointment
    {
        return Appointment::create([
            'guest_name' => 'Tamu Dummy',
            'guest_phone' => '081200000002',
            'plate_number' => 'AG5678YY',
            'scheduled_at' => '2026-12-22 09:00:00',
            'status' => Appointment::STATUS_SCHEDULED,
        ]);
    }

    #[Test]
    public function toggle_mati_tidak_mengantrekan_kabar_booking_otomatis(): void
    {
        config(['whatsapp.enabled' => true]);
        $this->assertFalse((bool) config('whatsapp.notifications.appointment', false));
        Queue::fake();

        $appointment = $this->appointment();
        $service = app(WhatsAppMessageService::class);

        foreach (['created', 'rescheduled', 'cancelled', 'reminder'] as $kind) {
            $this->assertNull($service->queueAppointmentMessage($appointment, $kind), $kind);
        }
        $this->assertSame(0, WhatsAppOutboundMessage::count());

        // Pengingat manual adalah aksi eksplisit kasir: tetap antre.
        $manual = $service->queueAppointmentMessage($appointment, 'manual');
        $this->assertNotNull($manual);
        $this->assertSame('queued', $manual->status);
    }

    #[Test]
    public function toggle_bisa_dinyalakan_dari_konfigurasi_whatsapp(): void
    {
        Permission::create(['name' => 'whatsapp-settings-access', 'guard_name' => 'web']);
        $user = User::factory()->create();
        $user->givePermissionTo('whatsapp-settings-access');

        $this->actingAs($user)->get(route('whatsapp.settings.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('setting.notify_appointment', false));

        $this->actingAs($user)->putJson(route('whatsapp.settings.update'), [
            'enabled' => true,
            'notify_appointment' => true,
            'service_follow_up_1_days' => 5,
            'service_follow_up_2_days' => 7,
            'service_follow_up_3_days' => 90,
        ])->assertOk();

        $this->assertTrue((bool) WhatsAppSetting::firstOrFail()->notify_appointment);

        $this->actingAs($user)->get(route('whatsapp.settings.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('setting.notify_appointment', true));
    }
}
