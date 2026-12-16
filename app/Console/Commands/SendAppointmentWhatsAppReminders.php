<?php

namespace App\Console\Commands;

use App\Models\Appointment;
use App\Services\WhatsAppMessageService;
use Illuminate\Console\Command;

// Pengingat H-1: hanya booking pada tanggal tepat --days hari dari
// hari ini (bawaan besok), status terjadwal/dikonfirmasi, termasuk
// tamu. Dedupe per jadwal ditangani WhatsAppMessageService, jadi
// jadwal ulang sesudah pengingat tetap diingatkan pada jadwal baru.
class SendAppointmentWhatsAppReminders extends Command
{
    protected $signature = 'whatsapp:send-appointment-reminders {--days=1 : Tanggal booking yang diingatkan, tepat sekian hari dari hari ini} {--limit=100 : Maksimal pengingat diantrekan sekali jalan}';

    protected $description = 'Antrekan pengingat WhatsApp booking untuk tanggal H-1';

    public function handle(WhatsAppMessageService $whatsApp): int
    {
        $daysAhead = max(0, (int) $this->option('days'));
        $limit = max(1, (int) $this->option('limit'));
        $targetDate = Appointment::nowLocal()->startOfDay()->addDays($daysAhead);

        $appointments = Appointment::query()
            ->with(['customer', 'vehicle', 'service'])
            ->whereIn('status', Appointment::EDITABLE_STATUSES)
            ->whereDate('scheduled_at', $targetDate->toDateString())
            ->orderBy('scheduled_at')
            ->limit($limit)
            ->get();

        $queued = 0;
        $skipped = 0;
        foreach ($appointments as $appointment) {
            $before = $appointment->id;
            $outbound = $whatsApp->queueAppointmentMessage($appointment, 'reminder');
            if (! $outbound) {
                $skipped++;
                continue;
            }
            if ($outbound->wasRecentlyCreated) {
                $queued++;
                $this->line(sprintf(
                    'Pengingat diantrekan untuk booking #%d (%s)',
                    $before,
                    $appointment->contactName() ?? '-'
                ));
            } else {
                $skipped++;
            }
        }

        $this->info(sprintf(
            'Pemindaian pengingat booking %s selesai. antre=%d dilewati=%d dipindai=%d',
            $targetDate->toDateString(),
            $queued,
            $skipped,
            $appointments->count()
        ));

        return self::SUCCESS;
    }
}
