<?php

namespace Database\Seeders;

use App\Models\VehicleType;
use Illuminate\Database\Seeder;

// Tipe motor awal agar master tidak kosong; merek lain ditambah dari
// pengelolaan master. Idempoten dan tanpa data pelanggan.
class VehicleTypeSeeder extends Seeder
{
    public function run(): void
    {
        $types = [
            ['Honda', 'Beat', null],
            ['Honda', 'Beat', 'CBS'],
            ['Honda', 'Vario', '125'],
            ['Honda', 'Vario', '160'],
            ['Honda', 'Scoopy', null],
            ['Honda', 'PCX', '160'],
            ['Honda', 'Supra X', '125'],
            ['Honda', 'Revo', null],
        ];

        foreach ($types as [$brand, $model, $variant]) {
            VehicleType::firstOrCreate([
                'brand' => $brand,
                'model' => $model,
                'variant' => $variant,
                'year_from' => null,
                'year_to' => null,
            ], ['is_active' => true]);
        }
    }
}
