// Backend membatasi 20 part per permintaan sebagai pagar; halaman daftar
// mengecek semua baris tampil dengan memecahnya menjadi batch berurutan.
export const SDMS_PRICE_CHECK_BATCH_SIZE = 20;

const SUMMARY_KEYS = ['match', 'local_lower', 'local_higher', 'not_found', 'missing_code', 'error'];

export function chunkIds(ids, size = SDMS_PRICE_CHECK_BATCH_SIZE) {
    const chunks = [];
    for (let i = 0; i < ids.length; i += size) {
        chunks.push(ids.slice(i, i + size));
    }
    return chunks;
}

export function summarizeSdmsItems(items) {
    const summary = Object.fromEntries(SUMMARY_KEYS.map((key) => [key, 0]));
    for (const item of items) {
        const key = SUMMARY_KEYS.includes(item?.status) ? item.status : 'error';
        summary[key] += 1;
    }
    summary.total = items.length;
    return summary;
}

/**
 * Menjalankan batch satu per satu. fetchBatch(batchIds) mengembalikan
 * { ok, status, payload } atau melempar error jaringan.
 * Batch gagal biasa tidak membatalkan batch lain; 401 menghentikan
 * sisanya karena sesi SDMS mati, hasil sebelumnya tetap dipertahankan.
 */
export async function runSdmsPriceCheckBatches(ids, fetchBatch, { onProgress } = {}) {
    const total = ids.length;
    const items = [];
    const failures = [];
    let completed = 0;
    let checkedAt = null;
    let stopped401 = null;

    const report = () => onProgress?.({
        completed,
        total,
        items: [...items],
        summary: summarizeSdmsItems(items),
        checked_at: checkedAt,
        failures: [...failures],
    });

    report();

    for (const batch of chunkIds(ids)) {
        let result;
        try {
            result = await fetchBatch(batch);
        } catch (error) {
            failures.push({ ids: batch, message: error?.message || 'Gagal menghubungi endpoint cek harga SDMS.' });
            completed += batch.length;
            report();
            continue;
        }

        if (result.status === 401) {
            stopped401 = result.payload || {};
            break;
        }

        if (!result.ok) {
            failures.push({ ids: batch, message: result.payload?.message || 'Gagal mengecek harga SDMS.' });
            completed += batch.length;
            report();
            continue;
        }

        items.push(...(result.payload?.items || []));
        checkedAt = result.payload?.checked_at || checkedAt;
        completed += batch.length;
        report();
    }

    return {
        items,
        summary: summarizeSdmsItems(items),
        checked_at: checkedAt,
        failures,
        stopped401,
        completed,
        total,
    };
}
