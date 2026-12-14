import React, { useMemo, useState, useEffect } from 'react';
import { Head, useForm, Link, router } from '@inertiajs/react';
import Input from '@/Components/Dashboard/Input';
import Textarea from '@/Components/Dashboard/TextArea';
import AddPartCategoryModal from '@/Components/Dashboard/AddPartCategoryModal';
import AddSupplierModal from '@/Components/Dashboard/AddSupplierModal';
import { PartCatalogFields } from '@/Components/Dashboard/CatalogCompatibility';
import toast from 'react-hot-toast';
import {
    IconBox, IconDeviceFloppy, IconArrowLeft, IconAlertCircle, IconCheck,
    IconMapPin, IconTruck, IconCategory, IconBarcode, IconEye,
    IconPackage, IconExclamationCircle, IconTrendingUp, IconTrendingDown, IconPlus
} from '@tabler/icons-react';

export default function Edit({ part, suppliers: initialSuppliers, categories: initialCategories }) {
    const [categories, setCategories] = useState(initialCategories || []);
    const [suppliers, setSuppliers] = useState(initialSuppliers || []);
    useEffect(() => { setCategories(initialCategories || []); }, [initialCategories]);
    useEffect(() => { setSuppliers(initialSuppliers || []); }, [initialSuppliers]);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showSupplierModal, setShowSupplierModal] = useState(false);

    const { data, setData, patch, processing, errors } = useForm({
        name: part.name || '',
        part_number: part.part_number || '',
        barcode: part.barcode || '',
        part_category_id: part.part_category_id || '',
        category_ids: (part.categories || []).length ? part.categories.map(c => c.id) : (part.part_category_id ? [part.part_category_id] : []),
        supplier_id: part.supplier_id || '',
        buy_price: part.buy_price || 0,
        sell_price: part.sell_price || 0,
        stock: part.stock || 0,
        expected_stock: part.stock || 0,
        stock_adjustment_notes: '',
        minimal_stock: part.minimal_stock || 0,
        rack_location: part.rack_location || '',
        description: part.description || '',
        has_warranty: !!part.has_warranty,
        warranty_duration_days: part.warranty_duration_days ?? '',
        warranty_terms: part.warranty_terms || '',
        aliases: (part.aliases || []).map((alias) => alias.alias),
        vehicle_type_ids: (part.vehicle_types || []).map((type) => type.id),
    });

    // Data pratinjau
    const previewData = useMemo(() => {
        const selectedCategory = categories?.find(c => c.id == data.part_category_id);
        const selectedSupplier = suppliers?.find(s => s.id == data.supplier_id);
        const stockStatus = data.stock === 0 ? 'out' : (data.minimal_stock > 0 && data.stock <= data.minimal_stock ? 'low' : 'normal');
        const completeness = [
            data.name,
            data.part_number,
            data.part_category_id,
            data.supplier_id,
            data.rack_location
        ].filter(Boolean).length;

        // Calculate changes
        const hasChanges =
            data.name !== part.name ||
            data.part_number !== part.part_number ||
            data.barcode !== part.barcode ||
            data.part_category_id !== part.part_category_id ||
            data.supplier_id !== part.supplier_id ||
            Number(data.buy_price || 0) !== Number(part.buy_price || 0) ||
            Number(data.sell_price || 0) !== Number(part.sell_price || 0) ||
            data.minimal_stock !== part.minimal_stock ||
            data.rack_location !== part.rack_location ||
            data.description !== part.description ||
            data.has_warranty !== !!part.has_warranty ||
            data.warranty_duration_days !== (part.warranty_duration_days ?? '') ||
            data.warranty_terms !== (part.warranty_terms || '');

        return {
            category: selectedCategory,
            supplier: selectedSupplier,
            stockStatus,
            completeness,
            totalFields: 5,
            percentage: Math.round((completeness / 5) * 100),
            hasChanges
        };
    }, [data, categories, suppliers, part]);

    // Buat kode part otomatis

    const submit = (e) => {
        e.preventDefault();
        patch(route('parts.update', part.id), {
            onSuccess: () => { toast.success('Part berhasil diperbarui'); router.reload(); },
            onError: () => toast.error('Gagal memperbarui part'),
        });
    };

    // Kategori baru terpilih otomatis
    const handleCategoryAdded = (newCategory) => {
        setCategories([...categories, newCategory]);
        setData('category_ids', [...(data.category_ids || []), newCategory.id]);
        toast.success(`Kategori "${newCategory.name}" berhasil ditambahkan dan dipilih!`);
    };

    // Pilihan kategori berubah
    const handleCategoryToggle = (categoryId) => {
        const currentIds = data.category_ids || [];
        const updated = currentIds.includes(categoryId)
            ? currentIds.filter(id => id !== categoryId)
            : [...currentIds, categoryId];
        setData('category_ids', updated);
    };

    // Supplier baru terpilih otomatis
    const handleSupplierAdded = (newSupplier) => {
        setSuppliers([...suppliers, newSupplier]);
        setData('supplier_id', newSupplier.id);
        toast.success(`Supplier "${newSupplier.name}" berhasil ditambahkan dan dipilih!`);
    };

    return (
        <>
            <Head title={`Edit Sparepart - ${part.name}`} />

            <div className="mb-6">
                <Link href={route('parts.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                    <IconArrowLeft size={16} />
                    Kembali ke Sparepart
                </Link>
                <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    <IconBox size={24} className="text-slate-500 dark:text-slate-400" />
                    Edit Sparepart
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{part.name}</p>
            </div>

            <form onSubmit={submit} className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Informasi Part</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Perbarui data utama sparepart.</p>
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Input label="Nama" placeholder="Nama part" value={data.name} onChange={(e) => setData('name', e.target.value)} errors={errors.name} />
                                <div>
                                    <Input
                                        label="Kode Part"
                                        placeholder="Part number resmi, kosongkan bila generik"
                                        value={data.part_number}
                                        onChange={(e) => setData('part_number', e.target.value)}
                                        errors={errors.part_number}
                                    />
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Kosongkan untuk part generik, kode lokal dibuat otomatis.</p>
                                </div>
                                <div className="md:col-span-2">
                                    <Input label="Barcode" placeholder="Barcode (opsional)" value={data.barcode} onChange={(e) => setData('barcode', e.target.value)} errors={errors.barcode} />
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Kosongkan jika tidak menggunakan barcode.</p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Harga Bawaan</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                    Harga jual ini dipakai otomatis di penjualan sparepart dan servis order, lalu masih bisa dioverride hanya untuk transaksi tersebut.
                                </p>
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Input
                                    type="number"
                                    label="Harga Beli / HPP Referensi"
                                    placeholder="0"
                                    value={data.buy_price}
                                    onChange={(e) => setData('buy_price', parseInt(e.target.value) || 0)}
                                    errors={errors.buy_price}
                                />
                                <Input
                                    type="number"
                                    label="Harga Jual"
                                    placeholder="0"
                                    value={data.sell_price}
                                    onChange={(e) => setData('sell_price', parseInt(e.target.value) || 0)}
                                    errors={errors.sell_price}
                                />
                            </div>
                            {Number(data.sell_price || 0) !== Number(part.sell_price || 0) && (
                                <p className="mt-3 text-xs text-warning-700 dark:text-warning-300">
                                    Harga jual berubah dari {Number(part.sell_price || 0).toLocaleString('id-ID')} menjadi {Number(data.sell_price || 0).toLocaleString('id-ID')}.
                                </p>
                            )}
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kategori & Supplier</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Pastikan informasi sumber part sudah benar.</p>
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="md:col-span-2">
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Kategori Sparepart (pilih satu atau lebih)
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setShowCategoryModal(true)}
                                            className="inline-flex min-h-10 items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            title="Tambah kategori baru"
                                        >
                                            <IconPlus size={14} />
                                            <span>Baru</span>
                                        </button>
                                    </div>
                                    <div className="space-y-1 p-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-800/50 max-h-48 overflow-y-auto">
                                        {categories && categories.length > 0 ? (
                                            categories.map(c => (
                                                <label key={c.id} className="flex items-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 p-2 rounded-lg transition">
                                                    <input
                                                        type="checkbox"
                                                        checked={(data.category_ids || []).includes(c.id)}
                                                        onChange={() => handleCategoryToggle(c.id)}
                                                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                    />
                                                    <span className="text-sm text-slate-700 dark:text-slate-300">{c.name}</span>
                                                </label>
                                            ))
                                        ) : (
                                            <p className="text-sm text-slate-500 dark:text-slate-400">Tidak ada kategori. Klik "Baru" untuk menambah.</p>
                                        )}
                                    </div>
                                    {errors.category_ids && <p className="text-xs text-danger-700 dark:text-danger-300 mt-1">{errors.category_ids}</p>}
                                </div>
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Supplier
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setShowSupplierModal(true)}
                                            className="inline-flex min-h-10 items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            title="Tambah supplier baru"
                                        >
                                            <IconPlus size={14} />
                                            <span>Baru</span>
                                        </button>
                                    </div>
                                    <select
                                        value={data.supplier_id}
                                        onChange={(e) => setData('supplier_id', e.target.value)}
                                        aria-label="Supplier" className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="">Pilih Supplier (opsional)</option>
                                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Stok & Rak</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Atur stok minimal dan lokasi penyimpanan.</p>
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <Input
                                        label="Stok (penyesuaian resmi)"
                                        type="number"
                                        min="0"
                                        placeholder="Stok"
                                        value={data.stock}
                                        onChange={(e) => setData('stock', parseInt(e.target.value) || 0)}
                                        errors={errors.stock}
                                    />
                                    {/* Stock comparison with original */}
                                    {data.stock !== part.stock && (
                                        <div className="flex items-center gap-1 mt-1.5 text-xs text-primary-600 dark:text-primary-400">
                                            {data.stock > part.stock ? <IconTrendingUp size={12} /> : <IconTrendingDown size={12} />}
                                            <span>{data.stock > part.stock ? 'Naik' : 'Turun'} dari {part.stock} menjadi {data.stock}, tercatat sebagai mutasi penyesuaian</span>
                                        </div>
                                    )}
                                    {data.stock !== part.stock && (
                                        <div className="mt-2">
                                            <Input
                                                label="Keterangan penyesuaian (wajib)"
                                                placeholder="Contoh: hasil opname, barang rusak"
                                                value={data.stock_adjustment_notes}
                                                onChange={(e) => setData('stock_adjustment_notes', e.target.value)}
                                                errors={errors.stock_adjustment_notes}
                                            />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                        Stok Minimal
                                    </label>
                                    <Input
                                        type="number"
                                        placeholder="0 = tidak ada batas minimal"
                                        value={data.minimal_stock}
                                        onChange={(e) => setData('minimal_stock', parseInt(e.target.value) || 0)}
                                        errors={errors.minimal_stock}
                                    />
                                    {data.minimal_stock > 0 && (
                                        <div className="flex items-center gap-1 mt-1.5 text-xs text-success-700 dark:text-success-300">
                                            <IconCheck size={12} />
                                            <span>Notifikasi stok minimal aktif</span>
                                        </div>
                                    )}
                                </div>
                                <div className="md:col-span-2">
                                    <Input
                                        label="Lokasi Rak Gudang"
                                        placeholder="Contoh: A1, B2-3, RAK-001"
                                        value={data.rack_location}
                                        onChange={(e) => setData('rack_location', e.target.value)}
                                        errors={errors.rack_location}
                                    />
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                        Masukkan kode lokasi rak di gudang untuk memudahkan pencarian sparepart.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2 mt-4 p-3 bg-warning-50 dark:bg-warning-950/40 rounded-lg border border-warning-200 dark:border-warning-800">
                                <IconExclamationCircle size={16} className="text-warning-700 dark:text-warning-300 mt-0.5 flex-shrink-0" />
                                <p className="text-xs text-warning-700 dark:text-warning-300">
                                    Anda akan mendapat notifikasi jika stok mencapai atau di bawah nilai minimal. Isi 0 jika tidak ingin notifikasi stok minimal.
                                </p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kebijakan Garansi</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Perbarui kebijakan garansi bawaan untuk sparepart ini.</p>
                            </div>
                            <div className="space-y-4">
                                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                                    <input
                                        type="checkbox"
                                        checked={data.has_warranty}
                                        onChange={(e) => {
                                            const checked = e.target.checked;
                                            setData('has_warranty', checked);
                                            if (!checked) {
                                                setData('warranty_duration_days', '');
                                            }
                                        }}
                                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                    />
                                    <span>Sparepart ini memiliki garansi</span>
                                </label>

                                <div className="grid gap-4 md:grid-cols-2">
                                    <Input
                                        type="number"
                                        label="Durasi Garansi (hari)"
                                        placeholder="Contoh: 30"
                                        value={data.warranty_duration_days}
                                        onChange={(e) => setData('warranty_duration_days', e.target.value)}
                                        errors={errors.warranty_duration_days}
                                        disabled={!data.has_warranty}
                                    />
                                </div>

                                <Textarea
                                    label="Syarat Garansi"
                                    placeholder="Contoh: Garansi tidak berlaku untuk kerusakan akibat pemasangan tidak sesuai prosedur."
                                    value={data.warranty_terms}
                                    onChange={(e) => setData('warranty_terms', e.target.value)}
                                    errors={errors.warranty_terms}
                                    rows={3}
                                />
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <div className="mb-4">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Deskripsi</h2>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Tambahkan catatan tambahan untuk tim.</p>
                            </div>
                            <Textarea label="Deskripsi" placeholder="Deskripsi" value={data.description} onChange={(e) => setData('description', e.target.value)} errors={errors.description} rows={4} />
                        </div>
                    </div>

                    <div className="space-y-6">
                        {/* Pratinjau */}
                        <div className={`rounded-xl border p-6 shadow-sm ${previewData.hasChanges ? 'border-warning-200 bg-warning-50 dark:border-warning-800 dark:bg-warning-950/40' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'} text-slate-900 dark:text-slate-50`}>
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-sm font-semibold flex items-center gap-2">
                                    <IconEye size={18} className="text-slate-500 dark:text-slate-400" />
                                    Pratinjau Sparepart
                                </h3>
                                <div className="flex items-center gap-2">
                                    {previewData.hasChanges && (
                                        <span className="text-xs bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 px-2 py-1 rounded-md motion-safe:animate-pulse">
                                            Ada Perubahan
                                        </span>
                                    )}
                                    <span className="text-xs bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 px-2 py-1 rounded-md">
                                        {previewData.percentage}% Lengkap
                                    </span>
                                </div>
                            </div>

                            {/* Isi pratinjau */}
                            <div className="space-y-3">
                                <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-4">
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Nama Part</div>
                                    <div className="font-semibold text-base">
                                        {data.name || <span className="text-slate-500 dark:text-slate-400">Belum diisi</span>}
                                    </div>
                                    {data.name !== part.name && (
                                        <div className="text-xs opacity-70 mt-1 line-through">
                                            Sebelumnya: {part.name}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-3">
                                        <div className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                                            <IconBarcode size={12} />
                                            Kode
                                        </div>
                                        <div className="text-sm font-medium font-mono">
                                            {data.part_number || <span className="text-slate-500 dark:text-slate-400">-</span>}
                                        </div>
                                    </div>
                                    <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-3">
                                        <div className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                                            <IconMapPin size={12} />
                                            Rak
                                        </div>
                                        <div className="text-sm font-medium">
                                            {data.rack_location || <span className="text-slate-500 dark:text-slate-400">-</span>}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-3">
                                        <div className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                                            <IconCategory size={12} />
                                            Kategori
                                        </div>
                                        <div className="text-sm font-medium">
                                            {previewData.category?.name || <span className="text-slate-500 dark:text-slate-400">-</span>}
                                        </div>
                                    </div>
                                    <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-3">
                                        <div className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                                            <IconTruck size={12} />
                                            Supplier
                                        </div>
                                        <div className="text-sm font-medium truncate">
                                            {previewData.supplier?.name || <span className="text-slate-500 dark:text-slate-400">-</span>}
                                        </div>
                                    </div>
                                </div>

                                {/* Status stok */}
                                <div className="border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 rounded-lg p-3">
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">Status Stok Saat Ini</div>
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1">
                                            <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full transition-colors ${
                                                        previewData.stockStatus === 'out' ? 'bg-danger-500' :
                                                        previewData.stockStatus === 'low' ? 'bg-warning-500' : 'bg-success-500'
                                                    }`}
                                                    style={{ width: data.minimal_stock > 0 ? `${Math.min((data.stock / data.minimal_stock) * 100, 100)}%` : '100%' }}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 text-xs">
                                            <IconPackage size={14} />
                                            <span className="font-medium">{data.stock}</span>
                                            {data.minimal_stock > 0 && (
                                                <>
                                                    <span className="text-slate-500 dark:text-slate-400">/</span>
                                                    <span className="tabular-nums text-slate-500 dark:text-slate-400">{data.minimal_stock}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Kelengkapan data */}
                                <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                                        <span>Kelengkapan Data</span>
                                        <span>{previewData.completeness}/{previewData.totalFields}</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-primary-600 transition-[width] duration-150"
                                            style={{ width: `${previewData.percentage}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2 mb-3">
                                <IconAlertCircle size={18} className="text-slate-500 dark:text-slate-400" />
                                Catatan Penting
                            </h3>
                            <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                                <div className="flex items-start gap-2">
                                    <IconCheck size={14} className="mt-0.5 shrink-0 text-success-700 dark:text-success-300" />
                                    <p>Mengubah stok di sini tercatat sebagai mutasi penyesuaian dan wajib berketerangan. Untuk barang datang atau keluar harian, gunakan menu "Sparepart Masuk/Keluar".</p>
                                </div>
                                <div className="flex items-start gap-2">
                                    <IconCheck size={14} className="mt-0.5 shrink-0 text-success-700 dark:text-success-300" />
                                    <p>Kode part harus tetap unik setelah diubah.</p>
                                </div>
                                <div className="flex items-start gap-2">
                                    <IconCheck size={14} className="mt-0.5 shrink-0 text-success-700 dark:text-success-300" />
                                    <p>Perubahan akan tercatat dalam log sistem.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <PartCatalogFields data={data} setData={setData} errors={errors} initialTypes={part.vehicle_types || []} localCode={part.local_code || null} />

                {/* Aksi form */}
                <div className="sticky bottom-0 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end">
                    <Link href={route('parts.index')} className="inline-flex min-h-11 items-center justify-center rounded-lg px-6 py-2.5 font-medium transition-colors border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</Link>
                    <button type="submit" disabled={processing} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"><IconDeviceFloppy size={18} />{processing ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
                </div>
            </form>

            {/* Modal tambah cepat */}
            <AddPartCategoryModal
                isOpen={showCategoryModal}
                onClose={() => setShowCategoryModal(false)}
                onSuccess={handleCategoryAdded}
            />
            <AddSupplierModal
                isOpen={showSupplierModal}
                onClose={() => setShowSupplierModal(false)}
                onSuccess={handleSupplierAdded}
            />
        </>
    );
}
