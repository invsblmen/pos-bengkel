<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Mechanic;
use App\Events\MechanicCreated;
use App\Events\MechanicUpdated;
use App\Events\MechanicDeleted;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class MechanicController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    // Tarif dan komisi hanya manajerial (keputusan Dany 2026-12-16):
    // pemegang reports-access (laporan gaji) atau super-admin.
    private function canViewManagerial(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->can('reports-access') || $user->isSuperAdmin());
    }

    public function index(Request $request)
    {
        $filters = [
            'q' => trim((string) $request->query('q', '')),
            'status' => in_array($request->query('status'), ['active', 'inactive', 'on_leave'], true)
                ? $request->query('status') : 'all',
            'sort' => in_array($request->query('sort'), ['name-asc', 'name-desc', 'latest'], true)
                ? $request->query('sort') : 'name-asc',
        ];
        $perPage = in_array((int) $request->query('per_page'), [10, 15, 25, 50], true)
            ? (int) $request->query('per_page') : 15;
        $managerial = $this->canViewManagerial($request);

        $base = Mechanic::query();
        if ($filters['q'] !== '') {
            $q = $filters['q'];
            $base->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhere('phone', 'like', "%{$q}%")
                    ->orWhere('employee_number', 'like', "%{$q}%")
                    ->orWhere('source_code', 'like', "%{$q}%");
            });
        }

        // Ringkasan atas seluruh hasil pencarian, bukan halaman
        // berjalan; status tidak ikut menyaring agar tile tetap berarti.
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('status', 'active')->count(),
            'inactive' => (clone $base)->where('status', 'inactive')->count(),
            'on_leave' => (clone $base)->where('status', 'on_leave')->count(),
        ];

        $query = clone $base;
        if ($filters['status'] !== 'all') {
            $query->where('status', $filters['status']);
        }
        match ($filters['sort']) {
            'name-desc' => $query->orderByDesc('name'),
            'latest' => $query->orderByDesc('created_at')->orderByDesc('id'),
            default => $query->orderBy('name'),
        };

        $mechanics = $query->paginate($perPage)->withQueryString();
        // Payload ramping; tarif/komisi tidak dikirim ke non-manajerial.
        $mechanics->transform(fn (Mechanic $mechanic) => array_merge([
            'id' => $mechanic->id,
            'name' => $mechanic->name,
            'phone' => $mechanic->phone,
            'employee_number' => $mechanic->employee_number,
            'source_code' => $mechanic->source_code,
            'notes' => $mechanic->notes,
            'status' => $mechanic->status ?: 'active',
        ], $managerial ? [
            'hourly_rate' => $mechanic->hourly_rate,
            'commission_percentage' => $mechanic->commission_percentage !== null
                ? (float) $mechanic->commission_percentage : null,
        ] : []));

        return Inertia::render('Dashboard/Mechanics/Index', [
            'mechanics' => $mechanics,
            'summary' => $summary,
            'filters' => $filters + ['per_page' => $perPage],
        ]);
    }

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:active,inactive',
        ]);
        $mechanic = Mechanic::findOrFail($id);
        $mechanic->update(['status' => $validated['status']]);

        return $this->jsonOrRedirect(null, [], $validated['status'] === 'active'
            ? 'Mekanik diaktifkan kembali.'
            : 'Mekanik dinonaktifkan. Riwayat dan laporan gaji tetap utuh.');
    }

    public function create(Request $request)
    {
        return Inertia::render('Dashboard/Mechanics/Create', [
            'canViewManagerial' => $this->canViewManagerial($request),
        ]);
    }

    public function edit(Request $request, $id)
    {
        $mechanic = Mechanic::findOrFail($id);

        return Inertia::render('Dashboard/Mechanics/Edit', [
            // Tarif/komisi tidak dikirim ke non-manajerial, jadi
            // form editnya tidak pernah memuat angka itu.
            'mechanic' => $this->mechanicPayload($request, $mechanic),
            'canViewManagerial' => $this->canViewManagerial($request),
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validateMechanic($request);
        $this->assertNoDuplicate($data, null, !empty($data['confirm_duplicate']));
        unset($data['confirm_duplicate']);
        if (!$this->canViewManagerial($request)) {
            unset($data['hourly_rate'], $data['commission_percentage']);
        }
        $mechanic = Mechanic::create($data);

        $this->dispatchBroadcastSafely(
            fn () => event(new MechanicCreated([
                'id' => $mechanic->id,
                'name' => $mechanic->name,
                'phone' => $mechanic->phone,
                'employee_number' => $mechanic->employee_number,
                'notes' => $mechanic->notes,
            ])),
            'MechanicCreated'
        );

        return $this->jsonOrRedirect('mechanics.index', [], 'Mekanik berhasil ditambahkan.', ['mechanic' => $this->mechanicPayload($request, $mechanic)]);
    }

    public function update(Request $request, $id)
    {
        $mechanic = Mechanic::findOrFail($id);

        $data = $this->validateMechanic($request, $mechanic->id);
        $this->assertNoDuplicate($data, $mechanic->id, !empty($data['confirm_duplicate']));
        unset($data['confirm_duplicate']);
        // Non-manajerial tidak melihat tarif/komisi, jadi kiriman
        // kosong atau paksa dari formnya tidak boleh mengubah nilai.
        if (!$this->canViewManagerial($request)) {
            unset($data['hourly_rate'], $data['commission_percentage']);
        }
        $mechanic->update($data);

        $this->dispatchBroadcastSafely(
            fn () => event(new MechanicUpdated([
                'id' => $mechanic->id,
                'name' => $mechanic->name,
                'phone' => $mechanic->phone,
                'employee_number' => $mechanic->employee_number,
                'notes' => $mechanic->notes,
            ])),
            'MechanicUpdated'
        );

        return $this->jsonOrRedirect('mechanics.index', [], 'Mekanik berhasil diperbarui.', ['mechanic' => $this->mechanicPayload($request, $mechanic)]);
    }

    private function validateMechanic(Request $request, ?int $ignoreId = null): array
    {
        if (!$this->canViewManagerial($request)) {
            // Diabaikan utuh, termasuk bila kiriman paksa tidak valid.
            $request->merge(['hourly_rate' => null, 'commission_percentage' => null]);
        }
        // Normalisasi sebelum unik dicek: " mk 1 " dan "MK 1" sama.
        $request->merge([
            'source_code' => Mechanic::normalizeSourceCode($request->input('source_code')),
        ]);

        $data = $request->validate([
            'name' => 'required|string|max:191',
            'phone' => ['nullable', 'string', 'max:50', 'regex:/^[0-9+\s\-()]+$/'],
            'employee_number' => 'nullable|string|max:50',
            'source_code' => ['nullable', 'string', 'max:50', \Illuminate\Validation\Rule::unique('mechanics', 'source_code')->ignore($ignoreId)],
            'notes' => 'nullable|string|max:1000',
            'hourly_rate' => 'nullable|integer|min:0',
            'commission_percentage' => 'nullable|numeric|min:0|max:100',
            'status' => 'nullable|in:active,inactive,on_leave',
            'confirm_duplicate' => 'nullable|boolean',
        ], [
            'name.required' => 'Nama mekanik wajib diisi.',
            'name.max' => 'Nama mekanik maksimal 191 karakter.',
            'phone.regex' => 'Nomor telepon mekanik hanya boleh berisi angka, spasi, tanda +, -, dan kurung.',
            'phone.max' => 'Nomor telepon mekanik maksimal 50 karakter.',
            'employee_number.max' => 'No. pegawai mekanik maksimal 50 karakter.',
            'source_code.max' => 'Kode sumber mekanik maksimal 50 karakter.',
            'source_code.unique' => 'Kode sumber ini sudah dipakai mekanik lain. Periksa kode mekanik historisnya, atau kosongkan bila belum pasti.',
            'notes.max' => 'Catatan mekanik maksimal 1000 karakter.',
            'hourly_rate.integer' => 'Tarif per jam mekanik harus berupa angka rupiah utuh.',
            'hourly_rate.min' => 'Tarif per jam mekanik tidak boleh negatif.',
            'commission_percentage.numeric' => 'Komisi mekanik harus berupa angka persen.',
            'commission_percentage.min' => 'Komisi mekanik minimal 0%.',
            'commission_percentage.max' => 'Komisi mekanik maksimal 100%.',
            'status.in' => 'Status mekanik harus Aktif, Nonaktif, atau Cuti.',
        ]);

        $data['name'] = trim(preg_replace('/\s+/', ' ', $data['name']));
        foreach (['phone', 'employee_number', 'notes'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = trim($data[$field]) ?: null;
            }
        }
        $data['status'] = $data['status'] ?? 'active';

        return $data;
    }

    // Nama atau telepon sama diperingatkan seperti jasa/supplier:
    // tersimpan hanya sesudah konfirmasi sadar, bukan ditolak keras.
    // Edit diri sendiri tidak memperingatkan.
    private function assertNoDuplicate(array $data, ?int $ignoreId, bool $confirmed): void
    {
        if ($confirmed) {
            return;
        }

        $normalizeName = fn ($value) => mb_strtolower(trim(preg_replace('/\s+/', ' ', (string) $value)));
        $normalizePhone = function ($value) {
            $digits = preg_replace('/\D+/', '', (string) $value);

            return str_starts_with($digits, '62') ? '0' . substr($digits, 2) : $digits;
        };
        $name = $normalizeName($data['name']);
        $phone = $normalizePhone($data['phone'] ?? '');

        $others = Mechanic::query()
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->get(['id', 'name', 'phone', 'status']);

        $sameName = $others->first(fn (Mechanic $other) => $normalizeName($other->name) === $name);
        if ($sameName) {
            $status = $sameName->status === 'inactive' ? 'nonaktif' : ($sameName->status === 'on_leave' ? 'cuti' : 'aktif');
            throw \Illuminate\Validation\ValidationException::withMessages([
                'duplicate_name' => "Sudah ada mekanik bernama \"{$sameName->name}\" ({$status}). Tetap simpan sebagai mekanik terpisah?",
            ]);
        }

        if ($phone !== '') {
            $samePhone = $others->first(fn (Mechanic $other) => $normalizePhone($other->phone) === $phone);
            if ($samePhone) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'duplicate_phone' => "Nomor telepon ini sudah dipakai mekanik \"{$samePhone->name}\". Tetap simpan sebagai mekanik terpisah?",
                ]);
            }
        }
    }

    private function mechanicPayload(Request $request, Mechanic $mechanic): array
    {
        $payload = $mechanic->only(['id', 'name', 'phone', 'employee_number', 'source_code', 'notes', 'status']);
        if ($this->canViewManagerial($request)) {
            $payload['hourly_rate'] = $mechanic->hourly_rate;
            $payload['commission_percentage'] = $mechanic->commission_percentage !== null
                ? (float) $mechanic->commission_percentage : null;
        }

        return $payload;
    }

    public function destroy(Request $request, $id)
    {
        $mechanic = Mechanic::findOrFail($id);

        $orderCount = $mechanic->serviceOrders()->count();
        $appointmentCount = $mechanic->appointments()->count();
        $incentiveCount = $mechanic->serviceIncentives()->count();
        if ($orderCount + $appointmentCount + $incentiveCount > 0) {
            $parts = [];
            if ($orderCount > 0) $parts[] = "{$orderCount} order service";
            if ($appointmentCount > 0) $parts[] = "{$appointmentCount} appointment";
            if ($incentiveCount > 0) $parts[] = "{$incentiveCount} insentif jasa khusus";
            throw \Illuminate\Validation\ValidationException::withMessages([
                'mechanic' => ['Mekanik tidak bisa dihapus karena sudah dipakai pada ' . implode(', ', $parts) . '. Nonaktifkan mekanik ini agar riwayat dan laporan gaji tetap utuh.'],
            ]);
        }

        $mechanicId = $mechanic->id;
        $mechanic->delete();

        $this->dispatchBroadcastSafely(
            fn () => event(new MechanicDeleted($mechanicId)),
            'MechanicDeleted'
        );

        return $this->jsonOrRedirect(null, [], 'Mekanik berhasil dihapus.');
    }
}
