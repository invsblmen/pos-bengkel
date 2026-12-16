<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\BusinessProfile;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

// Slot booking adalah janji jam kedatangan: jam operasional, hari
// tutup/libur, interval, dan kapasitas per slot diatur di Pengaturan
// profil bisnis. Kapasitas dihitung dari booking scheduled/confirmed/
// checked_in yang intervalnya menabrak slot.
class AppointmentSlotService
{
    public function settings(): array
    {
        return BusinessProfile::current()->appointmentSettings();
    }

    // Alasan tanggal tutup, atau null bila buka.
    public function closedReason(Carbon $date, ?array $settings = null): ?string
    {
        $settings ??= $this->settings();

        if (in_array($date->toDateString(), $settings['appointment_holidays'], true)) {
            return 'Bengkel libur pada tanggal tersebut.';
        }
        if (in_array($date->dayOfWeek, $settings['appointment_closed_weekdays'], true)) {
            return 'Bengkel tutup pada hari tersebut.';
        }

        return null;
    }

    /**
     * Daftar slot satu tanggal beserta sisa kapasitasnya.
     *
     * @return array{date: string, closed: bool, reason: ?string, slots: array<int, array{time: string, display: string, remaining: int, capacity: int, available: bool}>}
     */
    public function slotsForDate(Carbon $date, ?int $excludeId = null): array
    {
        $settings = $this->settings();
        $reason = $this->closedReason($date, $settings);
        $capacity = $settings['appointment_capacity_per_slot'];
        $slotMinutes = $settings['appointment_slot_minutes'];

        if ($reason !== null) {
            return [
                'date' => $date->toDateString(),
                'closed' => true,
                'reason' => $reason,
                'slots' => [],
            ];
        }

        [$open, $close] = $this->openClose($date, $settings);
        $bookings = $this->overlappingBookings($open, $close, $excludeId);

        $slots = [];
        for ($start = $open->copy(); $start->copy()->addMinutes($slotMinutes)->lte($close); $start->addMinutes($slotMinutes)) {
            $end = $start->copy()->addMinutes($slotMinutes);
            $used = $bookings->filter(
                fn (Appointment $booking) => $booking->scheduled_at->lt($end)
                    && $booking->scheduled_at->copy()->addMinutes($slotMinutes)->gt($start)
            )->count();
            $remaining = max(0, $capacity - $used);

            $slots[] = [
                'time' => $start->format('H:i'),
                'display' => $start->format('H.i').' - '.$end->format('H.i'),
                'remaining' => $remaining,
                'capacity' => $capacity,
                'available' => $remaining > 0 && $start->gt(Appointment::nowLocal()),
                'is_past' => $start->lte(Appointment::nowLocal()),
            ];
        }

        return [
            'date' => $date->toDateString(),
            'closed' => false,
            'reason' => null,
            'slots' => $slots,
        ];
    }

    /**
     * Tolak jadwal yang tidak bisa dibooking. Dipanggil di dalam
     * transaksi yang sudah mengunci baris BusinessProfile dan booking
     * terkait, supaya dua kasir tidak merebut slot terakhir yang sama.
     */
    public function assertBookable(Carbon $scheduledAt, ?int $excludeId = null, ?array $settings = null): void
    {
        $settings ??= $this->settings();
        $slotMinutes = $settings['appointment_slot_minutes'];

        if ($scheduledAt->lte(Appointment::nowLocal())) {
            throw ValidationException::withMessages([
                'scheduled_at' => 'Jam kedatangan tidak boleh di masa lalu.',
            ]);
        }

        $reason = $this->closedReason($scheduledAt, $settings);
        if ($reason !== null) {
            throw ValidationException::withMessages(['scheduled_at' => $reason]);
        }

        [$open, $close] = $this->openClose($scheduledAt, $settings);
        $end = $scheduledAt->copy()->addMinutes($slotMinutes);
        if ($scheduledAt->lt($open) || $end->gt($close)) {
            throw ValidationException::withMessages([
                'scheduled_at' => 'Jam kedatangan harus di dalam jam operasional '
                    .str_replace(':', '.', $settings['appointment_open_time'])
                    .' - '.str_replace(':', '.', $settings['appointment_close_time']).'.',
            ]);
        }

        $minutesFromOpen = $open->diffInMinutes($scheduledAt);
        if ($scheduledAt->second !== 0 || $minutesFromOpen % $slotMinutes !== 0) {
            throw ValidationException::withMessages([
                'scheduled_at' => "Jam kedatangan harus sejajar interval slot {$slotMinutes} menit dari jam buka.",
            ]);
        }

        $used = $this->overlappingBookings($scheduledAt, $end, $excludeId, $slotMinutes)->count();
        if ($used >= $settings['appointment_capacity_per_slot']) {
            throw ValidationException::withMessages([
                'scheduled_at' => 'Slot jam kedatangan tersebut sudah penuh. Pilih jam lain.',
            ]);
        }
    }

    // Booking aktif yang interval slotnya menabrak rentang [start, end).
    private function overlappingBookings(Carbon $start, Carbon $end, ?int $excludeId = null, ?int $slotMinutes = null)
    {
        $slotMinutes ??= $this->settings()['appointment_slot_minutes'];

        return Appointment::query()
            ->whereIn('status', Appointment::CAPACITY_STATUSES)
            ->where('scheduled_at', '<', $end)
            ->where('scheduled_at', '>', $start->copy()->subMinutes($slotMinutes))
            ->when($excludeId, fn ($query) => $query->whereKeyNot($excludeId))
            ->when(
                \Illuminate\Support\Facades\DB::transactionLevel() > 0,
                fn ($query) => $query->lockForUpdate()
            )
            ->get(['id', 'scheduled_at', 'status']);
    }

    /**
     * @return array{0: Carbon, 1: Carbon}
     */
    private function openClose(Carbon $date, array $settings): array
    {
        $open = $date->copy()->setTimeFromTimeString($settings['appointment_open_time'].':00');
        $close = $date->copy()->setTimeFromTimeString($settings['appointment_close_time'].':00');

        return [$open, $close];
    }
}
