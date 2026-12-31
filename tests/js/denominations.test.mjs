import assert from 'node:assert/strict';
import test from 'node:test';
import {
    denominationPieces,
    denominationShortLabel,
    denominationTotal,
    parseCashInteger,
    resolveDenominationQuantity,
    shouldShowDenominationCorrection,
    splitAmount,
} from '../../resources/js/Utils/denominations.js';

const denominations = [
    { id: 1, value: 100, quantity: 5 },
    { id: 2, value: 500, quantity: 2 },
    { id: 3, value: 50000, quantity: 1 },
    { id: 4, value: 100000, quantity: 0 },
];

test('total dan jumlah pecahan dari satu nilai tile', () => {
    const values = { 1: 3, 2: 2, 3: 1, 4: 0 };
    assert.equal(denominationTotal(denominations, values), 51300);
    assert.equal(denominationPieces(denominations, values), 6);
});

test('splitAmount menghormati stok laci dan menyisakan yang tidak terpecah', () => {
    const { breakdown, remaining } = splitAmount(denominations, 100300, true);
    assert.deepEqual(breakdown, { 4: 0, 3: 1, 2: 2, 1: 5 });
    assert.equal(remaining, 48800);
});

test('koreksi jumlah dibatasi stok dengan alasan terbaca', () => {
    const resolved = resolveDenominationQuantity(denominations[1], '9', { limitToStock: true });
    assert.equal(resolved.quantity, 2);
    assert.match(resolved.message, /Stok laci Rp\s?500 hanya 2 keping/);
});

test('koreksi jumlah menolak desimal dan melebihi batas 100.000', () => {
    assert.match(resolveDenominationQuantity(denominations[2], '1,5').error, /bilangan bulat/);
    assert.match(resolveDenominationQuantity(denominations[2], 100001).error, /melebihi batas 100\.000/);
    assert.equal(resolveDenominationQuantity(denominations[2], '1.000').quantity, 1000);
});

test('baris koreksi hilang saat jumlah pecahan terpilih kembali 0', () => {
    assert.equal(shouldShowDenominationCorrection(denominations, { 2: 1 }, 2), true);
    // Pecahan lain masih terpilih tidak menahan panel di angka 0.
    assert.equal(shouldShowDenominationCorrection(denominations, { 1: 3, 2: 0, 3: 1 }, 2), false);
    assert.equal(shouldShowDenominationCorrection(denominations, { 1: 0, 2: 0, 3: 0, 4: 0 }, 2), false);
    assert.equal(shouldShowDenominationCorrection(denominations, { 2: 1 }, null), false);
    assert.equal(shouldShowDenominationCorrection(denominations, { 2: 1 }, 999), false);
});

test('parseCashInteger dan label chip ringkasan', () => {
    assert.equal(parseCashInteger('Rp 100.000').value, 100000);
    assert.equal(denominationShortLabel(500), '500');
    assert.equal(denominationShortLabel(50000), '50rb');
    assert.equal(denominationShortLabel(100000), '100rb');
});
