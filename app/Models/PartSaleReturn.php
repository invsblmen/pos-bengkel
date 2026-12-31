<?php

namespace App\Models;

use App\Models\Concerns\Auditable;

use Illuminate\Database\Eloquent\Model;

class PartSaleReturn extends Model
{
    use Auditable;

    protected $fillable = [
        'part_sale_id', 'part_sale_detail_id', 'quantity', 'amount',
        'reason', 'refund_method', 'idempotency_key', 'created_by',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'amount' => 'integer',
    ];

    public function sale()
    {
        return $this->belongsTo(PartSale::class, 'part_sale_id');
    }

    public function detail()
    {
        return $this->belongsTo(PartSaleDetail::class, 'part_sale_detail_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
