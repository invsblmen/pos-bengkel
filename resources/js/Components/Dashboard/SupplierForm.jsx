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

// Formulir bersama tambah dan edit supplier. Nama sama persis
// diperingatkan server seperti tambah cepat, bukan ditolak keras.
export default function SupplierForm({ mode = 'create', supplier = null }) {
    const isEdit = mode === 'edit';
    const { data, setData, transform, post, patch, processing, errors } = useForm({
        name: supplier?.name || '',
        contact_person: supplier?.contact_person || '',
        phone: supplier?.phone || '',
        email: supplier?.email || '',
        address: supplier?.address || '',
        is_active: supplier ? supplier.is_active !== false && supplier.is_active !== 0 : true,
        confirm_duplicate: false,
    });

    const submit = (confirmDuplicate = false) => {
        transform((formData) => ({ ...formData, confirm_duplicate: confirmDuplicate }));
        const options = {
            preserveScroll: true,
            onSuccess: () => toast.success(isEdit ? 'Supplier berhasil diperbarui.' : 'Supplier berhasil ditambahkan.'),
            onError: async (formErrors) => {
                if (formErrors.duplicate_name && !confirmDuplicate) {
                    const ok = await confirmAction(formErrors.duplicate_name, {
                        title: 'Nama supplier sudah ada',
                        confirmText: 'Tetap Simpan',
                    });
                    if (ok) submit(true);
                    return;
                }
                toast.error('Gagal menyimpan supplier, periksa isian yang ditandai.');
                focusFirstError();
            },
        };
        if (isEdit) {
            patch(route('suppliers.update', supplier.id), options);
        } else {
            post(route('suppliers.store'), options);
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        submit(false);
    };

    return (
        <>
            <Head title={isEdit ? 'Edit Supplier' : 'Tambah Supplier'} />

            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-6">
                    <Link href={route('suppliers.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                        <IconArrowLeft size={16} aria-hidden="true" />
                        Kembali ke Supplier
                    </Link>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        {isEdit ? 'Edit Supplier' : 'Tambah Supplier'}
                    </h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                        {isEdit
                            ? `Perbarui data ${supplier?.name || 'supplier'} dan nama kontaknya.`
                            : 'Lengkapi data supplier dan nama kontaknya.'}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <Section title="Identitas Supplier" description="Nama sama persis dengan supplier lain akan diperingatkan sebelum tersimpan.">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <div>
                                <Input
                                    id="supplier-name"
                                    label="Nama Supplier *"
                                    placeholder="Masukkan nama supplier"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    errors={errors.name}
                                    autoComplete="organization"
                                />
                                {errors.duplicate_name && (
                                    <p className="mt-1.5 text-xs text-warning-700 dark:text-warning-300">{errors.duplicate_name}</p>
                                )}
                            </div>
                            <Input
                                id="supplier-contact"
                                label="Nama Kontak (PIC)"
                                placeholder="Nama PIC"
                                value={data.contact_person}
                                onChange={(e) => setData('contact_person', e.target.value)}
                                errors={errors.contact_person}
                                autoComplete="name"
                            />
                        </div>
                    </Section>

                    <Section title="Kontak Supplier">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <Input
                                id="supplier-phone"
                                label="Nomor Telepon"
                                type="tel"
                                placeholder="08123456789"
                                value={data.phone}
                                onChange={(e) => setData('phone', e.target.value)}
                                errors={errors.phone}
                                autoComplete="tel"
                            />
                            <Input
                                id="supplier-email"
                                label="Email"
                                type="email"
                                placeholder="email@supplier.com"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                errors={errors.email}
                                autoComplete="email"
                            />
                        </div>
                    </Section>

                    <Section title="Alamat dan Status">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <div className="md:col-span-2">
                                <Textarea
                                    id="supplier-address"
                                    label="Alamat"
                                    placeholder="Masukkan alamat lengkap supplier"
                                    value={data.address}
                                    onChange={(e) => setData('address', e.target.value)}
                                    errors={errors.address}
                                    rows={3}
                                />
                            </div>
                            <div>
                                <Select
                                    id="supplier-status"
                                    label="Status Supplier"
                                    value={data.is_active ? 'active' : 'inactive'}
                                    onChange={(e) => setData('is_active', e.target.value === 'active')}
                                    errors={errors.is_active}
                                >
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                </Select>
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Supplier nonaktif tidak tampil di pilihan pembelian baru, riwayat lamanya tetap utuh.
                                </p>
                            </div>
                        </div>
                    </Section>

                    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                        <Link href={route('suppliers.index')} className={outlineClass}>Batal</Link>
                        <button type="submit" disabled={processing} className={primaryClass}>
                            <IconDeviceFloppy size={18} aria-hidden="true" />
                            {processing ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Simpan Supplier')}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
