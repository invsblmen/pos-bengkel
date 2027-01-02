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
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class CashDrawerRedesignTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-12-21 20:00:00', 'Asia/Jakarta'));
        foreach (['cash-management-access', 'cash-management-record', 'cash-management-correction-request', 'cash-management-correction-approve', 'reports-access'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create(['name' => 'Kasir Dummy']);
        $this->user->givePermissionTo(['cash-management-access', 'cash-management-record', 'cash-management-correction-request', 'cash-management-correction-approve', 'reports-access']);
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
    #[Test]
    public function rekonsiliasi_operasional_di_luar_pemilik_dan_pemilik_neto_koreksi(): void
    {
        $deposit = CashTransaction::create([
            'transaction_type' => 'income', 'amount' => 100000, 'source' => 'owner-deposit',
            'description' => 'Setoran dummy', 'meta' => ['category' => 'owner_deposit'],
            'happened_at' => '2026-12-04 09:00:00', 'created_by' => $this->user->id,
        ]);
        foreach ([
            ['income', 100000, 'manual-entry', null, '2026-12-02 09:00:00'],
            ['expense', 20000, 'manual-entry', null, '2026-12-03 09:00:00'],
            ['expense', 100000, 'cash-correction', [
                'category' => 'correction',
                'reversal_of_transaction_id' => $deposit->id,
                'original_category' => 'owner_deposit',
            ], '2026-12-04 10:00:00'],
            ['expense', 50000, 'owner-withdrawal', ['category' => 'owner_withdrawal'], '2026-12-05 09:00:00'],
            ['adjustment', 10000, 'manual-stock-adjustment', [
                'net_adjustment' => -10000, 'direction' => 'out',
            ], '2026-12-06 09:00:00'],
            ['adjustment', 0, 'cash-denomination-exchange', [
                'net_adjustment' => 0, 'direction' => 'none', 'exchange' => true,
            ], '2026-12-07 09:00:00'],
        ] as [$type, $amount, $source, $meta, $at]) {
            CashTransaction::create([
                'transaction_type' => $type, 'amount' => $amount, 'source' => $source,
                'description' => 'Dummy rekonsiliasi', 'meta' => $meta,
                'happened_at' => $at, 'created_by' => $this->user->id,
            ]);
        }
        CashDrawerDenomination::where('denomination_id', $this->denomId(100000))->update(['quantity' => 1]);
        CashDrawerDenomination::where('denomination_id', $this->denomId(20000))->update(['quantity' => 1]);

        $this->get(route('cash-management.index', [
            'date_from' => '2026-12-01', 'date_to' => '2026-12-31',
        ]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('summary.period_opening_balance', 100000)
            ->where('summary.period_operational_income', 100000)
            ->where('summary.period_operational_expense', 20000)
            ->where('summary.period_operational_net', 80000)
            ->where('summary.period_owner_deposit', 0)
            ->where('summary.period_owner_withdrawal', 50000)
            ->where('summary.period_owner_net', -50000)
            ->where('summary.period_net', 30000)
            ->where('summary.period_reconcile_difference', -10000)
            ->where('summary.period_closing_balance', 120000)
            ->where('abilities.can_managerial', true)
        );
    }

    #[Test]
    public function non_tunai_mengikuti_definisi_penerimaan_dan_reversal(): void
    {
        foreach ([
            ['in', 'credit', 50000, 0],
            ['in', 'mixed', 80000, 30000],
            ['in', 'mixed', -20000, -10000],
            ['out', 'credit', 40000, 0],
            ['out', 'mixed', 60000, 25000],
            ['out', 'mixed', -15000, -5000],
        ] as [$direction, $method, $applied, $nonCash]) {
            PaymentRecord::create([
                'payable_type' => 'App\\Models\\ServiceOrder', 'payable_id' => 1,
                'direction' => $direction, 'method' => $method, 'non_cash_method' => 'QRIS',
                'applied_amount' => $applied, 'non_cash_amount' => $nonCash,
                'paid_at' => '2026-12-21 11:00:00', 'created_by' => $this->user->id,
            ]);
        }

        $this->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.period_non_cash_in', 70000)
                ->where('summary.period_non_cash_out', 60000)
                ->where('summary.period_non_cash_net', 10000)
            );
    }

    #[Test]
    public function aliran_pemilik_koreksi_dan_cocokkan_hanya_manajerial(): void
    {
        $cashier = User::factory()->create(['name' => 'Kasir Operasional Dummy']);
        $cashier->givePermissionTo(['cash-management-access', 'cash-management-record', 'cash-management-correction-request']);
        $viewer = User::factory()->create(['name' => 'Lihat Kas Dummy']);
        $viewer->givePermissionTo(['cash-management-access']);

        $original = CashTransaction::create([
            'transaction_type' => 'income', 'amount' => 20000, 'source' => 'manual-entry',
            'description' => 'Kas masuk dummy', 'happened_at' => '2026-12-21 09:00:00',
            'created_by' => $this->user->id,
        ]);
        \App\Models\CashTransactionItem::create([
            'cash_transaction_id' => $original->id,
            'denomination_id' => $this->denomId(20000),
            'direction' => 'in', 'quantity' => 1, 'line_total' => 20000,
        ]);
        CashDrawerDenomination::where('denomination_id', $this->denomId(20000))->update(['quantity' => 1]);

        $ownerPayload = [
            'transaction_type' => 'income', 'category' => 'owner_deposit',
            'description' => 'Setoran dummy', 'target_amount' => 10000,
            'denominations' => [['denomination_id' => $this->denomId(10000), 'quantity' => 1]],
        ];
        $stockPayload = [
            'denominations' => [[
                'denomination_id' => $this->denomId(20000),
                'quantity' => 1, 'expected_quantity' => 1,
            ]],
        ];

        // Kasir dengan cash-management-record tetap bisa kas operasional.
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas operasional dummy', 'target_amount' => 10000,
            'denominations' => [['denomination_id' => $this->denomId(10000), 'quantity' => 1]],
        ])->assertOk();
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.store'), $ownerPayload)
            ->assertForbidden();
        $this->actingAs($cashier)->postJson(route('cash-management.stock.update'), $stockPayload)
            ->assertForbidden();
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Coba koreksi dummy',
        ])->assertForbidden();
        $this->actingAs($cashier)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('abilities.can_manage', true)
                ->where('abilities.can_managerial', false)
                ->where('recentTransactions.1.can_reverse', false)
            );

        // Tanpa izin catat kas, semua tulis kas 403 di route.
        $this->actingAs($viewer)->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'target_amount' => 10000,
            'denominations' => [['denomination_id' => $this->denomId(10000), 'quantity' => 1]],
        ])->assertForbidden();
        $this->actingAs($viewer)->postJson(route('cash-management.transactions.store'), $ownerPayload)
            ->assertForbidden();
        $this->actingAs($viewer)->postJson(route('cash-management.stock.update'), $stockPayload)
            ->assertForbidden();
        $this->actingAs($viewer)->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Coba koreksi dummy',
        ])->assertForbidden();
    }

    #[Test]
    public function saldo_per_baris_tetap_benar_saat_saringan_aktif(): void
    {
        CashDrawerDenomination::where('denomination_id', $this->denomId(100000))->update(['quantity' => 1]);
        CashDrawerDenomination::where('denomination_id', $this->denomId(20000))->update(['quantity' => 1]);
        foreach ([
            ['income', 100000, '2026-12-21 09:00:00'],
            ['expense', 20000, '2026-12-21 10:00:00'],
            ['income', 40000, '2026-12-21 11:00:00'],
        ] as [$type, $amount, $at]) {
            CashTransaction::create([
                'transaction_type' => $type, 'amount' => $amount, 'source' => 'manual-entry',
                'description' => 'Dummy saringan', 'happened_at' => $at,
                'created_by' => $this->user->id,
            ]);
        }

        $this->get(route('cash-management.index', ['transaction_type' => 'expense']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentTransactions', 1)
                ->where('recentTransactions.0.amount_signed', -20000)
                ->where('recentTransactions.0.balance_after', 80000)
            );
    }

    #[Test]
    public function cocokkan_tanpa_selisih_tersimpan_sebagai_bukti_audit(): void
    {
        CashDrawerDenomination::where('denomination_id', $this->denomId(50000))->update(['quantity' => 2]);

        $this->postJson(route('cash-management.stock.update'), [
            'denominations' => [[
                'denomination_id' => $this->denomId(50000),
                'quantity' => 2, 'expected_quantity' => 2,
            ]],
        ])->assertOk();

        $audit = CashTransaction::where('source', 'manual-stock-adjustment')->firstOrFail();
        $this->assertSame(0, (int) $audit->amount);
        $this->assertSame(0, (int) $audit->meta['net_adjustment']);
        $this->assertSame('Cocokkan Laci tanpa selisih', $audit->description);
        $this->assertSame(2, $this->drawerQty(50000));
    }

    #[Test]
    public function koreksi_ditolak_bila_rincian_pembalik_tidak_sama_nominal_atau_arah(): void
    {
        foreach ([
            ['out', 20000],
            ['in', 10000],
        ] as [$direction, $lineTotal]) {
            $original = CashTransaction::create([
                'transaction_type' => 'income', 'amount' => 20000, 'source' => 'manual-entry',
                'description' => 'Kas dummy rincian rusak', 'happened_at' => '2026-12-21 09:00:00',
                'created_by' => $this->user->id,
            ]);
            \App\Models\CashTransactionItem::create([
                'cash_transaction_id' => $original->id,
                'denomination_id' => $this->denomId(20000),
                'direction' => $direction, 'quantity' => 1, 'line_total' => $lineTotal,
            ]);

            $this->postJson(route('cash-management.transactions.reverse', $original), [
                'reason' => 'Koreksi dummy',
            ])->assertUnprocessable()->assertJsonValidationErrors('reason');
        }

        $this->assertSame(0, CashTransaction::where('source', 'cash-correction')->count());
    }

    #[Test]
    public function pencarian_riwayat_server_dan_pagination_kontrak_jelas(): void
    {
        foreach (range(1, 30) as $i) {
            CashTransaction::create([
                'transaction_type' => 'income', 'amount' => 10000, 'source' => 'manual-entry',
                'description' => $i === 3 ? 'Jarum dummy lama' : 'Dummy riwayat '.$i,
                'happened_at' => Carbon::parse('2026-12-21 09:00:00')->addMinutes($i),
                'created_by' => $this->user->id,
            ]);
        }

        $this->get(route('cash-management.index', ['search' => 'Jarum dummy', 'per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentTransactions', 1)
                ->where('recentTransactions.0.description', 'Jarum dummy lama')
                ->where('historyMeta.total', 1)
                ->where('filters.search', 'Jarum dummy')
            );

        $this->get(route('cash-management.index', ['page' => 2, 'per_page' => 10]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentTransactions', 10)
                ->where('historyMeta.total', 30)
                ->where('historyMeta.current_page', 2)
                ->where('historyMeta.last_page', 3)
                ->where('historyMeta.from', 11)
                ->where('historyMeta.to', 20)
            );
    }

    #[Test]
    public function batas_nominal_dan_quantity_ditolak_server(): void
    {
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'target_amount' => 1000000001,
            'denominations' => [['denomination_id' => $this->denomId(100000), 'quantity' => 100001]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['target_amount', 'denominations.0.quantity']);
    }

    #[Test]
    public function denominasi_kosong_tidak_menyamar_saldo_nol(): void
    {
        CashDenomination::query()->update(['is_active' => false]);

        $this->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('summary.drawer_ready', false)
                ->where('summary.total_cash', null)
                ->has('denominations', 0)
            );
    }

    #[Test]
    public function minta_koreksi_kasir_antrian_berjejak_dan_selesai_saat_koreksi(): void
    {
        $cashier = User::factory()->create(['name' => 'Kasir Minta Koreksi Dummy']);
        $cashier->givePermissionTo(['cash-management-access', 'cash-management-record', 'cash-management-correction-request']);
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas dummy minta koreksi', 'target_amount' => 20000,
            'denominations' => [['denomination_id' => $this->denomId(20000), 'quantity' => 1]],
        ])->assertOk();
        $original = CashTransaction::firstOrFail();

        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Nominal dummy salah input',
        ])->assertOk();
        $request = $original->fresh()->meta['correction_request'];
        $this->assertSame('pending', $request['status']);
        $this->assertSame('Kasir Minta Koreksi Dummy', $request['requested_by_name']);
        $this->assertSame(1, $this->drawerQty(20000));

        // Permintaan kedua tidak menimpa antrean pertama.
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Alasan lain dummy',
        ])->assertOk();
        $this->assertSame('Nominal dummy salah input', $original->fresh()->meta['correction_request']['reason']);

        $this->actingAs($this->user)->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Koreksi dummy manajerial',
        ])->assertOk();
        $this->assertSame('fulfilled', $original->fresh()->meta['correction_request']['status']);
        $this->assertSame(0, $this->drawerQty(20000));
    }
    #[Test]
    public function manajerial_menolak_minta_koreksi_berjejak_dan_kasir_bisa_mengajukan_lagi(): void
    {
        $cashier = User::factory()->create(['name' => 'Kasir Tolak Koreksi Dummy']);
        $cashier->givePermissionTo(['cash-management-access', 'cash-management-record', 'cash-management-correction-request']);
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas dummy ditolak koreksinya', 'target_amount' => 20000,
            'denominations' => [['denomination_id' => $this->denomId(20000), 'quantity' => 1]],
        ])->assertOk();
        $original = CashTransaction::firstOrFail();

        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Nominal dummy terasa salah',
        ])->assertOk();

        $this->actingAs($this->user)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('recentTransactions.0.correction_request.status', 'pending')
                ->where('recentTransactions.0.can_close_correction_request', true)
            );

        // Kasir bukan manajerial, dan alasan penolakan wajib.
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => 'Coba menolak sendiri',
        ])->assertForbidden();
        $this->actingAs($this->user)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => '  ',
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->assertSame('pending', $original->fresh()->meta['correction_request']['status']);

        $this->actingAs($this->user)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => 'Nominal dummy sudah sesuai bukti',
        ])->assertOk();

        $closed = $original->fresh()->meta['correction_request'];
        $this->assertSame('rejected', $closed['status']);
        $this->assertSame('Kasir Dummy', $closed['closed_by_name']);
        $this->assertSame($this->user->id, $closed['closed_by_user_id']);
        $this->assertSame('2026-12-21 20:00:00', $closed['closed_at']);
        $this->assertSame('Nominal dummy sudah sesuai bukti', $closed['closure_reason']);
        $this->assertSame(1, $this->drawerQty(20000));
        $this->assertSame(1, CashTransaction::count());

        // Penutupan kedua ditolak dan jejak pertama tidak berubah.
        $this->actingAs($this->user)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => 'Tolak lagi dummy',
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->assertSame('Nominal dummy sudah sesuai bukti', $original->fresh()->meta['correction_request']['closure_reason']);

        // Kasir melihat status/alasan penutupan dan jalan mengajukan lagi.
        $this->actingAs($cashier)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('recentTransactions.0.correction_request.status', 'rejected')
                ->where('recentTransactions.0.correction_request.closure_reason', 'Nominal dummy sudah sesuai bukti')
                ->where('recentTransactions.0.can_request_correction', true)
                ->where('recentTransactions.0.can_close_correction_request', false)
            );

        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Bukti dummy baru ditemukan',
        ])->assertOk();
        $meta = $original->fresh()->meta;
        $this->assertSame('pending', $meta['correction_request']['status']);
        $this->assertSame('Bukti dummy baru ditemukan', $meta['correction_request']['reason']);
        $this->assertCount(1, $meta['correction_request_history']);
        $this->assertSame('rejected', $meta['correction_request_history'][0]['status']);
        $this->assertSame('Nominal dummy sudah sesuai bukti', $meta['correction_request_history'][0]['closure_reason']);

        // Koreksi normal sesudah pengajuan ulang tetap menyelesaikan antrean.
        $this->actingAs($this->user)->postJson(route('cash-management.transactions.reverse', $original), [
            'reason' => 'Koreksi dummy sesudah bukti baru',
        ])->assertOk();
        $this->assertSame('fulfilled', $original->fresh()->meta['correction_request']['status']);
        $this->assertSame(0, $this->drawerQty(20000));
    }


    #[Test]
    public function antrean_pending_terlihat_manajerial_dan_filter_tukar_cocokkan(): void
    {
        $cashier = User::factory()->create(['name' => 'Kasir Antrean Dummy']);
        $cashier->givePermissionTo(['cash-management-access', 'cash-management-record', 'cash-management-correction-request']);
        $this->postJson(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas dummy antrean terlihat', 'target_amount' => 20000,
            'denominations' => [['denomination_id' => $this->denomId(20000), 'quantity' => 1]],
        ])->assertOk();
        $original = CashTransaction::firstOrFail();
        $this->actingAs($cashier)->postJson(route('cash-management.transactions.correction-request', $original), [
            'reason' => 'Nominal dummy perlu diperiksa',
        ])->assertOk();

        CashTransaction::create([
            'transaction_type' => 'adjustment', 'amount' => 0, 'source' => 'cash-denomination-exchange',
            'description' => 'Tukar dummy', 'happened_at' => '2026-12-21 19:00:00', 'created_by' => $this->user->id,
            'meta' => ['exchange' => true, 'net_adjustment' => 0],
        ]);
        CashTransaction::create([
            'transaction_type' => 'adjustment', 'amount' => 0, 'source' => 'manual-stock-adjustment',
            'description' => 'Cocokkan dummy', 'happened_at' => '2026-12-21 19:30:00', 'created_by' => $this->user->id,
            'meta' => ['net_adjustment' => 0],
        ]);

        // Saringan riwayat lain tidak menyembunyikan antrean manajerial.
        $this->actingAs($this->user)->get(route('cash-management.index', ['transaction_type' => 'exchange']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentTransactions', 1)
                ->where('recentTransactions.0.description', 'Tukar dummy')
                ->has('pendingCorrectionRequests', 1)
                ->where('pendingCorrectionRequests.0.id', $original->id)
                ->where('pendingCorrectionRequests.0.correction_request.status', 'pending')
                ->where('pendingCorrectionRequests.0.can_close_correction_request', true)
                ->where('pendingCorrectionRequests.0.can_reverse', true)
            );
        $this->actingAs($this->user)->get(route('cash-management.index', ['transaction_type' => 'adjustment']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recentTransactions', 1)
                ->where('recentTransactions.0.description', 'Cocokkan dummy')
            );
        // Kasir tidak menerima antrean manajerial.
        $this->actingAs($cashier)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('pendingCorrectionRequests', 0));

        // Penolakan dari antrean terbukti dan mengosongkannya.
        $this->actingAs($this->user)->postJson(route('cash-management.transactions.correction-request.reject', $original), [
            'reason' => 'Nominal dummy sudah sesuai bukti',
        ])->assertOk();
        $this->actingAs($this->user)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('pendingCorrectionRequests', 0));
    }

    #[Test]
    public function antrean_pending_yang_tidak_bisa_dikoreksi_hanya_bisa_ditolak(): void
    {
        // Pending lama pada transaksi penyesuaian tidak bisa dibalik dari
        // Akuntansi Kas; antrean tetap menampilkannya agar manajerial
        // bisa menutupnya lewat Tolak permintaan, tanpa tombol Koreksi.
        CashTransaction::create([
            'transaction_type' => 'adjustment', 'amount' => 5000, 'source' => 'manual-stock-adjustment',
            'description' => 'Cocokkan dummy pending lama', 'happened_at' => '2026-12-21 20:00:00',
            'created_by' => $this->user->id,
            'meta' => [
                'net_adjustment' => 5000,
                'correction_request' => [
                    'status' => 'pending',
                    'reason' => 'Selisih dummy perlu diperiksa',
                    'requested_by_name' => 'Kasir Dummy',
                    'requested_at' => '2026-12-21 20:05:00',
                ],
            ],
        ]);

        $this->actingAs($this->user)->get(route('cash-management.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('pendingCorrectionRequests', 1)
                ->where('pendingCorrectionRequests.0.correction_request.status', 'pending')
                ->where('pendingCorrectionRequests.0.can_reverse', false)
                ->where('pendingCorrectionRequests.0.can_close_correction_request', true)
            );
    }

    #[Test]
    public function reset_saringan_memindahkan_fokus_ke_input_cari(): void
    {
        // Tombol Reset hilang begitu saringan bersih; tanpa pemindahan
        // fokus sengaja, fokus keyboard jatuh ke body.
        $source = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashHistory.jsx'));

        $this->assertStringContainsString('searchInputRef.current?.focus()', $source);
        $this->assertStringContainsString('ref={searchInputRef}', $source);
        $this->assertSame(2, substr_count($source, 'onClick={resetFilters}'));
    }

    #[Test]
    public function fokus_modal_koreksi_dan_sesudah_simpan_transaksi_bermakna(): void
    {
        // Verifikasi live: fokus awal modal koreksi jangan berhenti di
        // ringkasan, dan fokus sesudah simpan jangan hilang bersama
        // SaveBar yang menjadi nonaktif saat draf bersih.
        $source = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashDrawer.jsx'));

        $this->assertMatchesRegularExpression('/id="reverse-reason"\s+autoFocus/', $source);
        $this->assertStringNotContainsString('aria-label="Ringkasan transaksi yang akan dikoreksi"', $source);
        $this->assertStringContainsString('focusAfterSuccessId', $source);
        $this->assertStringContainsString('document.getElementById(focusAfterSuccessId)?.focus()', $source);
        $this->assertStringContainsString('}, "cash-amount");', $source);
        $this->assertStringContainsString('}, "exchange-description");', $source);
        $this->assertStringContainsString('"reconcile-reason");', $source);

        // Uji tulis Herd: fokus yang dipindah saat post selesai hilang
        // lagi oleh reload props berikutnya. Fokus dan pelepasan
        // pending harus menunggu callback reload selesai.
        $this->assertStringContainsString('reloadCash(() => {', $source);
        $this->assertMatchesRegularExpression(
            '/reloadCash\(\(\) => \{\s+setPending\(false\);\s+if \(focusAfterSuccessId\)/s',
            $source,
        );
        $this->assertStringContainsString('if (!succeeded) setPending(false);', $source);

        // Toast sukses kas satu ID stabil agar simpan berikutnya
        // mengganti toast yang masih tampil, bukan menumpuk dobel.
        $this->assertSame(1, substr_count($source, 'toast.success('));
        $this->assertStringContainsString('id: "cash-save-success"', $source);
        $this->assertGreaterThanOrEqual(4, substr_count($source, 'showCashSuccessToast('));
    }

    #[Test]
    public function subset_d_modal_konfirmasi_toast_dan_empty_state_aksesibel(): void
    {
        $drawer = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashDrawer.jsx'));
        $history = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashHistory.jsx'));
        $confirm = file_get_contents(resource_path('js/Utils/confirm.js'));
        $toaster = file_get_contents(resource_path('js/Components/Dashboard/MotionToaster.jsx'));
        $summary = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashSummary.jsx'));

        // Modal: X berlabel di ketiga modal, pending mengunci penutupan,
        // fokus kembali ke pemicu atau judul riwayat.
        $this->assertStringContainsString('modalCloseButton("Tutup koreksi"', $drawer);
        $this->assertStringContainsString('modalCloseButton("Tutup permintaan koreksi"', $drawer);
        $this->assertStringContainsString('modalCloseButton("Tutup penolakan permintaan koreksi"', $drawer);
        // P1 audit modal: X di baris judul lewat headerAction, ringkasan
        // tidak lagi sticky, cincin fokus kas solid tanpa alpha.
        $modal = file_get_contents(resource_path('js/Components/Dashboard/Modal.jsx'));
        $this->assertSame(3, substr_count($drawer, 'headerAction={modalCloseButton('));
        $this->assertStringContainsString('headerAction', $modal);
        $this->assertStringNotContainsString('sticky top-0 z-10 -mx-4 -mt-4', $drawer);
        $this->assertStringContainsString('focus-visible:ring-primary-500 focus-visible:ring-offset-2', $summary);
        $this->assertStringNotContainsString('ring-primary-500/', $summary);
        $this->assertStringNotContainsString('ring-primary-500/', $drawer);
        $this->assertSame(3, substr_count($drawer, 'closeable={!pending}'));
        $this->assertGreaterThanOrEqual(3, substr_count($drawer, 'aria-busy={pending}'));
        $this->assertStringContainsString('restoreModalFocus', $drawer);
        $this->assertStringContainsString('cash-history-heading', $drawer);
        $this->assertStringContainsString('id="cash-history-heading"', $history);

        // Konfirmasi kas: fokus aman, tombol menyebut nominal, Escape
        // membatalkan, reduced motion tanpa animasi dialog.
        $this->assertStringContainsString('focusCancel: true', $drawer);
        $this->assertStringContainsString('confirmText: `Ya, simpan ${label.toLowerCase()} ${formatCurrency(amount)}`', $drawer);
        $this->assertStringContainsString('focusCancel,', $confirm);
        $this->assertStringContainsString('allowEscapeKey: true', $confirm);
        $this->assertStringContainsString('returnFocus: true', $confirm);
        $this->assertStringContainsString('prefers-reduced-motion: reduce', $confirm);

        // Toast dan live region: lebar aman 320px, pengumuman saring tunggal.
        // Peran diturunkan dari tipe toast di renderer bersama karena
        // ariaProps bawaan react-hot-toast selalu status/polite dan
        // menimpa opsi per tipe, sehingga error tidak menjadi alert.
        $this->assertStringContainsString('max-w-[min(350px,calc(100vw-2rem))]', $toaster);
        $this->assertStringContainsString('item.type === "error"', $toaster);
        $this->assertStringContainsString('{ role: "alert", "aria-live": "assertive" }', $toaster);
        $this->assertStringContainsString('{ role: "status", "aria-live": "polite" }', $toaster);
        $this->assertStringContainsString('{...ariaProps}', $toaster);
        $this->assertStringNotContainsString('ariaProps: { role:', $toaster);
        $this->assertStringContainsString('aria-live="polite"', $history);
        $this->assertStringNotContainsString('role="status"', $summary);

        // Empty state ringkas membedakan kosong saringan dan kosong total.
        $this->assertStringContainsString('Belum ada transaksi kas', $history);
        $this->assertStringContainsString('Tidak ditemukan di seluruh riwayat sesuai saringan', $history);
        $this->assertStringNotContainsString('EmptyState', $history);
    }

    #[Test]
    public function input_pecahan_satu_grid_stitch_tanpa_stepper_per_baris(): void
    {
        $input = file_get_contents(resource_path('js/Components/DenominationInput.jsx'));
        $accent = file_get_contents(resource_path('js/Components/DenominationAccent.jsx'));
        $drawer = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashDrawer.jsx'));
        $panel = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/CashDrawerPanel.jsx'));
        $modal = file_get_contents(resource_path('js/Components/PaymentReceiptModal.jsx'));

        // Satu input utuh: kartu total, grid menaik, chip, satu koreksi.
        $this->assertStringContainsString('Total nominal', $input);
        $this->assertStringContainsString('Pilih Pecahan Uang', $input);
        $this->assertStringContainsString('Klik untuk tambah', $input);
        $this->assertStringContainsString('grid grid-cols-2 gap-2.5 @min-[620px]:grid-cols-3 @min-[800px]:grid-cols-4', $input);
        $this->assertStringContainsString('Tambah satu pecahan', $input);
        // Seluruh badan card selain strip minus menambah qty,
        // termasuk badge ×N dan +1 yang pointer-events-none di atas
        // tombol tambah. Tidak ada tombol koreksi transparan yang
        // menelan klik badge; koreksi persis lewat chip ringkasan.
        $this->assertStringContainsString('onClick={() => setQuantity(denomination, quantity + 1)}', $input);
        $this->assertStringContainsString('pointer-events-none absolute bottom-1.5 right-[64px]', $input);
        $this->assertStringNotContainsString('Koreksi jumlah pecahan', $input);
        $this->assertStringNotContainsString('right-[96px]', $input);
        $this->assertStringContainsString('onClick={() => setQuantity(denomination, quantity - 1)}', $input);
        $this->assertStringContainsString('Ringkasan pecahan terpilih', $input);
        $this->assertStringContainsString('aria-label={`Koreksi ${formatNumber(values[denomination.id])} pecahan', $input);
        $this->assertStringContainsString('Koreksi {formatCurrency(selected.value)}', $input);
        $this->assertSame(1, substr_count($input, 'id={`${idPrefix}-correction`}'));
        // Card pendek geometri kode Stitch: strip minus kanan 56px
        // setinggi penuh card, bukan lingkaran; +1 solid kontras kuat.
        $this->assertStringContainsString('min-h-[80px]', $input);
        $this->assertStringContainsString('rounded-[14px]', $input);
        $this->assertStringContainsString('absolute bottom-0 right-0 top-0 z-10 flex w-14', $input);
        $this->assertStringContainsString('rounded-r-[14px]', $input);
        $this->assertStringContainsString('minusBackgroundColor', $input);
        $this->assertStringNotContainsString('h-14 w-14 rounded-full', $input);
        $this->assertStringContainsString('bg-slate-900 text-white ring-slate-900/20', $input);
        $this->assertStringContainsString('bg-white text-slate-900 ring-slate-900/10', $input);
        $this->assertStringNotContainsString('bg-slate-900/15', $input);
        $this->assertStringNotContainsString('bg-white/25', $input);
        // Warna/nama persis Stitch, koin kecil tetap pola Perak.
        foreach (['"Perak"', '"Kuning"', '"Abu-abu"', '"Cokelat"', '"Ungu"', '"Hijau"', '"Biru"', '"Merah"'] as $name) {
            $this->assertStringContainsString($name, $accent);
        }
        $this->assertStringContainsString('200: { name: "Perak"', $accent);
        $this->assertStringContainsString('100: { name: "Perak"', $accent);

        // Permukaan kas: transaksi, Tukar satu grid saklar, Cocokkan
        // hitung fisik di formulir; panel Isi Laci memuat stok semua
        // pecahan (keputusan pemilik), bukan input kedua. Nominal
        // manual satu pintu di kartu total, bukan kotak terpisah.
        $this->assertSame(3, substr_count($drawer, '<DenominationInput'));
        $this->assertStringContainsString('Sisi tukar pecahan', $drawer);
        $this->assertStringContainsString('title="Hitung fisik"', $drawer);
        $this->assertStringNotContainsString('CashDenominationEditor', $drawer);
        $this->assertStringContainsString('Stok pecahan laci, berubah sebelum simpan menonjol', $panel);
        $this->assertStringContainsString('stockRows.map', $panel);
        $this->assertStringContainsString('amountId="cash-amount"', $drawer);
        $this->assertStringNotContainsString('<label htmlFor="cash-amount"', $drawer);
        $this->assertStringNotContainsString('Tambah nominal cepat', $input);
        $this->assertStringNotContainsString('quickAmounts', $input);
        $this->assertStringNotContainsString('quickNominals', $drawer);
        // Keterangan diisi dulu, di atas input pecahan formulir kas.
        $this->assertLessThan(strpos($drawer, 'key={draftKey}'), strpos($drawer, 'id="cash-description"'));
        $this->assertStringContainsString('shouldShowDenominationCorrection', $input);
        $this->assertStringNotContainsString('h-[124px]', $input);
        $this->assertStringNotContainsString('Hitung fisik', $panel);
        $this->assertStringNotContainsString('onCountedChange', $panel);

        // Modal pembayaran komponen yang sama, kembalian supplier
        // terlipat ringkasan; tidak ada kartu stepper per pecahan.
        $this->assertSame(2, substr_count($modal, '<DenominationInput'));
        $this->assertStringContainsString('aria-expanded={changeOpen}', $modal);
        $this->assertStringNotContainsString('DenominationTile', $modal);
        $this->assertStringNotContainsString('Jumlah lembar', $modal);
        // Simpan terbaca nonaktif beralasan saat prasyarat metode
        // belum terpenuhi, termasuk tunai diterima masih Rp0.
        $this->assertStringContainsString('paymentSaveState({', $modal);
        $this->assertStringContainsString('disabled={saveState.disabled}', $modal);
        $this->assertStringContainsString('id="payment-save-reason"', $modal);
        $this->assertStringContainsString('disabled:cursor-not-allowed', $modal);
    }

    #[Test]
    public function subset_e_reduced_motion_menyeluruh_permukaan_kas(): void
    {
        $files = [
            'CashSummary.jsx', 'CashDrawer.jsx',
            'CashDrawerPanel.jsx', 'CashHistory.jsx',
        ];
        $sources = [];
        foreach ($files as $file) {
            $sources[$file] = file_get_contents(resource_path('js/Pages/Dashboard/Accounting/'.$file));
        }
        $toaster = file_get_contents(resource_path('js/Components/Dashboard/MotionToaster.jsx'));
        $motionCss = file_get_contents(resource_path('css/motion.css'));

        // Setiap transisi kontrol kas mati pada reduced motion.
        foreach ($sources as $file => $source) {
            $paired = substr_count($source, 'motion-reduce:transition-none');
            $this->assertSame(
                $paired,
                substr_count(str_replace('motion-reduce:transition-none', '', $source), 'transition'),
                "Transisi tanpa padanan reduced motion di {$file}",
            );
        }

        // Input pecahan bersama: transisi tile mati pada reduced motion.
        $denominationInput = file_get_contents(resource_path('js/Components/DenominationInput.jsx'));
        $paired = substr_count($denominationInput, 'motion-reduce:transition-none');
        $this->assertSame(
            $paired,
            substr_count(str_replace('motion-reduce:transition-none', '', $denominationInput), 'transition'),
            'Transisi tanpa padanan reduced motion di DenominationInput.jsx',
        );

        // Spinner SaveBar dan toast loading berhenti berputar.
        $this->assertStringContainsString('animate-spin motion-reduce:animate-none', $sources['CashSummary.jsx']);
        $this->assertStringContainsString('animate-spin motion-reduce:animate-none', $toaster);

        // Scroll chip saringan (panah dan klik) dan panel auto pada reduced motion.
        $this->assertSame(2, substr_count($sources['CashHistory.jsx'], 'prefers-reduced-motion: reduce'));
        $this->assertStringContainsString('behavior: reduced ? "auto" : "smooth"', $sources['CashDrawer.jsx']);

        // Modal dan toast hanya fade pendek pada reduced motion.
        $this->assertStringContainsString('@media (prefers-reduced-motion: reduce)', $motionCss);
        $this->assertStringContainsString('animation: motion-fade-in 120ms ease both', $motionCss);
    }

    #[Test]
    public function simpan_kas_tidak_mengirim_flash_sukses_kedua(): void
    {
        $this->post(route('cash-management.transactions.store'), [
            'transaction_type' => 'income', 'category' => 'operational',
            'description' => 'Kas dummy toast tunggal', 'target_amount' => 10000,
            'denominations' => [['denomination_id' => $this->denomId(10000), 'quantity' => 1]],
        ])->assertRedirect()->assertSessionMissing('success');
    }
}
