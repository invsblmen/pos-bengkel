<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class StockOpnameItem extends Model
{
    protected $fillable = ['stock_opname_session_id','part_id','system_stock','counted_stock','difference','unit_cost','cost_known','reason_code','notes'];
    protected $casts = ['system_stock'=>'integer','counted_stock'=>'integer','difference'=>'integer','unit_cost'=>'integer','cost_known'=>'boolean'];
    public function session() { return $this->belongsTo(StockOpnameSession::class, 'stock_opname_session_id'); }
    public function part() { return $this->belongsTo(Part::class); }
}
