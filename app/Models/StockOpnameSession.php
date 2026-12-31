<?php
namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
class StockOpnameSession extends Model
{
    use Auditable;

    protected $fillable = ['opname_number','rack_location','status','notes','created_by','approved_by','approved_at'];
    protected $casts = ['approved_at' => 'datetime'];
    public function items() { return $this->hasMany(StockOpnameItem::class); }
    public function creator() { return $this->belongsTo(User::class, 'created_by'); }
    public function approver() { return $this->belongsTo(User::class, 'approved_by'); }
}
