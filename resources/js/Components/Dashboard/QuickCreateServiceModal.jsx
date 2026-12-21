import React from 'react';
import { useForm } from '@inertiajs/react';
import { IconX, IconDeviceFloppy } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Modal from '@/Components/Dashboard/Modal';

export default function QuickCreateServiceModal({
    isOpen,
    onClose,
    initialTitle = '',
    onSuccess
}) {
    const { data, setData, post, processing, errors, reset } = useForm({
        title: initialTitle,
        description: '',
        price: '',
        service_category_id: '',
    });

    React.useEffect(() => {
        if (isOpen && initialTitle) {
            setData('title', initialTitle);
        }
    }, [isOpen, initialTitle]);

    const handleSubmit = (e) => {
        e.preventDefault();

        post(route('services.store'), {
            preserveScroll: true,
            onSuccess: (response) => {
                toast.success('Layanan berhasil ditambahkan!');
                reset();
                onClose();
                if (onSuccess && response.props?.flash?.service) {
                    onSuccess(response.props.flash.service);
                }
            },
            onError: (errors) => {
                toast.error('Gagal menambahkan layanan!');
                console.error(errors);
            },
        });
    };

    return (
        <Modal show={isOpen} onClose={onClose} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
            <div className="w-full max-w-md rounded-xl bg-white shadow-xl dark:bg-slate-800">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-200 p-6 dark:border-slate-700">
                    <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                        Tambah Layanan Baru
                    </h3>
                    <button aria-label="Tutup"
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                    >
                        <IconX size={20} />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="p-6">
                    <div className="space-y-4">
                        {/* Title */}
                        <div>
                            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Nama Layanan <span className="text-danger-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={data.title}
                                onChange={(e) => setData('title', e.target.value)}
                                placeholder="Contoh: Service Berkala"
                                className={`block w-full rounded-lg border ${
                                    errors.title ? 'border-danger-300' : 'border-slate-300'
                                } bg-white px-4 py-2.5 text-slate-900 shadow-xs transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100`}
                                autoFocus
                            />
                            {errors.title && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                    {errors.title}
                                </p>
                            )}
                        </div>

                        {/* Description */}
                        <div>
                            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Deskripsi
                            </label>
                            <textarea
                                value={data.description}
                                onChange={(e) => setData('description', e.target.value)}
                                placeholder="Deskripsi layanan (opsional)"
                                rows="3"
                                className={`block w-full rounded-lg border ${
                                    errors.description ? 'border-danger-300' : 'border-slate-300'
                                } bg-white px-4 py-2.5 text-slate-900 shadow-xs transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100`}
                            />
                            {errors.description && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                    {errors.description}
                                </p>
                            )}
                        </div>

                        {/* Price */}
                        <div>
                            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Harga <span className="text-danger-500">*</span>
                            </label>
                            <input
                                type="number"
                                min="0"
                                value={data.price}
                                onChange={(e) => setData('price', e.target.value)}
                                placeholder="0"
                                className={`block w-full rounded-lg border ${
                                    errors.price ? 'border-danger-300' : 'border-slate-300'
                                } bg-white px-4 py-2.5 text-slate-900 shadow-xs transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100`}
                            />
                            {errors.price && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">
                                    {errors.price}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="mt-6 flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <IconDeviceFloppy size={18} />
                            {processing ? 'Menyimpan...' : 'Simpan'}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
