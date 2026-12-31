<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use LogicException;

/**
 * Catatan audit append-only. Baris tidak boleh diubah/dihapus lewat
 * aplikasi; pengarsipan retensi memakai jalur khusus (lihat
 * AuditLogger::RETENTION_YEARS dan command audit:archive).
 */
class AuditLog extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'actor_id', 'actor_name', 'actor_roles', 'event',
        'auditable_type', 'auditable_id', 'auditable_label',
        'old_values', 'new_values', 'reason',
        'ip_address', 'user_agent', 'created_at',
    ];

    protected $casts = [
        'old_values' => 'array',
        'new_values' => 'array',
        'created_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::updating(function (): void {
            throw new LogicException('Audit log tidak dapat diubah.');
        });

        static::deleting(function (): void {
            // Pengarsipan retensi membuka kunci ini secara eksplisit
            // sesudah ekspor terverifikasi; jalur lain selalu ditolak.
            if (! static::$archiveUnlocked) {
                throw new LogicException('Audit log tidak dapat dihapus.');
            }
        });
    }

    private static bool $archiveUnlocked = false;

    /** Hanya untuk command arsip retensi, sesudah ekspor ditulis. */
    public static function withArchiveUnlock(callable $callback): mixed
    {
        static::$archiveUnlocked = true;

        try {
            return $callback();
        } finally {
            static::$archiveUnlocked = false;
        }
    }
}
