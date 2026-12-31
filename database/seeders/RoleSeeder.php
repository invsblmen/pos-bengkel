<?php
namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $superRole = Role::firstOrCreate(['name' => 'super-admin']);
        $superRole->syncPermissions(Permission::all());

        $cashierRole = Role::firstOrCreate(['name' => 'cashier']);
        // Paket kasir final keputusan Dany 2026-12-31: sparepart
        // penuh, tanpa laporan manajerial/ekspor/koreksi kas langsung.
        // Kasir juga operator laporan SDMS tahap 1: hanya permission
        // granular batch/retry, tanpa sdms-access/sdms-pkb-manage
        // (login SDMS, wizard PKB manual, SPG tetap manajerial).
        $cashierPermissions = Permission::whereIn('name', [
            'dashboard-access',
            'customers-access',
            'customers-create',
            'customers-edit',
            'vehicles-access',
            'vehicles-create',
            'vehicles-edit',
            'appointments-access',
            'appointments-create',
            'appointments-update',
            'services-access',
            'mechanics-access',
            'service-orders-access',
            'service-orders-create',
            'service-orders-update',
            'part-sales-access',
            'part-sales-create',
            'part-sales-show',
            'part-sales-edit',
            'part-sales-warranty-claim',
            'vouchers-use',
            'parts-access',
            'parts-create',
            'parts-update',
            'part-categories-access',
            'suppliers-access',
            'suppliers-create',
            'suppliers-update',
            'part-purchases-access',
            'part-purchases-create',
            'part-purchases-update',
            'part-purchases-return',
            'parts-stock-access',
            'parts-stock-in',
            'parts-stock-out',
            'parts-stock-adjust',
            'parts-stock-opname',
            'part-stock-history-access',
            'cash-management-access',
            'cash-management-record',
            'cash-management-correction-request',
            'sdms.batch.view',
            'sdms.batch.create',
            'sdms.sync.retry',
        ])->get();
        // sync, bukan give: permission ekstra manual kasir tercabut
        // agar role persis paket final di atas.
        $cashierRole->syncPermissions($cashierPermissions);
    }
}
