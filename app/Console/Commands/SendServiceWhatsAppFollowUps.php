<?php

namespace App\Console\Commands;

use App\Models\ServiceOrder;
use App\Models\WhatsAppSetting;
use App\Services\WhatsAppMessageService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

// Follow-up sesudah servis selesai pada jarak hari yang diatur di
// Konfigurasi WhatsApp (bawaan 5, 7, dan 90 hari) dari actual_finish_at.
// Tanggal "hari ini" selalu
// Asia/Jakarta eksplisit, bukan zona bawaan proses. Hanya tanggal
// tepat yang dipindai, jadi data lama tidak terkirim susulan massal.
class SendServiceWhatsAppFollowUps extends Command
{
    protected $signature = 'whatsapp:send-service-follow-ups {--limit=100 : Maksimal follow-up diantrekan sekali jalan}';

    protected $description = 'Antrekan follow-up WhatsApp sesudah servis selesai sesuai Konfigurasi WhatsApp';

    public function handle(WhatsAppMessageService $whatsApp): int
    {
        $limit = max(1, (int) $this->option('limit'));
        $today = Carbon::now('Asia/Jakarta')->startOfDay();

        $stages = WhatsAppSetting::serviceFollowUpStages();
        $targets = collect($stages)->map(fn ($days) => [$today->copy()->subDays($days)])->all();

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
                $outbound = $whatsApp->queueServiceFollowUp($order, $milestone, $stages[$milestone]);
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

}
