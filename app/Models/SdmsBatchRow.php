<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class SdmsBatchRow extends Model {
    protected $fillable=['sdms_batch_id','service_order_id','status','reasons','sdms_pkb_no','last_error'];
    protected $casts=['reasons'=>'array'];
    public function batch(): BelongsTo { return $this->belongsTo(SdmsBatch::class,'sdms_batch_id'); }
    public function serviceOrder(): BelongsTo { return $this->belongsTo(ServiceOrder::class); }
}
