import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import toast from 'react-hot-toast';
import {
    IconArrowLeft, IconCheck, IconChevronDown, IconDeviceFloppy, IconX,
    IconExclamationCircle, IconPlus, IconTrendingDown, IconTrendingUp,
} from '@tabler/icons-react';
import Input from '@/Components/Dashboard/Input';
import Textarea from '@/Components/Dashboard/TextArea';
import AddPartCategoryModal from '@/Components/Dashboard/AddPartCategoryModal';
import AddSupplierModal from '@/Components/Dashboard/AddSupplierModal';
import PartySearchPicker from '@/Components/Dashboard/PartySearchPicker';
import { PartCatalogFields } from '@/Components/Dashboard/CatalogCompatibility';
import SdmsPriceCheck from '@/Components/Dashboard/SdmsPriceCheck';
import AuditReasonField from '@/Components/Dashboard/AuditReasonField';
import { formatCurrency } from '@/Utils/format';
import { focusFirstError } from '@/Utils/formError';

const sectionClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const smallButtonClass = 'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const selectClass = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';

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

function FieldLabel({ children, action }) {
    return (
        <div className="mb-2 flex min-h-10 items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{children}</span>
            {action}
        </div>
    );
}

export default function PartForm({ mode, part = null, supplierOptions = [], categories: initialCategories }) {
    const isEdit = mode === 'edit';
    const [categories, setCategories] = useState(initialCategories || []);
    const initialPrimarySupplier = (supplierOptions || []).find((option) => option.is_primary) || null;
    const initialAlternativeSuppliers = (supplierOptions || []).filter((option) => !option.is_primary);
    const [primarySupplier, setPrimarySupplier] = useState(initialPrimarySupplier);
    const [alternativeSuppliers, setAlternativeSuppliers] = useState(initialAlternativeSuppliers);
    const [alternativePickerKey, setAlternativePickerKey] = useState(0);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showSupplierModal, setShowSupplierModal] = useState(false);
    const [otherOpen, setOtherOpen] = useState(Boolean(part?.has_warranty || part?.description || part?.warranty_terms));

    useEffect(() => { setCategories(initialCategories || []); }, [initialCategories]);

    const initialCategoryIds = part
        ? ((part.categories || []).length ? part.categories.map((c) => c.id) : (part.part_category_id ? [part.part_category_id] : []))
        : [];

    const { data, setData, post, patch, processing, errors, setError, clearErrors } = useForm({
        name: part?.name || '',
        part_number: part?.part_number || '',
        barcode: part?.barcode || '',
        part_category_id: part?.part_category_id || '',
        category_ids: initialCategoryIds,
        supplier_id: part?.supplier_id || initialPrimarySupplier?.id || '',
        alternative_supplier_ids: initialAlternativeSuppliers.map((option) => option.id),
        buy_price: part?.buy_price || 0,
        sell_price: part?.sell_price || 0,
        stock: part?.stock || 0,
        ...(isEdit ? { expected_stock: part.stock || 0, stock_adjustment_notes: '' } : {}),
        minimal_stock: part?.minimal_stock || 0,
        rack_location: part?.rack_location || '',
        description: part?.description || '',
        has_warranty: !!part?.has_warranty,
        warranty_duration_days: part?.warranty_duration_days ?? '',
        warranty_terms: part?.warranty_terms || '',
        aliases: (part?.aliases || []).map((alias) => alias.alias),
        vehicle_type_ids: (part?.vehicle_types || []).map((type) => type.id),
        audit_reason: '',
    });

    // Perbandingan ternormalisasi agar null lawan string kosong tidak
    // terbaca sebagai perubahan.
    const hasChanges = useMemo(() => {
        const text = (v) => String(v ?? '');
        const num = (v) => Number(v || 0);
        const sorted = (v) => JSON.stringify([...(v || [])].sort());
        if (!isEdit) {
            return Boolean(
                text(data.name) || text(data.part_number) || text(data.barcode)
                || text(data.supplier_id) || (data.alternative_supplier_ids || []).length || num(data.buy_price) || num(data.sell_price)
                || num(data.minimal_stock) || text(data.rack_location) || text(data.description)
                || data.has_warranty || text(data.warranty_duration_days) || text(data.warranty_terms)
                || (data.category_ids || []).length || (data.aliases || []).some(Boolean)
                || (data.vehicle_type_ids || []).length,
            );
        }
        return text(data.name) !== text(part.name)
            || text(data.part_number) !== text(part.part_number)
            || text(data.barcode) !== text(part.barcode)
            || text(data.supplier_id) !== text(part.supplier_id)
            || sorted(data.alternative_supplier_ids) !== sorted(initialAlternativeSuppliers.map((option) => option.id))
            || num(data.buy_price) !== num(part.buy_price)
            || num(data.sell_price) !== num(part.sell_price)
            || num(data.stock) !== num(part.stock)
            || num(data.minimal_stock) !== num(part.minimal_stock)
            || text(data.rack_location) !== text(part.rack_location)
            || text(data.description) !== text(part.description)
            || data.has_warranty !== !!part.has_warranty
            || text(data.warranty_duration_days) !== text(part.warranty_duration_days)
            || text(data.warranty_terms) !== text(part.warranty_terms)
            || sorted(data.category_ids) !== sorted(initialCategoryIds)
            || JSON.stringify(data.aliases || []) !== JSON.stringify((part.aliases || []).map((a) => a.alias))
            || sorted(data.vehicle_type_ids) !== sorted((part.vehicle_types || []).map((t) => t.id));
        // initialCategoryIds diturunkan dari part yang sama.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, part, isEdit]);

    useEffect(() => {
        if (!hasChanges) return undefined;
        const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [hasChanges]);

    useEffect(() => {
        if (errors.has_warranty || errors.warranty_duration_days || errors.warranty_terms || errors.description) {
            setOtherOpen(true);
        }
    }, [errors]);

    const stockChanged = isEdit && Number(data.stock || 0) !== Number(part.stock || 0);
    const margin = Number(data.sell_price || 0) - Number(data.buy_price || 0);

    const handleCategoryAdded = (newCategory) => {
        setCategories((current) => [...current, newCategory]);
        setData('category_ids', [...(data.category_ids || []), newCategory.id]);
        toast.success(`Kategori "${newCategory.name}" berhasil ditambahkan dan dipilih.`);
    };

    const handleCategoryToggle = (categoryId) => {
        const currentIds = data.category_ids || [];
        setData('category_ids', currentIds.includes(categoryId)
            ? currentIds.filter((id) => id !== categoryId)
            : [...currentIds, categoryId]);
    };

    const handleSupplierAdded = (newSupplier) => {
        setPrimarySupplier({ ...newSupplier, is_active: true, is_primary: true, last_buy_price: null, last_purchase_date: null });
        setData('supplier_id', newSupplier.id);
        toast.success(`Supplier "${newSupplier.name}" berhasil ditambahkan dan dipilih sebagai utama.`);
    };

    const choosePrimarySupplier = (supplier) => {
        setPrimarySupplier(supplier);
        setData('supplier_id', supplier?.id || '');
        if (supplier) {
            const nextAlternatives = alternativeSuppliers.filter((option) => option.id !== supplier.id);
            setAlternativeSuppliers(nextAlternatives);
            setData('alternative_supplier_ids', nextAlternatives.map((option) => option.id));
        }
    };

    const addAlternativeSupplier = (supplier) => {
        setAlternativePickerKey((key) => key + 1);
        if (!supplier) return;
        if (supplier.id === primarySupplier?.id) {
            toast.error('Supplier itu sudah menjadi supplier utama part ini.');
            return;
        }
        if (alternativeSuppliers.some((option) => option.id === supplier.id)) {
            toast.error('Supplier alternatif itu sudah dipilih.');
            return;
        }
        const next = [...alternativeSuppliers, { ...supplier, is_primary: false }];
        setAlternativeSuppliers(next);
        setData('alternative_supplier_ids', next.map((option) => option.id));
    };

    const removeAlternativeSupplier = (supplierId) => {
        const next = alternativeSuppliers.filter((option) => option.id !== supplierId);
        setAlternativeSuppliers(next);
        setData('alternative_supplier_ids', next.map((option) => option.id));
    };

    const lastPriceText = (supplier) => (supplier?.last_buy_price === null || supplier?.last_buy_price === undefined
        ? 'Belum pernah dibeli dari supplier ini.'
        : `Harga beli terakhir ${formatCurrency(supplier.last_buy_price)}${supplier.last_purchase_date ? `, ${supplier.last_purchase_date}` : ''}.`);

    const priceChanged = isEdit && (Number(data.buy_price || 0) !== Number(part.buy_price || 0)
        || Number(data.sell_price || 0) !== Number(part.sell_price || 0));

    const submit = (event) => {
        event.preventDefault();
        if (priceChanged && !data.audit_reason.trim()) {
            setError('audit_reason', 'Alasan wajib diisi bila harga diubah.');
            toast.error('Isi alasan perubahan harga terlebih dahulu');
            return;
        }
        clearErrors('audit_reason');
        const options = {
            onSuccess: () => {
                toast.success(isEdit ? 'Sparepart berhasil diperbarui' : 'Sparepart berhasil dibuat');
                router.reload();
            },
            onError: () => {
                toast.error(isEdit ? 'Gagal memperbarui sparepart, periksa isian yang ditandai' : 'Gagal membuat sparepart, periksa isian yang ditandai');
                focusFirstError();
            },
        };
        if (isEdit) patch(route('parts.update', part.id), options);
        else post(route('parts.store'), options);
    };

    return (
        <>
            <Head title={isEdit ? `Edit Sparepart - ${part.name}` : 'Tambah Sparepart'} />

            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-6">
                    <Link
                        href={route('parts.index')}
                        className="mb-2 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-slate-50"
                    >
                        <IconArrowLeft size={16} aria-hidden="true" />
                        Kembali ke Sparepart
                    </Link>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        {isEdit ? 'Edit Sparepart' : 'Tambah Sparepart Baru'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {isEdit
                            ? `${part.name}${part.part_number || part.local_code ? `, ${part.part_number || part.local_code}` : ''}`
                            : 'Isi identitas, harga, stok, dan kesesuaian katalog sparepart.'}
                    </p>
                </div>

                <form onSubmit={submit} className="space-y-5 pb-24">
                    <Section title="Identitas Part" description="Nama, kode, kategori, dan sumber sparepart.">
                        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                            <Input
                                label="Nama Part"
                                placeholder="Contoh: Kampas Rem Depan"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                errors={errors.name}
                                autoComplete="off"
                            />
                            <div>
                                <Input
                                    label="Kode Part (part number)"
                                    placeholder="Kosongkan bila generik"
                                    value={data.part_number}
                                    onChange={(e) => setData('part_number', e.target.value)}
                                    errors={errors.part_number}
                                    aria-describedby="part-number-hint"
                                    autoComplete="off"
                                />
                                <p id="part-number-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Part generik tanpa kode resmi mendapat kode lokal otomatis.
                                </p>
                            </div>
                            <div>
                                <div className="mb-2 flex min-h-10 items-center">
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Barcode (opsional)</span>
                                </div>
                                <Input
                                    aria-label="Barcode (opsional)"
                                    placeholder="Pindai atau ketik barcode"
                                    value={data.barcode}
                                    onChange={(e) => setData('barcode', e.target.value)}
                                    errors={errors.barcode}
                                    autoComplete="off"
                                />
                            </div>
                            <div>
                                <PartySearchPicker
                                    label="Supplier Utama (opsional)"
                                    routeName="catalog.search.suppliers"
                                    selected={primarySupplier}
                                    onSelect={choosePrimarySupplier}
                                    placeholder="Cari nama, kontak, telepon, atau email supplier..."
                                    error={errors.supplier_id}
                                    onAddNew={() => setShowSupplierModal(true)}
                                    addLabel="Tambah supplier baru"
                                />
                                {primarySupplier && (
                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                        {primarySupplier.is_active === false ? 'Supplier utama lama ini sedang nonaktif, tetap tampil dan bisa dipertahankan. ' : ''}
                                        {lastPriceText(primarySupplier)}
                                    </p>
                                )}
                            </div>
                            <div>
                                <PartySearchPicker
                                    key={alternativePickerKey}
                                    label="Supplier Alternatif Resmi (opsional)"
                                    routeName="catalog.search.suppliers"
                                    selected={null}
                                    onSelect={addAlternativeSupplier}
                                    placeholder="Cari supplier alternatif untuk ditambahkan..."
                                    error={errors.alternative_supplier_ids}
                                />
                                {alternativeSuppliers.length > 0 ? (
                                    <ul className="mt-2 space-y-2">
                                        {alternativeSuppliers.map((supplier) => (
                                            <li key={supplier.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                        {supplier.name}
                                                        {supplier.is_active === false && <span className="ml-2 text-xs font-normal text-warning-700 dark:text-warning-300">Nonaktif</span>}
                                                    </span>
                                                    <span className="block text-xs text-slate-500 dark:text-slate-400">{lastPriceText(supplier)}</span>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => removeAlternativeSupplier(supplier.id)}
                                                    aria-label={`Hapus supplier alternatif ${supplier.name}`}
                                                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800"
                                                >
                                                    <IconX size={16} aria-hidden="true" />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                        Belum ada alternatif. Pembelian tetap bisa memilih supplier aktif lain lewat pencarian supplier.
                                    </p>
                                )}
                            </div>
                            <div className="sm:col-span-2">
                                <FieldLabel action={(
                                    <button type="button" onClick={() => setShowCategoryModal(true)} className={smallButtonClass}>
                                        <IconPlus size={14} aria-hidden="true" /> Baru
                                    </button>
                                )}>
                                    Kategori (boleh lebih dari satu)
                                </FieldLabel>
                                {categories.length > 0 ? (
                                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-3" role="group" aria-label="Kategori sparepart">
                                        {categories.map((category) => {
                                            const selected = (data.category_ids || []).includes(category.id);
                                            return (
                                                <label
                                                    key={category.id}
                                                    className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm transition-colors ${
                                                        selected
                                                            ? 'border-primary-300 bg-primary-50 font-medium text-primary-800 dark:border-primary-700 dark:bg-primary-950/40 dark:text-primary-200'
                                                            : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60'
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={selected}
                                                        onChange={() => handleCategoryToggle(category.id)}
                                                        className="h-4 w-4 shrink-0 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                    />
                                                    <span className="min-w-0 truncate" title={category.name}>{category.name}</span>
                                                    {selected && <IconCheck size={15} className="ml-auto shrink-0" aria-hidden="true" />}
                                                </label>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                        Belum ada kategori. Klik Baru untuk menambah kategori pertama.
                                    </p>
                                )}
                                {errors.category_ids && <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.category_ids}</p>}
                            </div>
                        </div>
                    </Section>

                    <Section
                        title="Harga dan Harga SDMS"
                        description="Harga jual menjadi bawaan di penjualan dan Order Service, tetap bisa diubah per transaksi."
                    >
                        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                            <Input
                                type="number"
                                min="0"
                                label="Harga Beli (acuan modal/HPP)"
                                placeholder="0"
                                value={data.buy_price}
                                onChange={(e) => setData('buy_price', parseInt(e.target.value, 10) || 0)}
                                errors={errors.buy_price}
                                className="tabular-nums"
                            />
                            <div>
                                <Input
                                    type="number"
                                    min="0"
                                    label="Harga Jual"
                                    placeholder="0"
                                    value={data.sell_price}
                                    onChange={(e) => setData('sell_price', parseInt(e.target.value, 10) || 0)}
                                    errors={errors.sell_price}
                                    className="tabular-nums"
                                />
                                {(Number(data.buy_price) > 0 || Number(data.sell_price) > 0) && (
                                    <p className={`mt-1.5 text-xs tabular-nums ${margin < 0 ? 'font-medium text-warning-700 dark:text-warning-300' : 'text-slate-500 dark:text-slate-400'}`}>
                                        {margin < 0
                                            ? `Harga jual ${formatCurrency(Math.abs(margin))} di bawah harga beli.`
                                            : `Selisih jual dan beli ${formatCurrency(margin)}.`}
                                    </p>
                                )}
                                {isEdit && Number(data.sell_price || 0) !== Number(part.sell_price || 0) && (
                                    <p className="mt-1 text-xs text-warning-700 dark:text-warning-300">
                                        Berubah dari {formatCurrency(part.sell_price)} menjadi {formatCurrency(data.sell_price)}.
                                    </p>
                                )}
                            </div>
                        </div>
                        <SdmsPriceCheck
                            variant="embedded"
                            partNumber={data.part_number}
                            buyPrice={data.buy_price}
                            sellPrice={data.sell_price}
                            onUseAsSellPrice={(price) => setData('sell_price', price)}
                        />
                        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                            HET adalah harga eceran tertinggi acuan SDMS. HPP adalah modal per unit dari batch FIFO.
                            Pembelian dari supplier yang memakai HET memperbarui harga jual saat barang diterima.
                        </p>
                    </Section>

                    <Section
                        title="Stok dan Rak"
                        description={isEdit
                            ? 'Mengubah stok di sini tercatat sebagai mutasi penyesuaian dan wajib berketerangan.'
                            : 'Stok awal selalu 0, tambahkan lewat menu Sparepart Masuk sesudah part tersimpan.'}
                    >
                        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
                            <Input
                                label={isEdit ? 'Stok Saat Ini' : 'Stok Awal'}
                                type="number"
                                min="0"
                                placeholder="0"
                                value={data.stock}
                                onChange={isEdit ? (e) => setData('stock', parseInt(e.target.value, 10) || 0) : undefined}
                                disabled={!isEdit}
                                errors={errors.stock}
                                className="tabular-nums"
                            />
                            <div>
                                <Input
                                    type="number"
                                    min="0"
                                    label="Stok Minimal"
                                    placeholder="0"
                                    value={data.minimal_stock}
                                    onChange={(e) => setData('minimal_stock', parseInt(e.target.value, 10) || 0)}
                                    errors={errors.minimal_stock}
                                    aria-describedby="minimal-stock-hint"
                                    className="tabular-nums"
                                />
                                <p id="minimal-stock-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    {Number(data.minimal_stock) > 0
                                        ? 'Notifikasi aktif pada batas ini.'
                                        : 'Isi 0 bila tanpa notifikasi stok minimal.'}
                                </p>
                            </div>
                            <Input
                                label="Lokasi Rak"
                                placeholder="Contoh: A1, B2-3"
                                value={data.rack_location}
                                onChange={(e) => setData('rack_location', e.target.value)}
                                errors={errors.rack_location}
                                autoComplete="off"
                            />
                        </div>
                        {stockChanged && (
                            <div className="mt-5 rounded-lg border border-warning-200 bg-warning-50 p-4 dark:border-warning-800 dark:bg-warning-950/40">
                                <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-warning-800 dark:text-warning-200">
                                    {Number(data.stock) > Number(part.stock)
                                        ? <IconTrendingUp size={16} aria-hidden="true" />
                                        : <IconTrendingDown size={16} aria-hidden="true" />}
                                    Stok {Number(data.stock) > Number(part.stock) ? 'naik' : 'turun'} dari {part.stock} menjadi {data.stock}, tercatat sebagai mutasi penyesuaian.
                                </p>
                                <Input
                                    label="Keterangan penyesuaian (wajib)"
                                    placeholder="Contoh: hasil opname, barang rusak"
                                    value={data.stock_adjustment_notes}
                                    onChange={(e) => setData('stock_adjustment_notes', e.target.value)}
                                    errors={errors.stock_adjustment_notes}
                                />
                            </div>
                        )}
                    </Section>

                    <Section title="Kesesuaian Katalog" description="Tipe motor yang cocok dan nama pasaran agar part mudah ditemukan kasir.">
                        <PartCatalogFields
                            embedded
                            data={data}
                            setData={setData}
                            errors={errors}
                            initialTypes={part?.vehicle_types || []}
                            localCode={part?.local_code || null}
                        />
                    </Section>

                    <section className={sectionClass} aria-label="Garansi dan deskripsi">
                        <button
                            type="button"
                            onClick={() => setOtherOpen((open) => !open)}
                            aria-expanded={otherOpen}
                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left focus:outline-hidden focus:ring-2 focus:ring-primary-500/25"
                        >
                            <span>
                                <span className="block text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">Garansi dan Deskripsi</span>
                                <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">
                                    {data.has_warranty
                                        ? `Garansi aktif${data.warranty_duration_days ? ` ${data.warranty_duration_days} hari` : ''}.`
                                        : 'Opsional, buka bila part ini bergaransi atau perlu catatan.'}
                                </span>
                            </span>
                            <IconChevronDown
                                size={20}
                                aria-hidden="true"
                                className={`shrink-0 text-slate-500 transition-transform duration-150 motion-reduce:transition-none ${otherOpen ? 'rotate-180' : ''}`}
                            />
                        </button>
                        {otherOpen && (
                            <div className="mt-5 space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
                                <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end rounded-lg border border-slate-200 px-3 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
                                        <input
                                            type="checkbox"
                                            checked={data.has_warranty}
                                            onChange={(e) => {
                                                setData('has_warranty', e.target.checked);
                                                if (!e.target.checked) setData('warranty_duration_days', '');
                                            }}
                                            className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                        />
                                        Sparepart ini memiliki garansi
                                    </label>
                                    <Input
                                        type="number"
                                        min="0"
                                        label="Durasi Garansi (hari)"
                                        placeholder="Contoh: 30"
                                        value={data.warranty_duration_days}
                                        onChange={(e) => setData('warranty_duration_days', e.target.value)}
                                        errors={errors.warranty_duration_days}
                                        disabled={!data.has_warranty}
                                        className="tabular-nums"
                                    />
                                </div>
                                <Textarea
                                    label="Syarat Garansi"
                                    placeholder="Contoh: garansi tidak berlaku untuk kerusakan akibat pemasangan tidak sesuai prosedur."
                                    value={data.warranty_terms}
                                    onChange={(e) => setData('warranty_terms', e.target.value)}
                                    errors={errors.warranty_terms}
                                    rows={3}
                                />
                                <Textarea
                                    label="Deskripsi (opsional)"
                                    placeholder="Catatan tambahan untuk tim"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    errors={errors.description}
                                    rows={3}
                                />
                            </div>
                        )}
                    </section>

                    {isEdit && (
                        <section className={sectionClass} aria-label="Alasan perubahan harga">
                            <AuditReasonField
                                value={data.audit_reason}
                                onChange={(e) => setData('audit_reason', e.target.value)}
                                errors={errors.audit_reason}
                                required={priceChanged}
                                label="Alasan perubahan harga"
                                hint={priceChanged
                                    ? 'Harga berubah, alasan wajib diisi dan tercatat di audit log.'
                                    : 'Hanya wajib bila harga beli atau harga jual diubah.'}
                                placeholder="Contoh: Harga beli naik dari supplier"
                            />
                        </section>
                    )}

                    <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
                        <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 sm:mr-auto" aria-live="polite">
                            {hasChanges ? (
                                <>
                                    <IconExclamationCircle size={15} className="shrink-0 text-warning-600 dark:text-warning-400" aria-hidden="true" />
                                    <span className="font-medium text-warning-800 dark:text-warning-200">Ada perubahan belum disimpan</span>
                                </>
                            ) : (
                                <span>{isEdit ? 'Belum ada perubahan.' : 'Kode part harus unik untuk setiap sparepart.'}</span>
                            )}
                        </p>
                        <Link
                            href={route('parts.index')}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Batal
                        </Link>
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <IconDeviceFloppy size={17} aria-hidden="true" />
                            {processing ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan Sparepart' : 'Simpan Sparepart Baru')}
                        </button>
                    </div>
                </form>
            </div>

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
