import React, { useState } from 'react';
import axios from 'axios';
import { IconCloudSearch, IconRefresh } from '@tabler/icons-react';
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateTime } from '@/Utils/datetime';

// Cek harga SDMS satu part untuk detail dan formulir buat/edit.
// Harga SDMS hanya acuan (HET): tidak pernah menimpa harga lokal
// kecuali kasir mengklik tombol pakai.
export default function SdmsPriceCheck({ partNumber, buyPrice = 0, sellPrice = 0, onUseAsSellPrice = null, variant = 'panel' }) {
    const [state, setState] = useState('idle');
    const [result, setResult] = useState(null);
    const [checkedAt, setCheckedAt] = useState(null);
    const [error, setError] = useState(null);

    const code = String(partNumber || '').trim();

    const check = async () => {
        setState('loading');
        setError(null);
        try {
            const response = await axios.get(route('parts.sdms-price-check'), {
                params: {
                    part_number: code,
                    sell_price: Number(sellPrice) || 0,
                    buy_price: Number(buyPrice) || 0,
                },
                timeout: 20000,
            });
            const item = response.data?.items?.[0] || null;
            setResult(item);
            setCheckedAt(response.data?.checked_at || null);
            setState(item?.sdms_price > 0 ? 'done' : 'empty');
            if (item && !(item.sdms_price > 0)) {
                setError(item.message || 'Harga SDMS tidak tersedia untuk part ini.');
            }
        } catch (err) {
            setState('error');
            setError(
                err.response?.data?.message
                || (err.code === 'ECONNABORTED'
                    ? 'SDMS lambat, pengecekan melewati batas waktu. Coba lagi sebentar lagi.'
                    : 'SDMS tidak terjangkau, harga belum bisa dicek.')
            );
        }
    };

    const diff = result?.difference;

    const embedded = variant === 'embedded';

    return (
        <div className={embedded
            ? 'mt-5 border-t border-slate-200 pt-5 dark:border-slate-800'
            : 'rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50'}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">Harga SDMS</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Acuan HET dari SDMS, dibandingkan dengan harga lokal di atas.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={check}
                    disabled={!code || state === 'loading'}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    {state === 'loading'
                        ? <IconRefresh size={16} className="animate-spin" aria-hidden="true" />
                        : <IconCloudSearch size={16} aria-hidden="true" />}
                    {state === 'loading' ? 'Mengecek SDMS...' : 'Cek Harga SDMS'}
                </button>
            </div>

            {!code && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Part generik tanpa part number resmi tidak bisa dicek ke SDMS. Isi kode part resmi untuk mengecek.
                </p>
            )}

            {error && (
                <p role="alert" className="mt-3 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                    {error}
                </p>
            )}

            {result?.sdms_price > 0 && (
                <div className="mt-3">
                    <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
                        <div>
                            <dt className="text-xs text-slate-500 dark:text-slate-400">Harga SDMS (acuan HET)</dt>
                            <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(result.sdms_price)}</dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500 dark:text-slate-400">Harga Jual Lokal</dt>
                            <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(sellPrice)}</dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500 dark:text-slate-400">Selisih Jual - SDMS</dt>
                            <dd className={`font-semibold tabular-nums ${diff < 0 ? 'text-warning-700 dark:text-warning-300' : 'text-slate-900 dark:text-slate-50'}`}>
                                {diff === 0 ? 'Sesuai' : `${diff > 0 ? '+' : ''}${formatCurrency(diff)}`}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500 dark:text-slate-400">Harga Beli Lokal</dt>
                            <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(buyPrice)}</dd>
                        </div>
                    </dl>
                    {result.sdms_name && (
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Nama di SDMS: {result.sdms_name}</p>
                    )}
                    {checkedAt && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Dicek {toDisplayDateTime(checkedAt)}
                        </p>
                    )}
                    {onUseAsSellPrice && Number(sellPrice) !== Number(result.sdms_price) && (
                        <button
                            type="button"
                            onClick={() => onUseAsSellPrice(result.sdms_price)}
                            className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Pakai sebagai Harga Jual
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
