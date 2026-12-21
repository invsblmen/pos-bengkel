<?php

namespace Tests\Feature\Payment;

use App\Models\CashDenomination;
use App\Models\CashDrawerDenomination;
use App\Models\CashTransaction;
use App\Models\PaymentRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class CashDrawerRedesignTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-12-21 20:00:00', 'Asia/Jakarta'));
        foreach (['cash-management-access', 'cash-management-manage'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create(['name' => 'Kasir Dummy']);
        $this->user->givePermissionTo(['cash-management-access', 'cash-management-manage']);
        $this->actingAs($this->user);
        foreach ([100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000] as $value) {
            $denomination = CashDenomination::firstOrCreate(['value' => $value], ['is_active' => true]);
            DB::table('cash_drawer_denominations')->updateOrInsert(
                ['denomination_id' => $denomination->id],
                ['quantity' => 0, 'created_at' => now(), 'updated_at' => now()]
            );
        }
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function denomId(int $value): int
    {
        return (int) CashDenomination::where('value', $value)->value('id');
    }

    private function drawerQty(int $value): int
    {
        return (int) CashDrawerDenomination::where('denomination_id', $this->denomId($value))->value('quantity');
    }

    #[Test]
    public function setoran_dan_pengambilan_pemilik_terpisah_dari_kas_operasional(): void
    {
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income',
            'category' => 'owner_deposit',
            'description' => 'Setoran pemilik dummy',
            'target_amount' => 100000,
            'denominations' => [['denomination_id' => $this->denomId(100000), 'quantity' => 1]],
        ])->assertOk();

        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'expense',
            'category' => 'owner_withdrawal',
            'description' => 'Pengambilan pemilik dummy',
            'target_amount' => 50000,
            'denominations' => [['denomination_id' => $this->denomId(100000), 'quantity' => 1]],
        ])->assertUnprocessable();

        CashDrawerDenomination::where('denomination_id', $this->denomId(50000))->update(['quantity' => 1]);
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'expense',
            'category' => 'owner_withdrawal',
            'description' => 'Pengambilan pemilik dummy',
            'target_amount' => 50000,
            'denominations' => [['denomination_id' => $this->denomId(50000), 'quantity' => 1]],
        ])->assertOk();

        $this->assertDatabaseHas('cash_transactions', ['source' => 'owner-deposit', 'amount' => 100000]);
        $this->assertDatabaseHas('cash_transactions', ['source' => 'owner-withdrawal', 'amount' => 50000]);
        $this->assertSame('owner_deposit', CashTransaction::where('source', 'owner-deposit')->first()->meta['category']);
    }

    #[Test]
    public function selisih_cocokkan_laci_memaksa_alasan(): void
    {
        CashDrawerDenomination::where('denomination_id', $this->denomId(50000))->update(['quantity' => 2]);

        $this->postJson(route('cash-management.stock.update'), [
            'denominations' => [[
                'denomination_id' => $this->denomId(50000),
                'quantity' => 1,
                'expected_quantity' => 2,
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors('description');
        $this->assertSame(2, $this->drawerQty(50000));

        $this->postJson(route('cash-management.stock.update'), [
            'denominations' => [[
                'denomination_id' => $this->denomId(50000),
                'quantity' => 1,
                'expected_quantity' => 2,
            ]],
            'description' => 'Kurang satu lembar saat hitung dummy',
        ])->assertOk();
        $this->assertSame(1, $this->drawerQty(50000));
    }

    #[Test]
    public function koreksi_kas_meninggalkan_jejak_dan_tidak_bisa_dua_kali(): void
    {
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income',
            'category' => 'operational',
            'description' => 'Kas masuk dummy salah catat',
            'target_amount' => 20000,
            'denominations' => [['denomination_id' => $this->denomId(20000), 'quantity' => 1]],
        ])->assertOk();
        $original = CashTransaction::firstOrFail();
        $this->assertSame(1, $this->drawerQty(20000));

        $this->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Nominal dummy salah input',
        ])->assertOk();

        $this->assertSame(0, $this->drawerQty(20000));
        $this->assertDatabaseHas('cash_transactions', ['id' => $original->id, 'source' => 'manual-entry']);
        $correction = CashTransaction::where('source', 'cash-correction')->firstOrFail();
        $this->assertSame($original->id, $correction->meta['reversal_of_transaction_id']);
        $this->assertSame($correction->id, $original->fresh()->meta['reversed_by_transaction_id']);
        $this->assertSame('Kasir Dummy', $original->fresh()->meta['reversed_by_name']);

        $this->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Coba koreksi lagi',
        ])->assertUnprocessable();
        $this->assertSame(1, CashTransaction::where('source', 'cash-correction')->count());
    }

    #[Test]
    public function props_memuat_saldo_per_baris_dan_non_tunai_terpisah(): void
    {
        CashDrawerDenomination::where('denomination_id', $this->denomId(100000))->update(['quantity' => 1]);
        foreach ([
            ['income', 100000, 'manual-entry', '2026-12-21 09:00:00'],
            ['expense', 20000, 'manual-entry', '2026-12-21 10:00:00'],
        ] as [$type, $amount, $source, $at]) {
            CashTransaction::create([
                'transaction_type' => $type, 'amount' => $amount, 'source' => $source,
                'description' => 'Dummy', 'happened_at' => $at, 'created_by' => $this->user->id,
            ]);
        }
        PaymentRecord::create([
            'payable_type' => 'App\\Models\\ServiceOrder', 'payable_id' => 1,
            'direction' => 'in', 'method' => 'credit', 'non_cash_method' => 'QRIS',
            'applied_amount' => 50000, 'non_cash_amount' => 50000,
            'paid_at' => '2026-12-21 11:00:00', 'created_by' => $this->user->id,
        ]);

        $this->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Accounting/CashDrawer')
                ->where('summary.total_cash', 100000)
                ->where('summary.period_non_cash_in', 50000)
                ->where('recentTransactions.0.balance_after', 100000)
                ->where('recentTransactions.1.balance_after', 120000)
            );
    }
}
