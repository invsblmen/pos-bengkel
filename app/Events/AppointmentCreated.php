<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class AppointmentCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public array $appointment;

    /**
     * Create a new event instance.
     */
    public function __construct(array $appointment)
    {
        $this->appointment = $appointment;
    }

    /**
     * Get the channels the event should broadcast on.
     *
     * @return array<int, \Illuminate\Broadcasting\Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('workshop.appointments'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'appointment.created';
    }

    // Payload minimal: isi booking tidak disiarkan, klien memuat ulang
    // daftar dari endpoint berpermission.
    public function broadcastWith(): array
    {
        return [
            'id' => $this->appointment['id'] ?? null,
            'status' => $this->appointment['status'] ?? null,
            'scheduled_at' => $this->appointment['scheduled_at'] ?? null,
        ];
    }
}
