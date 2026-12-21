<?php

namespace Tests\Unit\AccessMigration;

use App\Services\AccessMigration\AccessCustomerParser;
use PHPUnit\Framework\TestCase;

/**
 * Uji parser pelanggan migrasi Access. Semua data dummy/sintetis.
 *
 * Port dari prototipe 15 Desember 2026 (29 kasus), ditambah penegasan
 * eksplisit dua kasus tepi: nama hanya nomor HP dan nama+alamat sama
 * tetapi nomor berbeda. Keduanya ditandai, bukan diputuskan diam-diam.
 */
class AccessCustomerParserTest extends TestCase
{
    // --- Ekstraksi nomor ---

    public function test_extracts_plain_12_digit_number_from_name(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('BUDI 081234567890'));
    }

    public function test_extracts_plus62_format(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('Budi +6281234567890'));
    }

    public function test_extracts_62_format_without_plus(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('Budi 6281234567890'));
    }

    public function test_extracts_dash_separated_number(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('Budi 0812-3456-7890'));
    }

    public function test_extracts_space_separated_number(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('Budi 0812 3456 7890'));
    }

    public function test_extracts_number_with_hp_label(): void
    {
        $this->assertSame(['081234567890'], AccessCustomerParser::extractPhones('Budi HP: 081234567890'));
    }

    public function test_extracts_two_numbers_in_order(): void
    {
        $this->assertSame(
            ['081234567890', '085712345678'],
            AccessCustomerParser::extractPhones('081234567890 / 085712345678'),
        );
    }

    public function test_date_pattern_is_not_a_phone_number(): void
    {
        $this->assertSame([], AccessCustomerParser::extractPhones('servis 08/12/2026'));
    }

    public function test_landline_number_is_rejected(): void
    {
        $this->assertSame([], AccessCustomerParser::extractPhones('telp 0215551234'));
    }

    public function test_too_short_number_is_rejected(): void
    {
        $this->assertSame([], AccessCustomerParser::extractPhones('kode 08123456'));
    }

    public function test_plate_number_is_not_a_phone_number(): void
    {
        $this->assertSame([], AccessCustomerParser::extractPhones('AG 1234 XY'));
    }

    public function test_text_without_number_yields_empty(): void
    {
        $this->assertSame([], AccessCustomerParser::extractPhones('BUDI SANTOSO'));
        $this->assertSame([], AccessCustomerParser::extractPhones(null));
        $this->assertSame([], AccessCustomerParser::extractPhones(''));
    }

    public function test_normalize_phone_directly(): void
    {
        $this->assertSame('081234567890', AccessCustomerParser::normalizePhone('+62 812-3456-7890'));
    }

    // --- Pembersihan teks ---

    public function test_clean_text_removes_number_from_name(): void
    {
        $this->assertSame('BUDI', AccessCustomerParser::cleanText('BUDI 081234567890'));
    }

    public function test_clean_text_removes_label_too(): void
    {
        $this->assertSame('Budi', AccessCustomerParser::cleanText('Budi HP: 081234567890'));
    }

    public function test_clean_text_removes_number_from_address(): void
    {
        $this->assertSame('Jl. Merdeka 10', AccessCustomerParser::cleanText('Jl. Merdeka 10, 081234567890'));
    }

    public function test_clean_text_name_consisting_only_of_number_becomes_empty(): void
    {
        // Kasus tepi 1: nama pengganti belum diputuskan, hasil kosong
        // harus terlihat apa adanya supaya ditandai di parseVehicle.
        $this->assertSame('', AccessCustomerParser::cleanText('081234567890'));
    }

    // --- Kendaraan menjadi calon pelanggan ---

    public function test_primary_phone_from_name_and_extra_phone_recorded(): void
    {
        $vehicle = AccessCustomerParser::parseVehicle('AG1', 'BUDI 081234567890', '', 'istri 085712345678');

        $this->assertSame('081234567890', $vehicle->phone);
        $this->assertSame(['085712345678'], $vehicle->extraPhones);
        $this->assertContains('lebih_dari_satu_nomor', $vehicle->flags);
    }

    public function test_phone_falls_back_to_newest_service_note(): void
    {
        $vehicle = AccessCustomerParser::parseVehicle('AG2', 'SARI', '', '', [
            ['date' => '2024-01-10', 'note' => 'hubungi 081111111111'],
            ['date' => '2026-06-01', 'note' => 'ganti nomor 082222222222'],
        ]);

        $this->assertSame('082222222222', $vehicle->phone);
        $this->assertContains('nomor_servis_berubah_antarwaktu', $vehicle->flags);
    }

    public function test_name_only_phone_is_flagged_not_invented(): void
    {
        $vehicle = AccessCustomerParser::parseVehicle('AG3', '081234567890');

        $this->assertSame('', $vehicle->name);
        $this->assertSame('081234567890', $vehicle->phone);
        $this->assertContains('nama_kosong_setelah_dibersihkan', $vehicle->flags);
    }

    // --- Keputusan gabung: aturan aman ---

    public function test_same_name_and_filled_address_merges(): void
    {
        $a = AccessCustomerParser::parseVehicle('AG4', 'BUDI', 'Jl. Merdeka 10');
        $b = AccessCustomerParser::parseVehicle('AG5', 'budi', 'JL MERDEKA 10');

        $decision = AccessCustomerParser::mergeDecision($a, $b);

        $this->assertTrue($decision['merge']);
        $this->assertSame('nama_dan_alamat_terisi_sama', $decision['reason']);
    }

    public function test_same_name_empty_address_does_not_merge(): void
    {
        $a = AccessCustomerParser::parseVehicle('AG6', 'BUDI', '');
        $b = AccessCustomerParser::parseVehicle('AG7', 'BUDI', '');

        $decision = AccessCustomerParser::mergeDecision($a, $b);

        $this->assertFalse($decision['merge']);
        $this->assertSame('alamat_kosong_tidak_digabung_dari_nama', $decision['reason']);
    }

    public function test_generic_name_empty_address_does_not_merge(): void
    {
        $a = AccessCustomerParser::parseVehicle('AG8', 'PELANGGAN', '');
        $b = AccessCustomerParser::parseVehicle('AG9', 'PELANGGAN', '');

        $this->assertFalse(AccessCustomerParser::mergeDecision($a, $b)['merge']);
    }

    public function test_empty_address_same_phone_similar_name_merges(): void
    {
        $a = AccessCustomerParser::parseVehicle('AG10', 'BUDI 081234567890', '');
        $b = AccessCustomerParser::parseVehicle('AG11', 'BUDI SANTOSO 081234567890', '');

        $decision = AccessCustomerParser::mergeDecision($a, $b);

        $this->assertTrue($decision['merge']);
        $this->assertSame('alamat_kosong_nomor_sama_nama_mirip', $decision['reason']);
    }

    public function test_shared_family_number_different_names_does_not_merge(): void
    {
        $a = AccessCustomerParser::parseVehicle('AG12', 'BUDI 081234567890', '');
        $b = AccessCustomerParser::parseVehicle('AG13', 'SARI WULANDARI 081234567890', '');

        $decision = AccessCustomerParser::mergeDecision($a, $b);

        $this->assertFalse($decision['merge']);
        $this->assertSame('nomor_sama_nama_beda_mungkin_nomor_keluarga', $decision['reason']);
    }

    public function test_same_name_address_but_different_phone_is_held_for_review(): void
    {
        // Kasus tepi 2: ditahan dari penggabungan otomatis, bukan
        // diputuskan diam-diam.
        $a = AccessCustomerParser::parseVehicle('AG14', 'BUDI 081234567890', 'Jl. Merdeka 10');
        $b = AccessCustomerParser::parseVehicle('AG15', 'BUDI 085712345678', 'Jl. Merdeka 10');

        $decision = AccessCustomerParser::mergeDecision($a, $b);

        $this->assertFalse($decision['merge']);
        $this->assertSame('nama_alamat_sama_tapi_nomor_beda_perlu_dicek', $decision['reason']);
    }
}
