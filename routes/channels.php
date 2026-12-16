<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

// Sinyal perubahan booking hanya untuk pemegang permission booking;
// payloadnya minimal (id/status/jadwal), isi dimuat ulang via HTTP.
Broadcast::channel('workshop.appointments', function ($user) {
    return $user->can('appointments-access');
});
