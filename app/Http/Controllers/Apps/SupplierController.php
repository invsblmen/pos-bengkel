<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Events\SupplierCreated;
use App\Events\SupplierUpdated;
use App\Events\SupplierDeleted;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class SupplierController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    // Utang per supplier dilihat pengelola pembelian termasuk kasir
    // sparepart (keputusan Dany 2026-12-31) dan manajerial laporan;
    // master supplier saja tidak membuka utangnya.
    private function canViewManagerial(Request $request): bool
    {
        $user = $request->user();

        return $user && ($user->can('part-purchases-access') || $user->can('reports-access') || $user->isSuperAdmin());
    }

    public function index(Request $request)
    {
        $filters = [
            'q' => trim((string) $request->query('q', '')),
            'status' => in_array($request->query('status'), ['active', 'inactive'], true)
                ? $request->query('status') : 'all',
            'sort' => in_array($request->query('sort'), ['name-asc', 'name-desc', 'latest'], true)
                ? $request->query('sort') : 'name-asc',
        ];
        $perPage = in_array((int) $request->query('per_page'), [10, 15, 25, 50], true)
            ? (int) $request->query('per_page') : 15;
        $managerial = $this->canViewManagerial($request);

        $base = Supplier::query();
        if ($filters['q'] !== '') {
            $q = $filters['q'];
            $base->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhere('phone', 'like', "%{$q}%")
                    ->orWhere('email', 'like', "%{$q}%")
                    ->orWhere('contact_person', 'like', "%{$q}%")
                    ->orWhere('address', 'like', "%{$q}%");
            });
        }

        // Ringkasan atas seluruh hasil pencarian, bukan halaman berjalan.
        $summary = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('is_active', true)->count(),
            'inactive' => (clone $base)->where('is_active', false)->count(),
        ];

        $query = clone $base;
        if ($filters['status'] !== 'all') {
            $query->where('is_active', $filters['status'] === 'active');
        }
        match ($filters['sort']) {
            'name-desc' => $query->orderByDesc('name'),
            'latest' => $query->orderByDesc('created_at')->orderByDesc('id'),
            default => $query->orderBy('name'),
        };
        if ($managerial) {
            $debt = \App\Models\PartPurchase::supplierDebtExpression('part_purchases');
            $query->addSelect(['debt_amount' => \App\Models\PartPurchase::query()
                ->selectRaw("COALESCE(SUM({$debt}), 0)")
                ->whereColumn('part_purchases.supplier_id', 'suppliers.id')
                ->where('part_purchases.status', '!=', 'cancelled')]);
        }

        $suppliers = $query->paginate($perPage)->withQueryString();
        $suppliers->transform(fn (Supplier $supplier) => array_merge([
            'id' => $supplier->id,
            'name' => $supplier->name,
            'phone' => $supplier->phone,
            'email' => $supplier->email,
            'address' => $supplier->address,
            'contact_person' => $supplier->contact_person,
            'is_active' => (bool) $supplier->is_active,
        ], $managerial ? ['debt_amount' => (int) round((float) ($supplier->debt_amount ?? 0))] : []));

        return inertia('Dashboard/Suppliers/Index', [
            'suppliers' => $suppliers,
            'summary' => $summary,
            'filters' => $filters + ['per_page' => $perPage],
        ]);
    }

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'is_active' => 'required|boolean',
        ]);
        $supplier = Supplier::findOrFail($id);
        $supplier->update(['is_active' => $validated['is_active']]);

        return $this->jsonOrRedirect(null, [], $validated['is_active']
            ? 'Supplier diaktifkan kembali.'
            : 'Supplier dinonaktifkan. Riwayat pembelian tetap utuh.');
    }

    public function create()
    {
        return inertia('Dashboard/Suppliers/Create');
    }

    public function show(Request $request, $id)
    {
        $supplier = Supplier::findOrFail($id);
        $managerial = $this->canViewManagerial($request);

        $payload = [
            'supplier' => $supplier->only([
                'id', 'name', 'phone', 'email', 'address', 'contact_person', 'is_active',
            ]),
            'supplied_parts_count' => $supplier->suppliedParts()->count(),
            'can_view_managerial' => $managerial,
        ];

        if ($managerial) {
            $debtExpression = \App\Models\PartPurchase::supplierDebtExpression();
            $debts = $supplier->partPurchases()
                ->with('details')
                ->where('status', '!=', 'cancelled')
                ->whereRaw("{$debtExpression} > 0")
                ->orderByRaw('CASE WHEN due_date IS NULL THEN 1 ELSE 0 END')
                ->orderBy('due_date')
                ->orderBy('purchase_date')
                ->limit(100)
                ->get();
            $payload['debts'] = $debts->map(fn ($purchase) => [
                'id' => $purchase->id,
                'purchase_number' => $purchase->purchase_number,
                'purchase_date' => optional($purchase->purchase_date)->format('Y-m-d'),
                'due_date' => optional($purchase->due_date)->format('Y-m-d'),
                'is_overdue' => $purchase->due_date && $purchase->due_date->lt(now('Asia/Jakarta')->startOfDay()),
                'status' => $purchase->receivingState(),
                'total_amount' => (int) ($purchase->grand_total ?? $purchase->total_amount ?? 0),
                'received_amount' => $purchase->receivedAmount(),
                'paid_amount' => (int) $purchase->paid_amount,
                'remaining_amount' => $purchase->supplierDebtAmount(),
            ])->all();
            $payload['debt_total'] = (int) round((float) $supplier->partPurchases()
                ->where('status', '!=', 'cancelled')
                ->whereRaw("{$debtExpression} > 0")
                ->sum(\Illuminate\Support\Facades\DB::raw($debtExpression)));
        }

        return inertia('Dashboard/Suppliers/Show', $payload);
    }

    public function store(Request $request)
    {
        $data = $this->validateSupplier($request);
        $this->assertNoDuplicateName($data['name'], null, !empty($data['confirm_duplicate']));
        unset($data['confirm_duplicate']);

        $supplier = Supplier::create($data);

        $this->dispatchBroadcastSafely(
            fn () => event(new SupplierCreated([
                'id' => $supplier->id,
                'name' => $supplier->name,
                'phone' => $supplier->phone,
                'email' => $supplier->email,
                'address' => $supplier->address,
                'contact_person' => $supplier->contact_person,
            ])),
            'SupplierCreated'
        );

        return $this->jsonOrRedirect('suppliers.index', [], 'Supplier berhasil ditambahkan.', ['supplier' => $supplier]);
    }

    public function edit($id)
    {
        $supplier = Supplier::findOrFail($id);

        return inertia('Dashboard/Suppliers/Edit', [
            'supplier' => $supplier->only([
                'id', 'name', 'phone', 'email', 'address', 'contact_person', 'is_active',
            ]),
        ]);
    }

    public function update(Request $request, $id)
    {
        $supplier = Supplier::findOrFail($id);

        $data = $this->validateSupplier($request);
        // Edit diri sendiri tidak memperingatkan nama sama.
        $this->assertNoDuplicateName($data['name'], $supplier->id, !empty($data['confirm_duplicate']));
        unset($data['confirm_duplicate']);

        $supplier->update($data);

        $this->dispatchBroadcastSafely(
            fn () => event(new SupplierUpdated([
                'id' => $supplier->id,
                'name' => $supplier->name,
                'phone' => $supplier->phone,
                'email' => $supplier->email,
                'address' => $supplier->address,
                'contact_person' => $supplier->contact_person,
            ])),
            'SupplierUpdated'
        );

        return $this->jsonOrRedirect('suppliers.index', [], 'Supplier berhasil diperbarui.', ['supplier' => $supplier]);
    }

    public function destroy(Request $request, $id)
    {
        $supplier = Supplier::findOrFail($id);

        $purchaseCount = $supplier->partPurchases()->count();
        $poCount = $supplier->partPurchaseOrders()->count();
        $partCount = $supplier->parts()->count();
        $suppliedPartCount = $supplier->suppliedParts()->count();
        $movementCount = \Illuminate\Support\Facades\DB::table('part_stock_movements')
            ->where('supplier_id', $supplier->id)->count();
        if ($purchaseCount + $poCount + $partCount + $suppliedPartCount + $movementCount > 0) {
            $debt = (int) $supplier->partPurchases()
                ->where('status', '!=', 'cancelled')
                ->where('remaining_amount', '>', 0)
                ->sum('remaining_amount');
            $parts = [];
            if ($purchaseCount > 0) $parts[] = "{$purchaseCount} riwayat pembelian";
            if ($poCount > 0) $parts[] = "{$poCount} purchase order";
            if ($partCount > 0) $parts[] = "{$partCount} sparepart utama";
            if ($suppliedPartCount > $partCount) $parts[] = ($suppliedPartCount - $partCount) . ' sparepart alternatif';
            if ($movementCount > 0) $parts[] = "{$movementCount} mutasi stok";
            $message = 'Supplier tidak bisa dihapus karena sudah dipakai pada ' . implode(', ', $parts);
            $message .= $debt > 0 && $this->canViewManagerial($request)
                ? ' dan utang belum lunas sebesar Rp' . number_format($debt, 0, ',', '.') . '. Nonaktifkan supplier ini agar riwayat tetap utuh.'
                : '. Nonaktifkan supplier ini agar riwayat tetap utuh.';

            throw \Illuminate\Validation\ValidationException::withMessages([
                'supplier' => [$message],
            ]);
        }

        $supplierId = $supplier->id;
        $supplier->delete();

        $this->dispatchBroadcastSafely(
            fn () => event(new SupplierDeleted($supplierId)),
            'SupplierDeleted'
        );

        return $this->jsonOrRedirect(null, [], 'Supplier berhasil dihapus.');
    }

    /**
     * Tambah supplier cepat dari transaksi pembelian atau form part.
     * Nama sama persis (tidak peka huruf dan spasi berlebih)
     * diperingatkan seperti jasa: tersimpan hanya sesudah konfirmasi
     * sadar, bukan ditolak keras.
     */
    public function storeAjax(Request $request)
    {
        $validated = $this->validateSupplier($request, false);
        $this->assertNoDuplicateName($validated['name'], null, !empty($validated['confirm_duplicate']));
        unset($validated['confirm_duplicate'], $validated['is_active']);

        $supplier = Supplier::create($validated);
        $payload = [
            'id' => $supplier->id,
            'name' => $supplier->name,
            'contact_person' => $supplier->contact_person,
            'phone' => $supplier->phone,
            'email' => $supplier->email,
            'address' => $supplier->address,
        ];

        return response()->json([
            'success' => true,
            'message' => 'Supplier berhasil ditambahkan.',
            'data' => ['supplier' => $payload],
            'supplier' => $payload,
        ]);
    }

    private function validateSupplier(Request $request, bool $withStatus = true): array
    {
        $rules = [
            'name' => 'required|string|max:255',
            'phone' => ['nullable', 'string', 'max:50', 'regex:/^[0-9+\s\-()]+$/'],
            'email' => 'nullable|email|max:255',
            'address' => 'nullable|string|max:1000',
            'contact_person' => 'nullable|string|max:255',
            'confirm_duplicate' => 'nullable|boolean',
        ];
        if ($withStatus) {
            $rules['is_active'] = 'nullable|boolean';
        }

        $data = $request->validate($rules, [
            'name.required' => 'Nama supplier wajib diisi.',
            'name.max' => 'Nama supplier maksimal 255 karakter.',
            'phone.regex' => 'Nomor telepon supplier hanya boleh berisi angka, spasi, tanda +, -, dan kurung.',
            'phone.max' => 'Nomor telepon supplier maksimal 50 karakter.',
            'email.email' => 'Email supplier tidak valid. Contoh: nama@perusahaan.com.',
            'email.max' => 'Email supplier maksimal 255 karakter.',
            'address.max' => 'Alamat supplier maksimal 1000 karakter.',
            'contact_person.max' => 'Nama kontak supplier maksimal 255 karakter.',
            'is_active.boolean' => 'Status supplier harus Aktif atau Nonaktif.',
        ]);

        $data['name'] = trim(preg_replace('/\s+/', ' ', $data['name']));
        foreach (['phone', 'email', 'address', 'contact_person'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = trim($data[$field]) ?: null;
            }
        }
        if ($withStatus) {
            $data['is_active'] = $data['is_active'] ?? true;
        }

        return $data;
    }

    // Nama sama persis (tidak peka huruf dan spasi berlebih)
    // diperingatkan di master dan tambah cepat: tersimpan hanya
    // sesudah konfirmasi sadar, bukan ditolak keras.
    private function assertNoDuplicateName(string $name, ?int $ignoreId, bool $confirmed): void
    {
        if ($confirmed) {
            return;
        }

        $needle = mb_strtolower(trim(preg_replace('/\s+/', ' ', $name)));
        $duplicate = Supplier::query()
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->get(['id', 'name', 'is_active'])
            ->first(fn (Supplier $other) => mb_strtolower(trim(preg_replace('/\s+/', ' ', $other->name))) === $needle);
        if ($duplicate) {
            $status = $duplicate->is_active === false ? 'nonaktif' : 'aktif';
            throw \Illuminate\Validation\ValidationException::withMessages([
                'duplicate_name' => "Sudah ada supplier bernama \"{$duplicate->name}\" ({$status}). Tetap simpan sebagai supplier terpisah?",
            ]);
        }
    }
}
