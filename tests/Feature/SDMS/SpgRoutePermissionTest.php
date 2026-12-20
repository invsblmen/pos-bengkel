<?php

namespace Tests\Feature\SDMS;

use App\Models\Part;
use App\Models\PartPurchase;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class SpgRoutePermissionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.sdms.base_url' => 'https://sdms.example.test:22000']);
        foreach (['reports-access', 'sdms-access', 'parts-access', 'parts-create', 'part-purchases-create'] as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
        }
    }

    private function userWith(string $permission): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permission);

        return $user;
    }

    public function test_guest_cannot_use_part_proxy_or_local_spg(): void
    {
        $this->getJson('/api/part/DeliveryOrder')->assertUnauthorized();
        $this->postJson('/api/part/ShipmentReceipt', [])->assertUnauthorized();
        $this->postJson('/api/spg/sparepart', [])->assertUnauthorized();
        $this->postJson('/api/authenticate', [])->assertUnauthorized();
    }

    public function test_user_without_sdms_access_is_forbidden_from_part_proxy(): void
    {
        $this->actingAs($this->userWith('reports-access'));

        $this->getJson('/api/part/DeliveryOrder')->assertForbidden();
        $this->putJson('/api/part/ComparePartReceive', [])->assertForbidden();
        $this->postJson('/api/part/ShipmentReceipt', [])->assertForbidden();
    }

    public function test_sdms_access_user_is_forwarded_to_sdms(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);
        $this->actingAs($this->userWith('sdms-access'));

        $this->getJson('/api/part/DeliveryOrder')->assertOk();
        Http::assertSent(fn ($request) => str_starts_with($request->url(), 'https://sdms.example.test:22000/api/part/DeliveryOrder'));
    }

    public function test_local_spg_writes_need_module_create_permissions(): void
    {
        $this->actingAs($this->userWith('sdms-access'));

        $this->postJson('/api/spg/sparepart', [])->assertForbidden();
        $this->postJson('/api/spg/part-purchase', [])->assertForbidden();
        $this->postJson('/api/spg/existing-parts', ['part_numbers' => []])->assertForbidden();
    }

    public function test_module_permissions_pass_the_gate(): void
    {
        // Payload kosong: lolos gerbang permission lalu gagal validasi 422,
        // membuktikan permission diterima tanpa menulis data.
        $this->actingAs($this->userWith('parts-create'))
            ->postJson('/api/spg/sparepart', [])->assertStatus(422);
        $this->actingAs($this->userWith('part-purchases-create'))
            ->postJson('/api/spg/part-purchase', [])->assertStatus(422);
        $this->actingAs($this->userWith('parts-access'))
            ->postJson('/api/spg/existing-parts', ['part_numbers' => ['ABC-123']])->assertOk();
    }

    public function test_local_spg_422_custom_message_reaches_use_http_errors(): void
    {
        // useHttp hanya meneruskan errors pada 422; pesan asli backend harus
        // ada di sana agar toast menampilkan pesan itu, bukan Unknown.
        $supplier = Supplier::factory()->create();

        $response = $this->actingAs($this->userWith('part-purchases-create'))
            ->postJson('/api/spg/part-purchase', [
                'supplier_id' => $supplier->id,
                'items' => [['part_id' => 'DUMMY-TIDAK-ADA', 'quantity' => 1, 'unit_price' => 1000]],
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Part tidak ditemukan: DUMMY-TIDAK-ADA');

        $this->assertSame(
            'Part tidak ditemukan: DUMMY-TIDAK-ADA',
            $response->json('errors')['items.0.part_id'][0],
        );

        $part = Part::factory()->create(['part_number' => 'DUMMY-ADA']);
        PartPurchase::creating(fn () => throw new \RuntimeException('dummy gagal purchase'));

        $this->actingAs($this->userWith('part-purchases-create'))
            ->postJson('/api/spg/part-purchase', [
                'supplier_id' => $supplier->id,
                'items' => [['part_id' => $part->part_number, 'quantity' => 1, 'unit_price' => 1000]],
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Gagal membuat purchase order: dummy gagal purchase')
            ->assertJsonPath('errors.message.0', 'Gagal membuat purchase order: dummy gagal purchase');

        Part::creating(fn () => throw new \RuntimeException('dummy gagal simpan'));

        $this->actingAs($this->userWith('parts-create'))
            ->postJson('/api/spg/sparepart', [
                'part_number' => 'DUMMY-422',
                'name' => 'Part Dummy',
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Gagal menambah sparepart: dummy gagal simpan')
            ->assertJsonPath('errors.message.0', 'Gagal menambah sparepart: dummy gagal simpan');
    }
}
