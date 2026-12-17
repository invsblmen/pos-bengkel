<?php

namespace App\Support;

/** Satu aturan CSV: BOM UTF-8 dan sel teks tidak dieksekusi sebagai rumus. */
final class CsvExport
{
    public static function bom($file): void
    {
        fwrite($file, "\xEF\xBB\xBF");
    }

    public static function cell(mixed $value): mixed
    {
        return is_string($value) && preg_match('/^[\t\r\n ]*[=+\-@]/', $value) === 1
            ? "'" . $value
            : $value;
    }

    public static function row($file, array $cells): void
    {
        fputcsv($file, array_map(fn ($cell) => self::cell($cell), $cells));
    }
}
