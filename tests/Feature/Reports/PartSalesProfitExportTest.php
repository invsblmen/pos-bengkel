<?php

namespace Tests\Feature\Reports;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class PartSalesProfitExportTest extends TestCase
{
    use RefreshDatabase;

    private User $authorizedUser;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::create(['name' => 'reports-access', 'guard_name' => 'web']);
        $this->authorizedUser = User::factory()->create();
        $this->authorizedUser->givePermissionTo('reports-access');
    }

    #[Test]
    public function authorized_user_can_download_csv_with_detailed_rows_and_totals(): void
    {
        $this->createSale('INV-100', Carbon::parse('2026-04-10 09:30:00'), 'Oil Filter', 'OF-100', 2, 100, 150);
        $this->createSale('INV-200', Carbon::parse('2026-04-08 14:15:00'), 'Air Filter', 'AF-200', 1, 200, 300);

        $response = $this->actingAs($this->authorizedUser)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']));

        $response->assertOk();
        $response->assertHeader('content-type', 'text/csv; charset=utf-8');

        $content = $response->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $content);
        $rows = $this->csvRows($content);

        $this->assertSame([
            'Date',
            'Source',
            'Invoice Number',
            'Part Name',
            'Part Number',
            'Quantity',
            'Cost Price',
            'Selling Price',
            'Total Cost',
            'Total Revenue',
            'Profit',
            'Margin %',
            'Modal Tercatat',
        ], $rows[0]);
        $this->assertSame('INV-100', $rows[1][2]);
        $this->assertSame(['2', '100', '150', '200', '300', '100', '33.33', 'Ya'], array_slice($rows[1], 5));
        $this->assertSame('INV-200', $rows[2][2]);
        $this->assertSame(['Totals', '', '', '', '', '3', '', '', '400', '600', '200', '', ''], $rows[3]);
    }

    #[Test]
    public function date_and_invoice_filters_limit_exported_rows(): void
    {
        $this->createSale('INV-100', Carbon::parse('2026-04-10 09:30:00'), 'Oil Filter', 'OF-100', 2, 100, 150);
        $this->createSale('INV-200', Carbon::parse('2026-04-08 14:15:00'), 'Air Filter', 'AF-200', 1, 200, 300);
        $this->createSale('INV-101', Carbon::parse('2026-04-04 12:00:00'), 'Brake Pad', 'BP-101', 1, 250, 400);

        $response = $this->actingAs($this->authorizedUser)
            ->get(route('reports.part-sales-profit.export', [
                'start_date' => '2026-04-08',
                'end_date' => '2026-04-10',
                'invoice' => 'V-10',
            ]));

        $rows = $this->csvRows($response->streamedContent());

        $this->assertCount(3, $rows);
        $this->assertSame('INV-100', $rows[1][2]);
        $this->assertSame('Totals', $rows[2][0]);
    }

    #[Test]
    public function export_includes_all_matching_rows_beyond_the_index_page_size(): void
    {
        for ($number = 1; $number <= 16; $number++) {
            $this->createSale(
                'INV-' . str_pad((string) $number, 3, '0', STR_PAD_LEFT),
                Carbon::parse('2026-04-10 09:30:00')->addMinutes($number),
                'Part ' . $number,
                'PN-' . $number,
                1,
                100,
                150
            );
        }

        $response = $this->actingAs($this->authorizedUser)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']));

        $rows = $this->csvRows($response->streamedContent());

        $this->assertCount(18, $rows);
        $this->assertSame('INV-016', $rows[1][2]);
        $this->assertSame('Totals', $rows[17][0]);
    }

    #[Test]
    public function export_neutralizes_spreadsheet_formulas_in_text_cells(): void
    {
        $this->createSale('=1+1', Carbon::parse('2026-04-10 09:30:00'), '=2+2', '@part', 1, 100, 150);

        $response = $this->actingAs($this->authorizedUser)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']));

        $rows = $this->csvRows($response->streamedContent());

        $this->assertSame("'=1+1", $rows[1][2]);
        $this->assertSame("'=2+2", $rows[1][3]);
        $this->assertSame("'@part", $rows[1][4]);
    }

    #[Test]
    public function user_without_reports_permission_is_redirected_from_exporting(): void
    {
        $user = User::factory()->create();

        // Export adalah request halaman/download, bukan JSON: handler
        // UnauthorizedException di bootstrap/app.php mengarahkan user
        // tanpa permission kembali dengan pesan error (403 hanya untuk
        // request JSON, seperti endpoint by-supplier).
        $this->actingAs($user)
            ->get(route('reports.part-sales-profit.export', ['start_date' => '2000-01-01', 'end_date' => '2100-01-01']))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHas('error', 'Anda tidak memiliki izin untuk mengakses halaman tersebut.');
    }

    private function createSale(
        string $invoice,
        Carbon $createdAt,
        string $partName,
        string $partNumber,
        int $quantity,
        int $costPrice,
        int $sellingPrice
    ): void {
        $part = Part::factory()->create([
            'name' => $partName,
            'part_number' => $partNumber,
        ]);
        $saleId = DB::table('part_sales')->insertGetId([
            'sale_number' => $invoice,
            'status' => 'completed',
            'subtotal' => $sellingPrice * $quantity,
            'grand_total' => $sellingPrice * $quantity,
            'sale_date' => $createdAt->toDateString(),
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);

        DB::table('part_sale_details')->insert([
            'part_sale_id' => $saleId,
            'part_id' => $part->id,
            'quantity' => $quantity,
            'cost_price' => $costPrice,
            'selling_price' => $sellingPrice,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
    }

    private function csvRows(string $csv): array
    {
        return array_map(
            'str_getcsv',
            array_filter(explode("\n", trim(preg_replace('/^\xEF\xBB\xBF/', '', $csv))))
        );
    }
}
