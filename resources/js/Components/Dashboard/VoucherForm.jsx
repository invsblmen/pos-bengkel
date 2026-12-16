import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { IconArrowLeft, IconCheck, IconDeviceFloppy, IconSearch, IconX } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Input from '@/Components/Dashboard/Input';
import Select from '@/Components/Dashboard/Select';
import Textarea from '@/Components/Dashboard/TextArea';
import { formatCurrency, formatNumber } from '@/Utils/format';
import { focusFirstError } from '@/Utils/formError';

const sectionClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const outlineClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white';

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

function fieldError(errors, field) {
    if (errors[field]) return errors[field];
    const nested = Object.keys(errors).find((key) => key.startsWith(`${field}.`));
    return nested ? errors[nested] : null;
}

// Picker kelayakan banyak pilihan: pencarian server terbatas 20
// hasil dengan debounce, katalog tidak dimuat seluruhnya. Pilihan
// lama saat edit datang sebagai chip berlabel dari server, jadi
// tetap tampil walau di luar hasil pencarian.
function EligibilityPicker({ label, type, selected, onChange, error, placeholder, emptyText }) {
    const inputId = useId();
    const listId = useId();
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [failed, setFailed] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const abortRef = useRef(null);
    const sequenceRef = useRef(0);

    useEffect(() => () => abortRef.current?.abort(), []);

    const visibleResults = results.filter(
        (item) => !selected.some((picked) => Number(picked.id) === Number(item.id)),
    );

    const search = (value) => {
        const term = value.trim();
        abortRef.current?.abort();
        if (!term) {
            setResults([]);
            setLoading(false);
            setSearched(false);
            setFailed(false);
            return;
        }
        const controller = new AbortController();
        abortRef.current = controller;
        const sequence = ++sequenceRef.current;
        setLoading(true);
        setFailed(false);
        const timer = setTimeout(() => {
            axios.get(route('vouchers.eligibility-search'), {
                params: { type, q: term, limit: 20 },
                signal: controller.signal,
            }).then((response) => {
                if (sequence !== sequenceRef.current) return;
                setResults(response.data?.data || []);
                setSearched(true);
                setActiveIndex(-1);
            }).catch((requestError) => {
                if (axios.isCancel(requestError) || sequence !== sequenceRef.current) return;
                setResults([]);
                setSearched(true);
                setFailed(true);
            }).finally(() => {
                if (sequence === sequenceRef.current) setLoading(false);
            });
        }, 300);
        controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    };

    const choose = (item) => {
        onChange([...selected, item]);
        setQuery('');
        setResults([]);
        setSearched(false);
        setOpen(false);
        setActiveIndex(-1);
    };

    const remove = (item) => {
        onChange(selected.filter((picked) => Number(picked.id) !== Number(item.id)));
    };

    return (
        <div>
            <label htmlFor={inputId} className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                {label}
            </label>
            <div className="relative">
                <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                    id={inputId}
                    type="text"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={[hintId, error ? errorId : null].filter(Boolean).join(' ')}
                    autoComplete="off"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setOpen(true);
                        search(event.target.value);
                    }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 150)}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') setOpen(false);
                        if (event.key === 'ArrowDown' && visibleResults.length) {
                            event.preventDefault();
                            setOpen(true);
                            setActiveIndex((index) => Math.min(visibleResults.length - 1, index + 1));
                        }
                        if (event.key === 'ArrowUp' && visibleResults.length) {
                            event.preventDefault();
                            setActiveIndex((index) => Math.max(0, index - 1));
                        }
                        if (event.key === 'Enter' && open && activeIndex >= 0 && visibleResults[activeIndex]) {
                            event.preventDefault();
                            choose(visibleResults[activeIndex]);
                        }
                    }}
                    placeholder={placeholder}
                    className={`h-11 w-full rounded-lg border bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 dark:bg-slate-950 dark:text-slate-50 ${error ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20' : 'border-slate-300 focus:border-primary-500 focus:ring-primary-500/25 dark:border-slate-700'}`}
                />
                {open && (
                    <div id={listId} role="listbox" aria-label={`Hasil pencarian ${label}`} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        {loading ? (
                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">Mencari...</p>
                        ) : failed ? (
                            <p className="px-4 py-3 text-sm text-danger-600 dark:text-danger-300">Pencarian gagal. Coba ketik lagi.</p>
                        ) : !query.trim() ? (
                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Ketik untuk mencari, hasil dibatasi 20.</p>
                        ) : searched && visibleResults.length === 0 ? (
                            <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Tidak ada yang cocok atau semua sudah dipilih.</p>
                        ) : visibleResults.map((item, index) => (
                            <button
                                key={item.id}
                                id={`${listId}-${index}`}
                                type="button"
                                role="option"
                                aria-selected={index === activeIndex}
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => choose(item)}
                                className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm ${index === activeIndex ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
                            >
                                <span className="min-w-0 truncate font-medium text-slate-900 dark:text-slate-50">{item.label}</span>
                                {item.detail && <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{item.detail}</span>}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <p id={hintId} className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{emptyText}</p>
            {error && <p id={errorId} className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{error}</p>}
            {selected.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label={`${label} terpilih`}>
                    {selected.map((item) => (
                        <li key={item.id} className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                            <span className="max-w-56 truncate">
                                {item.label}
                                {item.detail ? <span className="text-xs text-slate-500 dark:text-slate-400"> · {item.detail}</span> : null}
                            </span>
                            <button
                                type="button"
                                onClick={() => remove(item)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                aria-label={`Hapus ${item.label} dari kelayakan`}
                                title="Hapus pilihan"
                            >
                                <IconX size={14} aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Belum ada pilihan khusus.</p>
            )}
        </div>
    );
}

// Formulir bersama tambah dan edit voucher. Voucher boleh
// bertumpuk dengan diskon manual, jadi tidak ada saklar gabung;
// potongan item hanya dari item yang memenuhi syarat.
export default function VoucherForm({ mode = 'create', voucher = null }) {
    const isEdit = mode === 'edit';
    const { data, setData, transform, post, put, processing, errors } = useForm({
        code: voucher?.code || '',
        name: voucher?.name || '',
        description: voucher?.description || '',
        is_active: voucher ? !!voucher.is_active : true,
        starts_at: voucher?.starts_at || '',
        ends_at: voucher?.ends_at || '',
        quota_total: voucher?.quota_total ?? '',
        limit_per_customer: voucher?.limit_per_customer ?? '',
        discount_type: voucher?.discount_type || 'percent',
        discount_value: voucher?.discount_value ?? '',
        scope: voucher?.scope || 'transaction',
        min_purchase: voucher?.min_purchase ?? 0,
        max_discount: voucher?.max_discount ?? '',
        eligible_parts: voucher?.eligible_parts || [],
        eligible_part_categories: voucher?.eligible_part_categories || [],
        eligible_services: voucher?.eligible_services || [],
        eligible_service_categories: voucher?.eligible_service_categories || [],
    });
    const [sampleSubtotal, setSampleSubtotal] = useState(100000);

    const previewDiscount = useMemo(() => {
        const subtotal = Math.max(0, Number(sampleSubtotal || 0));
        const value = Number(data.discount_value || 0);
        let discount = data.discount_type === 'percent'
            ? Math.round((subtotal * Math.min(value, 100)) / 100)
            : Math.round(value);
        const maxDiscount = data.max_discount === '' || data.max_discount == null
            ? null
            : Number(data.max_discount);
        if (maxDiscount !== null && !Number.isNaN(maxDiscount)) {
            discount = Math.min(discount, maxDiscount);
        }
        return Math.max(0, Math.min(subtotal, discount));
    }, [data.discount_type, data.discount_value, data.max_discount, sampleSubtotal]);

    const eligibilityCount = data.scope === 'item_part'
        ? data.eligible_parts.length + data.eligible_part_categories.length
        : data.scope === 'item_service'
            ? data.eligible_services.length + data.eligible_service_categories.length
            : 0;

    const submit = (event) => {
        event.preventDefault();
        transform((formData) => ({
            ...formData,
            code: formData.code.trim().toUpperCase(),
            eligible_parts: formData.eligible_parts.map((item) => item.id),
            eligible_part_categories: formData.eligible_part_categories.map((item) => item.id),
            eligible_services: formData.eligible_services.map((item) => item.id),
            eligible_service_categories: formData.eligible_service_categories.map((item) => item.id),
        }));
        const options = {
            preserveScroll: true,
            onSuccess: () => toast.success(isEdit ? 'Voucher berhasil diperbarui.' : 'Voucher berhasil dibuat.'),
            onError: () => {
                toast.error('Gagal menyimpan voucher, periksa isian yang ditandai.');
                focusFirstError();
            },
        };
        if (isEdit) {
            put(route('vouchers.update', voucher.id), options);
        } else {
            post(route('vouchers.store'), options);
        }
    };

    return (
        <>
            <Head title={isEdit ? 'Edit Voucher' : 'Tambah Voucher'} />

            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-6">
                    <Link href={route('vouchers.index')} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">
                        <IconArrowLeft size={16} aria-hidden="true" />
                        Kembali ke Voucher
                    </Link>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        {isEdit ? 'Edit Voucher' : 'Tambah Voucher'}
                    </h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                        {isEdit
                            ? `Perbarui kode, nilai potongan, masa berlaku, dan kuota voucher ${voucher?.code || ''}.`
                            : 'Atur kode, nilai potongan, masa berlaku, dan kuota voucher baru.'}
                    </p>
                </div>

                <form onSubmit={submit} className="space-y-6">
                    <Section title="Identitas Voucher">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <div>
                                <Input
                                    id="voucher-code"
                                    label="Kode Voucher *"
                                    placeholder="Contoh: PROMO2026"
                                    value={data.code}
                                    onChange={(e) => setData('code', e.target.value.toUpperCase().replace(/\s+/g, ''))}
                                    errors={errors.code}
                                    autoComplete="off"
                                />
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Huruf, angka, tanda -, dan garis bawah, tanpa spasi. Kode disimpan huruf besar.
                                </p>
                            </div>
                            <Input
                                id="voucher-name"
                                label="Nama Voucher *"
                                placeholder="Contoh: Diskon Servis Rutin"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                errors={errors.name}
                            />
                            <div className="md:col-span-2">
                                <Textarea
                                    id="voucher-description"
                                    label="Deskripsi"
                                    placeholder="Syarat dan ketentuan voucher"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    errors={errors.description}
                                    rows={2}
                                />
                            </div>
                        </div>
                    </Section>

                    <Section
                        title="Potongan"
                        description="Voucher boleh bertumpuk dengan diskon manual dan potongan otomatis jasa. Pada cakupan item, potongan hanya dari item yang memenuhi syarat."
                    >
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <Select
                                id="voucher-scope"
                                label="Cakupan *"
                                value={data.scope}
                                onChange={(e) => setData('scope', e.target.value)}
                                errors={errors.scope}
                            >
                                <option value="transaction">Transaksi Keseluruhan</option>
                                <option value="item_part">Item: Sparepart</option>
                                <option value="item_service">Item: Servis</option>
                            </Select>
                            <Select
                                id="voucher-discount-type"
                                label="Tipe Diskon *"
                                value={data.discount_type}
                                onChange={(e) => setData('discount_type', e.target.value)}
                                errors={errors.discount_type}
                            >
                                <option value="percent">Persentase (%)</option>
                                <option value="fixed">Tetap (Rp)</option>
                            </Select>
                            <Input
                                id="voucher-discount-value"
                                label={data.discount_type === 'percent' ? 'Nilai Diskon (%) *' : 'Nilai Diskon (Rp) *'}
                                type="number"
                                min="0"
                                max={data.discount_type === 'percent' ? '100' : undefined}
                                step={data.discount_type === 'percent' ? '0.01' : '1'}
                                inputMode="decimal"
                                placeholder={data.discount_type === 'percent' ? 'Contoh: 10' : 'Contoh: 25000'}
                                value={data.discount_value}
                                onChange={(e) => setData('discount_value', e.target.value)}
                                errors={errors.discount_value}
                            />
                            <div>
                                <Input
                                    id="voucher-max-discount"
                                    label="Batas Maksimum Potongan (Rp)"
                                    type="number"
                                    min="1"
                                    step="1"
                                    inputMode="numeric"
                                    placeholder="Kosongkan bila tanpa batas"
                                    value={data.max_discount}
                                    onChange={(e) => setData('max_discount', e.target.value)}
                                    errors={errors.max_discount}
                                />
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    Terutama untuk diskon persen agar potongan tidak melewati batas ini.
                                </p>
                            </div>
                            <Input
                                id="voucher-min-purchase"
                                label="Minimum Belanja (Rp)"
                                type="number"
                                min="0"
                                step="1"
                                inputMode="numeric"
                                placeholder="0"
                                value={data.min_purchase}
                                onChange={(e) => setData('min_purchase', e.target.value)}
                                errors={errors.min_purchase}
                            />
                            <Select
                                id="voucher-status"
                                label="Status Voucher"
                                value={data.is_active ? 'active' : 'inactive'}
                                onChange={(e) => setData('is_active', e.target.value === 'active')}
                                errors={errors.is_active}
                            >
                                <option value="active">Aktif</option>
                                <option value="inactive">Nonaktif</option>
                            </Select>
                        </div>

                        <div className="mt-5 grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950 md:grid-cols-2">
                            <Input
                                id="voucher-sample"
                                label={data.scope === 'transaction' ? 'Contoh Subtotal (Rp)' : 'Contoh Nilai Item Memenuhi Syarat (Rp)'}
                                type="number"
                                min="0"
                                step="1"
                                inputMode="numeric"
                                value={sampleSubtotal}
                                onChange={(e) => setSampleSubtotal(e.target.value)}
                            />
                            <div>
                                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Estimasi Potongan</p>
                                <div className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                                    <IconCheck size={16} aria-hidden="true" className="shrink-0 text-success-700 dark:text-success-300" />
                                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                        {formatCurrency(previewDiscount)}
                                    </span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        {data.discount_type === 'percent'
                                            ? `dari ${formatNumber(Number(data.discount_value || 0))}%`
                                            : 'potongan tetap'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </Section>

                    <Section title="Masa Berlaku dan Kuota" description="Kosongkan masa berlaku atau kuota bila tidak dibatasi.">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                            <Input
                                id="voucher-starts-at"
                                label="Mulai Berlaku"
                                type="datetime-local"
                                value={data.starts_at}
                                onChange={(e) => setData('starts_at', e.target.value)}
                                errors={errors.starts_at}
                            />
                            <Input
                                id="voucher-ends-at"
                                label="Berakhir"
                                type="datetime-local"
                                value={data.ends_at}
                                onChange={(e) => setData('ends_at', e.target.value)}
                                errors={errors.ends_at}
                            />
                            <div>
                                <Input
                                    id="voucher-quota"
                                    label="Kuota Total"
                                    type="number"
                                    min="1"
                                    step="1"
                                    inputMode="numeric"
                                    placeholder="Kosongkan bila tanpa batas"
                                    value={data.quota_total}
                                    onChange={(e) => setData('quota_total', e.target.value)}
                                    errors={errors.quota_total}
                                />
                                {isEdit && (
                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                        Sudah terpakai {formatNumber(voucher?.quota_used || 0)} kali. Kuota total tidak boleh di bawah angka itu.
                                    </p>
                                )}
                            </div>
                            <Input
                                id="voucher-limit"
                                label="Batas per Pelanggan"
                                type="number"
                                min="1"
                                step="1"
                                inputMode="numeric"
                                placeholder="Kosongkan bila tanpa batas"
                                value={data.limit_per_customer}
                                onChange={(e) => setData('limit_per_customer', e.target.value)}
                                errors={errors.limit_per_customer}
                            />
                        </div>
                    </Section>

                    {data.scope !== 'transaction' && (
                        <Section
                            title="Kelayakan Item"
                            description={eligibilityCount > 0
                                ? `${formatNumber(eligibilityCount)} pilihan khusus. Potongan hanya dihitung dari item yang memenuhi syarat ini.`
                                : 'Belum ada pilihan khusus, voucher berlaku untuk semua item sesuai cakupan.'}
                        >
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                {data.scope === 'item_part' ? (
                                    <>
                                        <EligibilityPicker
                                            label="Kategori Sparepart"
                                            type="part_category"
                                            selected={data.eligible_part_categories}
                                            onChange={(items) => setData('eligible_part_categories', items)}
                                            error={fieldError(errors, 'eligible_part_categories')}
                                            placeholder="Cari kategori sparepart"
                                            emptyText="Kosong berarti semua kategori sparepart memenuhi syarat."
                                        />
                                        <EligibilityPicker
                                            label="Sparepart Spesifik"
                                            type="part"
                                            selected={data.eligible_parts}
                                            onChange={(items) => setData('eligible_parts', items)}
                                            error={fieldError(errors, 'eligible_parts')}
                                            placeholder="Cari kode atau nama sparepart"
                                            emptyText="Kosong berarti semua sparepart memenuhi syarat."
                                        />
                                    </>
                                ) : (
                                    <>
                                        <EligibilityPicker
                                            label="Kategori Servis"
                                            type="service_category"
                                            selected={data.eligible_service_categories}
                                            onChange={(items) => setData('eligible_service_categories', items)}
                                            error={fieldError(errors, 'eligible_service_categories')}
                                            placeholder="Cari kategori servis"
                                            emptyText="Kosong berarti semua kategori servis memenuhi syarat."
                                        />
                                        <EligibilityPicker
                                            label="Servis Spesifik"
                                            type="service"
                                            selected={data.eligible_services}
                                            onChange={(items) => setData('eligible_services', items)}
                                            error={fieldError(errors, 'eligible_services')}
                                            placeholder="Cari kode atau nama jasa"
                                            emptyText="Kosong berarti semua jasa memenuhi syarat."
                                        />
                                    </>
                                )}
                            </div>
                        </Section>
                    )}

                    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                        <Link href={route('vouchers.index')} className={outlineClass}>Batal</Link>
                        <button type="submit" disabled={processing} className={primaryClass}>
                            <IconDeviceFloppy size={18} aria-hidden="true" />
                            {processing ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Simpan Voucher')}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
