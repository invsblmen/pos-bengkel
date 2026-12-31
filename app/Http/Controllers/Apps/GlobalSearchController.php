<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Part;
use App\Models\ServiceOrder;
use App\Models\Vehicle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Pencarian global Cmd+K: satu kata kunci untuk order, kendaraan,
// pelanggan, dan sparepart. Rute hanya mensyaratkan login; setiap
// kelompok hasil digerbang permission modulnya di sini, jadi pengguna
// tanpa hak modul tidak menerima kelompok itu sama sekali. Hasil
// selalu terbatas per kelompok dan tidak memuat field sensitif
// (nomor identitas, harga modal).
class GlobalSearchController extends Controller
{
    private const LIMIT_PER_GROUP = 5;

    private const STATUS_LABELS = [
        ServiceOrder::STATUS_PENDING => 'Menunggu',
        ServiceOrder::STATUS_IN_PROGRESS => 'Dikerjakan',
        ServiceOrder::STATUS_READY_TO_PICKUP => 'Siap Diambil',
        ServiceOrder::STATUS_COMPLETED => 'Selesai',
        ServiceOrder::STATUS_CANCELLED => 'Batal',
    ];

    public function __invoke(Request $request)
    {
        $validated = $request->validate([
            'q' => 'nullable|string|max:100',
        ]);
        $q = trim((string) ($validated['q'] ?? ''));
        if (mb_strlen($q) < 2) {
            return $this->ok(['groups' => []]);
        }

        $user = $request->user();
        $can = fn (string $permission) => $user->isSuperAdmin() || $user->can($permission);

        $groups = [];
        if ($can('service-orders-access')) {
            $groups[] = $this->group('orders', 'Order Service', $this->orders($q));
        }
        if ($can('vehicles-access')) {
            $groups[] = $this->group('vehicles', 'Kendaraan', $this->vehicles($q));
        }
        if ($can('customers-access')) {
            $groups[] = $this->group('customers', 'Pelanggan', $this->customers($q));
        }
        if ($can('parts-access')) {
            $groups[] = $this->group('parts', 'Sparepart', $this->parts($q));
        }

        // Kelompok kosong tidak dikirim agar palet tidak menampilkan
        // judul tanpa isi; kelompok tanpa permission tidak pernah
        // masuk daftar di atas.
        $groups = array_values(array_filter($groups, fn ($group) => $group['items'] !== []));

        return $this->ok(['groups' => $groups]);
    }

    private function orders(string $q): array
    {
        $like = '%' . $this->escapeLike($q) . '%';
        $codeLike = '%' . $this->escapeLike($this->normalizeCode($q)) . '%';

        // UNION cabang terindeks, bukan OR lintas kolom yang memindai
        // 169 ribu order. Tiap cabang mengambil kandidat terbaru
        // secukupnya, gabungannya diurutkan terbaru.
        // Tanpa deleted_at di cabang (query luar menyaring soft
        // delete) agar MariaDB tidak memilih indeks penutup lebar.
        $branch = fn () => DB::table('service_orders')
            ->orderByDesc('id')->limit(20)->select('id');
        $candidates = $branch()->where('order_number_normalized', 'like', $codeLike)
            ->unionAll($branch()->whereIn('vehicle_id',
                Vehicle::query()->where('plate_normalized', 'like', $codeLike)->select('id')))
            ->unionAll($branch()->whereIn('customer_id',
                Customer::query()->where('name', 'like', $like)->select('id')));
        $ids = DB::query()->fromSub($candidates, 'candidates')
            ->orderByDesc('id')->limit(self::LIMIT_PER_GROUP)->pluck('id');

        return ServiceOrder::query()
            ->with(['customer:id,name', 'vehicle:id,plate_number,brand,model'])
            ->whereIn('id', $ids)
            ->orderByDesc('id')
            ->get(['id', 'order_number', 'customer_id', 'vehicle_id', 'status'])
            ->map(fn (ServiceOrder $order) => [
                'id' => $order->id,
                'label' => $order->order_number,
                'subtitle' => collect([
                    $order->vehicle?->formatted_plate_number,
                    $order->customer?->name,
                    self::STATUS_LABELS[$order->status] ?? $order->status,
                ])->filter()->implode(' · '),
                'url' => route('service-orders.show', $order->id),
            ])
            ->all();
    }

