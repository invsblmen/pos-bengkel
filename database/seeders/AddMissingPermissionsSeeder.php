<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class AddMissingPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        // Buat permission yang belum ada dulu (idempotent), lalu sinkronkan
        // semuanya ke super-admin. Tanpa langkah pertama, permission baru
        // dari rilis ini tidak akan pernah sampai ke super-admin.
        $this->call(PermissionSeeder::class);

        $superAdmin = Role::where('name', 'super-admin')->first();
        if ($superAdmin) {
            $superAdmin->syncPermissions(Permission::all());
            $this->command?->info('✅ All permissions assigned to super-admin role!');
        }
    }
}
