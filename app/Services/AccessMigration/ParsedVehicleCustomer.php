<?php

namespace App\Services\AccessMigration;

/**
 * Hasil parsing satu baris kendaraan Access menjadi calon pelanggan.
 *
 * Objek nilai murni: tidak membaca/menulis database. Dipakai nanti oleh
 * importer migrasi Access (belum dibuat) dan diuji dengan data dummy.
 */
final class ParsedVehicleCustomer
{
    /**
     * @param  list<string>  $phones  Nomor dari nama, alamat, lalu note kendaraan.
     * @param  list<string>  $extraPhones  Nomor selain nomor utama, dicatat terpisah.
     * @param  list<string>  $flags  Penanda kasus yang perlu dicek manusia.
     */
    public function __construct(
        public readonly string $plate,
        public readonly string $name,
        public readonly string $address,
        public readonly ?string $phone,
        public readonly array $phones,
        public readonly array $extraPhones,
        public readonly array $flags,
    ) {}
}
