<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class SdmsOrderSync extends Model {
    public const NOT_SENT='not_sent'; public const QUEUED='queued'; public const SENDING='sending';
    public const SENT='sent'; public const FAILED='failed'; public const ALREADY_ACTIVE='already_active'; public const SKIPPED='skipped';
    public const LABELS=[self::NOT_SENT=>'Belum Dikirim',self::QUEUED=>'Dalam Antrean',self::SENDING=>'Sedang Dikirim',self::SENT=>'Terkirim',self::FAILED=>'Gagal',self::ALREADY_ACTIVE=>'Sudah Aktif di SDMS',self::SKIPPED=>'Dilewati'];
    protected $fillable=['service_order_id','sdms_batch_row_id','status','idempotency_key','sdms_pkb_no','sdms_status','attempts','last_attempt_at','next_retry_at','last_synced_at','last_error'];
    protected $casts=['attempts'=>'integer','last_attempt_at'=>'datetime','next_retry_at'=>'datetime','last_synced_at'=>'datetime'];
    public function serviceOrder(): BelongsTo { return $this->belongsTo(ServiceOrder::class); }
    public function batchRow(): BelongsTo { return $this->belongsTo(SdmsBatchRow::class,'sdms_batch_row_id'); }
}
