<?php
namespace Tests\Feature\SDMS;
use App\Jobs\SyncServiceOrderToSdms;
use App\Models\Customer;
use App\Models\SdmsOrderSync;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\Sdms\SdmsPkbSender;
use App\Services\Sdms\SdmsSyncException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class SdmsSyncBackendTest extends TestCase {
    use RefreshDatabase;
    private int $seq = 0;
    protected function setUp(): void {
        parent::setUp();
        foreach (['sdms-access','sdms-pkb-manage','sdms.sync.retry','sdms.batch.view','sdms.batch.create','service-orders-access'] as $p) Permission::firstOrCreate(['name'=>$p]);
    }
    private function order(array $a=[], array $c=[], array $v=[]): ServiceOrder {
        $this->seq++;
        $customer = Customer::create(array_merge(['name'=>'TEST DUMMY Sync','phone'=>'0812345678'.str_pad((string)$this->seq,2,'0',STR_PAD_LEFT)], $c));
        $vehicle = Vehicle::create(array_merge(['customer_id'=>$customer->id,'plate_number'=>'AG '.(4000+$this->seq).' TEST','brand'=>'Honda','model'=>'Beat','chassis_number'=>'MH1TESTSYNC'.str_pad((string)$this->seq,5,'0',STR_PAD_LEFT),'engine_number'=>'JTESTSYNC'.str_pad((string)$this->seq,4,'0',STR_PAD_LEFT)], $v));
        return ServiceOrder::create(array_merge(['order_number'=>'TEST-SYNC-'.$this->seq.'-'.uniqid(),'customer_id'=>$customer->id,'vehicle_id'=>$vehicle->id,'status'=>ServiceOrder::STATUS_PENDING,'sdms_pkb_status'=>ServiceOrder::SDMS_PKB_PENDING,'total'=>0,'grand_total'=>0], $a));
    }
    private function user(array $perms): User { $u=User::factory()->create(); $u->givePermissionTo($perms); return $u; }

    public function test_retry_permission_and_idempotent_queue(): void {
        config(['sdms.sync_enabled'=>true]);
        Queue::fake();
        $order = $this->order();
        $this->actingAs($this->user(['sdms-access']));
        $this->postJson(route('service-orders.sdms-sync.retry', $order->id))->assertForbidden();

        $this->actingAs($this->user(['sdms.sync.retry']));
        $this->postJson(route('service-orders.sdms-sync.retry', $order->id))
            ->assertStatus(202)->assertJsonPath('data.sdms_sync.status','queued')
            ->assertJsonPath('data.sdms_sync.label','Dalam Antrean')
            ->assertJsonPath('data.sdms_sync.can_retry', false);
        $this->postJson(route('service-orders.sdms-sync.retry', $order->id))->assertStatus(202);
        Queue::assertPushed(SyncServiceOrderToSdms::class, 1);
        $this->assertSame(1, SdmsOrderSync::where('service_order_id',$order->id)->count());
    }

    public function test_disabled_sender_rejects_queue_and_batch_without_production_call(): void {
        config(['sdms.sync_enabled'=>false]);
        Queue::fake();
        $order = $this->order();
        $this->actingAs($this->user(['sdms.sync.retry','sdms.batch.create']));
        $this->postJson(route('service-orders.sdms-sync.retry', $order->id))
            ->assertStatus(422)->assertJsonValidationErrors('sdms_sync');
        $this->postJson(route('sdms.batch-pkb.store'), ['service_order_ids'=>[$order->id]])
            ->assertStatus(422)->assertJsonValidationErrors('sdms_sync');
        $this->assertSame(0, SdmsOrderSync::count());
        Queue::assertNothingPushed();
        $prop = app(\App\Services\SdmsSyncService::class)->propFor($order, auth()->user());
        $this->assertFalse($prop['sender_enabled']);
        $this->assertFalse($prop['can_retry']);
    }

    public function test_fake_sender_success_and_already_active(): void {
        config(['sdms.sync_enabled'=>true]);
        $this->app->bind(SdmsPkbSender::class, fn () => new class implements SdmsPkbSender {
            public function send(ServiceOrder $order, string $key): array { return ['sdms_pkb_no'=>'TEST-PKB-SYNC-1','sdms_status'=>'issued']; }
        });
        $order = $this->order();
        $this->actingAs($this->user(['sdms.sync.retry']));
        $this->postJson(route('service-orders.sdms-sync.retry', $order->id))
            ->assertStatus(202)->assertJsonPath('data.sdms_sync.status','sent')
            ->assertJsonPath('data.sdms_sync.sdms_pkb_no','TEST-PKB-SYNC-1');
        $this->assertSame(ServiceOrder::SDMS_PKB_ISSUED, $order->fresh()->sdms_pkb_status);

        $second = $this->order(['customer_id'=>$order->customer_id,'vehicle_id'=>$order->vehicle_id]);
        $this->postJson(route('service-orders.sdms-sync.retry', $second->id))
            ->assertStatus(202)->assertJsonPath('data.sdms_sync.status','already_active');
    }

    public function test_retryable_failure_schedules_backoff(): void {
        config(['sdms.sync_enabled'=>true,'sdms.sync_max_attempts'=>3]);
        $this->app->bind(SdmsPkbSender::class, fn () => new class implements SdmsPkbSender {
            public function send(ServiceOrder $order, string $key): array { throw new SdmsSyncException('SDMS TEST tidak terjangkau.', true); }
        });
        Queue::fake([SyncServiceOrderToSdms::class]);
        $order = $this->order();
        $sync = SdmsOrderSync::create(['service_order_id'=>$order->id,'status'=>'queued','idempotency_key'=>'test-backoff-'.$order->id]);
        (new SyncServiceOrderToSdms($sync->id))->handle(app(SdmsPkbSender::class), app(\App\Services\SdmsBatchPreviewService::class));
        $sync->refresh();
        $this->assertSame('queued', $sync->status);
        $this->assertSame(1, $sync->attempts);
        $this->assertNotNull($sync->next_retry_at);
        Queue::assertPushed(SyncServiceOrderToSdms::class, 1);
    }

    public function test_batch_preview_execute_counts_and_permissions(): void {
        config(['sdms.sync_enabled'=>true]);
        Queue::fake();
        $ready = $this->order();
        $invalid = $this->order([], ['phone'=>'0']);
        $issued = $this->order(['sdms_pkb_status'=>ServiceOrder::SDMS_PKB_ISSUED,'sdms_pkb_number'=>'TEST-PKB-OLD']);

        $this->actingAs($this->user(['sdms.batch.view']));
        $this->postJson(route('sdms.batch-pkb.preview'), [])
            ->assertOk()->assertJsonPath('data.counts.ready',1)
            ->assertJsonPath('data.rows.1.status','invalid');
        $this->postJson(route('sdms.batch-pkb.store'), [])->assertForbidden();

        $this->actingAs($this->user(['sdms.batch.create','sdms.batch.view']));
        $response = $this->postJson(route('sdms.batch-pkb.store'), ['service_order_ids'=>[$ready->id,$invalid->id,$issued->id]])
            ->assertStatus(201)
            ->assertJsonPath('data.counts.total',3)
            ->assertJsonPath('data.counts.queued',1)
            ->assertJsonPath('data.counts.skipped',1)
            ->assertJsonPath('data.counts.already_active',1)
            ->assertJsonPath('data.counts.created',0)
            ->assertJsonPath('data.counts.failed',0);
        Queue::assertPushed(SyncServiceOrderToSdms::class, 1);
        $batchId = $response->json('data.id');
        $this->getJson(route('sdms.batch-pkb.show', $batchId))->assertOk()->assertJsonPath('data.id',$batchId);
    }

    public function test_detail_order_carries_sdms_sync_prop(): void {
        $order = $this->order();
        $this->actingAs($this->user(['service-orders-access','sdms.sync.retry']));
        $this->get(route('service-orders.show', $order->id))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('sdms_sync.status','not_sent')->where('sdms_sync.sender_enabled',false)->where('sdms_sync.can_retry',false));
    }
}
