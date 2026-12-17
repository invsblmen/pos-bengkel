<?php

namespace Tests\Feature\Permissions;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class UserSeederCashierRoleTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function seeded_cashier_user_has_cashier_role()
    {
        foreach ([
            'dashboard-access',
            'customers-access',
            'customers-create',
            'service-orders-access',
            'service-orders-create',
            'service-orders-update',
            'part-sales-access',
            'part-sales-create',
            'part-sales-show',
            'part-sales-edit',
            'cash-management-access',
            'cash-management-manage',
            'vouchers-access',
        ] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }

        $this->seed(RoleSeeder::class);
        $this->seed(UserSeeder::class);

        $cashier = User::where('email', 'cashier@gmail.com')->firstOrFail();

        $this->assertTrue($cashier->hasRole('cashier'));
        $this->assertTrue($cashier->can('vouchers-access'));
    }
}
