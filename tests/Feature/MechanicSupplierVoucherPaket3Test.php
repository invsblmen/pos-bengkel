<?php

namespace Tests\Feature;

use App\Models\Mechanic;
use App\Models\PartPurchase;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Voucher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Paket 3 audit Mekanik/Supplier/Voucher: daftar satu pola dari
 * server dan angka manajerial (tarif/komisi mekanik, utang
 * supplier) yang tidak dikirim ke non-manajerial.
 */
class MechanicSupplierVoucherPaket3Test extends TestCase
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

    private function mechanic(string $name, string $status = 'active', array $overrides = []): Mechanic
    {
        return Mechanic::create(array_merge([
            'name' => $name,
            'phone' => '081200000001',
            'employee_number' => 'EMP-'.$name,
            'status' => $status,
            'hourly_rate' => 35000,
            'commission_percentage' => 12.5,
        ], $overrides));
    }

    private function voucher(string $code, array $overrides = []): Voucher
    {
        return Voucher::create(array_merge([
            'code' => $code, 'name' => 'Voucher '.$code, 'is_active' => true,
            'quota_total' => 10, 'quota_used' => 0,
            'discount_type' => 'fixed', 'discount_value' => 10000,
            'scope' => 'transaction', 'min_purchase' => 0,
            'can_combine_with_discount' => false,
        ], $overrides));
    }

    #[Test]
    public function mechanic_list_hides_rate_and_commission_from_non_managerial(): void
    {
        for ($i = 1; $i <= 12; $i++) {
            $this->mechanic("Mekanik {$i}");
        }
        $this->mechanic('Mekanik Lama', 'inactive');
        $this->mechanic('Mekanik Cuti', 'on_leave');

        // Ringkasan atas seluruh data, bukan halaman berjalan;
        // tarif/komisi tidak ada di payload non-manajerial.
        $this->actingAs($this->staff)
            ->get(route('mechanics.index', ['per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Mechanics/Index')
                ->where('mechanics.total', 14)
                ->has('mechanics.data', 10)
                ->where('summary.total', 14)
                ->where('summary.active', 12)
                ->where('summary.inactive', 1)
                ->where('summary.on_leave', 1)
                ->missing('mechanics.data.0.hourly_rate')
                ->missing('mechanics.data.0.commission_percentage')
                ->missing('mechanics.data.0.email')
            );

        // Filter status + pencarian no. pegawai dari server.
        $this->actingAs($this->staff)
            ->get(route('mechanics.index', ['status' => 'inactive']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.total', 1)
                ->where('summary.total', 14)
                ->where('mechanics.data.0.name', 'Mekanik Lama')
            );
        $this->actingAs($this->staff)
            ->get(route('mechanics.index', ['q' => 'EMP-Mekanik Cuti']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.total', 1)
                ->where('summary.on_leave', 1)
            );

        // Manajerial (reports-access) dan super-admin melihat angkanya.
        $this->actingAs($this->manager)
            ->get(route('mechanics.index', ['q' => 'Mekanik Lama']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.data.0.hourly_rate', 35000)
                ->where('mechanics.data.0.commission_percentage', 12.5)
            );
        $super = User::factory()->create();
        $super->assignRole('super-admin');
        $super->givePermissionTo('mechanics-access');
        $this->actingAs($super)
            ->get(route('mechanics.index', ['q' => 'Mekanik Lama']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('mechanics.data.0.hourly_rate', 35000)
            );
    }

    #[Test]
    public function non_managerial_cannot_change_or_erase_mechanic_rate_and_commission(): void
    {
        $mechanic = $this->mechanic('Mekanik Tarif');

        // Form non-manajerial tidak mengirim tarif/komisi; nilai
        // tersimpan tidak boleh ikut terhapus.
        $this->actingAs($this->staff)
            ->patch(route('mechanics.update', $mechanic->id), [
                'name' => 'Mekanik Tarif Baru', 'status' => 'active',
                'hourly_rate' => '', 'commission_percentage' => '',
            ])
            ->assertRedirect();
        $mechanic->refresh();
        $this->assertSame('Mekanik Tarif Baru', $mechanic->name);
        $this->assertSame(35000, $mechanic->hourly_rate);
        $this->assertSame('12.50', (string) $mechanic->commission_percentage);

        // Kiriman paksa dari non-manajerial juga diabaikan server.
        $this->actingAs($this->staff)
            ->postJson(route('mechanics.store'), [
                'name' => 'Mekanik Paksa', 'hourly_rate' => 99999,
                'commission_percentage' => 99,
            ])
            ->assertOk()
            ->assertJsonMissingPath('data.mechanic.hourly_rate');
        $this->assertDatabaseHas('mechanics', ['name' => 'Mekanik Paksa', 'hourly_rate' => 0]);

        // Manajerial tetap bisa mengubahnya.
        $this->actingAs($this->manager)
            ->patch(route('mechanics.update', $mechanic->id), [
                'name' => 'Mekanik Tarif Baru', 'status' => 'active',
                'hourly_rate' => 40000, 'commission_percentage' => 15,
            ])
            ->assertRedirect();
        $this->assertSame(40000, $mechanic->fresh()->hourly_rate);
    }

    #[Test]
    public function supplier_list_hides_debt_from_non_managerial_and_counts_it_for_managerial(): void
    {
        $supplier = Supplier::create([
            'name' => 'Supplier Berutang', 'phone' => '081200000009',
            'email' => 'utang@example.test', 'address' => 'Jl. Kenanga 1',
            'contact_person' => 'Budi', 'is_active' => true,
        ]);
        Supplier::create(['name' => 'Supplier Lama', 'is_active' => false]);
        PartPurchase::create([
            'purchase_number' => 'PP-P3-1', 'supplier_id' => $supplier->id,
            'purchase_date' => now()->toDateString(), 'status' => 'received',
            'total_amount' => 500000, 'grand_total' => 500000, 'remaining_amount' => 300000,
        ]);
        // Pembelian batal tidak masuk utang.
        PartPurchase::create([
            'purchase_number' => 'PP-P3-2', 'supplier_id' => $supplier->id,
            'purchase_date' => now()->toDateString(), 'status' => 'cancelled',
            'total_amount' => 999000, 'remaining_amount' => 999000,
        ]);

        $this->actingAs($this->staff)
            ->get(route('suppliers.index', ['q' => 'Kenanga']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Suppliers/Index')
                ->where('suppliers.total', 1)
                ->where('summary.total', 1)
                ->missing('suppliers.data.0.debt_amount')
            );

        $this->actingAs($this->manager)
            ->get(route('suppliers.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.total', 2)
                ->where('summary.active', 1)
                ->where('summary.inactive', 1)
                ->where('suppliers.data.0.debt_amount', 300000)
            );

        // Filter status nonaktif dari server.
        $this->actingAs($this->staff)
            ->get(route('suppliers.index', ['status' => 'inactive']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('suppliers.total', 1)
                ->where('suppliers.data.0.name', 'Supplier Lama')
                ->where('summary.total', 2)
            );

        // Pesan penolakan hapus tidak membocorkan nominal utang ke
        // non-manajerial, tetapi menyebutnya untuk manajerial.
        $this->actingAs($this->staff)
            ->delete(route('suppliers.destroy', $supplier->id))
            ->assertSessionHasErrors('supplier');
        $staffMessage = session('errors')->first('supplier');
        $this->assertStringNotContainsString('300.000', $staffMessage);

        $this->actingAs($this->manager)
            ->delete(route('suppliers.destroy', $supplier->id))
            ->assertSessionHasErrors('supplier');
        $this->assertStringContainsString('300.000', session('errors')->first('supplier'));
    }

    #[Test]
    public function voucher_list_filters_sorts_summarizes_and_paginates_from_server(): void
    {
        for ($i = 1; $i <= 14; $i++) {
            $this->voucher("AKTIF{$i}", ['quota_used' => $i]);
        }
        $this->voucher('LAMA1', ['is_active' => false, 'description' => 'Promo musim lalu']);
        $this->voucher('PART1', ['scope' => 'item_part']);
        $this->voucher('SERVIS1', ['scope' => 'item_service']);

        // Voucher ke-16 dan seterusnya terjangkau lewat paginasi.
        $this->actingAs($this->staff)
            ->get(route('vouchers.index', ['per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Vouchers/Index')
                ->where('vouchers.total', 17)
                ->where('vouchers.last_page', 2)
                ->has('vouchers.data', 10)
                ->where('summary.total', 17)
                ->where('summary.active', 16)
                ->where('summary.inactive', 1)
                ->missing('vouchers.data.0.min_purchase')
                ->missing('vouchers.data.0.limit_per_customer')
            );

        // Filter cakupan + urutan kuota terpakai dari server.
        $this->actingAs($this->staff)
            ->get(route('vouchers.index', ['scope' => 'item_part']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vouchers.total', 1)
                ->where('summary.total', 1)
                ->where('vouchers.data.0.code', 'PART1')
            );
        $this->actingAs($this->staff)
            ->get(route('vouchers.index', ['sort' => 'quota-used-desc']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vouchers.data.0.code', 'AKTIF14')
            );

        // Pencarian mengenal deskripsi sesuai placeholder.
        $this->actingAs($this->staff)
            ->get(route('vouchers.index', ['q' => 'musim lalu']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vouchers.total', 1)
                ->where('vouchers.data.0.code', 'LAMA1')
            );
    }

    #[Test]
    public function status_endpoints_follow_edit_permissions(): void
    {
        $mechanic = $this->mechanic('Mekanik Status');
        $supplier = Supplier::create(['name' => 'Supplier Status', 'is_active' => true]);
        $voucher = $this->voucher('STATUS1');

        $this->actingAs($this->staff)
            ->patch(route('mechanics.status', $mechanic->id), ['status' => 'inactive'])
            ->assertRedirect();
        $this->assertSame('inactive', $mechanic->fresh()->status);

        $this->actingAs($this->staff)
            ->patch(route('suppliers.status', $supplier->id), ['is_active' => false])
            ->assertRedirect();
        $this->assertFalse($supplier->fresh()->is_active);

        $this->actingAs($this->staff)
            ->patch(route('vouchers.status', $voucher->id), ['is_active' => false])
            ->assertRedirect();
        $this->assertFalse($voucher->fresh()->is_active);

        // Tanpa permission edit, endpoint status tertutup.
        $viewer = User::factory()->create();
        $viewer->givePermissionTo(['mechanics-access', 'suppliers-access', 'vouchers-access']);
        $this->actingAs($viewer)
            ->patchJson(route('mechanics.status', $mechanic->id), ['status' => 'active'])
            ->assertForbidden();
        $this->actingAs($viewer)
            ->patchJson(route('suppliers.status', $supplier->id), ['is_active' => true])
            ->assertForbidden();
        $this->actingAs($viewer)
            ->patchJson(route('vouchers.status', $voucher->id), ['is_active' => true])
            ->assertForbidden();
        $this->assertSame('inactive', $mechanic->fresh()->status);
    }
}
