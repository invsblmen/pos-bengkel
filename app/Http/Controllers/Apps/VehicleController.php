<?php

namespace App\Http\Controllers\Apps;

use App\Events\VehicleCreated;
use App\Events\VehicleUpdated;
use App\Events\VehicleDeleted;
use App\Http\Controllers\Controller;
use App\Models\Vehicle;
use App\Models\Customer;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class VehicleController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function index(Request $request)
    {
        $sortBy = $request->input('sort_by', 'created_at');
        $sortDirection = $request->input('sort_direction', 'desc');
        $perPage = $request->input('per_page', 8);
        $search = $request->input('search');
        $brand = $request->input('brand');
        $year = $request->input('year');
        $transmission = $request->input('transmission');
        $serviceStatus = $request->input('service_status');

        $vehicles = Vehicle::with(['customer', 'vehicleType'])
            ->when($search, function ($query) use ($search) {
                $query->where('plate_number', 'like', '%' . $search . '%')
                    ->orWhere('brand', 'like', '%' . $search . '%')
                    ->orWhere('model', 'like', '%' . $search . '%')
                    ->orWhereHas('customer', function ($q) use ($search) {
                        $q->where('name', 'like', '%' . $search . '%');
                    });
            })
            ->when($brand, function ($query) use ($brand) {
                $query->where('brand', $brand);
            })
            ->when($year, function ($query) use ($year) {
                $query->where('year', $year);
            })
            ->when($transmission, function ($query) use ($transmission) {
                $query->where('transmission_type', $transmission);
            })
            ->orderBy($sortBy, $sortDirection)
            ->paginate($perPage)->withQueryString();

        // Tanggal servis halaman ini dalam dua query batch, bukan dua
        // query per kendaraan yang memuat seluruh riwayat ordernya.
        $serviceDates = $this->serviceDatesForVehicles(
            $vehicles->getCollection()->pluck('id')->all()
        );
        $vehicles->getCollection()->transform(function ($vehicle) use ($serviceDates) {
            $vehicle->last_service_date = $serviceDates[$vehicle->id]['last_service_date'] ?? null;
            $vehicle->next_service_date = $serviceDates[$vehicle->id]['next_service_date'] ?? null;
            return $vehicle;
        });

        // Filter by service status if needed
        if (request('service_status')) {
            $filtered = $vehicles->getCollection()->filter(function ($vehicle) {
                if (request('service_status') === 'serviced') {
                    return !empty($vehicle->last_service_date);
                } elseif (request('service_status') === 'never') {
                    return empty($vehicle->last_service_date);
                }
                return true;
            });

            $vehicles->setCollection($filtered->values());
        }

        // Stats whereHas memindai 56 ribu kendaraan x 169 ribu order dan
        // opsi filter distinct memindai tabel kendaraan; keduanya sama
        // untuk semua filter/peran, jadi cache 60 detik berkunci bulan
        // berjalan (stats this_month), pola cache agregat dashboard.
        // Isi cache array polos, bukan Collection (regresi PR #129).
        $statsAndOptions = Cache::remember(
            'vehicles:index-stats:' . now()->format('Y-m'),
            60,
            fn () => [
                'stats' => $this->vehicleStats(),
                'filterOptions' => [
                    'brands' => Vehicle::query()->whereNotNull('brand')->where('brand', '!=', '')
                        ->distinct()->orderBy('brand')->pluck('brand')->all(),
                    'years' => Vehicle::query()->whereNotNull('year')
                        ->distinct()->orderByDesc('year')->pluck('year')->all(),
                ],
            ]
        );

        $payload = [
            'vehicles' => $vehicles,
            'stats'    => $statsAndOptions['stats'],
            'filterOptions' => $statsAndOptions['filterOptions'],
            'filters' => [
                'search' => $search,
                'brand' => $brand,
                'year' => $year,
                'transmission' => $transmission,
                'service_status' => $serviceStatus,
                'sort_by' => $sortBy,
                'sort_direction' => $sortDirection,
                'per_page' => $perPage,
            ],
        ];

        return inertia('Dashboard/Vehicles/Index', $payload);
    }

    /** Kendaraan unik terlayani dari indeks order, bukan EXISTS per kendaraan. */
    private function vehicleStats(): array
    {
        $total = Vehicle::count();
        $serviced = (int) DB::table('service_orders')
            ->where('status', 'completed')->whereNull('deleted_at')
            ->whereNotNull('vehicle_id')->distinct()->count('vehicle_id');
        $thisMonth = (int) DB::table('service_orders')
            ->whereNull('deleted_at')->whereNotNull('vehicle_id')
            ->where('created_at', '>=', now()->startOfMonth())
            ->where('created_at', '<', now()->startOfMonth()->addMonth())
            ->distinct()->count('vehicle_id');

        return [
            'total' => $total,
            'serviced' => $serviced,
            'never_serviced' => max(0, $total - $serviced),
            'this_month' => $thisMonth,
        ];
    }

    public function create()
    {
        // Pemilik dicari ke server berbatas; memuat semua pelanggan
        // sebagai props meledak di data hasil impor.
        return inertia('Dashboard/Vehicles/Create', [
            'customers' => [],
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'plate_number' => 'required|string|max:20|unique:vehicles,plate_number|regex:/^[A-Z0-9]{1,20}$/i',
            'vehicle_type_id' => 'nullable|integer|exists:vehicle_types,id',
            'brand' => 'required_without:vehicle_type_id|nullable|string|max:100',
            'model' => 'required_without:vehicle_type_id|nullable|string|max:100',
            'year' => 'nullable|integer|min:1900|max:' . (date('Y') + 1),
            'color' => 'nullable|string|max:50',
            'engine_type' => 'nullable|string|max:100',
            'transmission_type' => 'nullable|in:manual,automatic,semi-automatic',
            'cylinder_volume' => 'nullable|integer|min:50|max:10000',
            'features' => 'nullable|array',
            'notes' => 'nullable|string',
            // STNK fields
            'chassis_number' => 'nullable|string|max:100',
            'engine_number' => 'nullable|string|max:100',
            'manufacture_year' => 'nullable|integer|min:1900|max:' . (date('Y') + 1),
            'registration_number' => 'nullable|string|max:100',
            'registration_date' => 'nullable|date',
            'stnk_expiry_date' => 'nullable|date',
            'previous_owner' => 'nullable|string|max:255',
        ], [
            'plate_number.regex' => 'Nomor plat hanya boleh berisi huruf dan angka (tanpa spasi).',
        ]);

        // Normalize plate number: remove all spaces and convert to uppercase
        $platNumber = preg_replace('/\s+/', '', strtoupper($request->plate_number));
        $vehicleType = $request->vehicle_type_id
            ? \App\Models\VehicleType::find($request->vehicle_type_id)
            : null;

        $vehicle = Vehicle::create([
            'customer_id' => $request->customer_id,
            'plate_number' => $platNumber,
            'vehicle_type_id' => $vehicleType?->id,
            'brand' => $request->brand ?: $vehicleType?->brand,
            'model' => $request->model ?: $vehicleType?->model,
            'year' => $request->year,
            'color' => $request->color,
            'engine_type' => $request->engine_type,
            'transmission_type' => $request->transmission_type,
            'cylinder_volume' => $request->cylinder_volume,
            'features' => $request->features,
            'notes' => $request->notes,
            // STNK fields
            'chassis_number' => $request->chassis_number,
            'engine_number' => $request->engine_number,
            'manufacture_year' => $request->manufacture_year,
            'registration_number' => $request->registration_number,
            'registration_date' => $request->registration_date,
            'stnk_expiry_date' => $request->stnk_expiry_date,
            'previous_owner' => $request->previous_owner,
        ]);

        $this->dispatchBroadcastSafely(
            fn () => event(new VehicleCreated([
                'id' => $vehicle->id,
                'customer_id' => $vehicle->customer_id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'year' => $vehicle->year,
                'color' => $vehicle->color,
            ])),
            'VehicleCreated'
        );

        $vehicle->load(['customer:id,name,phone', 'vehicleType:id,brand,model,variant']);

        return $this->jsonOrRedirect('vehicles.index', [], 'Kendaraan berhasil ditambahkan!', $vehicle);
    }

    public function edit($id)
    {
        $vehicle = Vehicle::with('vehicleType')->findOrFail($id);
        // Hanya pemilik terpilih yang dikirim; pilihan lain lewat
        // pencarian server berbatas.
        $customers = $vehicle->customer_id
            ? Customer::query()->whereKey($vehicle->customer_id)->get(['id', 'name', 'phone'])
            : collect();

        return inertia('Dashboard/Vehicles/Edit', [
            'vehicle' => $vehicle,
            'customers' => $customers,
        ]);
    }

    public function show($id)
    {
        $vehicle = Vehicle::with(['customer', 'ownershipHistories.previousCustomer:id,name,phone', 'ownershipHistories.newCustomer:id,name,phone', 'ownershipHistories.recordedBy:id,name', 'serviceOrders' => function ($q) {
            $q->with(['mechanic:id,name', 'details.service:id,title,price', 'details.part:id,name,sell_price'])
              ->orderByDesc('created_at');
        }])->findOrFail($id);

        $serviceOrders = $vehicle->serviceOrders->map(function ($order) {
            return [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status,
                'odometer_km' => $order->odometer_km,
                'total' => (int) ($order->total ?? 0),
                'labor_cost' => (int) ($order->labor_cost ?? 0),
                'material_cost' => (int) ($order->material_cost ?? 0),
                'created_at' => optional($order->created_at)->toDateTimeString(),
                'actual_finish_at' => optional($order->actual_finish_at)->toDateTimeString(),
                'estimated_finish_at' => optional($order->estimated_finish_at)->toDateTimeString(),
                'mechanic' => $order->mechanic ? [
                    'id' => $order->mechanic->id,
                    'name' => $order->mechanic->name,
                ] : null,
                'details' => $order->details->map(function ($detail) {
                    return [
                        'id' => $detail->id,
                        'qty' => $detail->qty,
                        'price' => (int) $detail->price,
                        'service' => $detail->service ? [
                            'id' => $detail->service->id,
                            'title' => $detail->service->title,
                            'price' => (int) $detail->service->price,
                        ] : null,
                        'part' => $detail->part ? [
                            'id' => $detail->part->id,
                            'name' => $detail->part->name,
                            'price' => (int) $detail->part->sell_price,
                        ] : null,
                    ];
                }),
            ];
        });

        // Calculate real-time data from service orders
        $calculatedData = $this->calculateVehicleDataFromOrders($vehicle);

        return inertia('Dashboard/Vehicles/Show', [
            'vehicle' => [
                'id' => $vehicle->id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'year' => $vehicle->year,
                'color' => $vehicle->color,
                'km' => $calculatedData['km'],
                'engine_type' => $vehicle->engine_type,
                'transmission_type' => $vehicle->transmission_type,
                'cylinder_volume' => $vehicle->cylinder_volume,
                'last_service_date' => $calculatedData['last_service_date'],
                'next_service_date' => $calculatedData['next_service_date'],
                'features' => is_array($vehicle->features) ? $vehicle->features : (is_string($vehicle->features) ? json_decode($vehicle->features, true) ?? [] : []),
                'notes' => $vehicle->notes,
                'customer' => $vehicle->customer ? [
                    'id' => $vehicle->customer->id,
                    'name' => $vehicle->customer->name,
                    'phone' => $vehicle->customer->phone,
                ] : null,
            ],
            'service_orders' => $serviceOrders,
            'ownership_histories' => $vehicle->ownershipHistories->map(fn ($history) => [
                'id' => $history->id,
                'transferred_on' => $history->transferred_on?->toDateString(),
                'previous_customer' => $history->previousCustomer ? [
                    'id' => $history->previousCustomer->id,
                    'name' => $history->previousCustomer->name,
                    'phone' => $history->previousCustomer->phone,
                ] : null,
                'new_customer' => $history->newCustomer ? [
                    'id' => $history->newCustomer->id,
                    'name' => $history->newCustomer->name,
                    'phone' => $history->newCustomer->phone,
                ] : null,
                'recorded_by' => $history->recordedBy ? [
                    'id' => $history->recordedBy->id,
                    'name' => $history->recordedBy->name,
                ] : null,
                'notes' => $history->notes,
                'created_at' => optional($history->created_at)->toDateTimeString(),
            ]),
        ]);
    }

    public function update(Request $request, $id)
    {
        $vehicle = Vehicle::findOrFail($id);

        $request->validate([
            'customer_id' => 'required|exists:customers,id',
            'plate_number' => 'required|string|max:20|unique:vehicles,plate_number,' . $id . '|regex:/^[A-Z0-9]{1,20}$/i',
            'vehicle_type_id' => 'nullable|integer|exists:vehicle_types,id',
            'brand' => 'required_without:vehicle_type_id|nullable|string|max:100',
            'model' => 'required_without:vehicle_type_id|nullable|string|max:100',
            'year' => 'nullable|integer|min:1900|max:' . (date('Y') + 1),
            'color' => 'nullable|string|max:50',
            'engine_type' => 'nullable|string|max:100',
            'transmission_type' => 'nullable|in:manual,automatic,semi-automatic',
            'cylinder_volume' => 'nullable|integer|min:50|max:10000',
            'features' => 'nullable|array',
            'notes' => 'nullable|string',
            // STNK fields
            'chassis_number' => 'nullable|string|max:100',
            'engine_number' => 'nullable|string|max:100',
            'manufacture_year' => 'nullable|integer|min:1900|max:' . (date('Y') + 1),
            'registration_number' => 'nullable|string|max:100',
            'registration_date' => 'nullable|date',
            'stnk_expiry_date' => 'nullable|date',
            'previous_owner' => 'nullable|string|max:255',
        ], [
            'plate_number.regex' => 'Nomor plat hanya boleh berisi huruf dan angka (tanpa spasi).',
        ]);

        if ((int) $request->customer_id !== (int) $vehicle->customer_id) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'customer_id' => 'Pemilik kendaraan diganti lewat aksi Pindah Pemilik agar tanggal pindah dan riwayatnya tercatat.',
            ]);
        }

        // Normalize plate number: remove all spaces and convert to uppercase
        $platNumber = preg_replace('/\s+/', '', strtoupper($request->plate_number));
        $vehicleType = $request->vehicle_type_id
            ? \App\Models\VehicleType::find($request->vehicle_type_id)
            : null;

        $vehicle->update([
            'customer_id' => $request->customer_id,
            'plate_number' => $platNumber,
            'vehicle_type_id' => $vehicleType?->id,
            'brand' => $request->brand ?: $vehicleType?->brand,
            'model' => $request->model ?: $vehicleType?->model,
            'year' => $request->year,
            'color' => $request->color,
            'engine_type' => $request->engine_type,
            'transmission_type' => $request->transmission_type,
            'cylinder_volume' => $request->cylinder_volume,
            'features' => $request->features,
            'notes' => $request->notes,
            // STNK fields
            'chassis_number' => $request->chassis_number,
            'engine_number' => $request->engine_number,
            'manufacture_year' => $request->manufacture_year,
            'registration_number' => $request->registration_number,
            'registration_date' => $request->registration_date,
            'stnk_expiry_date' => $request->stnk_expiry_date,
            'previous_owner' => $request->previous_owner,
        ]);

        // Broadcast vehicle updated event
        $this->dispatchBroadcastSafely(
            fn () => event(new VehicleUpdated([
                'id' => $vehicle->id,
                'customer_id' => $vehicle->customer_id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'year' => $vehicle->year,
                'color' => $vehicle->color,
            ])),
            'VehicleUpdated'
        );

        return $this->jsonOrRedirect('vehicles.index', [], 'Kendaraan berhasil diperbarui!', $vehicle);
    }

    // Motor pindah tangan (keputusan Dany 2026-12-18): garansi aktif dan
    // appointment terjadwal/terkonfirmasi ikut pemilik baru, tanggal pindah
    // dicatat. Order lama tetap atas nama pemilik saat itu.
    public function transferOwnership(Request $request, Vehicle $vehicle)
    {
        $validated = $request->validate([
            'new_customer_id' => 'required|integer|exists:customers,id',
            'transferred_on' => 'required|date|before_or_equal:today',
            'notes' => 'nullable|string|max:1000',
        ], [
            'new_customer_id.required' => 'Pemilik baru wajib dipilih.',
            'new_customer_id.exists' => 'Pemilik baru tidak ditemukan.',
            'transferred_on.required' => 'Tanggal pindah wajib diisi.',
            'transferred_on.before_or_equal' => 'Tanggal pindah tidak boleh di masa depan.',
        ]);

        $result = \Illuminate\Support\Facades\DB::transaction(function () use ($request, $vehicle, $validated) {
            $vehicle = Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail();
            $previousCustomerId = $vehicle->customer_id ? (int) $vehicle->customer_id : null;
            $newCustomerId = (int) $validated['new_customer_id'];

            if ($previousCustomerId === $newCustomerId) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'new_customer_id' => 'Pemilik baru sama dengan pemilik sekarang.',
                ]);
            }

            $previousCustomer = $previousCustomerId ? Customer::find($previousCustomerId) : null;

            $history = $vehicle->ownershipHistories()->create([
                'previous_customer_id' => $previousCustomerId,
                'new_customer_id' => $newCustomerId,
                'transferred_on' => $validated['transferred_on'],
                'recorded_by' => $request->user()?->id,
                'notes' => $validated['notes'] ?? null,
            ]);

            $vehicle->update([
                'customer_id' => $newCustomerId,
                'previous_owner' => $previousCustomer?->name ?? $vehicle->previous_owner,
            ]);

            // Garansi yang masih berlaku ikut pemilik baru; yang sudah
            // diklaim/kedaluwarsa adalah riwayat pemilik lama.
            $warrantiesMoved = \App\Models\WarrantyRegistration::where('vehicle_id', $vehicle->id)
                ->where('status', 'active')
                ->whereDate('warranty_end_date', '>=', now()->toDateString())
                ->update(['customer_id' => $newCustomerId]);

            // Booking yang masih akan datang ikut pemilik baru; pengantar
            // dan riwayat booking lama tidak diubah.
            // Update per model agar pindah pemilik tercatat audit.
            $appointmentsToMove = \App\Models\Appointment::where('vehicle_id', $vehicle->id)
                ->whereIn('status', \App\Models\Appointment::EDITABLE_STATUSES)
                ->get();
            $appointmentsToMove->each->update(['customer_id' => $newCustomerId]);
            $appointmentsMoved = $appointmentsToMove->count();

            return [$vehicle->fresh('customer'), $history, $warrantiesMoved, $appointmentsMoved];
        });

        [$vehicle, $history, $warrantiesMoved, $appointmentsMoved] = $result;

        $this->dispatchBroadcastSafely(
            fn () => event(new VehicleUpdated([
                'id' => $vehicle->id,
                'customer_id' => $vehicle->customer_id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'year' => $vehicle->year,
                'color' => $vehicle->color,
            ])),
            'VehicleUpdated'
        );

        return $this->jsonOrRedirect('vehicles.show', [$vehicle->id], 'Pemilik kendaraan berhasil dipindahkan.', [
            'vehicle' => [
                'id' => $vehicle->id,
                'plate_number' => $vehicle->plate_number,
                'customer' => $vehicle->customer ? [
                    'id' => $vehicle->customer->id,
                    'name' => $vehicle->customer->name,
                    'phone' => $vehicle->customer->phone,
                ] : null,
            ],
            'ownership_history' => [
                'id' => $history->id,
                'previous_customer_id' => $history->previous_customer_id,
                'new_customer_id' => $history->new_customer_id,
                'transferred_on' => $history->transferred_on?->toDateString(),
                'recorded_by' => $history->recorded_by,
                'notes' => $history->notes,
            ],
            'warranties_moved' => $warrantiesMoved,
            'appointments_moved' => $appointmentsMoved,
        ]);
    }

    public function destroy($id)
    {
        $vehicle = Vehicle::find($id);

        // Daftar basi bisa menghapus id yang sudah hilang; segarkan, bukan 404.
        if (! $vehicle) {
            return $this->jsonOrRedirect('vehicles.index', [], 'Kendaraan sudah terhapus, daftar disegarkan.');
        }

        $orderCount = $vehicle->serviceOrders()->count();
        $appointmentCount = $vehicle->appointments()->count();
        $warrantyCount = \Illuminate\Support\Facades\DB::table('warranty_registrations')->where('vehicle_id', $vehicle->id)->count();

        if ($orderCount > 0 || $appointmentCount > 0 || $warrantyCount > 0) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'vehicle' => "Kendaraan ini masih punya {$orderCount} order service, {$appointmentCount} appointment, dan {$warrantyCount} garansi, jadi tidak bisa dihapus agar riwayatnya tidak hilang.",
            ]);
        }

        $vehicleId = $vehicle->id;
        $vehicle->delete();

        // Broadcast vehicle deleted event
        $this->dispatchBroadcastSafely(
            fn () => event(new VehicleDeleted($vehicleId)),
            'VehicleDeleted'
        );

        return $this->jsonOrRedirect('vehicles.index', [], 'Kendaraan berhasil dihapus!');
    }

    public function maintenanceInsights($id)
    {
        $request = request();

        $vehicle = Vehicle::findOrFail($id);

        // Get real-time vehicle data
        $calculatedData = $this->calculateVehicleDataFromOrders($vehicle);

        $orders = \App\Models\ServiceOrder::with('details.service', 'details.part')
            ->where('vehicle_id', $vehicle->id)
            ->whereNotNull('odometer_km')
            ->orderByDesc('odometer_km')
            ->limit(100)
            ->get(['id', 'odometer_km']);

        $lastKm = [
            'oil' => null,
            'air' => null,
            'spark' => null,
            'brakepad' => null,
            'belt' => null,
        ];

        $match = function ($text, $keywords) {
            $t = mb_strtolower($text ?? '');
            foreach ($keywords as $kw) {
                if (str_contains($t, mb_strtolower($kw))) return true;
            }
            return false;
        };

        // Get last order odometer (any service order)
        $lastOrder = \App\Models\ServiceOrder::where('vehicle_id', $vehicle->id)
            ->whereNotNull('odometer_km')
            ->orderByDesc('created_at')
            ->first(['odometer_km']);

        foreach ($orders as $order) {
            foreach ($order->details as $detail) {
                $serviceTitle = $detail->service->title ?? '';
                $partName = $detail->part->name ?? '';

                if (is_null($lastKm['oil']) && ($match($serviceTitle, ['oli', 'oil']) || $match($partName, ['oli', 'oil']))) {
                    $lastKm['oil'] = $order->odometer_km;
                }
                if (is_null($lastKm['air']) && ($match($serviceTitle, ['filter udara', 'air filter']) || $match($partName, ['filter udara', 'air filter']))) {
                    $lastKm['air'] = $order->odometer_km;
                }
                if (is_null($lastKm['spark']) && ($match($serviceTitle, ['busi', 'spark']) || $match($partName, ['busi', 'spark']))) {
                    $lastKm['spark'] = $order->odometer_km;
                }
                if (is_null($lastKm['brakepad']) && ($match($serviceTitle, ['kampas rem', 'brake pad']) || $match($partName, ['kampas rem', 'brake pad']))) {
                    $lastKm['brakepad'] = $order->odometer_km;
                }
                if (is_null($lastKm['belt']) && ($match($serviceTitle, ['belt', 'v-belt', 'cvt']) || $match($partName, ['belt', 'v-belt', 'cvt']))) {
                    $lastKm['belt'] = $order->odometer_km;
                }
            }
        }

        // Batas bawah odometer formulir: terbesar dari order lain,
        // definisi yang sama dengan validasi simpan Order Service.
        $excludeOrderId = $request->integer('exclude_order_id') ?: null;
        $previousOdometerKm = \App\Models\ServiceOrder::where('vehicle_id', $vehicle->id)
            ->whereNotNull('odometer_km')
            ->when($excludeOrderId, fn ($query) => $query->where('id', '!=', $excludeOrderId))
            ->max('odometer_km');

        $payload = [
            'vehicle_km' => $calculatedData['km'],
            'last_service_date' => $calculatedData['last_service_date'],
            'next_service_date' => $calculatedData['next_service_date'],
            'last_km' => $lastKm,
            'last_order_km' => $lastOrder?->odometer_km,
            'previous_odometer_km' => $previousOdometerKm !== null ? (int) $previousOdometerKm : null,
        ];

        return response()->json($payload);
    }

    public function getWithHistory($id)
    {
        $vehicle = Vehicle::with('customer')->findOrFail($id);

        // Calculate real-time data from service orders
        $calculatedData = $this->calculateVehicleDataFromOrders($vehicle);

        // Get last 10 service orders
        $recentOrders = \App\Models\ServiceOrder::with('mechanic', 'details.service', 'details.part')
            ->where('vehicle_id', $vehicle->id)
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(function ($order) {
                return [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'status' => $order->status,
                    'created_at' => $order->created_at->toDateString(),
                    'odometer_km' => $order->odometer_km,
                    'mechanic' => $order->mechanic ? ['name' => $order->mechanic->name] : null,
                    'total_cost' => $order->details->sum(function ($detail) {
                        $service_price = $detail->service->price ?? 0;
                        $part_cost = ($detail->part->sell_price ?? 0) * $detail->qty;
                        return $service_price + $part_cost;
                    }),
                ];
            });

        return response()->json([
            'vehicle' => [
                'id' => $vehicle->id,
                'plate_number' => $vehicle->plate_number,
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'km' => $calculatedData['km'],
                'last_service_date' => $calculatedData['last_service_date'],
                'next_service_date' => $calculatedData['next_service_date'],
            ],
            'recent_orders' => $recentOrders,
        ]);
    }

    /**
     * Tanggal servis terakhir/berikutnya untuk sekumpulan kendaraan,
     * definisi sama dengan calculateVehicleDataFromOrders(): order
     * completed ber-odometer terbaru, lalu order pending/in_progress
     * dengan next_service_date terawal bila ada.
     *
     * @return array<int, array{last_service_date: ?string, next_service_date: ?string}>
     */
    private function serviceDatesForVehicles(array $vehicleIds): array
    {
        if ($vehicleIds === []) {
            return [];
        }

        $dates = [];
        $completed = \App\Models\ServiceOrder::query()
            ->whereIn('vehicle_id', $vehicleIds)
            ->where('status', 'completed')
            ->whereNotNull('odometer_km')
            ->orderByDesc('created_at')
            ->get(['vehicle_id', 'actual_finish_at', 'created_at', 'next_service_date']);
        foreach ($completed as $order) {
            // Baris pertama per kendaraan adalah yang terbaru.
            if (isset($dates[$order->vehicle_id])) {
                continue;
            }
            $date = $order->actual_finish_at ?? $order->created_at;
            $dates[$order->vehicle_id] = [
                'last_service_date' => $date ? $date->toDateString() : null,
                'next_service_date' => $order->next_service_date ? substr((string) $order->next_service_date, 0, 10) : null,
            ];
        }

        $upcoming = \App\Models\ServiceOrder::query()
            ->whereIn('vehicle_id', $vehicleIds)
            ->whereIn('status', ['pending', 'in_progress'])
            ->whereNotNull('next_service_date')
            ->orderBy('next_service_date')
            ->get(['vehicle_id', 'next_service_date']);
        foreach ($upcoming as $order) {
            if (! empty($dates[$order->vehicle_id]['next_upcoming_set'])) {
                continue;
            }
            $dates[$order->vehicle_id] ??= ['last_service_date' => null, 'next_service_date' => null];
            $dates[$order->vehicle_id]['next_service_date'] = substr((string) $order->next_service_date, 0, 10);
            $dates[$order->vehicle_id]['next_upcoming_set'] = true;
        }
        foreach ($dates as &$row) {
            unset($row['next_upcoming_set']);
        }

        return $dates;
    }

    /**
     * Calculate vehicle data from service orders (real-time)
     */
    private function calculateVehicleDataFromOrders($vehicle)
    {
        // Get all completed service orders
        $orders = \App\Models\ServiceOrder::where('vehicle_id', $vehicle->id)
            ->where('status', 'completed')
            ->whereNotNull('odometer_km')
            ->orderByDesc('created_at')
            ->get();

        // Calculate km from latest service order
        $latestKm = $orders->max('odometer_km');

        // Calculate last_service_date from latest completed order
        $lastServiceOrder = $orders->first();
        $lastServiceDate = null;
        if ($lastServiceOrder) {
            $date = $lastServiceOrder->actual_finish_at ?? $lastServiceOrder->created_at;
            $lastServiceDate = $date ? $date->toDateString() : null;
        }

        // Calculate next_service_date from upcoming orders or latest completed order
        $nextServiceDate = null;

        // First, check for pending/in_progress orders with next_service_date
        $upcomingOrder = \App\Models\ServiceOrder::where('vehicle_id', $vehicle->id)
            ->whereIn('status', ['pending', 'in_progress'])
            ->whereNotNull('next_service_date')
            ->orderBy('next_service_date', 'asc')
            ->first();

        if ($upcomingOrder && $upcomingOrder->next_service_date) {
            $nextServiceDate = $upcomingOrder->next_service_date->toDateString();
        } elseif ($lastServiceOrder && $lastServiceOrder->next_service_date) {
            // If no upcoming, get from latest completed order
            $nextServiceDate = $lastServiceOrder->next_service_date->toDateString();
        }

        return [
            'km' => $latestKm,
            'last_service_date' => $lastServiceDate,
            'next_service_date' => $nextServiceDate,
        ];
    }

    public function getServiceHistory($id)
    {
        try {
            $vehicle = Vehicle::findOrFail($id);

            // Get service orders with details
            $serviceOrders = \App\Models\ServiceOrder::with([
                'mechanic',
                'details.service',
                'details.part'
            ])
                ->where('vehicle_id', $vehicle->id)
                ->orderByDesc('created_at')
                ->limit(20)
                ->get()
                ->map(function ($order) {
                    return [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'status' => $order->status,
                        'created_at' => $order->created_at,
                        'odometer_km' => $order->odometer_km,
                        'total' => $order->total,
                        'notes' => $order->notes,
                        'mechanic' => $order->mechanic ? [
                            'id' => $order->mechanic->id,
                            'name' => $order->mechanic->name
                        ] : null,
                        'details' => $order->details->map(function ($detail) {
                            return [
                                'id' => $detail->id,
                                'service' => $detail->service ? [
                                    'id' => $detail->service->id,
                                    'name' => $detail->service->name
                                ] : null,
                                'part' => $detail->part ? [
                                    'id' => $detail->part->id,
                                    'name' => $detail->part->name
                                ] : null,
                                'quantity' => $detail->qty ?? 1,
                                'price' => $detail->final_amount ?? $detail->amount ?? 0,
                            ];
                        }),
                    ];
                });

            $payload = [
                'service_orders' => $serviceOrders,
            ];

            return response()->json($payload);
        } catch (\Exception $e) {
            Log::error('Error fetching service history: ' . $e->getMessage());
            $payload = [
                'service_orders' => [],
                'error' => $e->getMessage()
            ];

            return response()->json($payload, 500);
        }
    }
}
