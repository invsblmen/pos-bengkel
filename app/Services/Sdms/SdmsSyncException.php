<?php
namespace App\Services\Sdms;
use RuntimeException;
class SdmsSyncException extends RuntimeException {
    public function __construct(string $message, public bool $retryable = true) { parent::__construct($message); }
}
