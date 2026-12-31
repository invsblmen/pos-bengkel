import assert from 'node:assert/strict';
import test from 'node:test';
import { runSdmsPriceCheckBatches } from '../../resources/js/Utils/sdmsPriceCheckBatches.js';

const okBatch = (batch) => ({
    ok: true,
    status: 200,
    payload: {
        checked_at: '2027-01-01T00:00:00.000Z',
        items: batch.map((id) => ({ part_id: id, status: 'match' })),
    },
});

test('100 id dicek sebagai 5 batch 20 berurutan dengan progres bertahap', async () => {
    const ids = Array.from({ length: 100 }, (_, i) => i + 1);
    const calls = [];
    const progress = [];
    let active = 0;
    let maxActive = 0;

    const result = await runSdmsPriceCheckBatches(ids, async (batch) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        calls.push(batch);
        active -= 1;
        return okBatch(batch);
    }, { onProgress: ({ completed, total }) => progress.push(`${completed}/${total}`) });

    assert.equal(calls.length, 5);
    assert.deepEqual(calls.map((batch) => batch.length), [20, 20, 20, 20, 20]);
    assert.deepEqual(calls.flat(), ids);
    assert.equal(maxActive, 1);
    assert.deepEqual(progress, ['0/100', '20/100', '40/100', '60/100', '80/100', '100/100']);
    assert.equal(result.items.length, 100);
    assert.equal(result.summary.match, 100);
    assert.equal(result.summary.total, 100);
    assert.equal(result.failures.length, 0);
    assert.equal(result.stopped401, null);
});

test('batch gagal tidak membatalkan batch berikutnya', async () => {
    const ids = Array.from({ length: 60 }, (_, i) => i + 1);
    let call = 0;

    const result = await runSdmsPriceCheckBatches(ids, async (batch) => {
        call += 1;
        if (call === 2) throw new Error('jaringan putus');
        return okBatch(batch);
    });

    assert.equal(call, 3);
    assert.equal(result.items.length, 40);
    assert.equal(result.failures.length, 1);
    assert.equal(result.completed, 60);
});

test('401 di tengah berhenti dan mempertahankan hasil sebelumnya', async () => {
    const ids = Array.from({ length: 100 }, (_, i) => i + 1);
    let call = 0;

    const result = await runSdmsPriceCheckBatches(ids, async (batch) => {
        call += 1;
        if (call === 3) {
            return { ok: false, status: 401, payload: { message: 'Sesi SDMS belum aktif.', login_url: '/sdms' } };
        }
        return okBatch(batch);
    });

    assert.equal(call, 3);
    assert.equal(result.items.length, 40);
    assert.equal(result.summary.total, 40);
    assert.equal(result.completed, 40);
    assert.equal(result.stopped401.login_url, '/sdms');
});
