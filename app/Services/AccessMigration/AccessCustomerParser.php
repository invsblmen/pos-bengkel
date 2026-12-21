<?php

namespace App\Services\AccessMigration;

/**
 * Parser pelanggan untuk migrasi Access ke pos-bengkel.
 *
 * Port PHP dari prototipe yang teruji 29/29 dengan data dummy pada
 * 15 Desember 2026. Aturan yang sudah diputuskan pemilik:
 *
 * 1. Nomor HP yang diselipkan di Pemilik/Alamat/Note/Keterangan servis
 *    diekstrak, dinormalisasi ke format 08..., dan dibersihkan dari teksnya.
 * 2. Dedup nama+alamat HANYA bila alamat terisi.
 * 3. Alamat kosong tidak pernah digabung berdasarkan nama saja
 *    (grup nama terbesar berisi 3.595 kendaraan, hampir pasti placeholder).
 * 4. Nomor HP yang sama hanya menggabungkan bila nama mirip; nomor bersama
 *    keluarga dengan nama berbeda ditandai, bukan digabung.
 * 5. Nomor dari keterangan servis dipakai per plat hanya bila kendaraan
 *    belum punya nomor, diambil dari servis paling baru.
 *
 * Kelas ini murni logika: tidak menulis data, bukan importer. Dua kasus
 * tepi ditandai lewat flags/alasan, bukan diputuskan diam-diam:
 * nama yang isinya hanya nomor HP, dan nama+alamat sama tetapi nomor beda.
 * Lihat docs/MIGRASI-ACCESS-PEMETAAN.md.
 */
final class AccessCustomerParser
{
    /**
     * Kandidat nomor: awalan +62 / 62 / 08, lalu digit yang boleh dipisah
     * spasi, titik, atau strip. Garis miring sengaja tidak diizinkan supaya
     * pola tanggal seperti 08/12/2026 tidak ikut tertangkap (temuan di Note
     * kendaraan: 738 baris berpola, hanya 656 yang nomor valid).
     */
    private const CANDIDATE = '/(?<!\d)(?:\+62|62|0)8(?:[\s.\-]?\d){7,12}(?!\d)/';

    /**
     * Kembalikan nomor dalam format 08... bila valid, selain itu null.
     *
     * Valid = nomor seluler Indonesia: diawali 08 setelah normalisasi,
     * panjang total 10-14 digit. Nomor rumah (021...) dan potongan
     * tanggal ditolak.
     */
    public static function normalizePhone(string $raw): ?string
    {
        $digits = preg_replace('/\D/', '', $raw) ?? '';

        if (str_starts_with($digits, '62')) {
            $digits = '0'.substr($digits, 2);
        }

        if (! str_starts_with($digits, '08')) {
            return null;
        }

        $length = strlen($digits);
        if ($length < 10 || $length > 14) {
            return null;
        }

        // Digit ketiga nomor seluler Indonesia tidak pernah 0.
        if ($digits[2] === '0') {
            return null;
        }

        return $digits;
    }

    /**
     * Semua nomor valid di teks, urut kemunculan, tanpa duplikat.
     *
     * @return list<string>
     */
    public static function extractPhones(?string $text): array
    {
        if ($text === null || $text === '') {
            return [];
        }

        preg_match_all(self::CANDIDATE, $text, $matches);

        $found = [];
        foreach ($matches[0] as $candidate) {
            $phone = self::normalizePhone($candidate);
            if ($phone !== null && ! in_array($phone, $found, true)) {
                $found[] = $phone;
            }
        }

        return $found;
    }

