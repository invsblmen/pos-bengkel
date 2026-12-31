<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\BusinessProfile;
use App\Models\PaymentSetting;
use App\Models\User;
use App\Models\WhatsAppSetting;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

/**
 * Pencatat audit log pos-bengkel (keputusan Dany 2026-12-31).
 *
 * Aturan aktor:
 * - Role selain super admin: semua perubahan tercatat.
 * - Super admin: hanya perubahan role/permission dan pengaturan.
 * - Tanpa aktor di web (webhook/sistem): tercatat sebagai "Sistem".
 * - Konsol tanpa aktor (seeder, importer, queue): tidak dicatat per
 *   baris; importer memakai batch()/withoutAuditing() dan mencatat
 *   satu peristiwa batch.
 *
 * Login/logout/login gagal dicatat untuk semua role, tanpa password.
 */
class AuditLogger
{
    /** Retensi log sebelum diarsipkan (tahun). */
    public const RETENTION_YEARS = 5;

    /** Kategori yang tetap tercatat walau aktornya super admin. */
    private const SUPER_ADMIN_CATEGORIES = ['role', 'settings'];

    /** Model kategori pengaturan. */
    private const SETTINGS_MODELS = [
        BusinessProfile::class,
        PaymentSetting::class,
        WhatsAppSetting::class,
    ];

    /** Model kategori role/permission. */
    private const ROLE_MODELS = [
        Role::class,
        Permission::class,
    ];

    /** Field yang tidak pernah dicatat (berisik / turunan). */
    private const IGNORED_FIELDS = [
        'created_at', 'updated_at', 'deleted_at', 'remember_token',
    ];

    /** Pola nama field rahasia: nilainya selalu disamarkan. */
    private const SECRET_PATTERN = '/(password|passwd|secret|token|api[_-]?key|server[_-]?key|client[_-]?key|private[_-]?key|credential)/i';

    public const REDACTED = '[disamarkan]';

    /** Field harga: perubahannya menjadi peristiwa price_changed. */
    private const PRICE_FIELDS = [
        'price', 'buy_price', 'sell_price', 'selling_price', 'cost_price',
        'hourly_rate', 'commission_percentage', 'default_incentive_percentage',
        'discount_value', 'discount_amount', 'discount_type',
        'auto_discount_amount', 'final_amount', 'amount', 'total_amount',
        'grand_total', 'subtotal', 'tax_amount',
    ];

    private static int $disabledDepth = 0;

    /** @var array<int, string|null> tumpukan alasan konteks */
    private static array $reasonStack = [];

    /**
     * Cache snapshot aktor per instance user (satu request). WeakMap
     * agar tidak bocor antar request/test/proses panjang: user id yang
     * sama dengan role berbeda tidak memakai snapshot lama.
     */
    private static ?\WeakMap $actorCache = null;

    /**
     * Jalankan callback tanpa pencatatan audit (impor massal, seeder).
     */
    public static function withoutAuditing(callable $callback): mixed
    {
        self::$disabledDepth++;

        try {
            return $callback();
        } finally {
            self::$disabledDepth--;
        }
    }

    /**
     * Jalankan impor massal tanpa catatan per baris, lalu catat satu
     * peristiwa batch berisi label dan jumlah ringkasnya.
     */
    public static function batch(string $label, callable $callback, array $summary = []): mixed
    {
        $result = self::withoutAuditing($callback);

        self::record('batch_import', null, $label, null, $summary ?: null);

        return $result;
    }

    /**
     * Beri alasan untuk semua perubahan di dalam callback. Dipakai
     * alur yang alasannya tidak tersimpan di kolom model (mis. koreksi
     * kas, penyesuaian stok) agar alasan ikut tercatat di audit log.
     */
    public static function withReason(?string $reason, callable $callback): mixed
    {
        self::$reasonStack[] = $reason !== null && trim($reason) !== '' ? trim($reason) : null;

        try {
            return $callback();
        } finally {
            array_pop(self::$reasonStack);
        }
    }

    /**
     * Validasi alasan wajib untuk aksi sensitif. Panggil dari
     * controller sebelum mutasi; melempar ValidationException berbahasa
     * Indonesia bila alasan kosong. UI tahap berikutnya menyediakan
     * field-nya; helper ini yang menegakkan di server.
     */
    public static function requireReason(?string $reason, string $field = 'audit_reason'): string
    {
        $reason = trim((string) $reason);

        if ($reason === '') {
            throw ValidationException::withMessages([
                $field => 'Alasan wajib diisi untuk tindakan ini.',
            ]);
        }

        return $reason;
    }

