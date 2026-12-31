<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use App\Services\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Arsip audit log melewati retensi (5 tahun).
 *
 * Tanpa opsi: hanya melaporkan jumlah baris yang sudah melewati
 * retensi. Dengan --export: menulis baris lama ke file JSONL di
 * storage/app/audit-archive/. Penghapusan hanya terjadi bila
 * --export dan --delete sama-sama diberikan, sesudah file ekspor
 * selesai ditulis dan jumlah barisnya cocok. Tidak ada penghapusan
 * otomatis/terjadwal.
 */
class ArchiveAuditLogs extends Command
{
    protected $signature = 'audit:archive
        {--export : Ekspor baris melewati retensi ke file JSONL}
        {--delete : Hapus baris yang sudah diekspor (wajib bersama --export)}';

    protected $description = 'Arsipkan audit log yang melewati retensi 5 tahun (ekspor dulu, hapus hanya atas perintah eksplisit).';

    public function handle(): int
    {
        $cutoff = now()->subYears(AuditLogger::RETENTION_YEARS);
        $query = AuditLog::query()->where('created_at', '<', $cutoff);
        $count = (clone $query)->count();

        $this->info("Retensi ".AuditLogger::RETENTION_YEARS." tahun, batas {$cutoff->toDateString()}: {$count} baris melewati retensi.");

        if (! $this->option('export')) {
            $this->line('Tidak ada yang diubah. Tambahkan --export untuk mengekspor, --export --delete untuk mengekspor lalu menghapus.');

            return self::SUCCESS;
        }

        if ($count === 0) {
            $this->line('Tidak ada baris untuk diekspor.');

            return self::SUCCESS;
        }

        $path = 'audit-archive/audit-logs-'.$cutoff->format('Ymd').'-'.now()->format('His').'.jsonl';
        $written = 0;
        $handle = fopen('php://temp', 'r+');

        (clone $query)->orderBy('id')->chunkById(500, function ($rows) use ($handle, &$written) {
            foreach ($rows as $row) {
                fwrite($handle, json_encode($row->getAttributes(), JSON_UNESCAPED_UNICODE)."\n");
                $written++;
            }
        });

        rewind($handle);
        Storage::disk('local')->put($path, stream_get_contents($handle));
        fclose($handle);

        if ($written !== $count) {
            $this->error("Ekspor tidak cocok: {$written} dari {$count} baris. Penghapusan dibatalkan.");

            return self::FAILURE;
        }

        $this->info("Diekspor {$written} baris ke storage/app/{$path}.");

        if (! $this->option('delete')) {
            $this->line('Baris lama belum dihapus. Jalankan lagi dengan --export --delete bila arsip sudah diamankan.');

            return self::SUCCESS;
        }

        $deleted = AuditLog::withArchiveUnlock(fn () => (clone $query)->delete());
        $this->info("Dihapus {$deleted} baris yang sudah diekspor.");

        return self::SUCCESS;
    }
}
