import React from 'react';
import { Head, useForm, Link, router } from '@inertiajs/react';
import Input from '@/Components/Dashboard/Input';
import Textarea from '@/Components/Dashboard/TextArea';
import toast from 'react-hot-toast';
import { IconDeviceFloppy, IconArrowLeft } from '@tabler/icons-react';

export default function Create() {
    const { data, setData, post, processing, errors } = useForm({
        name: '',
        phone: '',
        employee_number: '',
        notes: '',
        hourly_rate: '',
        commission_percentage: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('mechanics.store'), {
            onSuccess: () => { toast.success('Mekanik berhasil dibuat'); router.reload(); },
            onError: () => toast.error('Gagal membuat mekanik'),
        });
    };

    return (
        <>
            <Head title="Tambah Mekanik" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
                <Link href={route('mechanics.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                    <IconArrowLeft size={16} />
                    Kembali ke Mekanik
                </Link>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                    Tambah Mekanik
                </h1>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Catat mekanik beserta tarif dan komisi defaultnya.</p>
            </div>

            <form onSubmit={submit}>
                <div className="mx-auto w-full max-w-4xl">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="space-y-4">
                            <Input label="Nama Mekanik" placeholder="Masukkan nama" value={data.name} onChange={(e) => setData('name', e.target.value)} errors={errors.name} />
                            <Input label="No. Telepon" placeholder="08xxxxxxxxxx" value={data.phone} onChange={(e) => setData('phone', e.target.value)} errors={errors.phone} />
                            <Input label="No. Pegawai" placeholder="Contoh: MK-001" value={data.employee_number} onChange={(e) => setData('employee_number', e.target.value)} errors={errors.employee_number} />
                            <Input label="Tarif per Jam (Rp)" type="number" placeholder="Contoh: 35000" value={data.hourly_rate} onChange={(e) => setData('hourly_rate', e.target.value)} errors={errors.hourly_rate} />
                            <Input label="Komisi Default (%)" type="number" placeholder="Contoh: 10" value={data.commission_percentage} onChange={(e) => setData('commission_percentage', e.target.value)} errors={errors.commission_percentage} />
                            <Textarea label="Catatan" placeholder="Catatan tambahan mekanik" value={data.notes} onChange={(e) => setData('notes', e.target.value)} errors={errors.notes} rows={4} />
                        </div>

                        <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-slate-800">
                            <Link href={route('mechanics.index')} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</Link>
                            <button type="submit" disabled={processing} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"><IconDeviceFloppy size={18} />{processing ? 'Menyimpan...' : 'Simpan'}</button>
                        </div>
                    </div>
                </div>
            </form>
        </>
    );
}
