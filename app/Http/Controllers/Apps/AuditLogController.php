<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Penampil audit log, hanya super admin (permission audit-logs-access
 * hanya di-seed ke role super-admin). Baca-saja: tidak ada rute
 * ubah/hapus log.
 */
class AuditLogController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'event' => ['nullable', 'string', 'max:40'],
            'actor_id' => ['nullable', 'integer'],
            'auditable_type' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
        ]);

        $logs = AuditLog::query()
            ->when($filters['search'] ?? null, fn ($q, $search) => $q->where(fn ($w) => $w
                ->where('actor_name', 'like', "%{$search}%")
                ->orWhere('auditable_label', 'like', "%{$search}%")
                ->orWhere('reason', 'like', "%{$search}%")))
            ->when($filters['event'] ?? null, fn ($q, $event) => $q->where('event', $event))
            ->when($filters['actor_id'] ?? null, fn ($q, $actorId) => $q->where('actor_id', $actorId))
            ->when($filters['auditable_type'] ?? null, fn ($q, $type) => $q->where('auditable_type', $type))
            ->when($filters['date_from'] ?? null, fn ($q, $from) => $q->whereDate('created_at', '>=', $from))
            ->when($filters['date_to'] ?? null, fn ($q, $to) => $q->whereDate('created_at', '<=', $to))
            ->latest('id')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Dashboard/AuditLogs/Index', [
            'logs' => $logs,
            'filters' => $filters,
            'events' => AuditLog::query()->distinct()->orderBy('event')->pluck('event'),
            'actors' => AuditLog::query()
                ->whereNotNull('actor_id')
                ->select('actor_id', 'actor_name')
                ->distinct()
                ->orderBy('actor_name')
                ->get(),
            'types' => AuditLog::query()
                ->whereNotNull('auditable_type')
                ->distinct()
                ->orderBy('auditable_type')
                ->pluck('auditable_type'),
        ]);
    }
}
