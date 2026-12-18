<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Pages
    |--------------------------------------------------------------------------
    |
    | Halaman Inertia project ini tinggal di resources/js/Pages (huruf
    | besar), sedangkan default paket Inertia menunjuk ke
    | resource_path('js/pages') huruf kecil. Di Windows (Herd) perbedaan
    | itu tidak terasa karena filesystem-nya tidak peka huruf, tetapi di
    | Linux assertInertia gagal menemukan komponen yang sebenarnya ada.
    | Path di bawah menyamakan konfigurasi dengan struktur repo yang
    | sebenarnya, tanpa mengubah perilaku runtime: pemeriksaan keberadaan
    | halaman saat render tetap mati, saat test tetap hidup.
    |
    */

    'pages' => [

        'ensure_pages_exist' => false,

        'paths' => [

            resource_path('js/Pages'),

        ],

        'extensions' => [

            'js',
            'jsx',
            'svelte',
            'ts',
            'tsx',
            'vue',

        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | History
    |--------------------------------------------------------------------------
    |
    | Data halaman (pelanggan/order) di history.state browser dienkripsi
    | agar tidak terbaca lagi lewat tombol Back sesudah logout di PC
    | bersama. Butuh secure context; Herd HTTPS memenuhinya, dan klien
    | Inertia jatuh ke perilaku lama dengan peringatan bila SSL absen.
    |
    */

    'history' => [

        'encrypt' => true,

    ],

    'testing' => [

        'ensure_pages_exist' => true,

    ],

];