    private function vehicles(string $q): array
    {
        $like = '%' . $this->escapeLike($q) . '%';
        $codeLike = '%' . $this->escapeLike($this->normalizeCode($q)) . '%';

        return Vehicle::query()
            ->with(['customer:id,name'])
            ->where(function ($query) use ($like, $codeLike) {
                $query->where('plate_normalized', 'like', $codeLike)
                    ->orWhere('brand', 'like', $like)
                    ->orWhere('model', 'like', $like)
                    ->orWhereIn('customer_id', Customer::query()->where('name', 'like', $like)->select('id'));
            })
            ->orderBy('plate_number')
            ->limit(self::LIMIT_PER_GROUP)
            ->get(['id', 'customer_id', 'plate_number', 'brand', 'model'])
            ->map(fn (Vehicle $vehicle) => [
                'id' => $vehicle->id,
                'label' => $vehicle->formatted_plate_number,
                'subtitle' => collect([
                    trim("{$vehicle->brand} {$vehicle->model}"),
                    $vehicle->customer?->name,
                ])->filter()->implode(' · '),
                'url' => route('vehicles.show', $vehicle->id),
            ])
            ->all();
    }

    private function customers(string $q): array
    {
        $like = '%' . $this->escapeLike($q) . '%';
        // Cocokkan digit telepon hanya bila kata kunci memang angka,
        // agar pencarian plat "AG 1234" tidak menyeret pelanggan
        // yang nomornya kebetulan mengandung 1234.
        $digits = preg_match('/[A-Za-z]/', $q) ? '' : (preg_replace('/\D/', '', $q) ?? '');

        return Customer::query()
            ->where(function ($query) use ($like, $digits) {
                $query->where('name', 'like', $like)
                    ->orWhere('phone', 'like', $like);
                if ($digits !== '') {
                    $query->orWhereRaw(
                        "REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), '-', ''), ' ', ''), '.', '') like ?",
                        ['%' . $digits . '%']
                    );
                }
            })
            ->orderBy('name')
            ->limit(self::LIMIT_PER_GROUP)
            ->get(['id', 'name', 'phone'])
            ->map(fn (Customer $customer) => [
                'id' => $customer->id,
                'label' => $customer->name,
                'subtitle' => $customer->phone,
                'url' => route('customers.show', $customer->id),
            ])
            ->all();
    }

    private function parts(string $q): array
    {
        $like = '%' . $this->escapeLike($q) . '%';
        $code = $this->normalizeCode($q);
        $codeLike = '%' . $this->escapeLike($code) . '%';

        return Part::query()
            ->where(function ($query) use ($like, $code, $codeLike) {
                $query->where('name', 'like', $like)
                    ->orWhere('barcode', 'like', $like)
                    ->orWhereHas('aliases', fn ($alias) => $alias->where('alias', 'like', $like));
                if ($code !== '') {
                    foreach (['part_number', 'local_code'] as $column) {
                        $query->orWhereRaw($this->normalizedColumn($column) . ' like ?', [$codeLike]);
                    }
                }
            })
            ->orderByRaw('CASE WHEN stock > 0 THEN 0 ELSE 1 END')
            ->orderBy('name')
            ->limit(self::LIMIT_PER_GROUP)
            ->get(['id', 'part_number', 'local_code', 'name', 'stock'])
            ->map(fn (Part $part) => [
                'id' => $part->id,
                'label' => $part->name,
                'subtitle' => collect([
                    $part->displayCode(),
                    'Stok ' . (int) $part->stock,
                ])->filter()->implode(' · '),
                'url' => route('parts.show', $part->id),
            ])
            ->all();
    }

    private function group(string $key, string $label, array $items): array
    {
        return ['key' => $key, 'label' => $label, 'items' => $items];
    }

    // Kode dan plat toleran strip, spasi, dan titik, sama seperti
    // pencarian katalog: AG3912CH menemukan AG 3912 CH.
    private function normalizeCode(string $value): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $value) ?? '');
    }

    private function normalizedColumn(string $column): string
    {
        return "UPPER(REPLACE(REPLACE(REPLACE(COALESCE({$column}, ''), '-', ''), ' ', ''), '.', ''))";
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    private function ok(array $data)
    {
        return response()->json(['success' => true, 'data' => $data]);
    }
}
