<?php

namespace Tests\Feature\Permissions;

use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class UserSeederCashierRoleTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function seeded_cashier_user_has_cashier_role_without_direct_permissions()
    {
        $this->seed(PermissionSeeder::class);
        $this->seed(RoleSeeder::class);
        $this->seed(UserSeeder::class);

        $cashier = User::where('email', 'cashier@gmail.com')->firstOrFail();

        $this->assertTrue($cashier->hasRole('cashier'));
        $this->assertTrue($cashier->can('vouchers-use'));
        $this->assertFalse($cashier->can('vouchers-access'));
        // Izin kasir hanya dari role, tidak ada permission langsung.
        $this->assertCount(0, $cashier->getDirectPermissions());
    }
}
