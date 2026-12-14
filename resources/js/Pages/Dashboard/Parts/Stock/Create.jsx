import React, { useState } from 'react';
import { Head, useForm, Link, router } from '@inertiajs/react';
import Input from '@/Components/Dashboard/Input';
import PartSearchPicker from '@/Components/Dashboard/PartSearchPicker';
import toast from 'react-hot-toast';
import { IconArrowLeft, IconArrowUp, IconArrowDown, IconDeviceFloppy } from '@tabler/icons-react';

export default function Create({ type, suppliers }) {
    const [selectedPart, setSelectedPart] = useState(null);
    const { data, setData, post, processing, errors } = useForm({
        part_id: '',
        qty: 1,
        unit_price: '',
        supplier_id: '',
        notes: '',
    });

    const submit = (e) => {
        e.preventDefault();
        const routeName = type === 'in' ? 'parts.stock.in.store' : 'parts.stock.out.store';
        post(route(routeName), {
            onSuccess: () => { toast.success(type === 'in' ? 'Stok masuk berhasil dicatat' : 'Stok keluar berhasil dicatat'); router.reload(); },
            onError: () => toast.error('Gagal menyimpan'),
        });
    };

    return (
        <>
            <Head title={type === 'in' ? 'Sparepart Masuk' : 'Sparepart Keluar'} />

            <div className="mb-6">
                <Link href={route('part-stock-history.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                    <IconArrowLeft size={16} />
                    Kembali ke Riwayat Sparepart
                </Link>
                <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {type === 'in' ? <IconArrowUp size={28} className="text-primary-700" /> : <IconArrowDown size={24} className="text-danger-700 dark:text-danger-300" />}
                    {type === 'in' ? 'Sparepart Masuk' : 'Sparepart Keluar'}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{type === 'in' ? 'Catat stok sparepart yang masuk ke gudang.' : 'Catat stok sparepart yang keluar dari gudang.'}</p>
            </div>

            <form onSubmit={submit}>
                <div className="max-w-2xl">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="space-y-4">
                            <PartSearchPicker
                                label="Sparepart"
                                selectedPart={selectedPart}
                                errors={errors.part_id}
                                onSelect={(part) => {
                                    setSelectedPart(part);
                                    setData('part_id', part?.id || '');
                                }}
                            />
                            <Input label="Jumlah" min="1" type="number" value={data.qty} onChange={(e) => setData('qty', e.target.value)} errors={errors.qty} />
                            {type === 'in' && (
                                <Input label="Harga Masuk per Satuan (modal, wajib)" type="number" min="0" placeholder="Harga beli per pcs" value={data.unit_price} onChange={(e) => setData('unit_price', e.target.value)} errors={errors.unit_price} />
                            )}
                            {type === 'in' && (
                                <div>
                                    <label htmlFor="stock-supplier" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Supplier</label>
                                    <select id="stock-supplier" value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                                        <option value="">Pilih supplier (opsional)</option>
                                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                </div>
                            )}
                            <Input label="Keterangan (wajib)" placeholder={type === 'in' ? 'Contoh: titipan sales luar' : 'Contoh: dipakai motor operasional'} value={data.notes} onChange={(e) => setData('notes', e.target.value)} errors={errors.notes} />
                        </div>

                        <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-slate-100 dark:border-slate-800">
                            <Link href={route('part-stock-history.index')} className="inline-flex min-h-10 items-center rounded-lg px-5 py-2.5 font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</Link>
                            <button type="submit" disabled={processing} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-5 py-2.5 text-white shadow-sm font-medium transition-colors disabled:opacity-50 bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"><IconDeviceFloppy size={18} />{processing ? 'Menyimpan...' : 'Simpan'}</button>
                        </div>
                    </div>
                </div>
            </form>
        </>
    );
}
