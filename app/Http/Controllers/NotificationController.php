<?php

namespace App\Http\Controllers;

use App\Models\LowStockAlert;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class NotificationController extends Controller
{
    use RespondsWithJsonOrRedirect;
    public function index(Request $request)
    {
        $status = $request->string('status')->toString() ?: 'all';
        $source = $request->string('source')->toString() ?: 'all';

        if (!Schema::hasTable('notifications')) {
            return Inertia::render('Dashboard/Notifications/Index', [
                'notificationList' => [
                    'data' => [],
                    'links' => [],
                    'current_page' => 1,
                    'last_page' => 1,
                    'total' => 0,
                ],
                'summary' => [
                    'total' => 0,
                    'unread' => 0,
                ],
                'filters' => [
                    'status' => $status,
                    'source' => $source,
                ],
            ]);
        }

        $user = $request->user();

        $databaseNotifications = collect();
        if (in_array($source, ['all', 'system'], true)) {
            $databaseQuery = $user->notifications();

            if ($status === 'unread') {
                $databaseQuery->whereNull('read_at');
            } elseif ($status === 'read') {
                $databaseQuery->whereNotNull('read_at');
            }

            $databaseNotifications = $databaseQuery
                ->get()
                ->map(function ($notification) {
                    $data = $notification->data ?? [];

                    return [
                        'id' => $notification->id,
                        'source' => 'system',
                        'title' => $data['title'] ?? 'Notifikasi',
                        'message' => $data['message'] ?? '',
                        'reference' => $data['reference'] ?? null,
                        'purchase_id' => $data['purchase_id'] ?? null,
                        'sale_id' => $data['sale_id'] ?? null,
                        'service_order_id' => $data['service_order_id'] ?? null,
                        'warranty_registration_id' => $data['warranty_registration_id'] ?? null,
                        'context' => $data['context'] ?? null,
                        'read_at' => $notification->read_at,
                        'created_at' => $notification->created_at,
                        'created_at_human' => $notification->created_at?->locale('id')->diffForHumans(),
                    ];
                });
        }

        // Alert stok global hanya untuk pemegang parts-access (sama dengan
        // halaman parts/low-stock); notifikasi sistem tetap milik pengguna.
        $canViewLowStock = $user->can('parts-access');
        $lowStockNotifications = collect();
        if ($canViewLowStock && in_array($source, ['all', 'low_stock'], true)) {
            $lowStockQuery = LowStockAlert::query()->with('part:id,name,part_number');

            if ($status === 'unread') {
                $lowStockQuery->where('is_read', false);
            } elseif ($status === 'read') {
                $lowStockQuery->where('is_read', true);
            }

            $lowStockNotifications = $lowStockQuery
                ->get()
                ->map(function ($alert) {
                    $partName = $alert->part?->name ?? 'Part';
                    $partNumber = $alert->part?->part_number;

                    return [
                        'id' => (string) $alert->id,
                        'source' => 'low_stock',
                        'title' => 'Stok minimal',
                        'message' => $partNumber
                            ? "{$partName} ({$partNumber}) stok {$alert->current_stock}/{$alert->minimal_stock}"
                            : "{$partName} stok {$alert->current_stock}/{$alert->minimal_stock}",
                        'reference' => $partNumber,
                        'purchase_id' => null,
                        'part_id' => $alert->part_id,
                        'context' => null,
                        'read_at' => $alert->is_read ? $alert->updated_at : null,
                        'created_at' => $alert->created_at,
                        'created_at_human' => $alert->created_at?->locale('id')->diffForHumans(),
                    ];
                });
        }

        $merged = $databaseNotifications
            ->concat($lowStockNotifications)
            ->sortByDesc('created_at')
            ->values();

        $perPage = 20;
        $page = LengthAwarePaginator::resolveCurrentPage();
        $notifications = new LengthAwarePaginator(
            $merged->forPage($page, $perPage)->values(),
            $merged->count(),
            $perPage,
            $page,
            [
                'path' => $request->url(),
                'query' => $request->query(),
            ]
        );

        // Nama notificationList disengaja: prop notifications adalah shared
        // props badge/dropdown, paginator halaman tidak boleh menimpanya.
        return Inertia::render('Dashboard/Notifications/Index', [
            'notificationList' => $notifications,
            'summary' => [
                'total' => $user->notifications()->count() + ($canViewLowStock ? LowStockAlert::count() : 0),
                'unread' => $user->unreadNotifications()->count() + ($canViewLowStock ? LowStockAlert::where('is_read', false)->count() : 0),
            ],
            'filters' => [
                'status' => $status,
                'source' => $source,
            ],
        ]);
    }

    public function markRead(Request $request)
    {
        $data = $request->validate([
            'id' => 'required',
            'source' => 'required|in:system,low_stock',
        ]);

        if ($data['source'] === 'system') {
            $notification = DatabaseNotification::findOrFail($data['id']);
            abort_unless($notification->notifiable_id === $request->user()->id && $notification->notifiable_type === get_class($request->user()), 403);

            if (is_null($notification->read_at)) {
                $notification->markAsRead();
            }
        } else {
            abort_unless($request->user()->can('parts-access'), 403);
            $alert = LowStockAlert::findOrFail($data['id']);
            if (!$alert->is_read) {
                $alert->update(['is_read' => true]);
            }
        }

        return $this->jsonOrRedirect(null, [], 'Notifikasi ditandai sudah dibaca.');
    }

    public function markAllRead(Request $request)
    {
        $source = $request->input('source', 'all');
        abort_if($source === 'low_stock' && !$request->user()->can('parts-access'), 403);

        if (Schema::hasTable('notifications')) {
            if (in_array($source, ['all', 'system'], true)) {
                $request->user()->unreadNotifications->markAsRead();
            }

            if (in_array($source, ['all', 'low_stock'], true) && $request->user()->can('parts-access')) {
                LowStockAlert::where('is_read', false)->update(['is_read' => true]);
            }
        }

        return $this->jsonOrRedirect(null, [], 'Semua notifikasi ditandai sudah dibaca.');
    }

    public function destroy(Request $request)
    {
        $data = $request->validate([
            'id' => 'required',
            'source' => 'required|in:system,low_stock',
        ]);

        if ($data['source'] === 'system') {
            $notification = DatabaseNotification::findOrFail($data['id']);
            abort_unless($notification->notifiable_id === $request->user()->id && $notification->notifiable_type === get_class($request->user()), 403);
            $notification->delete();
        } else {
            abort_unless($request->user()->can('parts-access'), 403);
            LowStockAlert::whereKey($data['id'])->delete();
        }

        return $this->jsonOrRedirect(null, [], 'Notifikasi berhasil dihapus.');
    }
}
