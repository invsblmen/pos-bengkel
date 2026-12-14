<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    'sdms' => [
        'base_url' => env('SDMS_API_BASE', 'https://sdmsdealer-h23.mpm-motor.com:22000'),
        // Server SDMS memang lambat, jadi batasnya 15 detik: cukup untuk
        // jawaban normal, tetap di bawah batas PHP 30 detik dan batas
        // frontend pencarian 20 detik, agar SDMS yang menggantung membalas
        // error terkendali, bukan fatal Maximum execution time.
        'connect_timeout_seconds' => (int) env('SDMS_CONNECT_TIMEOUT_SECONDS', 3),
        'timeout_seconds' => (int) env('SDMS_TIMEOUT_SECONDS', 15),
        // Identitas dealer untuk request checkQrCode SDMS (mengikuti
        // koleksi Postman project). Bisa dioverride lewat .env bila
        // dealer/lokasi berubah.
        'dealer_code' => env('SDMS_DEALER_CODE', 'C1002'),
        'dealer_lat' => env('SDMS_DEALER_LAT', '-7.8241484'),
        'dealer_lng' => env('SDMS_DEALER_LNG', '111.9880316'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
