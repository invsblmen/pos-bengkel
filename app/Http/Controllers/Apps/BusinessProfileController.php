<?php

namespace App\Http\Controllers\Apps;

use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use App\Http\Controllers\Controller;
use App\Models\BusinessProfile;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class BusinessProfileController extends Controller
{
    use RespondsWithJsonOrRedirect;

    public function edit()
    {
        return Inertia::render('Dashboard/Settings/BusinessProfile', [
            'profile' => $this->profilePayload(BusinessProfile::current()),
        ]);
    }

    public function update(Request $request)
    {
        $profile = BusinessProfile::current();

        // Field booking bersifat sometimes: form profil lama yang belum
        // mengirimnya tidak menghapus pengaturan slot yang tersimpan.
        $data = $request->validate([
            'business_name' => ['required', 'string', 'max:120'],
            'business_phone' => ['nullable', 'string', 'max:30'],
            'business_address' => ['nullable', 'string', 'max:500'],
            'facebook' => ['nullable', 'string', 'max:120'],
            'instagram' => ['nullable', 'string', 'max:120'],
            'tiktok' => ['nullable', 'string', 'max:120'],
            'google_my_business' => ['nullable', 'string', 'max:200'],
            'website' => ['nullable', 'string', 'max:200'],
            'receipt_note_transaction' => ['nullable', 'string', 'max:500'],
            'receipt_note_service_order' => ['nullable', 'string', 'max:500'],
            'receipt_note_part_sale' => ['nullable', 'string', 'max:500'],
            'receipt_note_part_purchase' => ['nullable', 'string', 'max:500'],
            'appointment_open_time' => ['sometimes', 'required', 'date_format:H:i'],
            'appointment_close_time' => ['sometimes', 'required', 'date_format:H:i'],
            'appointment_slot_minutes' => ['sometimes', 'required', 'integer', 'in:15,30,60,120'],
            'appointment_capacity_per_slot' => ['sometimes', 'required', 'integer', 'min:1', 'max:50'],
            'appointment_closed_weekdays' => ['sometimes', 'nullable', 'array'],
            'appointment_closed_weekdays.*' => ['integer', 'min:0', 'max:6'],
            'appointment_holidays' => ['sometimes', 'nullable', 'array'],
            'appointment_holidays.*' => ['date_format:Y-m-d'],
        ], [
            'business_name.required' => 'Nama usaha wajib diisi.',
            'appointment_open_time.required' => 'Jam buka booking wajib diisi.',
            'appointment_open_time.date_format' => 'Jam buka booking harus berformat JJ:MM.',
            'appointment_close_time.required' => 'Jam tutup booking wajib diisi.',
            'appointment_close_time.date_format' => 'Jam tutup booking harus berformat JJ:MM.',
            'appointment_slot_minutes.in' => 'Interval slot booking harus 15, 30, 60, atau 120 menit.',
            'appointment_capacity_per_slot.min' => 'Kapasitas per slot minimal 1 motor.',
            'appointment_capacity_per_slot.max' => 'Kapasitas per slot maksimal 50 motor.',
            'appointment_closed_weekdays.*.min' => 'Hari tutup tidak dikenal.',
            'appointment_closed_weekdays.*.max' => 'Hari tutup tidak dikenal.',
            'appointment_holidays.*.date_format' => 'Tanggal libur harus berformat YYYY-MM-DD.',
        ]);

        $settings = $profile->appointmentSettings();
        $openTime = $data['appointment_open_time'] ?? $settings['appointment_open_time'];
        $closeTime = $data['appointment_close_time'] ?? $settings['appointment_close_time'];
        if ($closeTime <= $openTime) {
            throw ValidationException::withMessages([
                'appointment_close_time' => 'Jam tutup booking harus sesudah jam buka.',
            ]);
        }

        if (array_key_exists('appointment_closed_weekdays', $data)) {
            $weekdays = collect($data['appointment_closed_weekdays'] ?? [])
                ->map(fn ($day) => (int) $day);
            if ($weekdays->duplicates()->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'appointment_closed_weekdays' => 'Hari tutup tidak boleh dobel.',
                ]);
            }
            $data['appointment_closed_weekdays'] = $weekdays->sort()->values()->all();
        }
        if (array_key_exists('appointment_holidays', $data)) {
            $holidays = collect($data['appointment_holidays'] ?? [])
                ->map(fn ($date) => (string) $date);
            if ($holidays->duplicates()->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'appointment_holidays' => 'Tanggal libur tidak boleh dobel.',
                ]);
            }
            $data['appointment_holidays'] = $holidays->sort()->values()->all();
        }

        $profile->update($data);

        return $this->jsonOrRedirect(
            'settings.business-profile.edit',
            [],
            'Profil bisnis berhasil disimpan.',
            $this->profilePayload($profile->fresh())
        );
    }

    private function profilePayload(BusinessProfile $profile): array
    {
        return [
            ...$profile->only([
                'id', 'business_name', 'business_phone', 'business_address',
                'facebook', 'instagram', 'tiktok', 'google_my_business', 'website',
                'receipt_note_transaction', 'receipt_note_service_order',
                'receipt_note_part_sale', 'receipt_note_part_purchase',
            ]),
            ...$profile->appointmentSettings(),
        ];
    }
}
