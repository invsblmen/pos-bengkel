<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Koreksi tampilan menyesatkan sparepart: stok rendah inventaris
 * mengikuti stok minimal master, dan semua tipe mutasi stok punya
 * label Bahasa Indonesia serta arah yang benar di util bersama.
 */
class PartUiCorrectionTest extends TestCase
{
    use RefreshDatabase;

    private function part(array $attrs = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Part Dummy',
            'part_number' => 'DUMMY-'.uniqid(),
            'buy_price' => 10000,
            'sell_price' => 20000,
            'stock' => 5,
            'minimal_stock' => 0,
            'status' => 'active',
        ], $attrs));
    }

    #[Test]
    public function inventaris_stok_rendah_mengikuti_stok_minimal_master(): void
    {
        // Stok 8 dengan minimal 15 harus rendah, stok 2 tanpa batas
        // minimal tidak rendah, walau reorder_level lama berkata lain.
        $rendah = $this->part(['name' => 'Rendah Dummy', 'stock' => 8, 'minimal_stock' => 15, 'reorder_level' => 5]);
        $tanpaBatas = $this->part(['name' => 'Tanpa Batas Dummy', 'stock' => 2, 'minimal_stock' => 0, 'reorder_level' => 5]);
        Permission::firstOrCreate(['name' => 'reports-access', 'guard_name' => 'web']);
        $user = User::factory()->create();
        $user->givePermissionTo('reports-access');

        $this->actingAs($user)->get(route('reports.parts-inventory.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.low_stock_items', 1)
                ->where('parts.data', fn ($rows) => collect($rows)->contains(
                    fn ($row) => $row['id'] === $rendah->id
                        && $row['minimal_stock'] === 15
                        && $row['status'] === 'low'
                ) && collect($rows)->contains(
                    fn ($row) => $row['id'] === $tanpaBatas->id
                        && $row['minimal_stock'] === 0
                        && $row['status'] === 'good'
                )));

        $this->actingAs($user)->get(route('reports.parts-inventory.index', ['status' => 'low']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('parts.data', 1)
                ->where('parts.data.0.id', $rendah->id));
    }

    #[Test]
    public function semua_tipe_mutasi_stok_punya_label_dan_arah(): void
    {
        $util = file_get_contents(resource_path('js/Utils/stockMovement.js'));

        $expected = [
            'in' => ['Stok Masuk', 'in'],
            'out' => ['Stok Keluar', 'out'],
            'adjustment_in' => ['Penyesuaian Stok Naik', 'in'],
            'adjustment_out' => ['Penyesuaian Stok Turun', 'out'],
            'purchase' => ['Pembelian Diterima', 'in'],
            'purchase_order_received' => ['Pesanan Pembelian Diterima', 'in'],
            'purchase_order_reversal' => ['Pembatalan Pesanan Pembelian', 'out'],
            'purchase_return' => ['Retur Pembelian', 'out'],
            'purchase_correction_in' => ['Koreksi Pembelian (Stok Naik)', 'in'],
            'purchase_correction_out' => ['Koreksi Pembelian (Stok Turun)', 'out'],
            'sale' => ['Penjualan Sparepart', 'out'],
            'sales_order' => ['Penjualan Sparepart', 'out'],
            'sales_order_reversal' => ['Pembatalan Penjualan', 'in'],
        ];

        foreach ($expected as $type => [$label, $direction]) {
            $this->assertStringContainsString(
                "{$type}: { label: '{$label}', direction: '{$direction}' }",
                $util,
                "Tipe mutasi {$type} belum punya label dan arah yang benar."
            );
        }

        // Arah akhir mengikuti selisih stok sesudah-sebelum, bukan tebakan tipe.
        $this->assertStringContainsString("direction = after > before ? 'in' : 'out'", $util);
    }

    private function userWith(string ...$permissions): User
    {
        foreach (['parts-access', 'parts-create', 'parts-update'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        if ($permissions) {
            $user->givePermissionTo($permissions);
        }

        return $user;
    }

    #[Test]
    public function cek_harga_sdms_satu_part_number_formulir(): void
    {
        Http::fake(['*' => Http::response([
            'Result' => [['idproduct' => '06455-DUMMY-901', 'name' => 'PAD SET DUMMY', 'price' => 55000]],
        ])]);

        // Pengguna formulir buat (tanpa parts-access) boleh mengecek.
        $this->actingAs($this->userWith('parts-create'))
            ->withSession(['sdms' => ['access_token' => 'dummy', 'username' => 'dummy', 'idInternal' => 'C1002']])
            ->getJson(route('parts.sdms-price-check', [
                'part_number' => '06455-DUMMY-901',
                'sell_price' => 50000,
                'buy_price' => 30000,
            ]))
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('items.0.sdms_price', 55000)
            ->assertJsonPath('items.0.local_price', 50000)
            ->assertJsonPath('items.0.local_buy_price', 30000)
            ->assertJsonPath('items.0.difference', -5000)
            ->assertJsonPath('items.0.status', 'local_lower');
    }

    #[Test]
    public function cek_harga_sdms_generik_dan_tanpa_permission_ditolak_jelas(): void
    {
        Http::fake();

        $this->actingAs($this->userWith('parts-update'))
            ->withSession(['sdms' => ['access_token' => 'dummy']])
            ->getJson(route('parts.sdms-price-check'))
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJson(fn ($json) => $json->where('message', fn ($m) => str_contains($m, 'generik'))->etc());

        $this->actingAs($this->userWith())
            ->withSession(['sdms' => ['access_token' => 'dummy']])
            ->getJson(route('parts.sdms-price-check', ['part_number' => '06455-DUMMY-901']))
            ->assertForbidden();
    }

    #[Test]
    public function pakai_harga_sdms_hanya_atas_klik_dan_pencarian_master_langsung(): void
    {
        $component = file_get_contents(resource_path('js/Components/Dashboard/SdmsPriceCheck.jsx'));
        $this->assertStringContainsString('onClick={() => onUseAsSellPrice(result.sdms_price)}', $component);
        $this->assertStringContainsString('Pakai sebagai Harga Jual', $component);

        $index = file_get_contents(resource_path('js/Pages/Dashboard/Parts/Index.jsx'));
        $this->assertStringNotContainsString('>Terapkan<', $index);
        $this->assertStringContainsString('setTimeout(() => applyFiltersNow', $index);
        $this->assertStringContainsString("'Cek Harga SDMS'", $index);
        $this->assertStringContainsString('Semua sparepart yang tampil di halaman ini dicek bertahap, 20 per permintaan', $index);
        $this->assertStringNotContainsString('Semua sparepart yang tampil di halaman ini dicek bertahap, 20 per permintaan', $index);
    }
}
