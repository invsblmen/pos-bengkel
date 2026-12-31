<?php

namespace App\Observers;

use App\Services\AuditLogger;
use Illuminate\Database\Eloquent\Model;

/**
 * Observer audit umum. Dipasang lewat trait Auditable pada model
 * operasional/master, dan langsung pada model Role/Permission spatie.
 */
class AuditLogObserver
{
    public function created(Model $model): void
    {
        AuditLogger::recordModelEvent('created', $model, null, $model->getAttributes());
    }

    public function updated(Model $model): void
    {
        $changes = $model->getChanges();
        $old = array_intersect_key($model->getOriginal(), $changes);

        AuditLogger::recordModelEvent('updated', $model, $old, $changes);
    }

    public function deleted(Model $model): void
    {
        AuditLogger::recordModelEvent('deleted', $model, $model->getOriginal(), null);
    }

    public function restored(Model $model): void
    {
        AuditLogger::recordModelEvent('restored', $model, null, $model->getAttributes());
    }
}
