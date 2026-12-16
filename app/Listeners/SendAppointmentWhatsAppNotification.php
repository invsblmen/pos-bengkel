<?php

namespace App\Listeners;

use App\Events\AppointmentCreated;
use App\Models\Appointment;
use App\Services\WhatsAppMessageService;

// Kabar WhatsApp booking kini diantrekan langsung oleh
// AppointmentController (created saat dibuat, rescheduled hanya bila
// jadwal berubah, cancelled saat batal) supaya tidak dobel. Listener
// ini tidak lagi didaftarkan di AppServiceProvider; isinya delegasi
// tipis bila suatu saat event dibuat dari jalur lain.
class SendAppointmentWhatsAppNotification
{
    public function handle(AppointmentCreated $event): void
    {
        $appointmentId = (int) ($event->appointment['id'] ?? 0);
        if ($appointmentId <= 0) {
            return;
        }

        $appointment = Appointment::find($appointmentId);
        if ($appointment) {
            app(WhatsAppMessageService::class)->queueAppointmentMessage($appointment, 'created');
        }
    }
}
