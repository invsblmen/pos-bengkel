<?php

namespace Tests\Feature;

use App\Models\Mechanic;
use App\Models\Part;
use App\Models\PartCategory;
use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Voucher;
use App\Models\VoucherEligibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket 4 audit Mekanik/Supplier/Voucher: form satu komponen,
 * picker kelayakan server terbatas, validasi Bahasa Indonesia,
 * peringatan duplikat, dan field manajerial di form edit.
 */
class MechanicSupplierVoucherPaket4Test extends TestCase
{
    use RefreshDatabase;

    private User $staff;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $permissions = [
            'mechanics-access', 'mechanics-create', 'mechanics-update', 'mechanics-delete',
            'suppliers-access', 'suppliers-create', 'suppliers-update', 'suppliers-delete',
            'vouchers-access', 'vouchers-create', 'vouchers-edit', 'vouchers-delete',
            'reports-access',
        ];
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);

        $this->staff = User::factory()->create();
        $this->staff->givePermissionTo(array_diff($permissions, ['reports-access']));
        $this->manager = User::factory()->create();
        $this->manager->givePermissionTo($permissions);
    }

    private function part(string $number, string $name, ?int $categoryId = null): Part
    {
        return Part::create([
            'part_number' => $number, 'name' => $name,
            'buy_price' => 50000, 'sell_price' => 100000, 'stock' => 10,
            'part_category_id' => $categoryId, 'status' => 'active',
        ]);
    }

    private function voucherPayload(array $overrides = []): array
    {
        return array_merge([
            'code' => 'PROMO10', 'name' => 'Promo Sepuluh', 'description' => null,
            'is_active' => true, 'starts_at' => '2026-12-16T08:00', 'ends_at' => '2026-12-31T21:00',
            'quota_total' => 10, 'limit_per_customer' => 2,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'transaction', 'min_purchase' => 0, 'max_discount' => 50000,
            'eligible_parts' => [], 'eligible_part_categories' => [],
            'eligible_services' => [], 'eligible_service_categories' => [],
        ], $overrides);
    }

    #[Test]
    public function edit_voucher_berkelayakan_termuat_utuh_dan_simpan_tanpa_ubah_mempertahankannya(): void
    {
        $category = PartCategory::create(['name' => 'Oli Mesin']);
        $part = $this->part('P4-OLI-1', 'Oli Sintetik', $category->id);
        $voucher = Voucher::create([
            'code' => 'OLI10', 'name' => 'Diskon Oli', 'is_active' => true,
            'quota_total' => 10, 'quota_used' => 3,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'item_part', 'min_purchase' => 0, 'max_discount' => 30000,
            'can_combine_with_discount' => false,
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id, 'eligible_type' => 'part', 'eligible_id' => $part->id,
        ]);
        VoucherEligibility::create([
            'voucher_id' => $voucher->id, 'eligible_type' => 'part_category', 'eligible_id' => $category->id,
        ]);

        // Pilihan lama berlabel utuh, katalog seluruhnya tidak dikirim,
        // saklar gabung lama tidak ada lagi di payload form.
        $this->actingAs($this->staff)
            ->get(route('vouchers.edit', $voucher->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vouchers/Edit')
                ->where('voucher.eligible_parts.0.id', $part->id)
                ->where('voucher.eligible_parts.0.label', 'Oli Sintetik')
                ->where('voucher.eligible_parts.0.detail', 'P4-OLI-1')
                ->where('voucher.eligible_part_categories.0.id', $category->id)
                ->where('voucher.eligible_part_categories.0.label', 'Oli Mesin')
                ->where('voucher.quota_used', 3)
                ->missing('voucher.can_combine_with_discount')
                ->missing('parts')
                ->missing('services')
                ->missing('partCategories')
                ->missing('serviceCategories')
            );

        $this->actingAs($this->staff)
            ->get(route('vouchers.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vouchers/Create')
                ->missing('parts')
                ->missing('services')
            );

        // Simpan tanpa mengubah kelayakan mempertahankannya persis,
        // kolom can_combine lama tidak disentuh form.
        $this->actingAs($this->staff)
            ->put(route('vouchers.update', $voucher->id), $this->voucherPayload([
                'code' => 'OLI10', 'name' => 'Diskon Oli', 'scope' => 'item_part',
                'max_discount' => 30000, 'quota_total' => 10,
                'eligible_parts' => [$part->id],
                'eligible_part_categories' => [$category->id],
            ]))
            ->assertRedirect(route('vouchers.index'));
        $this->assertSame(2, $voucher->eligibilities()->count());
        $this->assertDatabaseHas('voucher_eligibilities', [
            'voucher_id' => $voucher->id, 'eligible_type' => 'part', 'eligible_id' => $part->id,
        ]);
        $this->assertFalse((bool) $voucher->fresh()->can_combine_with_discount);

        // Ganti cakupan ke transaksi tidak meninggalkan kelayakan tersembunyi.
        $this->actingAs($this->staff)
            ->put(route('vouchers.update', $voucher->id), $this->voucherPayload([
                'code' => 'OLI10', 'name' => 'Diskon Oli', 'scope' => 'transaction',
                'eligible_parts' => [$part->id],
            ]))
            ->assertRedirect(route('vouchers.index'));
        $this->assertSame(0, $voucher->eligibilities()->count());
    }

    #[Test]
    public function picker_kelayakan_server_terbatas_dan_mengikuti_permission_voucher(): void
    {
        for ($i = 1; $i <= 25; $i++) {
            $this->part("PICK-{$i}", "PickerPart {$i}");
        }
        $serviceCategory = ServiceCategory::create(['name' => 'Servis Berkala']);
        Service::create([
            'code' => 'SVC-PICK', 'title' => 'PickerService Tune Up', 'price' => 100000,
            'est_time_minutes' => 60, 'status' => 'active',
            'service_category_id' => $serviceCategory->id,
            'incentive_mode' => 'same', 'default_incentive_percentage' => 0,
        ]);

        $response = $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', [
                'type' => 'part', 'q' => 'PickerPart', 'limit' => 20,
            ]))
            ->assertOk()
            ->assertJsonPath('success', true);
        $data = $response->json('data');
        $this->assertCount(20, $data);
        $this->assertSame(['id', 'label', 'detail'], array_keys($data[0]));

        $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'part', 'q' => '']))
            ->assertOk()
            ->assertJsonPath('data', []);

        $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'service', 'q' => 'PickerService']))
            ->assertOk()
            ->assertJsonPath('data.0.label', 'PickerService Tune Up')
            ->assertJsonPath('data.0.detail', 'SVC-PICK');
        $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'service_category', 'q' => 'Berkala']))
            ->assertOk()
            ->assertJsonPath('data.0.label', 'Servis Berkala');

        // Limit di atas 20 ditolak, jenis tidak dikenal ditolak.
        $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'part', 'q' => 'Picker', 'limit' => 21]))
            ->assertUnprocessable();
        $this->actingAs($this->staff)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'customer', 'q' => 'Picker']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('type');

        // Hanya akses daftar voucher tidak cukup untuk picker form.
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('vouchers-access');
        $this->actingAs($viewer)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'part', 'q' => 'Picker']))
            ->assertForbidden();

        // Permission edit saja cukup untuk form edit.
        $editor = User::factory()->create();
        $editor->givePermissionTo('vouchers-edit');
        $this->actingAs($editor)
            ->getJson(route('vouchers.eligibility-search', ['type' => 'part', 'q' => 'PickerPart 1']))
            ->assertOk();
    }

    #[Test]
    public function validasi_voucher_persen_nominal_masa_kuota_dan_kode_unik_ternormalisasi(): void
    {
        Voucher::create([
            'code' => 'PROMO10', 'name' => 'Sudah Ada', 'is_active' => true,
            'quota_total' => 10, 'quota_used' => 4,
            'discount_type' => 'percent', 'discount_value' => 10,
            'scope' => 'transaction', 'min_purchase' => 0,
        ]);

        $cases = [
            [['discount_value' => 101], 'discount_value'],
            [['discount_value' => 0], 'discount_value'],
            [['discount_type' => 'fixed', 'discount_value' => 10000.5], 'discount_value'],
            [['discount_type' => 'fixed', 'discount_value' => -5000], 'discount_value'],
            [['max_discount' => 0], 'max_discount'],
            [['min_purchase' => -1], 'min_purchase'],
            [['quota_total' => 0], 'quota_total'],
            [['limit_per_customer' => 0], 'limit_per_customer'],
            [['starts_at' => '2026-12-31T21:00', 'ends_at' => '2026-12-16T08:00'], 'ends_at'],
            [['starts_at' => '2026-12-16T08:00', 'ends_at' => '2026-12-16T08:00'], 'ends_at'],
            [['code' => ' promo10 '], 'code'],
            [['code' => 'PROMO 10'], 'code'],
        ];
        foreach ($cases as [$override, $field]) {
            $this->actingAs($this->staff)
                ->post(route('vouchers.store'), $this->voucherPayload(
                    array_merge(['code' => 'BARU10'], $override)
                ))
                ->assertSessionHasErrors($field);
        }
        $this->assertSame(1, Voucher::count());

        // Kode huruf kecil ternormalisasi huruf besar saat tersimpan,
        // voucher baru boleh bertumpuk diskon manual.
        $this->actingAs($this->staff)
            ->post(route('vouchers.store'), $this->voucherPayload(['code' => ' hemat-10 ']))
            ->assertRedirect(route('vouchers.index'));
        $created = Voucher::where('code', 'HEMAT-10')->firstOrFail();
        $this->assertTrue((bool) $created->can_combine_with_discount);

        // Kuota tidak boleh diturunkan di bawah yang sudah terpakai.
        $existing = Voucher::where('code', 'PROMO10')->firstOrFail();
        $this->actingAs($this->staff)
            ->put(route('vouchers.update', $existing->id), $this->voucherPayload(['quota_total' => 3]))
            ->assertSessionHasErrors('quota_total');
        $this->assertSame(10, (int) $existing->fresh()->quota_total);
    }

    #[Test]
    public function nama_supplier_sama_diperingatkan_di_master_dan_edit_diri_tidak(): void
    {
        $existing = Supplier::create(['name' => 'PT Sumber  Part', 'is_active' => true]);
        $other = Supplier::create(['name' => 'CV Lain', 'is_active' => true]);

        $this->actingAs($this->staff)
            ->post(route('suppliers.store'), ['name' => ' pt sumber part ', 'is_active' => true])
            ->assertSessionHasErrors('duplicate_name');
        $this->assertSame(2, Supplier::count());

        // Edit diri sendiri dengan nama yang sama tidak memperingatkan.
        $this->actingAs($this->staff)
            ->patch(route('suppliers.update', $existing->id), [
                'name' => 'PT Sumber Part', 'phone' => '081234567890',
                'email' => 'sales@sumber.example', 'is_active' => true,
            ])
            ->assertRedirect(route('suppliers.index'))
            ->assertSessionHasNoErrors();

        $this->actingAs($this->staff)
            ->post(route('suppliers.store'), [
                'name' => 'PT Sumber Part', 'is_active' => true, 'confirm_duplicate' => true,
            ])
            ->assertRedirect(route('suppliers.index'));
        $this->assertSame(3, Supplier::count());

        // Mengganti supplier lain menjadi nama yang sudah ada diperingatkan.
        $this->actingAs($this->staff)
            ->patch(route('suppliers.update', $other->id), [
                'name' => 'pt sumber part', 'is_active' => true,
            ])
            ->assertSessionHasErrors('duplicate_name');

        // Telepon dan email supplier divalidasi menunjuk fieldnya.
        $this->actingAs($this->staff)
            ->post(route('suppliers.store'), [
                'name' => 'Supplier Baru', 'phone' => 'telepon-saya',
                'email' => 'bukan-email', 'is_active' => true,
            ])
            ->assertSessionHasErrors(['phone', 'email']);
    }

    #[Test]
    public function nama_atau_telepon_mekanik_sama_diperingatkan_dan_edit_diri_tidak(): void
    {
        $existing = Mechanic::create([
            'name' => 'Budi Santoso', 'phone' => '081234567890', 'status' => 'active',
            'hourly_rate' => 35000, 'commission_percentage' => 10,
        ]);

        $this->actingAs($this->manager)
            ->post(route('mechanics.store'), [
                'name' => ' budi   santoso ', 'phone' => '089999999999', 'status' => 'active',
            ])
            ->assertSessionHasErrors('duplicate_name');

        // Telepon sama walau format +62 berbeda ikut diperingatkan.
        $this->actingAs($this->manager)
            ->post(route('mechanics.store'), [
                'name' => 'Mekanik Lain', 'phone' => '+62 812-3456-7890', 'status' => 'active',
            ])
            ->assertSessionHasErrors('duplicate_phone');
        $this->assertSame(1, Mechanic::count());

        // Edit diri sendiri tidak memperingatkan nama/teleponnya sendiri.
        $this->actingAs($this->manager)
            ->patch(route('mechanics.update', $existing->id), [
                'name' => 'Budi Santoso', 'phone' => '081234567890',
                'status' => 'active', 'hourly_rate' => 40000, 'commission_percentage' => 12,
            ])
            ->assertRedirect(route('mechanics.index'))
            ->assertSessionHasNoErrors();

        $this->actingAs($this->manager)
            ->post(route('mechanics.store'), [
                'name' => 'Budi Santoso', 'phone' => '089999999999',
                'status' => 'active', 'confirm_duplicate' => true,
            ])
            ->assertRedirect(route('mechanics.index'));
        $this->assertSame(2, Mechanic::count());

        // Komisi persen dan telepon mekanik divalidasi jelas.
        $this->actingAs($this->manager)
            ->post(route('mechanics.store'), [
                'name' => 'Mekanik Persen', 'phone' => 'telepon',
                'status' => 'active', 'commission_percentage' => 101,
            ])
            ->assertSessionHasErrors(['phone', 'commission_percentage']);
    }

    #[Test]
    public function field_manajerial_tidak_terkirim_ke_non_manajerial_di_form_edit_mekanik(): void
    {
        $mechanic = Mechanic::create([
            'name' => 'Mekanik Tarif', 'phone' => '081200000001', 'status' => 'active',
            'hourly_rate' => 35000, 'commission_percentage' => 12.5,
        ]);

        $this->actingAs($this->staff)
            ->get(route('mechanics.edit', $mechanic->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Mechanics/Edit')
                ->where('canViewManagerial', false)
                ->where('mechanic.name', 'Mekanik Tarif')
                ->missing('mechanic.hourly_rate')
                ->missing('mechanic.commission_percentage')
            );

        $this->actingAs($this->staff)
            ->get(route('mechanics.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Mechanics/Create')
                ->where('canViewManagerial', false)
            );

        $this->actingAs($this->manager)
            ->get(route('mechanics.edit', $mechanic->id))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewManagerial', true)
                ->where('mechanic.hourly_rate', 35000)
                ->where('mechanic.commission_percentage', 12.5)
            );

        // Kiriman paksa non-manajerial diabaikan utuh, termasuk yang
        // tidak valid, dan nilai tersimpan tidak berubah.
        $this->actingAs($this->staff)
            ->patch(route('mechanics.update', $mechanic->id), [
                'name' => 'Mekanik Tarif', 'phone' => '081200000001', 'status' => 'active',
                'hourly_rate' => -5, 'commission_percentage' => 999,
            ])
            ->assertRedirect(route('mechanics.index'))
            ->assertSessionHasNoErrors();
        $mechanic->refresh();
        $this->assertSame(35000, (int) $mechanic->hourly_rate);
        $this->assertSame(12.5, (float) $mechanic->commission_percentage);
    }
}
