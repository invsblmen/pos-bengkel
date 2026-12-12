<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Test tidak butuh aset Vite sungguhan; tanpa ini halaman Inertia
        // menuntut manifest build, dan test lama mengakalinya dengan
        // menimpa public/build memakai stub (merusak build lokal).
        $this->withoutVite();
    }
}
