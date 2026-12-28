<?php
return [
    // Pengiriman PKB otomatis mati secara bawaan. Nyalakan hanya sesudah
    // pengirim SDMS terverifikasi dummy dan disetujui pemilik.
    'sync_enabled' => env('SDMS_SYNC_ENABLED', false),
    'sync_max_attempts' => (int) env('SDMS_SYNC_MAX_ATTEMPTS', 3),
];
