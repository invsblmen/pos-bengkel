import React from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { IconArrowLeft, IconDeviceFloppy } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Input from '@/Components/Dashboard/Input';
import Select from '@/Components/Dashboard/Select';
import Textarea from '@/Components/Dashboard/TextArea';
import { confirmAction } from '@/Utils/confirm';
import { focusFirstError } from '@/Utils/formError';

const sectionClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const outlineClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';

function Section({ title, description, children }) {
    return (
        <section className={sectionClass} aria-label={title}>
            <div className="mb-5">
                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
            </div>
            {children}
        </section>
    );
}

// Formulir bersama tambah dan edit mekanik. Tarif dan komisi hanya
// tampil untuk manajerial; server juga tidak mengirim nilainya ke
// non-manajerial dan mengabaikan kiriman paksa.
export default function MechanicForm({ mode = 'create', mechanic = null, canViewManagerial = false }) {
    const isEdit = mode === 'edit';
    const { data, setData, transform, post, patch, processing, errors } = useForm({
        name: mechanic?.name || '',
        phone: mechanic?.phone || '',
        employee_number: mechanic?.employee_number || '',
        source_code: mechanic?.source_code || '',
        notes: mechanic?.notes || '',
        hourly_rate: mechanic?.hourly_rate ?? '',
        commission_percentage: mechanic?.commission_percentage ?? '',
        status: mechanic?.status || 'active',
        confirm_duplicate: false,
    });

    const submit = (confirmDuplicate = false) => {
        transform((formData) => ({ ...formData, confirm_duplicate: confirmDuplicate }));
        const options = {
            preserveScroll: true,
            onSuccess: () => toast.success(isEdit ? 'Mekanik berhasil diperbarui.' : 'Mekanik berhasil ditambahkan.'),
            onError: async (formErrors) => {
                const duplicate = formErrors.duplicate_name || formErrors.duplicate_phone;
                if (duplicate && !confirmDuplicate) {
                    const ok = await confirmAction(duplicate, {
                        title: formErrors.duplicate_phone ? 'Telepon mekanik sudah ada' : 'Nama mekanik sudah ada',
                        confirmText: 'Tetap Simpan',
                    });
                    if (ok) submit(true);
                    return;
                }
                toast.error('Gagal menyimpan mekanik, periksa isian yang ditandai.');
                focusFirstError();
            },
        };
        if (isEdit) {
            patch(route('mechanics.update', mechanic.id), options);
        } else {
            post(route('mechanics.store'), options);
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        submit(false);
    };

    return (
        <>
            <Head title={isEdit ? 'Edit Mekanik' : 'Tambah Mekanik'} />

            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-6">
                    <Link href={route('mechanics.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                        <IconArrowLeft size={16} aria-hidden="true" />
                        Kembali ke Mekanik
                    </Link>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        {isEdit ? 'Edit Mekanik' : 'Tambah Mekanik'}
                    </h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                        {isEdit
                            ? `Perbarui data ${mechanic?.name || 'mekanik'} untuk penugasan order servis.`
                            : 'Catat mekanik untuk penugasan order servis saat mulai dikerjakan.'}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <Section title="Identitas Mekanik" description="Nama sama atau telepon sama akan diperingatkan sebelum tersimpan.">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <div>
                                <Input
                                    id="mechanic-name"
                                    label="Nama Mekanik *"
                                    placeholder="Masukkan nama mekanik"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    errors={errors.name}
                                    autoComplete="name"
                                />
                                {errors.duplicate_name && (
                                    <p className="mt-1.5 text-xs text-warning-700 dark:text-warning-300">{errors.duplicate_name}</p>
                                )}
                            </div>
                            <div>
                                <Input
                                    id="mechanic-phone"
                                    label="No. Telepon"
                                    type="tel"
                                    placeholder="08xxxxxxxxxx"
                                    value={data.phone}
                                    onChange={(e) => setData('phone', e.target.value)}
                                    errors={errors.phone}
                                    autoComplete="tel"
                                />
                                {errors.duplicate_phone && (
                                    <p className="mt-1.5 text-xs text-warning-700 dark:text-warning-300">{errors.duplicate_phone}</p>
                                )}
                            </div>
                            <div>
                                <Input
                                    id="mechanic-source-code"
                                    label="Kode Sumber Historis"
                                    placeholder="Contoh: kode mekanik Access"
                                    value={data.source_code}
                                    onChange={(e) => setData('source_code', e.target.value)}
                                    errors={errors.source_code}
                                    autoComplete="off"
                                />
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Opsional dan unik, untuk migrasi mekanik historis. Kosongkan bila belum pasti.
                                </p>
                            </div>
                            <Input
                                id="mechanic-employee-number"
                                label="No. Pegawai"
                                placeholder="Contoh: MK-001"
                                value={data.employee_number}
                                onChange={(e) => setData('employee_number', e.target.value)}
                                errors={errors.employee_number}
                            />
                            <div>
                                <Select
                                    id="mechanic-status"
                                    label="Status"
                                    value={data.status}
                                    onChange={(e) => setData('status', e.target.value)}
                                    errors={errors.status}
                                >
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                    <option value="on_leave">Cuti</option>
                                </Select>
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Mekanik nonaktif tidak tampil di pilihan order baru, riwayat lamanya tetap utuh.
                                </p>
                            </div>
                        </div>
                    </Section>

                    {canViewManagerial && (
                        <Section
                            title="Tarif dan Komisi"
                            description="Hanya manajerial yang melihat bagian ini. Harga jasa ke konsumen sama untuk semua mekanik, yang berbeda hanya komisi mekaniknya."
                        >
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                <Input
                                    id="mechanic-hourly-rate"
                                    label="Tarif per Jam (Rp)"
                                    type="number"
                                    min="0"
                                    step="1"
                                    inputMode="numeric"
                                    placeholder="Contoh: 35000"
                                    value={data.hourly_rate}
                                    onChange={(e) => setData('hourly_rate', e.target.value)}
                                    errors={errors.hourly_rate}
                                />
                                <Input
                                    id="mechanic-commission"
                                    label="Komisi Default (%)"
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.01"
                                    inputMode="decimal"
                                    placeholder="Contoh: 10"
                                    value={data.commission_percentage}
                                    onChange={(e) => setData('commission_percentage', e.target.value)}
                                    errors={errors.commission_percentage}
                                />
                            </div>
                        </Section>
                    )}

                    <Section title="Catatan">
                        <Textarea
                            id="mechanic-notes"
                            label="Catatan"
                            placeholder="Catatan tambahan mekanik"
                            value={data.notes}
                            onChange={(e) => setData('notes', e.target.value)}
                            errors={errors.notes}
                            rows={3}
                        />
                    </Section>

                    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                        <Link href={route('mechanics.index')} className={outlineClass}>Batal</Link>
                        <button type="submit" disabled={processing} className={primaryClass}>
                            <IconDeviceFloppy size={18} aria-hidden="true" />
                            {processing ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Simpan Mekanik')}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
