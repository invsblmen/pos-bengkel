<?php

namespace Tests\Feature\WhatsApp;

use Tests\TestCase;

class WhatsAppSiblingPathTest extends TestCase
{
    public function test_default_gowa_paths_point_to_sibling_folder(): void
    {
        if (env('WHATSAPP_GO_DOCKER_COMPOSE') || env('WHATSAPP_LOCAL_BINARY')) {
            $this->markTestSkipped('Path GOWA ditimpa env, bawaan sibling tidak berlaku.');
        }

        $this->assertSame(
            '../Go_Migration/go-whatsapp-web-multidevice/docker-compose.yml',
            config('whatsapp.docker.compose_file')
        );
        $this->assertSame(
            base_path('../Go_Migration/go-whatsapp-web-multidevice/src/whatsapp'),
            config('whatsapp.local.binary_path')
        );
    }
}
