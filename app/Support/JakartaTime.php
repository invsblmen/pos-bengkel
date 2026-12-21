<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Basis waktu aplikasi: kolom datetime bisnis menyimpan waktu dinding
 * Asia/Jakarta, sedangkan timestamps Eloquent (created_at) menyimpan
 * waktu dinding UTC karena APP_TIMEZONE=UTC. Helper ini menyamakan
 * keduanya ke basis Jakarta tanpa mengubah data lama.
 */
class JakartaTime
{
    public const TIMEZONE = 'Asia/Jakarta';

    /**
     * Ekspresi SQL waktu kejadian kas manual dalam basis Jakarta:
     * happened_at sudah waktu dinding Jakarta, cadangan created_at
     * (UTC) digeser +7 jam.
     */
    public static function cashEventAtExpression(string $prefix = ''): string
    {
        $createdAt = DB::connection()->getDriverName() === 'sqlite'
            ? "datetime({$prefix}created_at, '+7 hours')"
            : "DATE_ADD({$prefix}created_at, INTERVAL 7 HOUR)";

        return "COALESCE({$prefix}happened_at, {$createdAt})";
    }
}
