<?php

namespace App\Http\Middleware;

use App\Models\LowStockAlert;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): string|null
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'flash' => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
                'warning' => $request->session()->get('warning'),
            ],
            // Closure: partial reload yang tidak meminta prop ini
            // tidak ikut membayar query-nya. Bentuk props tidak berubah.
            'auth' => function () use ($request) {
                $user = $request->user();

                // Hanya field yang dipakai UI: model utuh ikut memuat
                // relasi roles+permissions (±40 KB tiap navigasi).
                // permissions tetap peta nama => true seperti sebelumnya.
                return [
                    'user' => $user ? [
                        'id' => $user->id,
                        'name' => $user->name,
                        'email' => $user->email,
                        'avatar' => $user->avatar,
                        'roles' => $user->roles->map(fn ($role) => ['name' => $role->name])->values(),
                    ] : null,
                    'permissions' => $user ? $user->getPermissions() : [],
                    'super' => $user ? $user->isSuperAdmin() : false,
                ];
            },
            // Alert stok global hanya dibagikan ke pemegang parts-access.
            // Hitungan total dan belum dibaca satu query agregat, bukan dua count terpisah.
            'lowStockAlerts' => function () use ($request) {
                if (! $request->user()?->can('parts-access')) {
                    return ['count' => 0, 'total_count' => 0, 'items' => []];
                }

                $totals = LowStockAlert::query()
                    ->selectRaw('COUNT(*) as total_count')
                    ->selectRaw('SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) as unread_count')
                    ->first();

                return [
                    'count' => (int) ($totals->unread_count ?? 0),
                    'total_count' => (int) ($totals->total_count ?? 0),
                    // Belum dibaca didahulukan agar yang terbaca tidak
                    // menggeser alert baru dari panel; definisi badge sama.
                    'items' => LowStockAlert::with('part:id,name,part_number,rack_location')
                        ->orderBy('is_read')
                        ->latest()
                        ->take(5)
                        ->get()
                        ->map(function ($alert) {
                            return [
                                'id' => $alert->id,
                                'is_read' => $alert->is_read,
                                'current_stock' => $alert->current_stock,
                                'minimal_stock' => $alert->minimal_stock,
                                'created_at' => $alert->created_at?->toIso8601String(),
                                'part' => $alert->part
                                    ? [
                                        'id' => $alert->part->id,
                                        'name' => $alert->part->name,
                                        'part_number' => $alert->part->part_number,
                                        'rack_location' => $alert->part->rack_location,
                                    ]
                                    : null,
                            ];
                        }),
                ];
            },
            // Tabel notifications dari migration repo, tidak perlu cek skema tiap halaman.
            // created_at dikirim ISO mentah; panel memformatnya Bahasa
            // Indonesia lewat Utils/datetime (diffForHumans berlocale Inggris).
            'notifications' => fn () => $request->user()
                ? [
                    'count' => $request->user()->unreadNotifications()->count(),
                    // reorder: relasi bawaan sudah latest(), belum dibaca
                    // harus menjadi urutan pertama.
                    'items' => $request->user()->notifications()
                        ->reorder()
                        ->orderByRaw('read_at IS NOT NULL')
                        ->latest()
                        ->take(5)
                        ->get()
                        ->map(function ($notification) {
                            $data = $notification->data ?? [];

                            return [
                                'id' => $notification->id,
                                'title' => $data['title'] ?? 'Notifikasi',
                                'message' => $data['message'] ?? '',
                                'reference' => $data['reference'] ?? null,
                                'purchase_id' => $data['purchase_id'] ?? null,
                                'sale_id' => $data['sale_id'] ?? null,
                                'service_order_id' => $data['service_order_id'] ?? null,
                                'warranty_registration_id' => $data['warranty_registration_id'] ?? null,
                                'context' => $data['context'] ?? null,
                                'read_at' => $notification->read_at,
                                'created_at' => $notification->created_at?->toIso8601String(),
                            ];
                        }),
                ]
                : [
                    'count' => 0,
                    'items' => [],
                ],
        ];
    }
}