    public static function isEnabled(): bool
    {
        return self::$disabledDepth === 0;
    }

    /**
     * Catat peristiwa model dari observer Auditable.
     *
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    public static function recordModelEvent(string $event, Model $model, ?array $oldValues, ?array $newValues): void
    {
        if (! self::isEnabled() || $model instanceof AuditLog) {
            return;
        }

        $category = self::categoryOf($model);

        if (! self::actorShouldBeRecorded($category)) {
            return;
        }

        $oldValues = self::cleanValues($model, $oldValues);
        $newValues = self::cleanValues($model, $newValues);

        // Update yang hanya menyentuh field berisik/turunan tidak dicatat.
        if ($event === 'updated' && $oldValues === [] && $newValues === []) {
            return;
        }

        $event = self::classifyEvent($event, $category, array_keys(($newValues ?? []) + ($oldValues ?? [])));

        self::record(
            $event,
            $model,
            self::labelOf($model),
            $oldValues ?: null,
            $newValues ?: null,
            self::reasonFor($model),
        );
    }

    /**
     * Catat peristiwa eksplisit (role assignment, login, batch, dll).
     */
    public static function record(
        string $event,
        ?Model $auditable,
        ?string $label,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $reason = null,
        ?User $actor = null,
        bool $forceActor = false,
    ): void {
        if (! self::isEnabled()) {
            return;
        }

        $actor ??= Auth::user();

        // Konsol tanpa aktor tidak dicatat, kecuali batch impor yang
        // memang dipanggil eksplisit dari importer.
        if ($actor === null && app()->runningInConsole() && $event !== 'batch_import' && ! $forceActor) {
            return;
        }

        $request = app()->bound('request') ? request() : null;

        AuditLog::create([
            'actor_id' => $actor?->id,
            'actor_name' => $actor?->name ?? 'Sistem',
            'actor_roles' => $actor ? self::actorSnapshot($actor)['roles'] : null,
            'event' => $event,
            'auditable_type' => $auditable ? $auditable::class : null,
            'auditable_id' => $auditable?->getKey(),
            'auditable_label' => $label,
            'old_values' => self::redact($oldValues),
            'new_values' => self::redact($newValues),
            'reason' => $reason ?? self::contextReason(),
            'ip_address' => $request?->ip(),
            'user_agent' => $request ? mb_substr((string) $request->userAgent(), 0, 512) : null,
            'created_at' => now(),
        ]);
    }

    /**
     * Catat perubahan penugasan role user (pivot tidak memicu event
     * model). Selalu tercatat, termasuk oleh super admin.
     *
     * @param  array<int, string>  $oldRoles
     * @param  array<int, string>  $newRoles
     */
    public static function recordRoleAssignment(User $user, array $oldRoles, array $newRoles, ?string $reason = null): void
    {
        sort($oldRoles);
        sort($newRoles);

        if ($oldRoles === $newRoles) {
            return;
        }

        self::record(
            'role_assigned',
            $user,
            self::labelOf($user),
            ['roles' => $oldRoles],
            ['roles' => $newRoles],
            $reason,
        );
    }

    /**
     * Catat perubahan permission sebuah role (pivot). Selalu tercatat,
     * termasuk oleh super admin.
     *
     * @param  array<int, string>  $oldPermissions
     * @param  array<int, string>  $newPermissions
     */
    public static function recordRolePermissions(Role $role, array $oldPermissions, array $newPermissions, ?string $reason = null): void
    {
        sort($oldPermissions);
        sort($newPermissions);

        if ($oldPermissions === $newPermissions) {
            return;
        }

        self::record(
            'role_permissions_changed',
            $role,
            self::labelOf($role),
            ['permissions' => $oldPermissions],
            ['permissions' => $newPermissions],
            $reason,
        );
    }

    private static function categoryOf(Model $model): string
    {
        return match (true) {
            in_array($model::class, self::SETTINGS_MODELS, true) => 'settings',
            in_array($model::class, self::ROLE_MODELS, true) => 'role',
            default => 'normal',
        };
    }

    private static function actorShouldBeRecorded(string $category): bool
    {
        $actor = Auth::user();

        if ($actor === null) {
            // Webhook/sistem di web tercatat; konsol (seeder, queue,
            // importer) tidak, agar tidak membanjiri log.
            return ! app()->runningInConsole();
        }

        if (! self::actorSnapshot($actor)['is_super_admin']) {
            return true;
        }

        return in_array($category, self::SUPER_ADMIN_CATEGORIES, true);
    }

