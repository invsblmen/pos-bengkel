<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
class SdmsBatch extends Model {
    protected $fillable=['batch_date','status','created_by'];
    protected $casts=['batch_date'=>'date'];
    public function rows(): HasMany { return $this->hasMany(SdmsBatchRow::class); }
    public function counts(): array {
        $c=['total'=>0,'queued'=>0,'processing'=>0,'created'=>0,'skipped'=>0,'already_active'=>0,'failed'=>0];
        foreach($this->rows as $r){ $c['total']++;
            match($r->status){ 'queued'=>$c['queued']++, 'processing','sending'=>$c['processing']++, 'created','sent'=>$c['created']++, 'already_active'=>$c['already_active']++, 'failed'=>$c['failed']++, default=>$c['skipped']++ };
        } return $c;
    }
    public function refreshStatus(): void {
        $c=$this->counts();
        $this->status=($c['queued']+$c['processing'])>0 ? ($c['processing']>0?'processing':'queued') : 'completed';
        $this->save();
    }
}
