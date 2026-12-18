<?php

namespace App\Http\Controllers\Apps;

use App\Events\AppointmentCreated;
use App\Events\AppointmentUpdated;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\BusinessProfile;
use App\Models\Customer;
use App\Models\Service;
use App\Models\Vehicle;
use App\Services\AppointmentSlotService;
use App\Services\WhatsAppMessageService;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

// Booking janji jam kedatangan. Mekanik tidak ditentukan di sini;
// check-in mengubah booking menjadi Order Service lewat Penerimaan
// Cepat, lalu status booking mengikuti order.
class AppointmentController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function __construct(
        private AppointmentSlotService $slots,
        private WhatsAppMessageService $whatsApp,
    ) {
    }

    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => 'nullable|string|max:100',
            'status' => 'nullable|in:all,'.implode(',', Appointment::STATUSES),
            'date_from' => 'nullable|date_format:Y-m-d',
            'date_to' => 'nullable|date_format:Y-m-d',
            'per_page' => 'nullable|in:10,20,50',
        ], [
            'status.in' => 'Status booking tidak dikenal.',
            'date_from.date_format' => 'Tanggal mulai harus berformat YYYY-MM-DD.',
            'date_to.date_format' => 'Tanggal akhir harus berformat YYYY-MM-DD.',
            'per_page.in' => 'Jumlah per halaman harus 10, 20, atau 50.',
        ]);

        $search = trim((string) ($validated['search'] ?? ''));
        $status = $validated['status'] ?? 'all';
        $perPage = (int) ($validated['per_page'] ?? 20);
        $todayStart = Appointment::nowLocal()->startOfDay()->format('Y-m-d H:i:s');
        $activeList = "'".implode("','", Appointment::CAPACITY_STATUSES)."'";

        $appointments = Appointment::query()
            ->with(['customer', 'vehicle', 'service', 'serviceOrder', 'latestWhatsApp'])
            ->when($status !== 'all', fn ($query) => $query->where('status', $status))
            ->when(! empty($validated['date_from']), fn ($query) => $query->whereDate('scheduled_at', '>=', $validated['date_from']))
            ->when(! empty($validated['date_to']), fn ($query) => $query->whereDate('scheduled_at', '<=', $validated['date_to']))
            ->when($search !== '', function ($query) use ($search) {
                $like = '%'.$search.'%';
                $plate = Appointment::normalizePlate($search);
                $query->where(function ($query) use ($like, $plate) {
                    $query->where('guest_name', 'like', $like)
                        ->orWhere('guest_phone', 'like', $like)
                        ->orWhere('deliverer_name', 'like', $like)
                        ->orWhere('deliverer_phone', 'like', $like)
                        ->orWhereHas('customer', fn ($customer) => $customer
                            ->where('name', 'like', $like)
                            ->orWhere('phone', 'like', $like))
                        ->orWhereHas('vehicle', fn ($vehicle) => $vehicle
                            ->where('plate_number', 'like', $like));
                    if ($plate !== '') {
                        $query->orWhereRaw(
                            "UPPER(REPLACE(REPLACE(REPLACE(COALESCE(plate_number, ''), ' ', ''), '-', ''), '.', '')) like ?",
                            ['%'.$plate.'%']
                        );
                    }
                });
            })
            // Booking aktif hari ini/mendatang terdekat dulu, lalu yang
            // sudah lewat atau final dari yang terbaru.
            ->orderByRaw(
                "CASE WHEN status IN ({$activeList}) AND scheduled_at >= ? THEN 0 ELSE 1 END",
                [$todayStart]
            )
            ->orderByRaw(
                "CASE WHEN status IN ({$activeList}) AND scheduled_at >= ? THEN scheduled_at END ASC",
                [$todayStart]
            )
            ->orderByDesc('scheduled_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString()
            ->through(fn (Appointment $appointment) => $appointment->payload());

        return Inertia::render('Dashboard/Appointments/Index', [
            'appointments' => $appointments,
            'stats' => $this->stats(),
            'settings' => $this->slots->settings(),
            'filters' => [
                'search' => $search !== '' ? $search : null,
                'status' => $status === 'all' ? null : $status,
                'date_from' => $validated['date_from'] ?? null,
                'date_to' => $validated['date_to'] ?? null,
                'per_page' => $perPage,
            ],
        ]);
    }

    public function calendar(Request $request)
    {
        $selectedDate = $this->validDate($request->query('date'));
        $yearInput = $selectedDate
            ? (int) substr($selectedDate, 0, 4)
            : (int) $request->query('year', Appointment::nowLocal()->year);
        $monthInput = $selectedDate
            ? (int) substr($selectedDate, 5, 2)
            : (int) $request->query('month', Appointment::nowLocal()->month);

        if ($yearInput < 1970 || $yearInput > 9999) {
            $yearInput = Appointment::nowLocal()->year;
        }
        if ($monthInput === 0) {
            $monthInput = Appointment::nowLocal()->month;
        }

        // Normalisasi bulan meluber (mis. 21 = September tahun depan).
        $totalMonths = ($yearInput * 12) + ($monthInput - 1);
        $year = (int) floor($totalMonths / 12);
        $month = (($totalMonths % 12) + 12) % 12 + 1;
        if ($year < 1970 || $year > 9999) {
            $year = Appointment::nowLocal()->year;
            $month = Appointment::nowLocal()->month;
        }

        $startDate = Carbon::createFromDate($year, $month, 1)->startOfDay();
        $endDate = $startDate->copy()->endOfMonth();

        $byDate = Appointment::query()
            ->with(['customer', 'vehicle', 'service', 'serviceOrder', 'latestWhatsApp'])
            ->whereBetween('scheduled_at', [$startDate, $endDate])
            ->orderBy('scheduled_at')
            ->get()
            ->groupBy(fn (Appointment $appointment) => $appointment->scheduled_at->format('Y-m-d'));

        $calendarDays = [];
        for ($i = 0; $i < $startDate->dayOfWeek; $i++) {
            $calendarDays[] = null;
        }
        for ($day = $startDate->copy(); $day->lte($endDate); $day->addDay()) {
            $dateString = $day->format('Y-m-d');
            $calendarDays[] = [
                'date' => $dateString,
                'day_num' => $day->day,
                'appointments' => $byDate->get($dateString, collect())
                    ->map(fn (Appointment $appointment) => $appointment->payload())
                    ->values()
                    ->all(),
            ];
        }

        return Inertia::render('Dashboard/Appointments/Calendar', [
            'calendar_days' => $calendarDays,
            'current_date' => Appointment::nowLocal()->format('Y-m-d H:i:s'),
            'year' => $year,
            'month' => $month,
            'stats' => $this->stats(),
            'settings' => $this->slots->settings(),
            'selected_date' => $selectedDate,
            'csrf_token' => csrf_token(),
        ]);
    }

    public function create(Request $request)
    {
        return Inertia::render('Dashboard/Appointments/Create', [
            'appointment' => null,
            'settings' => $this->slots->settings(),
            'selected_date' => $this->validDate($request->query('date')),
        ]);
    }

    public function edit($id)
    {
        $appointment = Appointment::with(['customer', 'vehicle', 'service', 'serviceOrder'])->findOrFail($id);

        if (! $appointment->isEditable()) {
            return redirect()->route('appointments.index')
                ->with('error', 'Booking yang sudah datang, tidak datang, batal, atau selesai tidak bisa diedit.');
        }

        return Inertia::render('Dashboard/Appointments/Edit', [
            'appointment' => $appointment->payload(),
            'settings' => $this->slots->settings(),
            'selected_date' => $appointment->scheduled_at?->toDateString(),
        ]);
    }

    public function getAvailableSlots(Request $request)
    {
        $validated = $request->validate([
            'date' => 'required|date_format:Y-m-d',
            'exclude_id' => 'nullable|integer|exists:appointments,id',
        ], [
            'date.required' => 'Tanggal slot wajib diisi.',
            'date.date_format' => 'Tanggal slot harus berformat YYYY-MM-DD.',
            'exclude_id.exists' => 'Booking yang dikecualikan tidak ditemukan.',
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->slots->slotsForDate(
                Carbon::createFromFormat('Y-m-d', $validated['date'])->startOfDay(),
                isset($validated['exclude_id']) ? (int) $validated['exclude_id'] : null
            ),
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validatedBooking($request);
        $identity = $this->resolveIdentity($data);
        $scheduledAt = Carbon::parse($data['scheduled_at'], config('app.timezone'));
        $profile = BusinessProfile::current();

        $appointment = DB::transaction(function () use ($data, $identity, $scheduledAt, $profile) {
            // Kunci baris singleton pengaturan: semua simpan booking
            // antre di sini, lalu kapasitas dihitung dari baris terkunci.
            $lockedProfile = BusinessProfile::query()->whereKey($profile->id)->lockForUpdate()->first();
            $this->slots->assertBookable(
                $scheduledAt,
                null,
                $lockedProfile?->appointmentSettings() ?? $this->slots->settings()
            );

            return Appointment::create([
                ...$identity,
                'mechanic_id' => null,
                'service_id' => $data['service_id'] ?? null,
                'deliverer_name' => $data['deliverer_name'] ?? null,
                'deliverer_phone' => $data['deliverer_phone'] ?? null,
                'complaint' => $data['complaint'] ?? null,
                'notes' => $data['notes'] ?? null,
                'scheduled_at' => $scheduledAt,
                'status' => Appointment::STATUS_SCHEDULED,
                'status_changed_at' => Appointment::nowLocal(),
                'status_changed_by' => Auth::id(),
            ]);
        });

        $this->whatsApp->queueAppointmentMessage($appointment, 'created');
        $this->broadcastAppointment(new AppointmentCreated($this->broadcastPayload($appointment)));

        return $this->jsonOrRedirect(
            'appointments.calendar',
            [],
            'Booking berhasil dibuat.',
            $appointment->fresh()->payload()
        );
    }

    public function update(Request $request, $id)
    {
        $data = $this->validatedBooking($request, true);
        $identity = $this->resolveIdentity($data);
        $scheduledAt = Carbon::parse($data['scheduled_at'], config('app.timezone'));
        $profile = BusinessProfile::current();

        $result = DB::transaction(function () use ($data, $identity, $scheduledAt, $profile, $id) {
            $lockedProfile = BusinessProfile::query()->whereKey($profile->id)->lockForUpdate()->first();
            $appointment = Appointment::query()->whereKey($id)->lockForUpdate()->firstOrFail();

            if (! $appointment->isEditable()) {
                throw ValidationException::withMessages([
                    'status' => 'Booking yang sudah datang, tidak datang, batal, atau selesai tidak bisa diedit.',
                ]);
            }
            $this->assertFresh($appointment, $data['expected_updated_at']);

            $scheduleChanged = ! $appointment->scheduled_at->equalTo($scheduledAt);
            if ($scheduleChanged) {
                $this->slots->assertBookable(
                    $scheduledAt,
                    (int) $appointment->id,
                    $lockedProfile?->appointmentSettings() ?? $this->slots->settings()
                );
            }

            $appointment->update([
                ...$identity,
                'mechanic_id' => null,
                'service_id' => $data['service_id'] ?? null,
                'deliverer_name' => $data['deliverer_name'] ?? null,
                'deliverer_phone' => $data['deliverer_phone'] ?? null,
                'complaint' => $data['complaint'] ?? null,
                'notes' => $data['notes'] ?? null,
                'scheduled_at' => $scheduledAt,
            ]);

            return [$appointment->fresh(), $scheduleChanged];
        });

        [$appointment, $scheduleChanged] = $result;
        if ($scheduleChanged) {
            $this->whatsApp->queueAppointmentMessage($appointment, 'rescheduled');
        }
        $this->broadcastAppointment(new AppointmentUpdated($this->broadcastPayload($appointment)));

        return $this->jsonOrRedirect(
            'appointments.calendar',
            [],
            'Booking berhasil diperbarui.',
            $appointment->payload()
        );
    }

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:'.implode(',', [
                Appointment::STATUS_SCHEDULED,
                Appointment::STATUS_CONFIRMED,
                Appointment::STATUS_CANCELLED,
                Appointment::STATUS_NO_SHOW,
            ]),
            'reason' => 'nullable|string|max:1000',
            'cancellation_reason' => 'nullable|string|max:1000',
            'expected_updated_at' => 'nullable|string|max:30',
        ], [
            'status.required' => 'Status booking wajib dipilih.',
            'status.in' => 'Status tersebut tidak bisa diubah manual. Sudah Datang hanya lewat Terima (check-in), Selesai mengikuti Order Service.',
        ]);

        $reason = trim((string) ($validated['reason'] ?? $validated['cancellation_reason'] ?? ''));
        if ($validated['status'] === Appointment::STATUS_CANCELLED && $reason === '') {
            throw ValidationException::withMessages([
                'reason' => 'Alasan pembatalan wajib diisi.',
            ]);
        }

        $appointment = DB::transaction(function () use ($validated, $reason, $id) {
            $appointment = Appointment::query()->whereKey($id)->lockForUpdate()->firstOrFail();

            if (! empty($validated['expected_updated_at'])) {
                $this->assertFresh($appointment, $validated['expected_updated_at']);
            }
            if ($appointment->status === $validated['status']) {
                return $appointment;
            }
            if (! $appointment->canTransitionTo($validated['status'])) {
                throw ValidationException::withMessages([
                    'status' => 'Status booking tidak bisa diubah dari '
                        .$this->statusLabel($appointment->status).' ke '
                        .$this->statusLabel($validated['status']).'.',
                ]);
            }

            $appointment->status = $validated['status'];
            $appointment->status_changed_at = Appointment::nowLocal();
            $appointment->status_changed_by = Auth::id();
            if ($validated['status'] === Appointment::STATUS_CANCELLED) {
                $appointment->cancellation_reason = $reason;
                $appointment->cancelled_at = Appointment::nowLocal();
            }
            if ($validated['status'] === Appointment::STATUS_NO_SHOW) {
                $appointment->no_show_at = Appointment::nowLocal();
            }
            $appointment->save();

            return $appointment->fresh();
        });

        if ($appointment->status === Appointment::STATUS_CANCELLED) {
            $this->whatsApp->queueAppointmentMessage($appointment, 'cancelled');
        }
        $this->broadcastAppointment(new AppointmentUpdated($this->broadcastPayload($appointment)));

        return $this->jsonOrRedirect(null, [], 'Status booking berhasil diperbarui.', $appointment->payload());
    }

    // Riwayat booking tidak dihapus; pembatalan adalah jalannya.
    public function destroy($id)
    {
        Appointment::findOrFail($id);

        throw ValidationException::withMessages([
            'appointment' => 'Booking tidak bisa dihapus. Gunakan Batal untuk membatalkan booking.',
        ]);
    }

    // Terima booking hari ini: buka Penerimaan Cepat ter-prefill.
    // Permission route mewajibkan appointments-update DAN
    // service-orders-create (dua middleware permission terpisah).
    public function checkIn($id)
    {
        $appointment = Appointment::findOrFail($id);

        if ($appointment->service_order_id) {
            return redirect()->route('service-orders.show', $appointment->service_order_id);
        }
        if (! $appointment->isEditable() || ! $appointment->isScheduledToday()) {
            return redirect()->back()
                ->with('error', 'Booking hanya bisa diterima pada hari kedatangannya dan sebelum status final.');
        }

        return redirect()->route('service-orders.quick-intake.create', [
            'appointment_id' => $appointment->id,
        ]);
    }

    public function exportIcs($id)
    {
        $appointment = Appointment::with(['customer', 'vehicle', 'service'])->findOrFail($id);
        $profile = BusinessProfile::current();
        $settings = $profile->appointmentSettings();
        $startUtc = Carbon::parse($appointment->scheduled_at->format('Y-m-d H:i:s'), 'Asia/Jakarta')->utc();
        $endUtc = $startUtc->copy()->addMinutes($settings['appointment_slot_minutes']);

        $name = $appointment->contactName() ?: 'Tanpa nama';
        $plate = $appointment->displayPlate();
        $summary = 'Jadwal servis '.$name.($plate ? ' - '.$plate : '');
        $description = collect([
            $appointment->service ? 'Jasa awal: '.$appointment->service->title : null,
            $appointment->complaint ? 'Keluhan: '.$appointment->complaint : null,
            $appointment->notes,
            $appointment->cancellation_reason ? 'Alasan batal: '.$appointment->cancellation_reason : null,
        ])->filter()->implode("\n");
        $location = trim(implode(', ', array_filter([
            $profile->business_name,
            $profile->business_address,
        ])));

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//POS Bengkel//Booking//ID',
            'CALSCALE:GREGORIAN',
            'BEGIN:VEVENT',
            'UID:appointment-'.$appointment->id.'@pos-bengkel.local',
            'DTSTAMP:'.now()->utc()->format('Ymd\THis\Z'),
            'DTSTART:'.$startUtc->format('Ymd\THis\Z'),
            'DTEND:'.$endUtc->format('Ymd\THis\Z'),
            'SUMMARY:'.$this->escapeIcs($summary),
            'DESCRIPTION:'.$this->escapeIcs($description),
            'LOCATION:'.$this->escapeIcs($location),
            'STATUS:'.($appointment->status === Appointment::STATUS_CANCELLED ? 'CANCELLED' : 'CONFIRMED'),
            'END:VEVENT',
            'END:VCALENDAR',
        ];

        $ics = collect($lines)->map(fn (string $line) => $this->foldIcsLine($line))->implode("\r\n")."\r\n";

        return response($ics, 200)
            ->header('Content-Type', 'text/calendar; charset=utf-8')
            ->header('Content-Disposition', 'attachment; filename="booking_'.$appointment->id.'.ics"');
    }

    private function stats(): array
    {
        return [
            'today' => Appointment::query()
                ->whereIn('status', Appointment::CAPACITY_STATUSES)
                ->whereDate('scheduled_at', Appointment::nowLocal()->toDateString())
                ->count(),
            'upcoming' => Appointment::query()
                ->whereIn('status', Appointment::EDITABLE_STATUSES)
                ->where('scheduled_at', '>', Appointment::nowLocal())
                ->count(),
            // Penanda Lewat Jadwal: booking aktif bertanggal lampau agar
            // tidak hilang dari statistik Hari Ini/Mendatang.
            'overdue' => Appointment::query()
                ->whereIn('status', Appointment::EDITABLE_STATUSES)
                ->whereDate('scheduled_at', '<', Appointment::nowLocal()->toDateString())
                ->count(),
            'checked_in' => Appointment::where('status', Appointment::STATUS_CHECKED_IN)->count(),
            'no_show' => Appointment::where('status', Appointment::STATUS_NO_SHOW)->count(),
            'cancelled' => Appointment::where('status', Appointment::STATUS_CANCELLED)->count(),
            'completed' => Appointment::where('status', Appointment::STATUS_COMPLETED)->count(),
        ];
    }

    private function validatedBooking(Request $request, bool $isUpdate = false): array
    {
        $rules = [
            'customer_id' => 'nullable|integer|exists:customers,id',
            'vehicle_id' => 'nullable|integer|exists:vehicles,id',
            'guest_name' => 'nullable|string|max:255',
            'guest_phone' => 'nullable|string|max:30',
            'plate_number' => 'nullable|string|max:20',
            'service_id' => 'nullable|integer|exists:services,id',
            'deliverer_name' => 'nullable|string|max:255',
            'deliverer_phone' => 'nullable|string|max:30',
            'complaint' => 'nullable|string|max:2000',
            'notes' => 'nullable|string|max:2000',
            'scheduled_at' => 'required|date',
        ];
        if ($isUpdate) {
            $rules['expected_updated_at'] = 'required|string|max:30';
        }

        $data = $request->validate($rules, [
            'customer_id.exists' => 'Pelanggan yang dipilih tidak ditemukan.',
            'vehicle_id.exists' => 'Kendaraan yang dipilih tidak ditemukan.',
            'service_id.exists' => 'Jasa awal yang dipilih tidak ditemukan.',
            'guest_name.max' => 'Nama tamu terlalu panjang.',
            'guest_phone.max' => 'Telepon tamu terlalu panjang.',
            'plate_number.max' => 'Plat nomor terlalu panjang.',
            'deliverer_name.max' => 'Nama pengantar terlalu panjang.',
            'deliverer_phone.max' => 'Telepon pengantar terlalu panjang.',
            'scheduled_at.required' => 'Jam kedatangan wajib dipilih.',
            'scheduled_at.date' => 'Jam kedatangan tidak valid.',
            'expected_updated_at.required' => 'Data booking sudah berubah. Muat ulang halaman lalu coba lagi.',
        ]);

        foreach (['guest_name', 'guest_phone', 'plate_number', 'deliverer_name', 'deliverer_phone', 'complaint', 'notes'] as $field) {
            $data[$field] = isset($data[$field]) ? (trim((string) $data[$field]) ?: null) : null;
        }

        if (! empty($data['service_id'])) {
            $service = Service::find($data['service_id']);
            if (! $service || $service->status !== 'active') {
                throw ValidationException::withMessages([
                    'service_id' => 'Jasa awal harus jasa yang masih aktif.',
                ]);
            }
        }

        return $data;
    }

    /**
     * Identitas booking: pelanggan tercatat wajib kendaraan miliknya
     * atau plat; tanpa pelanggan wajib nama + telepon + plat tamu.
     * Plat milik kendaraan tercatat tidak boleh ditempelkan ke orang
     * lain, arahkan memilih pelanggan pemiliknya.
     */
    private function resolveIdentity(array $data): array
    {
        $plate = Appointment::normalizePlate($data['plate_number'] ?? null);
        $plateVehicle = $plate !== ''
            ? Vehicle::query()
                ->whereRaw("UPPER(REPLACE(REPLACE(REPLACE(plate_number, ' ', ''), '-', ''), '.', '')) = ?", [$plate])
                ->first()
            : null;

        if (! empty($data['customer_id'])) {
            $customer = Customer::findOrFail($data['customer_id']);
            $vehicle = ! empty($data['vehicle_id']) ? Vehicle::findOrFail($data['vehicle_id']) : null;

            if ($vehicle && (int) $vehicle->customer_id !== (int) $customer->id) {
                throw ValidationException::withMessages([
                    'vehicle_id' => 'Kendaraan tersebut bukan milik pelanggan yang dipilih.',
                ]);
            }
            if ($plateVehicle && (int) $plateVehicle->customer_id !== (int) $customer->id) {
                throw ValidationException::withMessages([
                    'plate_number' => 'Plat tersebut sudah tercatat milik pelanggan lain. Pilih pelanggan pemilik plat tersebut.',
                ]);
            }
            if ($vehicle && $plate !== '' && Appointment::normalizePlate($vehicle->plate_number) !== $plate) {
                throw ValidationException::withMessages([
                    'plate_number' => 'Plat tidak cocok dengan kendaraan yang dipilih.',
                ]);
            }
            if (! $vehicle && $plate === '') {
                throw ValidationException::withMessages([
                    'plate_number' => 'Pilih kendaraan pelanggan atau isi plat nomornya.',
                ]);
            }

            $vehicle ??= $plateVehicle;

            return [
                'customer_id' => $customer->id,
                'vehicle_id' => $vehicle?->id,
                'guest_name' => null,
                'guest_phone' => null,
                'plate_number' => $plate !== '' ? $plate : Appointment::normalizePlate($vehicle?->plate_number),
            ];
        }

        if (! empty($data['vehicle_id'])) {
            throw ValidationException::withMessages([
                'vehicle_id' => 'Kendaraan tercatat harus dipilih bersama pelanggan pemiliknya.',
            ]);
        }

        $errors = [];
        if (empty($data['guest_name'])) {
            $errors['guest_name'] = 'Nama tamu wajib diisi bila pelanggan belum tercatat.';
        }
        if (empty($data['guest_phone'])) {
            $errors['guest_phone'] = 'Telepon tamu wajib diisi bila pelanggan belum tercatat.';
        }
        if ($plate === '') {
            $errors['plate_number'] = 'Plat nomor wajib diisi.';
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
        if ($plateVehicle) {
            throw ValidationException::withMessages([
                'plate_number' => 'Plat tersebut sudah tercatat milik pelanggan lain. Pilih pelanggan pemilik plat tersebut.',
            ]);
        }

        return [
            'customer_id' => null,
            'vehicle_id' => null,
            'guest_name' => $data['guest_name'],
            'guest_phone' => $data['guest_phone'],
            'plate_number' => $plate,
        ];
    }

    private function assertFresh(Appointment $appointment, string $expectedUpdatedAt): void
    {
        if ($appointment->updated_at?->format('Y-m-d H:i:s') !== $expectedUpdatedAt) {
            throw ValidationException::withMessages([
                'expected_updated_at' => 'Data booking sudah diubah di tempat lain. Muat ulang halaman lalu coba lagi.',
            ]);
        }
    }

    private function validDate(mixed $input): ?string
    {
        if (! is_string($input) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $input)) {
            return null;
        }
        try {
            $parsed = Carbon::createFromFormat('Y-m-d', $input);
        } catch (\Throwable) {
            return null;
        }

        return $parsed && $parsed->format('Y-m-d') === $input ? $input : null;
    }

    private function statusLabel(string $status): string
    {
        return [
            Appointment::STATUS_SCHEDULED => 'Terjadwal',
            Appointment::STATUS_CONFIRMED => 'Dikonfirmasi',
            Appointment::STATUS_CHECKED_IN => 'Sudah Datang',
            Appointment::STATUS_NO_SHOW => 'Tidak Datang',
            Appointment::STATUS_CANCELLED => 'Batal',
            Appointment::STATUS_COMPLETED => 'Selesai',
        ][$status] ?? $status;
    }

    private function broadcastPayload(Appointment $appointment): array
    {
        return [
            'id' => $appointment->id,
            'status' => $appointment->status,
            'scheduled_at' => $appointment->scheduled_at?->format('Y-m-d H:i:s'),
        ];
    }

    private function broadcastAppointment(object $event): void
    {
        $this->dispatchBroadcastSafely(
            fn () => broadcast($event),
            $event::class
        );
    }

    private function escapeIcs(string $value): string
    {
        return str_replace(
            ['\\', ';', ',', "\r\n", "\n", "\r"],
            ['\\\\', '\\;', '\\,', '\\n', '\\n', '\\n'],
            $value
        );
    }

    // Baris ICS maksimal 75 oktet; lanjutannya diawali satu spasi.
    private function foldIcsLine(string $line): string
    {
        if (strlen($line) <= 75) {
            return $line;
        }

        $folded = '';
        $current = '';
        foreach (mb_str_split($line) as $char) {
            if (strlen($current.$char) > 75) {
                $folded .= $current."\r\n ";
                $current = '';
            }
            $current .= $char;
        }

        return $folded.$current;
    }
}
