<?php

namespace Tests\Feature\Parts;

use App\Models\Part;
use App\Models\PartCategory;
use App\Models\User;
use Database\Seeders\PartCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Daftar kategori sparepart: jumlah part pemakai satu definisi dengan
 * saringan master, nama bawaan Bahasa Indonesia, dan aksi mengikuti
 * permission.
 */
class PartCategoryListTest extends TestCase
{
    use RefreshDatabase;

    private function userWith(array $permissions): User
    {
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        return $user;
    }

    private function part(array $attrs = []): Part
    {
        return Part::create(array_merge([
            'name' => 'Part Dummy '.uniqid(),
            'part_number' => 'DUMMY-'.uniqid(),
            'buy_price' => 10000,
            'sell_price' => 20000,
            'stock' => 5,
            'status' => 'active',
        ], $attrs));
    }

    #[Test]
    public function jumlah_part_per_kategori_menghitung_kolom_utama_dan_pivot_tanpa_dobel(): void
    {
        $kategori = PartCategory::create(['name' => 'Mesin']);
        $lain = PartCategory::create(['name' => 'Rem']);

        // Tersinkron: kolom utama dan pivot sama, tetap dihitung satu.
        $sinkron = $this->part(['part_category_id' => $kategori->id]);
        $sinkron->categories()->sync([$kategori->id]);
        // Hanya kolom utama.
        $this->part(['part_category_id' => $kategori->id]);
        // Hanya pivot.
        $pivotSaja = $this->part(['part_category_id' => $lain->id]);
        $pivotSaja->categories()->sync([$kategori->id]);
        // Kategori lain tidak ikut.
        $this->part(['part_category_id' => $lain->id]);

        $user = $this->userWith(['part-categories-access']);

        $this->actingAs($user)->get(route('part-categories.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('categories.data', fn ($rows) => collect($rows)->contains(
                    fn ($row) => $row['id'] === $kategori->id && (int) $row['parts_count'] === 3
                ) && collect($rows)->contains(
                    fn ($row) => $row['id'] === $lain->id && (int) $row['parts_count'] === 2
                ))
                ->where('can.create', false)
                ->where('can.edit', false)
                ->where('can.delete', false));
    }

    #[Test]
    public function aksi_kategori_mengikuti_permission(): void
    {
        $user = $this->userWith([
            'part-categories-access',
            'part-categories-create',
            'part-categories-edit',
            'part-categories-delete',
        ]);

        $this->actingAs($user)->get(route('part-categories.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('can.create', true)
                ->where('can.edit', true)
                ->where('can.delete', true));
    }

    #[Test]
    public function hapus_kategori_terpakai_ditolak_dengan_jumlah_part(): void
    {
        $kategori = PartCategory::create(['name' => 'Mesin']);
        $part = $this->part(['part_category_id' => $kategori->id]);
        $part->categories()->sync([$kategori->id]);

        $user = $this->userWith(['part-categories-access', 'part-categories-delete']);

        $this->actingAs($user)
            ->from(route('part-categories.index'))
            ->delete(route('part-categories.destroy', $kategori->id))
            ->assertSessionHasErrors('error');

        $this->assertDatabaseHas('part_categories', ['id' => $kategori->id]);
        $this->assertStringContainsString(
            '1 sparepart',
            session('errors')->first('error')
        );
    }

    #[Test]
    public function seeder_kategori_memakai_nama_bahasa_indonesia(): void
    {
        (new PartCategorySeeder)->run();

        $names = PartCategory::pluck('name')->all();
        $this->assertContains('Mesin', $names);
        $this->assertContains('Rem', $names);
        $this->assertContains('Kelistrikan', $names);
        $this->assertNotContains('Engine Parts', $names);
        $this->assertNotContains('Brake Parts', $names);
    }

    #[Test]
    public function backfill_hanya_mengganti_nama_bawaan_inggris_yang_persis(): void
    {
        $bawaan = PartCategory::create([
            'name' => 'Engine Parts',
            'description' => 'Suku cadang mesin',
            'sort_order' => 1,
        ]);
        $diubahPengguna = PartCategory::create([
            'name' => 'Engine Parts Bengkel',
            'description' => 'Kategori buatan sendiri',
        ]);
        $deskripsiDiubah = PartCategory::create([
            'name' => 'Brake Parts',
            'description' => 'Deskripsi saya sendiri',
            'sort_order' => 4,
        ]);

        $migration = require database_path(
            'migrations/2026_12_14_000005_rename_default_part_categories_to_indonesian.php'
        );
        $migration->up();

        $this->assertSame('Mesin', $bawaan->fresh()->name);
        $this->assertSame('Engine Parts Bengkel', $diubahPengguna->fresh()->name);
        $this->assertSame('Kategori buatan sendiri', $diubahPengguna->fresh()->description);
        // Nama bawaan persis diganti, deskripsi buatan pengguna dipertahankan.
        $this->assertSame('Rem', $deskripsiDiubah->fresh()->name);
        $this->assertSame('Deskripsi saya sendiri', $deskripsiDiubah->fresh()->description);

        // Menjalankan ulang tidak mengubah apa pun lagi.
        $migration->up();
        $this->assertSame(3, DB::table('part_categories')->count());
    }
}
