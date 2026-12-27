<?php

namespace Tests\Feature\Services;

use App\Models\Service;
use App\Models\ServiceCategory;
use App\Models\ServicePriceAdjustment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Paket 3 audit Layanan 2026-12-16: nama sama diperingatkan tapi bisa
 * disimpan sesudah konfirmasi, kode manual unik, kategori wajib,
 * alias nama pasaran ketemu di pencarian, potongan persen <= 100.
 */
class ServiceFormTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private ServiceCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['services-access', 'services-create', 'services-edit', 'service-orders-create'] as $permission) {
            Permission::create(['name' => $permission, 'guard_name' => 'web']);
        }
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::all());
        $this->category = ServiceCategory::create(['name' => 'Servis Berkala']);
    }

    private function payload(array $extra = []): array
    {
        return array_merge([
            'service_category_id' => $this->category->id,
            'name' => 'Ganti Oli',
            'price' => 50000,
            'duration' => 30,
            'status' => 'active',
            'incentive_mode' => 'same',
        ], $extra);
    }

    #[Test]
    public function duplicate_name_is_warned_then_saved_after_confirmation(): void
    {
        $this->actingAs($this->user)->post(route('services.store'), $this->payload())->assertRedirect();

        // Nama sama beda huruf besar dan spasi berlebih: diperingatkan,
        // belum tersimpan.
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload(['name' => '  ganti   OLI ']))
            ->assertSessionHasErrors('duplicate_name');
        $this->assertSame(1, Service::count());

        // Edit jasa itu sendiri tidak memperingatkan dirinya.
        $service = Service::firstOrFail();
        $this->actingAs($this->user)
            ->put(route('services.update', $service), $this->payload(['price' => 55000]))
            ->assertRedirect()
            ->assertSessionHasNoErrors();
        $this->assertSame(55000, $service->fresh()->price);

        // Sesudah konfirmasi sadar, simpan jalan sebagai jasa terpisah.
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload([
                'name' => 'Ganti Oli',
                'confirm_duplicate' => true,
            ]))
            ->assertRedirect();
        $this->assertSame(2, Service::where('title', 'Ganti Oli')->count());

    }

    #[Test]
    public function manual_code_is_normalized_unique_and_blank_keeps_old_code_on_edit(): void
    {
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload(['code' => ' 00000vk011 ']))
            ->assertRedirect();
        $service = Service::firstOrFail();
        $this->assertSame('00000VK011', $service->code);

        // Kode sama (beda huruf) untuk jasa lain ditolak jelas.
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload([
                'name' => 'Servis ASS',
                'code' => '00000VK011',
            ]))
            ->assertSessionHasErrors('code');
        $this->assertSame(1, Service::count());

        // Edit dengan kode kosong mempertahankan kode lama.
        $this->actingAs($this->user)
            ->put(route('services.update', $service), $this->payload(['code' => '']))
            ->assertRedirect();
        $this->assertSame('00000VK011', $service->fresh()->code);

        // Tanpa kode saat buat: dibuatkan otomatis.
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload(['name' => 'Tune-Up']))
            ->assertRedirect();
        $this->assertStringStartsWith('SVC-', Service::where('title', 'Tune-Up')->firstOrFail()->code);
    }

    #[Test]
    public function category_is_required_for_new_and_legacy_service_on_edit(): void
    {
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload(['service_category_id' => '']))
            ->assertSessionHasErrors(['service_category_id' => 'Kategori layanan wajib dipilih.']);

        $legacy = Service::create([
            'code' => 'SVC-LEGACY1',
            'title' => 'Jasa Lama',
            'price' => 10000,
            'est_time_minutes' => 15,
            'status' => 'active',
            'incentive_mode' => 'same',
        ]);
        $this->actingAs($this->user)
            ->put(route('services.update', $legacy), $this->payload([
                'name' => 'Jasa Lama',
                'service_category_id' => '',
            ]))
            ->assertSessionHasErrors('service_category_id');

        $this->actingAs($this->user)
            ->put(route('services.update', $legacy), $this->payload(['name' => 'Jasa Lama']))
            ->assertRedirect();
        $this->assertSame($this->category->id, $legacy->fresh()->service_category_id);
    }

    #[Test]
    public function alias_is_saved_and_found_in_catalog_and_list_search(): void
    {
        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload([
                'aliases' => ['servis ringan', 'Servis Ringan', '  ganti oli mesin  '],
            ]))
            ->assertRedirect();

        $service = Service::firstOrFail();
        // Duplikat beda huruf digabung, spasi tepi dibuang.
        $this->assertSame(
            ['ganti oli mesin', 'servis ringan'],
            $service->aliases()->orderBy('alias')->pluck('alias')->all()
        );

        $catalog = $this->actingAs($this->user)
            ->getJson(route('catalog.search.services', ['q' => 'servis ringan']))
            ->assertOk();
        $this->assertSame([$service->id], collect($catalog->json('data'))->pluck('id')->all());

        $this->actingAs($this->user)
            ->get(route('services.index', ['q' => 'ganti oli mesin']))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->has('services.data', 1)
                ->where('services.data.0.aliases', ['ganti oli mesin', 'servis ringan']));
    }

    #[Test]
    public function percent_discount_above_100_is_rejected(): void
    {
        $trigger = Service::create([
            'code' => 'SVC-TRIGGER',
            'title' => 'Pemicu',
            'price' => 10000,
            'est_time_minutes' => 15,
            'status' => 'active',
            'incentive_mode' => 'same',
        ]);

        $this->actingAs($this->user)
            ->post(route('services.store'), $this->payload([
                'price_adjustments' => [[
                    'trigger_service_id' => $trigger->id,
                    'discount_type' => 'percent',
                    'discount_value' => 150,
                ]],
            ]))
            ->assertSessionHasErrors('price_adjustments.0.discount_value');
        $this->assertSame(1, Service::count());
    }

    #[Test]
    public function trigger_search_is_limited_and_excludes_self(): void
    {
        foreach (range(1, 25) as $i) {
            Service::create([
                'code' => 'SVC-T'.$i,
                'title' => 'Jasa Pemicu '.$i,
                'price' => 10000,
                'est_time_minutes' => 15,
                'status' => 'active',
                'incentive_mode' => 'same',
            ]);
        }
        $self = Service::firstOrFail();

        $response = $this->actingAs($this->user)
            ->getJson(route('services.trigger-search', ['q' => 'Jasa Pemicu', 'exclude_id' => $self->id]))
            ->assertOk();

        $ids = collect($response->json('data'))->pluck('id');
        $this->assertCount(20, $ids);
        $this->assertNotContains($self->id, $ids->all());
    }

    #[Test]
    public function category_trigger_fixed_price_rule_is_saved_and_shown_on_edit(): void
    {
        $this->actingAs($this->user)->post(route('services.store'), $this->payload([
            'price_adjustments' => [[
                'trigger_service_id' => null,
                'trigger_service_category_id' => $this->category->id,
                'discount_type' => 'fixed_price',
                'discount_value' => 5000,
            ]],
        ]))->assertRedirect()->assertSessionHasNoErrors();

        $service = Service::firstOrFail();
        $rule = ServicePriceAdjustment::firstOrFail();
        $this->assertNull($rule->trigger_service_id);
        $this->assertSame($this->category->id, (int) $rule->trigger_service_category_id);
        $this->assertSame('fixed_price', $rule->discount_type);

        $this->actingAs($this->user)->get(route('services.edit', $service))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('service.price_adjustments.0.trigger_service_category_id', $this->category->id)
                ->where('service.price_adjustments.0.trigger_category_name', 'Servis Berkala')
                ->where('service.price_adjustments.0.discount_type', 'fixed_price'));
    }

    #[Test]
    public function rule_with_both_triggers_is_rejected(): void
    {
        $trigger = Service::create([
            'code' => 'SVC-TRIGGER2', 'title' => 'Pemicu Dua', 'price' => 10000,
            'est_time_minutes' => 15, 'status' => 'active', 'incentive_mode' => 'same',
        ]);

        $this->actingAs($this->user)->post(route('services.store'), $this->payload([
            'price_adjustments' => [[
                'trigger_service_id' => $trigger->id,
                'trigger_service_category_id' => $this->category->id,
                'discount_type' => 'percent',
                'discount_value' => 10,
            ]],
        ]))->assertSessionHasErrors('price_adjustments.0.trigger_service_id');
        $this->assertSame(0, ServicePriceAdjustment::count());
    }
}