    /** Buang nomor HP (valid) dan labelnya dari teks, rapikan sisanya. */
    public static function cleanText(?string $text): string
    {
        if ($text === null || $text === '') {
            return '';
        }

        $cleaned = preg_replace_callback(
            self::CANDIDATE,
            fn (array $match): string => self::normalizePhone($match[0]) !== null ? ' ' : $match[0],
            $text,
        ) ?? $text;

        // Label yang tertinggal, mis. "Budi HP:" menjadi "Budi".
        $cleaned = preg_replace('/\b(?:hp|telp|telepon|wa|whatsapp)\b\.?\s*[:\-]?/i', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\(\s*\)|\[\s*\]/', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\s*[,;\/\-]\s*(?=[,;\/\-]|$)/', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\s+/', ' ', $cleaned) ?? $cleaned;

        return trim($cleaned, " ,;/-");
    }

    /** Kunci perbandingan: huruf besar, tanpa aksen/tanda baca, spasi tunggal. */
    public static function normalizeKey(?string $text): string
    {
        if ($text === null || $text === '') {
            return '';
        }

        $ascii = $text;
        if (class_exists(\Transliterator::class)) {
            $transliterator = \Transliterator::create('NFKD; [:Nonspacing Mark:] Remove; NFC');
            if ($transliterator !== null) {
                $ascii = $transliterator->transliterate($text) ?: $text;
            }
        }

        $key = preg_replace('/[^A-Z0-9]+/', ' ', strtoupper($ascii)) ?? '';

        return trim(preg_replace('/\s+/', ' ', $key) ?? '');
    }

    /**
     * Mirip = sama persis setelah normalisasi, atau satu nama adalah
     * awalan kata utuh dari nama lain ("BUDI" vs "BUDI SANTOSO"), atau
     * berbagi minimal dua kata yang sama.
     */
    public static function namesSimilar(string $a, string $b): bool
    {
        $keyA = self::normalizeKey($a);
        $keyB = self::normalizeKey($b);

        if ($keyA === '' || $keyB === '') {
            return false;
        }

        if ($keyA === $keyB) {
            return true;
        }

        $wordsA = explode(' ', $keyA);
        $wordsB = explode(' ', $keyB);

        if (array_slice($wordsB, 0, count($wordsA)) === $wordsA
            || array_slice($wordsA, 0, count($wordsB)) === $wordsB) {
            return true;
        }

        return count(array_intersect($wordsA, $wordsB)) >= 2;
    }

    /**
     * Parsing satu kendaraan Access menjadi calon pelanggan.
     *
     * @param  list<array{date: string, note: string}>  $serviceNotes
     *         Keterangan servis untuk plat ini beserta tanggal ISO-nya.
     */
    public static function parseVehicle(
        string $plate,
        ?string $ownerRaw,
        ?string $addressRaw = null,
        ?string $noteRaw = null,
        array $serviceNotes = [],
    ): ParsedVehicleCustomer {
        $name = self::cleanText($ownerRaw);
        $address = self::cleanText($addressRaw);

        // Nomor utama diambil dari nama, lalu alamat, lalu note kendaraan;
        // nomor tambahan dicatat terpisah, tidak dibuang.
        $phones = [];
        foreach ([$ownerRaw, $addressRaw, $noteRaw] as $source) {
            foreach (self::extractPhones($source) as $phone) {
                if (! in_array($phone, $phones, true)) {
                    $phones[] = $phone;
                }
            }
        }

        $phone = $phones[0] ?? null;

        if ($phone === null && $serviceNotes !== []) {
            // Cadangan: nomor dari keterangan servis paling baru untuk plat ini.
            $sorted = $serviceNotes;
            usort($sorted, fn (array $a, array $b): int => strcmp($b['date'], $a['date']));

            foreach ($sorted as $serviceNote) {
                $servicePhones = self::extractPhones($serviceNote['note']);
                if ($servicePhones !== []) {
                    $phone = $servicePhones[0];
                    break;
                }
            }
        }

        $extraPhones = array_values(array_filter(
            $phones,
            fn (string $candidate): bool => $candidate !== $phone,
        ));

        $flags = [];

        // Kasus tepi 1: nama isinya hanya nomor HP sehingga kosong setelah
        // dibersihkan. Nama pengganti belum diputuskan; importer nanti
        // wajib menandai baris ini, bukan mengarang nama.
        if ($name === '') {
            $flags[] = 'nama_kosong_setelah_dibersihkan';
        }

        if (count($phones) > 1) {
            $flags[] = 'lebih_dari_satu_nomor';
        }

        $serviceNumbers = [];
        foreach ($serviceNotes as $serviceNote) {
            foreach (self::extractPhones($serviceNote['note']) as $servicePhone) {
                $serviceNumbers[$servicePhone] = true;
            }
        }

        if (count($serviceNumbers) > 1 && $phones === []) {
            $flags[] = 'nomor_servis_berubah_antarwaktu';
        }

        return new ParsedVehicleCustomer(
            plate: $plate,
            name: $name,
            address: $address,
            phone: $phone,
            phones: $phones,
            extraPhones: $extraPhones,
            flags: $flags,
        );
    }

    /**
     * Putuskan dua kendaraan boleh jadi satu pelanggan atau tidak.
     *
     * @return array{merge: bool, reason: string}
     */
    public static function mergeDecision(ParsedVehicleCustomer $a, ParsedVehicleCustomer $b): array
    {
        $sameName = $a->name !== ''
            && self::normalizeKey($a->name) === self::normalizeKey($b->name);
        $addressA = self::normalizeKey($a->address);
        $addressB = self::normalizeKey($b->address);
        $samePhone = $a->phone !== null && $a->phone === $b->phone;

        if ($addressA !== '' && $addressB !== '') {
            if ($sameName && $addressA === $addressB) {
                // Kasus tepi 2: nama+alamat sama persis tetapi nomor HP
                // berbeda. Ditahan dari penggabungan otomatis supaya tidak
                // mencampur dua orang; perlu dicek manusia.
                if ($a->phone !== null && $b->phone !== null && $a->phone !== $b->phone) {
                    return ['merge' => false, 'reason' => 'nama_alamat_sama_tapi_nomor_beda_perlu_dicek'];
                }

                return ['merge' => true, 'reason' => 'nama_dan_alamat_terisi_sama'];
            }

            if ($samePhone && self::namesSimilar($a->name, $b->name)) {
                return ['merge' => true, 'reason' => 'nomor_sama_nama_mirip'];
            }

            return ['merge' => false, 'reason' => 'alamat_terisi_tidak_cocok'];
        }

        // Salah satu / kedua alamat kosong: nama saja tidak cukup.
        if ($samePhone) {
            if (self::namesSimilar($a->name, $b->name)) {
                return ['merge' => true, 'reason' => 'alamat_kosong_nomor_sama_nama_mirip'];
            }

            return ['merge' => false, 'reason' => 'nomor_sama_nama_beda_mungkin_nomor_keluarga'];
        }

        return ['merge' => false, 'reason' => 'alamat_kosong_tidak_digabung_dari_nama'];
    }
}
