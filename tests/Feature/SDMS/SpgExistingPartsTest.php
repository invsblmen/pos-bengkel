<?php

namespace Tests\Feature\SDMS;

use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class SpgExistingPartsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Permission::firstOrCreate(['name' => 'parts-access']);
    }

    private function userWithPartsAccess(): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo('parts-access');

        return $user;
    }

    public function test_returns_only_existing_part_numbers_in_requested_spelling(): void
    {
        $user = $this->userWithPartsAccess();
        Part::factory()->create(['part_number' => 'ABC-123']);
        Part::factory()->create(['part_number' => 'XYZ-999']);

        $response = $this->actingAs($user)->postJson('/api/spg/existing-parts', [
            'part_numbers' => [' abc-123 ', 'XYZ-999', 'TIDAK-ADA', 'ABC-123'],
        ]);

        $response->assertOk();
        $response->assertJson(['part_numbers' => ['abc-123', 'XYZ-999']]);
    }

    public function test_returns_empty_array_when_nothing_matches(): void
    {
        $user = $this->userWithPartsAccess();

        $response = $this->actingAs($user)->postJson('/api/spg/existing-parts', [
            'part_numbers' => ['TIDAK-ADA'],
        ]);

        $response->assertOk();
        $response->assertJson(['part_numbers' => []]);
    }

    public function test_validates_part_numbers_payload(): void
    {
        $user = $this->userWithPartsAccess();

        $this->actingAs($user)->postJson('/api/spg/existing-parts', [])
            ->assertStatus(422);

        $this->actingAs($user)->postJson('/api/spg/existing-parts', [
            'part_numbers' => 'ABC-123',
        ])->assertStatus(422);
    }

    public function test_guest_cannot_check_existing_parts(): void
    {
        $this->postJson('/api/spg/existing-parts', [
            'part_numbers' => ['ABC-123'],
        ])->assertUnauthorized();
    }
}
