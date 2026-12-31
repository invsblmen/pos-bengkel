<?php

namespace Tests\Feature\Reports;

use App\Models\CashDenomination;
use App\Models\CashTransaction;
use App\Models\PaymentRecord;
use App\Models\ServiceOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Satu basis Asia/Jakarta (temuan tes Mek 2026-12-21): kolom bisnis
 * waktu dinding Jakarta, APP_TIMEZONE tetap UTC. Kas manual tidak
 * lagi tercatat 7 jam lebih awal, saldo berjalan mengurutkan
 * paid_at dan happened_at pada basis yang sama, dan jam tampil
 * estimasi/pembayaran tidak bergeser +7 jam.
 */
class TimezoneBasisJakartaTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['reports-access', 'cash-management-record'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(['reports-access', 'cash-management-record']);
    }

    #[Test]
    public function kas_manual_tercatat_waktu_dinding_jakarta(): void
    {
        // 13.18 Jakarta = 06.18 UTC.
        $this->travelTo(Carbon::create(2026, 12, 21, 13, 18, 0, 'Asia/Jakarta'));
        $denomination = CashDenomination::firstOrCreate(['value' => 50000], ['is_active' => true]);

        $this->actingAs($this->user)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income',
            'description' => 'Kas dummy',
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1]],
        ])->assertOk();

        $transaction = CashTransaction::firstOrFail();
        $this->assertSame('2026-12-21 13:18:00', $transaction->happened_at->format('Y-m-d H:i:s'));
        // Serialisasi tampil apa adanya, tanpa akhiran Z yang digeser browser.
        $this->assertSame('2026-12-21 13:18:00', $transaction->toArray()['happened_at']);
    }

    #[Test]
    public function saldo_berjalan_mengurutkan_paid_at_dan_happened_at_satu_basis(): void
    {
        $this->travelTo(Carbon::create(2026, 12, 21, 14, 0, 0, 'Asia/Jakarta'));

        // Pembayaran 13.12 Jakarta, kas manual masuk 13.18, keluar 13.19.
        DB::table('payment_records')->insert([
            'payable_type' => 'service_order',
            'payable_id' => 999001,
            'direction' => 'in',
            'method' => 'cash',
            'applied_amount' => 50000,
            'paid_at' => '2026-12-21 13:12:00',
            'created_at' => '2026-12-21 06:12:00',
            'updated_at' => '2026-12-21 06:12:00',
        ]);
        CashTransaction::create([
            'transaction_type' => 'income', 'amount' => 7000, 'source' => 'manual-entry',
            'description' => 'Masuk dummy', 'happened_at' => '2026-12-21 13:18:00',
        ]);
        CashTransaction::create([
            'transaction_type' => 'expense', 'amount' => 3000, 'source' => 'manual-entry',
            'description' => 'Keluar dummy', 'happened_at' => '2026-12-21 13:19:00',
        ]);
        // Data lama tanpa happened_at: created_at UTC 06.20 = 13.20 Jakarta,
        // harus urut sesudah 13.19, bukan paling awal.
        DB::table('cash_transactions')->insert([
            'transaction_type' => 'income', 'amount' => 1000, 'source' => 'manual-entry',
            'description' => 'Lama dummy', 'happened_at' => null,
            'created_at' => '2026-12-21 06:20:00', 'updated_at' => '2026-12-21 06:20:00',
        ]);

        $this->actingAs($this->user)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-21']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.kas_manual_masuk', 8000)
                ->where('summary.kas_manual_keluar', 3000)
                // Daftar tampil terbaru dulu; saldo berjalan mengikuti
                // urutan kejadian sebenarnya.
                ->where('transactions.data.0.date', '2026-12-21 13:20:00')
                ->where('transactions.data.0.running_balance', 55000)
                ->where('transactions.data.1.date', '2026-12-21 13:19:00')
                ->where('transactions.data.1.running_balance', 54000)
                ->where('transactions.data.2.date', '2026-12-21 13:18:00')
                ->where('transactions.data.2.running_balance', 57000)
                ->where('transactions.data.3.date', '2026-12-21 13:12:00')
                ->where('transactions.data.3.running_balance', 50000));
    }

    #[Test]
    public function batas_tengah_malam_jakarta_tidak_masuk_hari_sebelumnya(): void
    {
        // 00.30 Jakarta 22 Des = 17.30 UTC 21 Des.
        $this->travelTo(Carbon::create(2026, 12, 22, 0, 30, 0, 'Asia/Jakarta'));
        $denomination = CashDenomination::firstOrCreate(['value' => 10000], ['is_active' => true]);

        $this->actingAs($this->user)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income',
            'description' => 'Lewat tengah malam dummy',
            'denominations' => [['denomination_id' => $denomination->id, 'quantity' => 1]],
        ])->assertOk();

        $this->assertSame(
            '2026-12-22 00:30:00',
            CashTransaction::firstOrFail()->happened_at->format('Y-m-d H:i:s')
        );

        $this->actingAs($this->user)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-21']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('summary.kas_manual_masuk', 0));
        $this->actingAs($this->user)
            ->get(route('reports.daily-finance.index', ['date' => '2026-12-22']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('summary.kas_manual_masuk', 10000));
    }

    #[Test]
    public function jam_tampil_pembayaran_dan_estimasi_tidak_bergeser_tujuh_jam(): void
    {
        $record = new PaymentRecord(['paid_at' => '2026-12-21 13:17:00']);
        $this->assertSame('2026-12-21 13:17:00', $record->toArray()['paid_at']);

        $order = new ServiceOrder([
            'estimated_start_at' => '2026-12-21 13:15:00',
            'estimated_finish_at' => '2026-12-21 13:30:00',
        ]);
        $this->assertSame('2026-12-21 13:15:00', $order->toArray()['estimated_start_at']);
        $this->assertSame('2026-12-21 13:30:00', $order->toArray()['estimated_finish_at']);
    }
}
