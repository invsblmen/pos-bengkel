<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;

class PermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $permissions = [
            // dashboard
            'dashboard-access',

            // users
            'users-access', 'users-create', 'users-update', 'users-delete',

            // roles
            'roles-access', 'roles-create', 'roles-update', 'roles-delete',

            // permissions
            'permissions-access', 'permissions-create', 'permissions-update', 'permissions-delete',

            // customers
            'customers-access', 'customers-create', 'customers-edit', 'customers-delete',

            // reports
            'reports-access',

            // imports (menulis master dan transaksi, bukan sekadar laporan)
            'imports-access', 'imports-create',

            // sdms: akses integrasi umum (login, token, delivery, SPG)
            // terpisah dari wizard PKB
            'sdms-access', 'sdms-pkb-manage', 'sdms.sync.retry', 'sdms.batch.view', 'sdms.batch.create',

            // payment settings
            'payment-settings-access',

            // whatsapp: operasional (log, antrean, retry) terpisah dari
            // konfigurasi dan kendali proses/broadcast
            'whatsapp-access', 'whatsapp-settings-access',

            // vehicle types
            'vehicle-types-access', 'vehicle-types-create', 'vehicle-types-update', 'vehicle-types-delete',

            // vehicles
            'vehicles-access', 'vehicles-create', 'vehicles-edit', 'vehicles-delete',

            // service categories
            'service-categories-access', 'service-categories-create', 'service-categories-edit', 'service-categories-delete',

            // part categories
            'part-categories-access', 'part-categories-create', 'part-categories-edit', 'part-categories-delete',

            // services
            'services-access', 'services-create', 'services-edit', 'services-delete',

            // vouchers
            'vouchers-access', 'vouchers-create', 'vouchers-edit', 'vouchers-delete', 'vouchers-use',

            // service orders
            'service-orders-access', 'service-orders-create', 'service-orders-update', 'service-orders-delete', 'service-orders-cancel-paid',

            // appointments
            'appointments-access', 'appointments-create', 'appointments-update', 'appointments-delete',

            // mechanics
            'mechanics-access', 'mechanics-create', 'mechanics-update', 'mechanics-delete',

            // parts
            'parts-access', 'parts-create', 'parts-update', 'parts-delete',

            // part purchases
            'part-purchases-access', 'part-purchases-create', 'part-purchases-update', 'part-purchases-delete', 'part-purchases-return', 'part-purchases-export',

            // part sales
            'part-sales-access', 'part-sales-create', 'part-sales-show', 'part-sales-edit', 'part-sales-delete', 'part-sales-warranty-claim', 'part-sales-export',

            // part sales orders
            'part-sales-orders-access', 'part-sales-orders-create', 'part-sales-orders-update', 'part-sales-orders-delete',

            // part purchase orders
            'part-purchase-orders-access', 'part-purchase-orders-create', 'part-purchase-orders-update', 'part-purchase-orders-delete',

            // part stock history
            'part-stock-history-access', 'part-stock-history-export', 'parts-stock-access', 'parts-stock-in', 'parts-stock-out', 'parts-stock-adjust', 'parts-stock-opname', 'parts-stock-opname-approve',

            // suppliers
            'suppliers-access', 'suppliers-create', 'suppliers-update', 'suppliers-delete',

            // cash management: catat operasional, minta koreksi, dan
            // menyetujui koreksi dipisah. cash-management-manage lama
            // sengaja tidak di-seed lagi dan tidak dipakai route.
            'cash-management-access', 'cash-management-record',
            'cash-management-correction-request', 'cash-management-correction-approve',

            // audit log: hanya super-admin (RoleSeeder memberi semua
            // permission ke super-admin; kasir tidak termasuk)
            'audit-logs-access',
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(
                ['name' => $permission, 'guard_name' => 'web']
            );
        }
    }
}
