import assert from 'node:assert/strict';
import test from 'node:test';
import { paymentSaveState } from '../../resources/js/Utils/paymentReceipt.js';

const base = {
    paymentMethod: 'cash',
    payableAmount: 100000,
    cashDueAmount: 100000,
};

test('simpan nonaktif saat tunai diterima masih Rp0', () => {
    const state = paymentSaveState({ ...base, cashReceivedTotal: 0, totalPaidAmount: 0 });
    assert.equal(state.disabled, true);
    assert.match(state.reason, /Isi pecahan uang yang diterima/);
});

test('DP tunai sebagian tetap bisa disimpan', () => {
    const state = paymentSaveState({ ...base, cashReceivedTotal: 50000, totalPaidAmount: 50000 });
    assert.deepEqual(state, { disabled: false, reason: '' });
});

test('non-tunai sebagian sah tanpa pecahan tunai', () => {
    const state = paymentSaveState({
        paymentMethod: 'credit',
        transferDestination: 'qris',
        nonCashAmount: 40000,
        payableAmount: 100000,
        cashReceivedTotal: 0,
        cashDueAmount: 0,
        totalPaidAmount: 40000,
    });
    assert.deepEqual(state, { disabled: false, reason: '' });
});

test('campuran butuh nominal non-tunai dan pecahan tunai', () => {
    const mixed = {
        paymentMethod: 'mixed',
        transferDestination: 'transfer',
        nonCashAmount: 40000,
        payableAmount: 100000,
        cashDueAmount: 60000,
    };
    assert.equal(paymentSaveState({ ...mixed, cashReceivedTotal: 0, totalPaidAmount: 40000 }).disabled, true);
    assert.deepEqual(
        paymentSaveState({ ...mixed, cashReceivedTotal: 20000, totalPaidAmount: 60000 }),
        { disabled: false, reason: '' },
    );
});

test('kembalian supplier belum pas menahan simpan', () => {
    const state = paymentSaveState({
        ...base,
        isPay: true,
        cashReceivedTotal: 150000,
        totalPaidAmount: 100000,
        cashChangeAmount: 50000,
        changeClaimTotal: 20000,
    });
    assert.equal(state.disabled, true);
    assert.match(state.reason, /kembalian fisik dari supplier/);
});