    /** @return array{roles: string|null, is_super_admin: bool} */
    private static function actorSnapshot(User $actor): array
    {
        self::$actorCache ??= new \WeakMap;

        return self::$actorCache[$actor] ??= [
            'roles' => $actor->getRoleNames()->implode(', ') ?: null,
            'is_super_admin' => $actor->hasRole('super-admin'),
        ];
    }

    /** Untuk test: kosongkan cache aktor antar skenario. */
    public static function flushActorCache(): void
    {
        self::$actorCache = null;
    }

    private static function classifyEvent(string $event, string $category, array $changedFields): string
    {
        if ($event !== 'updated') {
            return $event;
        }

        if ($category === 'settings') {
            return 'settings_changed';
        }

        if ($category === 'role') {
            return 'role_changed';
        }

        if (in_array('status', $changedFields, true)) {
            return 'status_changed';
        }

        if (array_intersect($changedFields, self::PRICE_FIELDS) !== []) {
            return 'price_changed';
        }

        return 'updated';
    }

    /**
     * Buang field berisik/turunan model, samarkan rahasia, dan
     * normalkan nilai agar aman disimpan sebagai JSON.
     */
    private static function cleanValues(Model $model, ?array $values): array
    {
        if ($values === null) {
            return [];
        }

        $exclude = array_merge(self::IGNORED_FIELDS, $model->auditExclude ?? []);

        foreach ($exclude as $field) {
            unset($values[$field]);
        }

        return self::redact($values) ?? [];
    }

    /** Samarkan nilai field rahasia secara rekursif. */
    public static function redact(?array $values): ?array
    {
        if ($values === null) {
            return null;
        }

        foreach ($values as $key => $value) {
            if (is_string($key) && preg_match(self::SECRET_PATTERN, $key)) {
                $values[$key] = self::REDACTED;
            } elseif (is_array($value)) {
                $values[$key] = self::redact($value);
            } elseif ($value instanceof \DateTimeInterface) {
                $values[$key] = $value->format('Y-m-d H:i:s');
            } elseif (is_object($value)) {
                $values[$key] = (string) $value;
            }
        }

        return $values;
    }

    private static function reasonFor(Model $model): ?string
    {
        $context = self::contextReason();

        if ($context !== null) {
            return $context;
        }

        // Alasan yang sudah tersimpan di kolom model alur terkait.
        foreach (['cancellation_reason', 'auto_discount_override_reason', 'reason'] as $field) {
            $value = $model->getAttribute($field);

            if (is_string($value) && trim($value) !== '') {
                return trim($value);
            }
        }

        // Mutasi stok: alasan berupa kode + catatan bebas.
        $reasonCode = $model->getAttribute('reason_code');
        if (is_string($reasonCode) && $reasonCode !== '') {
            $notes = $model->getAttribute('notes');

            return is_string($notes) && trim($notes) !== '' ? $reasonCode.': '.trim($notes) : $reasonCode;
        }

        // Field alasan yang sudah ada di alur koreksi/retur/batal
        // (tersimpan di meta/deskripsi, bukan kolom model).
        if (app()->bound('request')) {
            foreach (['audit_reason', 'reason'] as $key) {
                $requestReason = request()->input($key);

                if (is_string($requestReason) && trim($requestReason) !== '') {
                    return trim($requestReason);
                }
            }
        }

        return null;
    }

    private static function contextReason(): ?string
    {
        for ($i = count(self::$reasonStack) - 1; $i >= 0; $i--) {
            if (self::$reasonStack[$i] !== null) {
                return self::$reasonStack[$i];
            }
        }

        return null;
    }

    /** Label manusiawi data yang berubah, snapshot saat peristiwa. */
    public static function labelOf(Model $model): string
    {
        if (method_exists($model, 'auditLabel')) {
            return $model->auditLabel();
        }

        $name = $model->getAttribute('name')
            ?? $model->getAttribute('title')
            ?? $model->getAttribute('order_number')
            ?? $model->getAttribute('sale_number')
            ?? $model->getAttribute('purchase_number')
            ?? $model->getAttribute('plate_number')
            ?? $model->getAttribute('code')
            ?? $model->getAttribute('email');

        $base = class_basename($model).' #'.$model->getKey();

        return $name ? $base.': '.$name : $base;
    }
}
