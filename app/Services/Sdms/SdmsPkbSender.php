<?php
namespace App\Services\Sdms;
use App\Models\ServiceOrder;
interface SdmsPkbSender {
    /** @return array{sdms_pkb_no:?string,sdms_status:?string} */
    public function send(ServiceOrder $order, string $idempotencyKey): array;
}
