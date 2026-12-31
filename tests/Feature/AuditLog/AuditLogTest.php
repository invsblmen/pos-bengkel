<?php

namespace Tests\Feature\AuditLog;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Part;
use App\Models\PaymentSetting;
use App\Models\User;
use App\Services\AuditLogger;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;
use LogicException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AuditLogTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(PermissionSeeder::class);
        $this->seed(RoleSeeder::class);

        $this->superAdmin = User::factory()->create(['name' => 'Super Admin Dummy']);
        $this->superAdmin->assignRole('super-admin');

        $this->cashier = User::factory()->create(['name' => 'Kasir Dummy']);
        $this->cashier->assignRole('cashier');

        AuditLogger::flushActorCache();
        AuditLog::query()->delete();
    }

    public function test_kasir_tercatat_dengan_nilai_sebelum_sesudah(): void
    {
        $this->actingAs($this->cashier);

        $customer = Customer::create(['name' => 'Pelanggan Dummy', 'phone' => '0800000000']);
        $customer->update(['phone' => '0811111111']);

        $created = AuditLog::where('event', 'created')->where('auditable_type', Customer::class)->first();
        $this->assertNotNull($created);
        $this->assertSame($this->cashier->id, $created->actor_id);
        $this->assertSame('Kasir Dummy', $created->actor_name);
        $this->assertStringContainsString('cashier', $created->actor_roles);
        $this->assertSame('Pelanggan Dummy', $created->new_values['name']);

        $updated = AuditLog::where('event', 'updated')->where('auditable_type', Customer::class)->first();
        $this->assertNotNull($updated);
        $this->assertSame('0800000000', $updated->old_values['phone']);
        $this->assertSame('0811111111', $updated->new_values['phone']);
    }

    public function test_hapus_tercatat(): void
    {
        $this->actingAs($this->cashier);

        $customer = Customer::create(['name' => 'Pelanggan Hapus Dummy']);
        $customer->delete();

        $deleted = AuditLog::where('event', 'deleted')->where('auditable_type', Customer::class)->first();
        $this->assertNotNull($deleted);
        $this->assertSame('Pelanggan Hapus Dummy', $deleted->old_values['name']);
    }

    public function test_super_admin_data_biasa_tidak_tercatat(): void
    {
        $this->actingAs($this->cashier);
        $customer = Customer::create(['name' => 'Pelanggan Dummy']);
        AuditLog::query()->delete();

        $this->actingAs($this->superAdmin);
        $customer->update(['name' => 'Diubah Super Admin']);
        Customer::create(['name' => 'Dibuat Super Admin']);

        $this->assertSame(0, AuditLog::count());
    }

    public function test_super_admin_pengaturan_tercatat_dan_rahasia_disamarkan(): void
    {
        $this->actingAs($this->superAdmin);

        $setting = PaymentSetting::create([]);
        $setting->update([
            'midtrans_enabled' => true,
            'midtrans_server_key' => 'kunci-rahasia-dummy',
        ]);

        $log = AuditLog::where('event', 'settings_changed')->first();
        $this->assertNotNull($log);
        $this->assertSame($this->superAdmin->id, $log->actor_id);
        $this->assertSame(AuditLogger::REDACTED, $log->new_values['midtrans_server_key']);
        $this->assertStringNotContainsString('kunci-rahasia-dummy', json_encode(AuditLog::all()->toArray()));
    }

    public function test_super_admin_role_dan_permission_tercatat(): void
    {
        $this->actingAs($this->superAdmin);

        $permissionId = Permission::where('name', 'customers-access')->value('id');

        $this->post(route('roles.store'), [
            'name' => 'grup-dummy',
            'selectedPermission' => [$permissionId],
            'audit_reason' => 'Grup uji dummy',
        ])->assertRedirect();

        $this->assertNotNull(AuditLog::where('auditable_type', Role::class)->where('event', 'created')->first());

        $permissionsLog = AuditLog::where('event', 'role_permissions_changed')->first();
        $this->assertNotNull($permissionsLog);
        $this->assertSame(['customers-access'], $permissionsLog->new_values['permissions']);
        $this->assertSame('Grup uji dummy', $permissionsLog->reason);

        // Penugasan role ke user oleh super admin juga tercatat.
        $this->put(route('users.update', $this->cashier), [
            'name' => $this->cashier->name,
            'email' => $this->cashier->email,
            'selectedRoles' => ['grup-dummy'],
        ])->assertRedirect();

        $assigned = AuditLog::where('event', 'role_assigned')->first();
        $this->assertNotNull($assigned);
        $this->assertSame(['cashier'], $assigned->old_values['roles']);
        $this->assertSame(['grup-dummy'], $assigned->new_values['roles']);
    }

    public function test_password_user_tidak_masuk_log(): void
    {
        $this->actingAs($this->cashier);

        $user = User::create([
            'name' => 'Pengguna Dummy',
            'email' => 'pengguna@dummy.test',
            'password' => 'password-dummy-rahasia',
        ]);
        $user->update(['password' => 'password-dummy-baru']);

        $logs = AuditLog::where('auditable_type', User::class)->get();
        $this->assertNotEmpty($logs);
        $encoded = json_encode($logs->toArray());
        $this->assertStringNotContainsString('password-dummy', $encoded);
        foreach ($logs as $log) {
            if (isset($log->new_values['password'])) {
                $this->assertSame(AuditLogger::REDACTED, $log->new_values['password']);
            }
        }
    }

    public function test_alasan_tercatat_dan_require_reason_menolak_kosong(): void
    {
        $this->actingAs($this->cashier);

        AuditLogger::withReason('Koreksi dummy beralasan', function () {
            Customer::create(['name' => 'Pelanggan Beralasan Dummy']);
        });

        $log = AuditLog::where('auditable_type', Customer::class)->first();
        $this->assertSame('Koreksi dummy beralasan', $log->reason);

        $this->expectException(ValidationException::class);
        AuditLogger::requireReason('  ');
    }

    public function test_login_logout_dan_login_gagal_tercatat_tanpa_password(): void
    {
        $this->post('/login', [
            'email' => $this->cashier->email,
            'password' => 'password',
        ])->assertRedirect(route('dashboard', absolute: false));

        $this->assertNotNull(AuditLog::where('event', 'login')->where('actor_id', $this->cashier->id)->first());

        $this->post('/logout');
        $this->assertNotNull(AuditLog::where('event', 'logout')->where('actor_id', $this->cashier->id)->first());

        $this->post('/login', [
            'email' => $this->cashier->email,
            'password' => 'password-salah-dummy',
        ]);
        $this->assertGuest();

        $failed = AuditLog::where('event', 'login_failed')->first();
        $this->assertNotNull($failed);
        $this->assertSame($this->cashier->email, $failed->new_values['email']);
        $this->assertStringNotContainsString('password-salah-dummy', json_encode(AuditLog::all()->toArray()));
    }

    public function test_viewer_hanya_super_admin(): void
    {
        // Handler aplikasi mengubah 403 non-JSON menjadi redirect;
        // permintaan JSON membuktikan penolakan permission-nya.
        $this->actingAs($this->cashier)
            ->getJson(route('audit-logs.index'))
            ->assertForbidden();
        $this->actingAs($this->cashier)
            ->get(route('audit-logs.index'))
            ->assertRedirect();

        $this->actingAs($this->superAdmin)
            ->get(route('audit-logs.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/AuditLogs/Index')
                ->has('logs.data'));
    }

    public function test_tidak_ada_rute_ubah_hapus_log(): void
    {
        $this->assertFalse(Route::has('audit-logs.update'));
        $this->assertFalse(Route::has('audit-logs.destroy'));
        $this->assertFalse(Route::has('audit-logs.store'));

        $this->actingAs($this->superAdmin)
            ->delete('/dashboard/audit-logs/1')
            ->assertNotFound();
    }

    public function test_model_log_menolak_update_dan_delete(): void
    {
        $this->actingAs($this->cashier);
        Customer::create(['name' => 'Pelanggan Dummy']);
        $log = AuditLog::firstOrFail();

        try {
            $log->update(['event' => 'diubah']);
            $this->fail('Update audit log seharusnya ditolak.');
        } catch (LogicException) {
            $this->assertSame('created', $log->fresh()->event);
        }

        $this->expectException(LogicException::class);
        $log->delete();
    }

    public function test_field_berisik_dan_turunan_tidak_tercatat(): void
    {
        $this->actingAs($this->cashier);

        $part = Part::create([
            'part_number' => 'DUMMY-001',
            'name' => 'Part Dummy',
            'buy_price' => 1000,
            'sell_price' => 2000,
            'stock' => 5,
        ]);
        AuditLog::query()->delete();

        // Perubahan stok saja: tercatat di mutasi stok, bukan audit part.
        $part->update(['stock' => 4]);
        $part->touch();

        $this->assertSame(0, AuditLog::count());

        // Perubahan harga tercatat sebagai price_changed.
        $part->update(['sell_price' => 2500]);
        $log = AuditLog::where('event', 'price_changed')->first();
        $this->assertNotNull($log);
        $this->assertSame(2000, $log->old_values['sell_price']);
        $this->assertSame(2500, $log->new_values['sell_price']);
    }

    public function test_batch_impor_satu_peristiwa_tanpa_baris_per_data(): void
    {
        $this->actingAs($this->cashier);

        AuditLogger::batch('Impor Access dummy', function () {
            Customer::create(['name' => 'Impor Dummy 1']);
            Customer::create(['name' => 'Impor Dummy 2']);
        }, ['customers' => 2]);

        $this->assertSame(1, AuditLog::count());
        $log = AuditLog::first();
        $this->assertSame('batch_import', $log->event);
        $this->assertSame(2, $log->new_values['customers']);
    }

    public function test_arsip_retensi_ekspor_dulu_hapus_atas_perintah(): void
    {
        Storage::fake('local');

        $old = AuditLog::create([
            'actor_name' => 'Kasir Dummy',
            'event' => 'created',
            'auditable_label' => 'Customer #1: Dummy Lama',
            'created_at' => now()->subYears(AuditLogger::RETENTION_YEARS + 1),
        ]);
        AuditLog::create([
            'actor_name' => 'Kasir Dummy',
            'event' => 'created',
            'auditable_label' => 'Customer #2: Dummy Baru',
            'created_at' => now(),
        ]);

        // Tanpa opsi: tidak menghapus apa pun.
        $this->artisan('audit:archive')->assertSuccessful();
        $this->assertSame(2, AuditLog::count());

        // Ekspor saja: file ada, baris masih utuh.
        $this->artisan('audit:archive', ['--export' => true])->assertSuccessful();
        $this->assertSame(2, AuditLog::count());
        $this->assertNotEmpty(Storage::disk('local')->files('audit-archive'));

        // Ekspor + hapus: hanya baris melewati retensi yang hilang.
        $this->artisan('audit:archive', ['--export' => true, '--delete' => true])->assertSuccessful();
        $this->assertSame(1, AuditLog::count());
        $this->assertNull(AuditLog::find($old->id));
    }

    public function test_viewer_filter_dan_pagination_props(): void
    {
        for ($i = 1; $i <= 30; $i++) {
            AuditLog::create([
                'actor_id' => $this->cashier->id,
                'actor_name' => 'Kasir Dummy',
                'actor_roles' => 'cashier',
                'event' => $i <= 3 ? 'price_changed' : 'updated',
                'auditable_type' => Part::class,
                'auditable_id' => $i,
                'auditable_label' => "Part Dummy {$i}",
                'reason' => $i === 1 ? 'Harga naik dummy' : null,
                'created_at' => now(),
            ]);
        }

        $this->actingAs($this->superAdmin)
            ->get(route('audit-logs.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/AuditLogs/Index')
                ->has('logs.data', 25)
                ->where('logs.total', 30)
                ->has('events')
                ->has('actors')
                ->has('types'));

        $this->actingAs($this->superAdmin)
            ->get(route('audit-logs.index', ['event' => 'price_changed', 'search' => 'Harga naik']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('logs.data', 1)
                ->where('logs.data.0.reason', 'Harga naik dummy')
                ->where('filters.event', 'price_changed'));
    }

    public function test_audit_reason_dari_request_tercatat_saat_hapus(): void
    {
        $this->cashier->givePermissionTo('customers-delete');
        $customer = Customer::create(['name' => 'Pelanggan Hapus Beralasan Dummy']);
        AuditLog::query()->delete();

        $this->actingAs($this->cashier)
            ->delete(route('customers.destroy', $customer), ['audit_reason' => 'Data dobel dummy'])
            ->assertRedirect();

        $log = AuditLog::where('event', 'deleted')->where('auditable_type', Customer::class)->first();
        $this->assertNotNull($log);
        $this->assertSame('Data dobel dummy', $log->reason);
    }

    public function test_audit_reason_pengaturan_super_admin_tercatat(): void
    {
        $this->actingAs($this->superAdmin)
            ->put(route('settings.payments.update'), [
                'default_gateway' => 'cash',
                'audit_reason' => 'Arahan pemilik dummy',
            ])
            ->assertRedirect();

        $log = AuditLog::where('event', 'settings_changed')->latest('id')->first();
        $this->assertNotNull($log);
        $this->assertSame('Arahan pemilik dummy', $log->reason);
    }
}
