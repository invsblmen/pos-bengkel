<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'arya@gmail.com'],
            ['name' => 'Arya Dwi Putra', 'password' => bcrypt('password')]
        );

        // get admin role
        $role = Role::where('name', 'super-admin')->first();

        // get all permissions
        $permissions = Permission::all();

        // assign role to user
        $user->syncPermissions($permissions);

        // assign a role to user
        $user->assignRole($role);

        $cashier = User::firstOrCreate(
            ['email' => 'cashier@gmail.com'],
            ['name' => 'Cashier', 'password' => bcrypt('password')]
        );

        // Sumber kebenaran izin kasir hanya role cashier (RoleSeeder);
        // permission langsung lama dicabut agar tidak menyimpang.
        $cashier->syncPermissions([]);

        // assign the cashier role so role-based checks work after seeding
        $cashierRole = Role::firstOrCreate(['name' => 'cashier']);
        $cashier->assignRole($cashierRole);
    }
}
