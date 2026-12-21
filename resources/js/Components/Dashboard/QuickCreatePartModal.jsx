import React, { useEffect, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { IconX, IconDeviceFloppy, IconBox } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Modal from '@/Components/Dashboard/Modal';

const serverMessage = (err) => {
    try { return JSON.parse(err.response?.data || '{}').message; } catch { return null; }
};

const emptyData = (initialName = '') => ({
    name: initialName,
    part_number: '',
    barcode: '',
    sell_price: '',
    part_category_id: '',
    rack_location: '',
});

export default function QuickCreatePartModal({
    isOpen,
    onClose,
    initialName = '',
    categories = [],
    onSuccess,
}) {
    const [data, setData] = useState(() => emptyData(initialName));
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState({});
    const http = useHttp({});

    useEffect(() => {
        if (isOpen) {
            setData((prev) => ({ ...prev, name: initialName || prev.name }));
        }
    }, [isOpen, initialName]);

    const setField = (field, value) => {
        setData((prev) => ({ ...prev, [field]: value }));
        setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (processing) return;

        setProcessing(true);
        setErrors({});

        try {
            http.transform(() => ({
                name: data.name.trim(),
                // Kosong berarti part generik; server memberi kode lokal.
                part_number: data.part_number.trim() || null,
                barcode: data.barcode.trim() || null,
                sell_price: data.sell_price === '' ? null : Number(data.sell_price),
                part_category_id: data.part_category_id || null,
                rack_location: data.rack_location.trim() || null,
            }));
            let validationErrors = null;
            const responseData = await http.post(route('parts.store'), {
                onError: (errors) => { validationErrors = errors; },
            });
            if (validationErrors) {
                setErrors(validationErrors);
                toast.error('Periksa kembali isian sparepart.');
                return;
            }
            const newPart = responseData.data?.part || responseData.part;

            setData(emptyData());
            if (onSuccess && newPart) {
                onSuccess(newPart);
            } else {
                toast.success(responseData.message || 'Sparepart berhasil ditambahkan');
                onClose();
            }
        } catch (error) {
            if (error.response?.status === 419) {
                toast.error('Sesi kedaluwarsa. Refresh halaman dan coba lagi.');
            } else {
                toast.error(serverMessage(error) || 'Gagal menambahkan sparepart.');
            }
        } finally {
            setProcessing(false);
        }
    };

    const fieldClass = (field) => `w-full rounded-lg border ${
        errors[field] ? 'border-danger-300 dark:border-danger-500/50' : 'border-slate-200 dark:border-slate-700'
    } bg-white dark:bg-slate-900 px-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 shadow-xs transition focus:ring-4 focus:ring-primary-500/20 focus:border-primary-500 dark:focus:border-primary-500`;

    const fieldError = (field) => errors[field] && (
        <p id={`quick-part-${field}-error`} className="mt-1 text-xs text-danger-600 dark:text-danger-400">
            {errors[field]}
        </p>
    );

    return (
        <Modal show={isOpen} onClose={onClose} maxWidth="2xl" scrollable={false} panelClassName="bg-transparent shadow-none overflow-visible">
            <div className="relative w-full max-w-2xl max-h-[90vh] rounded-xl bg-white dark:bg-slate-900 shadow-xl overflow-y-auto">
                <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 z-10">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-primary-100 dark:bg-primary-900/30 rounded-lg">
                            <IconBox size={24} className="text-primary-600 dark:text-primary-400" aria-hidden="true" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                                Tambah Sparepart Baru
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Buat sparepart langsung dari order service
                            </p>
                        </div>
                    </div>
                    <button
                        aria-label="Tutup"
                        type="button"
                        onClick={onClose}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 transition"
                    >
                        <IconX size={20} aria-hidden="true" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 p-5">
                        <div className="mb-4">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Informasi Part</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Data utama sparepart yang akan disimpan.</p>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label htmlFor="quick-part-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Nama Sparepart <span className="text-danger-500">*</span>
                                </label>
                                <input
                                    id="quick-part-name"
                                    type="text"
                                    value={data.name}
                                    onChange={(e) => setField('name', e.target.value)}
                                    placeholder="Contoh: Oli Mesin"
                                    className={fieldClass('name')}
                                    aria-invalid={Boolean(errors.name)}
                                    aria-describedby={errors.name ? 'quick-part-name-error' : undefined}
                                    autoFocus
                                />
                                {fieldError('name')}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="quick-part-barcode" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                        Barcode
                                    </label>
                                    <input
                                        id="quick-part-barcode"
                                        type="text"
                                        value={data.barcode}
                                        onChange={(e) => setField('barcode', e.target.value)}
                                        placeholder="SCAN-001"
                                        className={fieldClass('barcode')}
                                        aria-invalid={Boolean(errors.barcode)}
                                        aria-describedby={errors.barcode ? 'quick-part-barcode-error' : 'quick-part-barcode-hint'}
                                    />
                                    {fieldError('barcode')}
                                    <p id="quick-part-barcode-hint" className="text-xs text-slate-500 dark:text-slate-400 mt-1">Opsional</p>
                                </div>

                                <div>
                                    <label htmlFor="quick-part-number" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                        Kode Part
                                    </label>
                                    <input
                                        id="quick-part-number"
                                        type="text"
                                        value={data.part_number}
                                        onChange={(e) => setField('part_number', e.target.value)}
                                        placeholder="Contoh: 06430-KVB-T01"
                                        className={fieldClass('part_number')}
                                        aria-invalid={Boolean(errors.part_number)}
                                        aria-describedby={errors.part_number ? 'quick-part-part_number-error' : 'quick-part-number-hint'}
                                    />
                                    {fieldError('part_number')}
                                    <p id="quick-part-number-hint" className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                        Opsional. Kosongkan untuk barang generik, kode lokal dibuat otomatis.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 p-5">
                        <div className="mb-4">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Kategori & Lokasi</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Informasi tambahan untuk organisasi stok.</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="quick-part-category" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Kategori Sparepart
                                </label>
                                <select
                                    id="quick-part-category"
                                    value={data.part_category_id}
                                    onChange={(e) => setField('part_category_id', e.target.value)}
                                    className={`${fieldClass('part_category_id')} appearance-none cursor-pointer`}
                                    aria-invalid={Boolean(errors.part_category_id)}
                                    aria-describedby={errors.part_category_id ? 'quick-part-part_category_id-error' : undefined}
                                >
                                    <option value="">Pilih Kategori (opsional)</option>
                                    {categories.map((cat) => (
                                        <option key={cat.id} value={cat.id}>
                                            {cat.name}
                                        </option>
                                    ))}
                                </select>
                                {fieldError('part_category_id')}
                            </div>

                            <div>
                                <label htmlFor="quick-part-rack" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Lokasi Rak Gudang
                                </label>
                                <input
                                    id="quick-part-rack"
                                    type="text"
                                    value={data.rack_location}
                                    onChange={(e) => setField('rack_location', e.target.value)}
                                    placeholder="A-1-2 / Rak 1"
                                    className={fieldClass('rack_location')}
                                    aria-invalid={Boolean(errors.rack_location)}
                                    aria-describedby={errors.rack_location ? 'quick-part-rack_location-error' : undefined}
                                />
                                {fieldError('rack_location')}
                            </div>
                        </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 p-5">
                        <div className="mb-4">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Harga Jual</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Harga jual yang akan ditampilkan di sistem.</p>
                        </div>
                        <div>
                            <label htmlFor="quick-part-sell-price" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                Harga Jual <span className="text-danger-500">*</span>
                            </label>
                            <input
                                id="quick-part-sell-price"
                                type="number"
                                min="0"
                                value={data.sell_price}
                                onChange={(e) => setField('sell_price', e.target.value)}
                                placeholder="0"
                                className={fieldClass('sell_price')}
                                aria-invalid={Boolean(errors.sell_price)}
                                aria-describedby={errors.sell_price ? 'quick-part-sell_price-error' : undefined}
                            />
                            {fieldError('sell_price')}
                        </div>
                    </div>

                    <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={processing}
                            className="flex-1 min-h-11 px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium transition disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="flex flex-1 min-h-11 items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-xs"
                        >
                            <IconDeviceFloppy size={18} aria-hidden="true" />
                            {processing ? 'Menyimpan...' : 'Simpan Sparepart'}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
