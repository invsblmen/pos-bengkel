<?php

namespace App\Console\Commands;

use App\Models\ServiceOrder;
use App\Services\WhatsAppMessageService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

// Follow-up sesudah servis selesai tepat pada H+5, seminggu, dan
// 3 bulan kalender dari actual_finish_at. Tanggal "hari ini" selalu
// Asia/Jakarta eksplisit, bukan zona bawaan proses. Hanya tanggal
// tepat yang dipindai, jadi data lama tidak terkirim susulan massal.
class SendServiceWhatsAppFollowUps extends Command
{
    protected $signature = 'whatsapp:send-service-follow-ups {--limit=100 : Maksimal follow-up diantrekan sekali jalan}';

    protected $description = 'Antrekan follow-up WhatsApp H+5, seminggu, dan 3 bulan sesudah servis selesai';

    public function handle(WhatsAppMessageService $whatsApp): int
    {
        $limit = max(1, (int) $this->option('limit'));
        $today = Carbon::now('Asia/Jakarta')->startOfDay();

        $targets = [
            'h_plus_5' => [$today->copy()->subDays(5)],
            'one_week' => [$today->copy()->subDays(7)],
            'three_months' => $this->threeMonthCandidates($today),
        ];

        $queued = 0;
        $skipped = 0;
        $scanned = 0;

        foreach ($targets as $milestone => $dates) {
            if ($queued >= $limit) {
                break;
            }

            $orders = ServiceOrder::query()
                ->with(['customer', 'vehicle'])
                ->where('status', ServiceOrder::STATUS_COMPLETED)
                ->whereNotNull('actual_finish_at')
                ->where(function ($query) use ($dates) {
                    foreach ($dates as $date) {
                        $query->orWhereDate('actual_finish_at', $date->toDateString());
                    }
                })
                ->whereHas('customer', fn ($query) => $query->where('phone', '!=', ''))
                ->orderBy('actual_finish_at')
                ->limit($limit - $queued)
                ->get();

            foreach ($orders as $order) {
                $scanned++;
                // Kandidat akhir bulan 3 bulan diverifikasi maju agar
                // 31 Jan jatuh tempo 30 Apr, bukan hilang.
                if ($milestone === 'three_months'
                    && ! $order->actual_finish_at->copy()->startOfDay()
                        ->addMonthsNoOverflow(3)->isSameDay($today)) {
                    $skipped++;
                    continue;
                }

                $outbound = $whatsApp->queueServiceFollowUp($order, $milestone);
                if ($outbound?->wasRecentlyCreated) {
                    $queued++;
                } else {
                    $skipped++;
                }
            }
        }

        $this->info(sprintf(
            'Pemindaian follow-up servis %s Asia/Jakarta selesai. antre=%d dilewati=%d dipindai=%d',
            $today->toDateString(),
            $queued,
            $skipped,
            $scanned
        ));

        return self::SUCCESS;
    }

    /** @return array<int, Carbon> */
    private function threeMonthCandidates(Carbon $today): array
    {
        $base = $today->copy()->subMonthsNoOverflow(3);
        $dates = [$base];

        // Bila hari ini akhir bulan, tanggal selesai akhir bulan
        // 3 bulan lalu yang lebih besar juga jatuh tempo hari ini.
        if ($today->isLastOfMonth()) {
            for ($day = $base->day + 1; $day <= $base->copy()->endOfMonth()->day; $day++) {
                $dates[] = $base->copy()->day($day);
            }
        }

        return $dates;
    }
}
