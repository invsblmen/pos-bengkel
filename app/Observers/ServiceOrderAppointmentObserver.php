<?php

namespace App\Observers;

use App\Events\AppointmentUpdated;
use App\Models\Appointment;
use App\Models\ServiceOrder;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Support\Facades\Schema;

// Sesudah check-in, status booking mengikuti Order Service-nya di
// semua jalur perubahan status order (endpoint status, edit, dll).
class ServiceOrderAppointmentObserver
{
    use DispatchesBroadcastSafely;

    public function updated(ServiceOrder $order): void
    {
        if (! $order->wasChanged('status') || ! Schema::hasColumn('appointments', 'service_order_id')) {
            return;
        }

        $appointment = Appointment::query()
            ->where('service_order_id', $order->id)
            ->first();
        if (! $appointment) {
            return;
        }

        $appointment->syncFromServiceOrder($order);

        $this->dispatchBroadcastSafely(
            fn () => broadcast(new AppointmentUpdated([
                'id' => $appointment->id,
                'status' => $appointment->status,
                'scheduled_at' => $appointment->scheduled_at?->format('Y-m-d H:i:s'),
            ])),
            AppointmentUpdated::class
        );
    }
}
