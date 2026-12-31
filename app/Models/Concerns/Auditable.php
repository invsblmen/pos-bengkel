<?php

namespace App\Models\Concerns;

use App\Services\AuditLogger;
use Illuminate\Database\Eloquent\Model;

/**
 * Tandai model yang perubahannya dicatat ke audit log.
 *
 * Model boleh mendefinisikan:
 * - public array $auditExclude: field turunan/berisik yang tidak
 *   dicatat (mis. stok part, kuota voucher terpakai).
 * - public function auditLabel(): string: label snapshot data.
 */
trait Auditable
{
    public static function bootAuditable(): void
    {
        // Callback langsung, bukan observe(): observe() di dalam boot
        // trait memicu bootIfNotBooted re-entrancy di Laravel 13.
        static::created(fn (Model $model) => AuditLogger::recordModelEvent('created', $model, null, $model->getAttributes()));

        static::updated(function (Model $model): void {
            $changes = $model->getChanges();
            $old = array_intersect_key($model->getOriginal(), $changes);

            AuditLogger::recordModelEvent('updated', $model, $old, $changes);
        });

        static::deleted(fn (Model $model) => AuditLogger::recordModelEvent('deleted', $model, $model->getOriginal(), null));

        if (method_exists(static::class, 'restored')) {
            static::restored(fn (Model $model) => AuditLogger::recordModelEvent('restored', $model, null, $model->getAttributes()));
        }
    }
}
