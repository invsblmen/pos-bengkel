import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { IconAlertTriangle, IconArrowLeft, IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import { PageHeader } from '@/Components/Dashboard/PageHeader';
import { formatCurrency, formatNumber } from '@/Utils/format';
import { confirmAction } from '@/Utils/confirm';
import { router } from '@inertiajs/react';

const inputClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
const labelClass = 'mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300';

function newKey() {
    return window.crypto?.randomUUID ? window.crypto.randomUUID() : `stok-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function Create({ type, suppliers = [], reasons = {}, canHistory = false }) {
    const isIn = type === 'in';
    const [selectedPart, setSelectedPart] = useState(null);
    const [info, setInfo] = useState(null);
    const [again, setAgain] = useState(false);
    const keyRef = useRef(newKey());
    const { data, setData, post, processing, errors, reset, isDirty } = useForm({
        part_id: '', qty: 1, unit_price: '', supplier_id: '', reason_code: '', notes: '',
        expected_stock: '', idempotency_key: keyRef.current,
    });

    useEffect(() => {
        if (!selectedPart?.id) { setInfo(null); return; }
        let alive = true;
        axios.get(route('parts.stock.part-info'), { params: { part_id: selectedPart.id } })
            .then((r) => {
                if (!alive) return;
                setInfo(r.data.data);
                setData('expected_stock', r.data.data.stock);
            })
            .catch(() => { if (alive) setInfo(null); });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPart?.id]);

    const qty = Math.max(0, Number(data.qty) || 0);
    const after = info ? (isIn ? info.stock + qty : info.stock - qty) : null;
    const totalValue = isIn ? qty * (Number(String(data.unit_price).replace(/\D/g, '')) || 0) : 0;

    const submit = (e) => {
        e.preventDefault();
        post(route(isIn ? 'parts.stock.in.store' : 'parts.stock.out.store'), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(isIn ? 'Stok masuk dicatat sebagai batch resmi' : 'Stok keluar dicatat');
                if (again) {
                    keyRef.current = newKey();
                    reset('part_id', 'qty', 'unit_price', 'notes');
                    setData('idempotency_key', keyRef.current);
                    setSelectedPart(null); setInfo(null);
                }
            },
            onError: (errs) => toast.error(Object.values(errs)[0] || 'Gagal menyimpan'),
        });
    };

    const leave = async (e) => {
        if (!isDirty) return;
        e.preventDefault();
        if (await confirmAction('Form belum tersimpan. Buang perubahan?', { confirmText: 'Buang' })) {
            router.visit(route('part-stock-history.index'));
        }
    };

    return (
        <>
            <Head title={isIn ? 'Sparepart Masuk' : 'Sparepart Keluar'} />
            <div className="mx-auto w-full max-w-4xl space-y-4">
                {canHistory && (
                    <Link href={route('part-stock-history.index')} onClick={leave} className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                        <IconArrowLeft size={16} />Kembali ke Riwayat Mutasi
                    </Link>
                )}
                <PageHeader
                    title={isIn ? 'Sparepart Masuk' : 'Sparepart Keluar'}
                    description={isIn ? 'Stok tanpa faktur dicatat sebagai batch resmi, bukan pembelian.' : 'Stok keluar mengalokasikan batch FIFO tertua.'}
                />
                <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="space-y-4">
                        <PartSearchPicker label="Sparepart" autoFocus selectedPart={selectedPart} errors={errors.part_id}
                            onSelect={(part) => { setSelectedPart(part); setData('part_id', part?.id || ''); }} />

                        {info && (
                            <div className="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/60" aria-live="polite">
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    <Panel label="Stok fisik" value={formatNumber(info.stock)} />
                                    <Panel label="Tereservasi" value={formatNumber(info.reserved)} />
                                    <Panel label="Antrean menunggu" value={formatNumber(info.waiting)} />
                                    <Panel label="Sesudah mutasi" value={after === null ? '-' : formatNumber(after)} strong />
                                </div>
                                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                                    Rak {info.rack_location || '-'} · {info.status === 'active' ? 'Part aktif' : 'Part nonaktif'}
                                </p>
                                <details className="mt-2">
                                    <summary className="min-h-10 cursor-pointer py-2 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50">Detail batch FIFO</summary>
                                    <div className="grid grid-cols-2 gap-3 pb-1">
                                        <Panel label="Sisa batch FIFO" value={formatNumber(info.batch_remaining)} />
                                        <Panel label="Tanpa batch" value={formatNumber(info.without_batch)} />
                                    </div>
                                </details>
                            </div>
                        )}
                        {!isIn && info?.waiting > 0 && (
                            <p className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                <IconAlertTriangle size={18} className="mt-0.5 flex-none" />
                                Ada antrean pre-order menunggu {formatNumber(info.waiting)} unit part ini. Stok bebas yang diambil manual bisa membuat antrean makin lama.
                            </p>
                        )}
                        {isIn && info && info.status !== 'active' && (
                            <p className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                <IconAlertTriangle size={18} className="mt-0.5 flex-none" />
                                Part nonaktif tidak bisa menerima stok masuk manual. Aktifkan dulu atau pakai opname.
                            </p>
                        )}

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="stock-qty" className={labelClass}>Jumlah</label>
                                <input id="stock-qty" type="number" min="1" className={inputClass} value={data.qty}
                                    onChange={(e) => setData('qty', e.target.value)} aria-invalid={Boolean(errors.qty)} />
                                {errors.qty && <ErrorText>{errors.qty}</ErrorText>}
                            </div>
                            {isIn && (
                                <div>
                                    <label htmlFor="stock-price" className={labelClass}>Harga masuk per satuan</label>
                                    <input id="stock-price" inputMode="numeric" className={inputClass} placeholder="0 bila modal tidak diketahui"
                                        value={data.unit_price === '' ? '' : formatNumber(Number(String(data.unit_price).replace(/\D/g, '')) || 0)}
                                        onChange={(e) => setData('unit_price', e.target.value.replace(/\D/g, ''))} aria-invalid={Boolean(errors.unit_price)} />
                                    {errors.unit_price && <ErrorText>{errors.unit_price}</ErrorText>}
                                    {data.unit_price !== '' && Number(data.unit_price) === 0 && (
                                        <p className="mt-1 text-sm text-warning-700 dark:text-warning-300">Modal ditandai tidak diketahui, laba dari batch ini tidak dihitung pasti.</p>
                                    )}
                                    {totalValue > 0 && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Nilai masuk {formatCurrency(totalValue)}</p>}
                                </div>
                            )}
                            {isIn && (
                                <div>
                                    <label htmlFor="stock-supplier" className={labelClass}>Supplier</label>
                                    <select id="stock-supplier" className={inputClass} value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)}>
                                        <option value="">Tanpa supplier</option>
                                        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                    {errors.supplier_id && <ErrorText>{errors.supplier_id}</ErrorText>}
                                </div>
                            )}
                            <div>
                                <label htmlFor="stock-reason" className={labelClass}>Alasan</label>
                                <select id="stock-reason" required className={inputClass} value={data.reason_code} onChange={(e) => setData('reason_code', e.target.value)} aria-invalid={Boolean(errors.reason_code)}>
                                    <option value="">Pilih alasan</option>
                                    {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                                {errors.reason_code && <ErrorText>{errors.reason_code}</ErrorText>}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="stock-notes" className={labelClass}>Catatan</label>
                            <textarea id="stock-notes" required rows={2} className={`${inputClass} h-auto py-2`} value={data.notes}
                                onChange={(e) => setData('notes', e.target.value)}
                                placeholder={isIn ? 'Contoh: titipan sales luar, diterima pagi ini' : 'Contoh: dipakai motor operasional'} />
                            {errors.notes && <ErrorText>{errors.notes}</ErrorText>}
                            {errors.expected_stock && <ErrorText>{errors.expected_stock}</ErrorText>}
                        </div>
                        <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                            <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                            Catat lagi sesudah simpan (barcode beruntun)
                        </label>
                    </div>
                    <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                        {canHistory && <Link href={route('part-stock-history.index')} onClick={leave} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</Link>}
                        <button type="submit" disabled={processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                            {isIn ? <IconArrowUp size={18} /> : <IconArrowDown size={18} />}
                            {processing ? 'Menyimpan...' : isIn ? 'Catat Stok Masuk' : 'Catat Stok Keluar'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}

function Panel({ label, value, strong = false }) {
    return (
        <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{label}</span>
            <span className={`tabular-nums ${strong ? 'font-semibold text-slate-900 dark:text-slate-50' : 'font-medium text-slate-700 dark:text-slate-200'}`}>{value}</span>
        </div>
    );
}

function ErrorText({ children }) {
    return <p className="mt-1 text-sm text-danger-700 dark:text-danger-300">{children}</p>;
}
