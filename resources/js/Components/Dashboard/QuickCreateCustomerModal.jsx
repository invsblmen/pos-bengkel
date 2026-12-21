import React from 'react';
import { useForm, router } from '@inertiajs/react';
import { IconX, IconDeviceFloppy } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Input from '@/Components/Dashboard/Input';
import Select from '@/Components/Dashboard/Select';
import Textarea from '@/Components/Dashboard/TextArea';
import { confirmAction } from '@/Utils/confirm';
import { focusFirstError } from '@/Utils/formError';
import Modal from '@/Components/Dashboard/Modal';

export default function QuickCreateCustomerModal({ isOpen, onClose, initialName = '', onSuccess }) {
    const { data, setData, post, processing, errors, reset, isDirty } = useForm({
        name: initialName,
        phone: '',
        identity_type: '',
        identity_number: '',
        email: '',
        address: '',
    });

    const handleClose = async () => {
        if (isDirty && !(await confirmAction('Perubahan belum disimpan akan hilang. Tutup form pelanggan?', { confirmText: 'Tutup', danger: true }))) {
            return;
        }
        onClose();
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        post(route('customers.store'), {
            preserveScroll: true,
            onSuccess: async (page) => {
                toast.success('Pelanggan berhasil ditambahkan!');
                reset();
                onClose();
                router.reload({ only: ['customers'] });
            },
            onError: () => {
                toast.error('Gagal menambahkan pelanggan!');
                focusFirstError();
            },
        });
    };

    return (
        <Modal show={isOpen} onClose={handleClose} maxWidth="2xl" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
            <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900">
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        Tambah Pelanggan Baru
                    </h2>
                    <button type="button" aria-label="Tutup"
                        onClick={handleClose}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                    >
                        <IconX size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Input label="Nama *" type="text" value={data.name} onChange={(e) => setData('name', e.target.value)} errors={errors.name} required autoFocus />
                        <Input label="Telepon *" type="text" value={data.phone} onChange={(e) => setData('phone', e.target.value)} placeholder="08123456789" errors={errors.phone} required />
                        <Select label="Tipe Identitas" value={data.identity_type} onChange={(e) => setData('identity_type', e.target.value)} errors={errors.identity_type}>
                            <option value="">Pilih tipe identitas</option>
                            <option value="KTP">KTP</option>
                            <option value="SIM">SIM</option>
                            <option value="Passport">Passport</option>
                        </Select>
                        <Input label="Nomor Identitas" type="text" value={data.identity_number} onChange={(e) => setData('identity_number', e.target.value)} placeholder="Nomor KTP / SIM / Passport" errors={errors.identity_number} />
                        <Input label="Email" type="email" value={data.email} onChange={(e) => setData('email', e.target.value)} placeholder="pelanggan@email.com" errors={errors.email} />
                        <Textarea label="Alamat" value={data.address} onChange={(e) => setData('address', e.target.value)} placeholder="Alamat lengkap pelanggan" rows={3} errors={errors.address} />
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white px-4 py-2 text-sm font-medium disabled:opacity-50"
                        >
                            <IconDeviceFloppy size={16} />
                            {processing ? 'Menyimpan...' : 'Simpan'}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
