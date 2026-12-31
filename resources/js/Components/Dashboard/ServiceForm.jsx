import React from 'react';
import { Head, useForm, useHttp, Link, router } from '@inertiajs/react';
import { IconArrowLeft, IconDeviceFloppy, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import toast from 'react-hot-toast';
import { confirmAction, confirmWithReason } from '@/Utils/confirm';
import AuditReasonField from '@/Components/Dashboard/AuditReasonField';
import { ServiceCatalogFields } from '@/Components/Dashboard/CatalogCompatibility';


// Pemilih jasa pemicu potongan: pencarian server terbatas hasil,
// bukan memuat seluruh jasa aktif ke form.
function TriggerServicePicker({ rule, onPick, excludeId }) {
    const [query, setQuery] = React.useState('');
    const [options, setOptions] = React.useState([]);
    const [open, setOpen] = React.useState(false);
    const http = useHttp({});

    React.useEffect(() => {
        if (!open) return undefined;
        const timer = setTimeout(async () => {
            try {
                const params = new URLSearchParams({ q: query, ...(excludeId ? { exclude_id: String(excludeId) } : {}) });
                const data = await http.get(`${route('services.trigger-search')}?${params}`);
                setOptions(data?.data || []);
            } catch {
                setOptions([]);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [query, open, excludeId]);

    if (rule.trigger_service_id) {
        return (
            <div className="flex h-11 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50">
                <span className="truncate">{rule.trigger_service_name || 'Jasa pemicu terpilih'}</span>
                <button type="button" onClick={() => onPick('', '')} className="shrink-0 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50">Ganti</button>
            </div>
        );
    }

    return (
        <div className="relative">
            <input
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                placeholder="Cari jasa pemicu"
                aria-label="Jasa pemicu: harga jasa ini dipotong bila jasa pemicu ada di order yang sama"
            />
            {open && options.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-800 dark:bg-slate-900">
                    {options.map((option) => (
                        <li key={option.id}>
                            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(option.id, option.title); setOpen(false); }} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                                <span className="truncate">{option.title}</span>
                                <span className="shrink-0 text-xs text-slate-400">{option.code}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function ServiceForm({ mode = 'create', service = null, categories, mechanics }) {
    const isEdit = mode === 'edit';
    const { data, setData, transform, post, processing, errors, setError, clearErrors } = useForm({
        service_category_id: service?.service_category_id || '',
        code: service?.code || '',
        name: service?.name || '',
        aliases: service?.aliases || [],
        confirm_duplicate: false,
        description: service?.description || '',
        price: service?.price || '',
        duration: service?.duration || '',
        required_tools: Array.isArray(service?.required_tools)
            ? service.required_tools
            : (typeof service?.required_tools === 'string' && service.required_tools.trim()
                ? service.required_tools.split(',').map((tool) => tool.trim()).filter(Boolean)
                : []),
        status: service?.status || 'active',
        has_warranty: !!service?.has_warranty,
        is_external_work: !!service?.is_external_work,
        warranty_duration_days: service?.warranty_duration_days ?? '',
        warranty_terms: service?.warranty_terms || '',
        incentive_mode: service?.incentive_mode || 'same',
        default_incentive_percentage: service?.default_incentive_percentage || 0,
        price_adjustments: (service?.price_adjustments || []).map((rule) => ({ ...rule, trigger_mode: rule.trigger_service_category_id ? 'category' : 'service' })),
        mechanic_incentives: service?.mechanic_incentives || [],
        vehicle_type_ids: (service?.vehicle_types || []).map((type) => type.id),
        vehicle_prices: (service?.vehicle_prices || []).map((row) => ({ vehicle_type_id: row.vehicle_type_id, price: row.price })),
        audit_reason: '',
        ...(isEdit ? { _method: 'PUT' } : {}),
    });

    const [toolInput, setToolInput] = React.useState('');
    const [aliasInput, setAliasInput] = React.useState('');

    const addAlias = () => {
        const next = aliasInput.trim();
        if (!next || data.aliases.some((alias) => alias.toLowerCase() === next.toLowerCase())) return;
        setData('aliases', [...data.aliases, next]);
        setAliasInput('');
    };

    const addRequiredTool = () => {
        const nextTool = toolInput.trim();
        if (!nextTool || data.required_tools.includes(nextTool)) return;

        setData('required_tools', [...data.required_tools, nextTool]);
        setToolInput('');
    };

    const removeRequiredTool = (index) => {
        setData('required_tools', data.required_tools.filter((_, i) => i !== index));
    };

    const addPriceAdjustment = () => {
        setData('price_adjustments', [
            ...data.price_adjustments,
            { trigger_mode: 'service', trigger_service_id: '', trigger_service_name: '', trigger_service_category_id: '', trigger_category_name: '', discount_type: 'fixed', discount_value: 0 },
        ]);
    };

    const removePriceAdjustment = (index) => {
        setData('price_adjustments', data.price_adjustments.filter((_, i) => i !== index));
    };

    const updatePriceAdjustment = (index, patch) => {
        setData('price_adjustments', data.price_adjustments.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
    };

    const addMechanicIncentive = () => {
        setData('mechanic_incentives', [
            ...data.mechanic_incentives,
            { mechanic_id: '', incentive_percentage: 0 },
        ]);
    };

    const removeMechanicIncentive = (index) => {
        setData('mechanic_incentives', data.mechanic_incentives.filter((_, i) => i !== index));
    };

    const updateMechanicIncentive = (index, field, value) => {
        const next = [...data.mechanic_incentives];
        next[index][field] = value;
        setData('mechanic_incentives', next);
    };

    const priceChanged = isEdit && Number(data.price || 0) !== Number(service.price || 0);

    const submit = (confirmDuplicate = false) => {
        if (priceChanged && !data.audit_reason.trim()) {
            setError('audit_reason', 'Alasan wajib diisi bila harga diubah.');
            toast.error('Isi alasan perubahan harga terlebih dahulu');
            return;
        }
        clearErrors('audit_reason');
        const pendingTool = toolInput.trim();
        const pendingAlias = aliasInput.trim();

        transform((formData) => ({
            ...formData,
            confirm_duplicate: confirmDuplicate,
            aliases: pendingAlias && !formData.aliases.some((alias) => alias.toLowerCase() === pendingAlias.toLowerCase())
                ? [...formData.aliases, pendingAlias]
                : formData.aliases,
            required_tools: pendingTool && !formData.required_tools.includes(pendingTool)
                ? [...formData.required_tools, pendingTool]
                : formData.required_tools,
            // Tepat satu pemicu per aturan; nama pemicu hanya tampilan.
            price_adjustments: formData.price_adjustments
                .filter((item) => item.trigger_service_id || item.trigger_service_category_id)
                .map((item) => ({
                    trigger_service_id: item.trigger_service_id || null,
                    trigger_service_category_id: item.trigger_service_category_id || null,
                    discount_type: item.discount_type,
                    discount_value: item.discount_value,
                })),
            mechanic_incentives: formData.incentive_mode === 'by_mechanic'
                ? formData.mechanic_incentives.filter((item) => item.mechanic_id)
                : [],
        }));

        post(isEdit ? route('services.update', service.id) : route('services.store'), {
            preserveScroll: true,
            onSuccess: () => {
                setToolInput('');
                setAliasInput('');
                toast.success(isEdit ? 'Layanan berhasil diperbarui!' : 'Layanan berhasil ditambahkan!');
            },
            onError: async (formErrors) => {
                // Nama sama diperingatkan server; simpan ulang hanya
                // sesudah pengguna mengonfirmasi sadar.
                if (formErrors.duplicate_name && !confirmDuplicate) {
                    const ok = await confirmAction(formErrors.duplicate_name, {
                        title: 'Nama layanan sudah ada',
                        confirmText: 'Tetap Simpan',
                    });
                    if (ok) submit(true);
                    return;
                }
                toast.error(isEdit ? 'Gagal memperbarui layanan!' : 'Gagal menambahkan layanan!');
            },
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        submit(false);
    };

    const handleDelete = async () => {
        const reason = await confirmWithReason('Apakah Anda yakin ingin menghapus layanan ini?', { danger: true, confirmText: 'Ya, Hapus' });
        if (reason) {
            router.delete(route('services.destroy', service.id), {
                data: { audit_reason: reason },
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Layanan berhasil dihapus!');
                },
                onError: () => {
                    toast.error('Gagal menghapus layanan!');
                },
            });
        }
    };

    return (
        <>
            <Head title={isEdit ? 'Edit Layanan' : 'Tambah Layanan'} />

            <div className="mx-auto w-full max-w-4xl">
                    {/* Header */}
                    <div className="mb-6">
                        <Link
                            href={route('services.index')}
                            className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                        >
                            <IconArrowLeft size={20} />
                            <span>Kembali ke Layanan</span>
                        </Link>
                        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                            {isEdit ? 'Edit Layanan' : 'Tambah Layanan'}
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            {isEdit ? 'Perbarui harga, durasi, garansi, dan insentif layanan ini.' : 'Buat jasa baru yang dapat dipilih pada order layanan.'}
                        </p>
                    </div>

                    {/* Form Wrapper */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0 dark:border-slate-800">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Identitas Layanan</h2>
                            </div>
                            {/* Category & Name Row */}
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div>
                                    <label htmlFor="service_category_id" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Kategori Layanan <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <select
                                        id="service_category_id"
                                        value={data.service_category_id}
                                        onChange={(e) => setData('service_category_id', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.service_category_id
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                    >
                                        <option value="">Pilih kategori</option>
                                        {categories.map((category) => (
                                            <option key={category.id} value={category.id}>
                                                {category.name}
                                            </option>
                                        ))}
                                    </select>
                                    {errors.service_category_id && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.service_category_id}</p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nama Layanan <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        id="name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.name
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                        placeholder="Contoh: Ganti Oli Mesin"
                                    />
                                    {errors.name && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.name}</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div>
                                    <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Kode Layanan
                                    </label>
                                    <input
                                        type="text"
                                        id="code"
                                        value={data.code}
                                        onChange={(e) => setData('code', e.target.value.toUpperCase())}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${errors.code ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20' : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'} bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                        placeholder="Kosongkan untuk kode otomatis"
                                    />
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Isi manual bila mengikuti kode jasa SDMS.</p>
                                    {errors.code && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.code}</p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="alias" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Alias Nama Pasaran
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            id="alias"
                                            value={aliasInput}
                                            onChange={(e) => setAliasInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    addAlias();
                                                }
                                            }}
                                            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            placeholder="Contoh: servis ringan"
                                        />
                                        <button type="button" onClick={addAlias} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                            <IconPlus size={18} />
                                            <span className="hidden sm:inline">Tambah</span>
                                        </button>
                                    </div>
                                    {data.aliases.length > 0 ? (
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {data.aliases.map((alias, index) => (
                                                <span key={`${alias}-${index}`} className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                                                    {alias}
                                                    <button type="button" onClick={() => setData('aliases', data.aliases.filter((_, i) => i !== index))} className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label={`Hapus alias ${alias}`} title="Hapus alias">
                                                        <IconX size={14} />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Belum ada alias. Alias membantu kasir mencari dengan sebutan pelanggan.</p>
                                    )}
                                    {errors.aliases && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.aliases}</p>
                                    )}
                                </div>
                            </div>

                            {/* Description */}
                            <div>
                                <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Deskripsi
                                </label>
                                <textarea
                                    id="description"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    rows={3}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.description
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                    placeholder="Jelaskan cakupan layanan ini"
                                />
                                {errors.description && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.description}</p>
                                )}
                            </div>

                            <div className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0 dark:border-slate-800">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Harga dan Durasi</h2>
                            </div>
                            {/* Price & Duration Row */}
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div>
                                    <label htmlFor="price" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Harga (Rp) <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        id="price"
                                        value={data.price}
                                        onChange={(e) => setData('price', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.price
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                        placeholder="50000"
                                        min="0"
                                        step="1000"
                                    />
                                    {errors.price && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.price}</p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="duration" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Durasi (menit) <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        id="duration"
                                        value={data.duration}
                                        onChange={(e) => setData('duration', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.duration
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                        placeholder="30"
                                        min="1"
                                    />
                                    {errors.duration && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.duration}</p>
                                    )}
                                </div>
                            </div>

                            <div className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0 dark:border-slate-800">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Status dan Alat</h2>
                            </div>
                            {/* Tools & Status Row */}
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Alat yang Dibutuhkan
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={toolInput}
                                            onChange={(e) => setToolInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    addRequiredTool();
                                                }
                                            }}
                                            className={`min-h-11 flex-1 rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.required_tools
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                            placeholder="Contoh: Kunci pas"
                                        />
                                        <button
                                            type="button"
                                            onClick={addRequiredTool}
                                            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            <IconPlus size={18} />
                                            <span className="hidden sm:inline">Tambah</span>
                                        </button>
                                    </div>
                                    {data.required_tools.length > 0 ? (
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {data.required_tools.map((tool, index) => (
                                                <span
                                                    key={`${tool}-${index}`}
                                                    className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                                                >
                                                    {tool}
                                                    <button
                                                        type="button"
                                                        onClick={() => removeRequiredTool(index)}
                                                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                                        aria-label={`Hapus alat ${tool}`}
                                                        title="Hapus alat"
                                                    >
                                                        <IconX size={14} />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Belum ada alat ditambahkan.</p>
                                    )}
                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ketik nama alat lalu tekan Enter atau tombol Tambah.</p>
                                    {errors.required_tools && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.required_tools}</p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Status
                                    </label>
                                    <select
                                        id="status"
                                        value={data.status}
                                        onChange={(e) => setData('status', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.status
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                    >
                                        <option value="active">Aktif</option>
                                        <option value="inactive">Nonaktif</option>
                                    </select>
                                    {errors.status && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.status}</p>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pekerjaan Luar</h2>
                                <label className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                    <input
                                        type="checkbox"
                                        checked={data.is_external_work}
                                        onChange={(e) => setData('is_external_work', e.target.checked)}
                                        className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500"
                                    />
                                    <span>Pekerjaan luar (OPL)</span>
                                </label>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Dikerjakan tukang luar karena alat atau kemampuan bengkel belum ada. Durasi isi menit pelepasan dan pemasangan di bengkel saja. Biaya tukang dicatat per order.
                                </p>
                            </div>

                            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Kebijakan Garansi</h2>
                                <label className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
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
                                        className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500"
                                    />
                                    <span>Layanan ini memiliki garansi</span>
                                </label>

                                <div>
                                    <label htmlFor="warranty_duration_days" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Durasi Garansi (hari)
                                    </label>
                                    <input
                                        type="number"
                                        id="warranty_duration_days"
                                        value={data.warranty_duration_days}
                                        onChange={(e) => setData('warranty_duration_days', e.target.value)}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.warranty_duration_days
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 disabled:bg-slate-100 dark:bg-slate-950 dark:text-slate-50 dark:disabled:bg-slate-800`}
                                        placeholder="Contoh: 30"
                                        min="0"
                                        disabled={!data.has_warranty}
                                    />
                                    {errors.warranty_duration_days && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.warranty_duration_days}</p>
                                    )}
                                </div>

                                <div>
                                    <label htmlFor="warranty_terms" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Syarat Garansi
                                    </label>
                                    <textarea
                                        id="warranty_terms"
                                        value={data.warranty_terms}
                                        onChange={(e) => setData('warranty_terms', e.target.value)}
                                        rows={3}
                                        className={`w-full rounded-lg border px-3 py-2.5 text-sm shadow-xs transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${
 errors.warranty_terms
 ? 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/20'
 : 'border-slate-300 focus:border-primary-500 dark:border-slate-700'
 } bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50`}
                                        placeholder="Contoh: Garansi tidak berlaku untuk kerusakan akibat modifikasi tidak resmi."
                                    />
                                    {errors.warranty_terms && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.warranty_terms}</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div>
                                    <label htmlFor="incentive_mode" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Mode Insentif Mekanik
                                    </label>
                                    <select
                                        id="incentive_mode"
                                        value={data.incentive_mode}
                                        onChange={(e) => setData('incentive_mode', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="same">Sama untuk semua mekanik</option>
                                        <option value="by_mechanic">Berbeda per mekanik</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="default_incentive_percentage" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Persen Insentif Bawaan Jasa (%)
                                    </label>
                                    <input
                                        type="number"
                                        id="default_incentive_percentage"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={data.default_incentive_percentage}
                                        onChange={(e) => setData('default_incentive_percentage', e.target.value)}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                        placeholder="0"
                                        aria-describedby="default-incentive-help"
                                    />
                                    <p id="default-incentive-help" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                        Bila diisi lebih dari 0, persen bawaan jasa ini mengalahkan komisi mekanik untuk jasa ini, sebagai pengecualian yang disengaja. Isi 0 agar komisi mekanik yang berlaku. Persen khusus per mekanik di bawah tetap menang bila ada.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Aturan Potongan Otomatis</h2>
                                    <button type="button" onClick={addPriceAdjustment} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                        Tambah Aturan
                                    </button>
                                </div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Harga jasa ini yang dipotong, bukan harga pemicu. Pemicu bisa jasa tertentu atau jasa lain dari kategori/paket, di order yang sama. Bila beberapa aturan kena sekaligus, yang dipakai potongan terbesar saja, tidak ditumpuk, dan alasan di order menyebut aturan yang menang.
                                </p>
                                {data.price_adjustments.length === 0 && (
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada aturan. Tambahkan bila harga jasa ini ingin dipotong saat digabung jasa lain dalam satu order.</p>
                                )}
                                {data.price_adjustments.map((rule, index) => {
                                    const triggerMode = rule.trigger_mode || (rule.trigger_service_category_id ? 'category' : 'service');
                                    const outcome = rule.discount_type === 'percent' && Number(rule.discount_value) === 100
                                        ? 'free'
                                        : rule.discount_type;
                                    const ruleError = errors[`price_adjustments.${index}.trigger_service_id`]
                                        || errors[`price_adjustments.${index}.trigger_service_category_id`]
                                        || errors[`price_adjustments.${index}.discount_value`];
                                    return (
                                    <div key={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div role="group" aria-label="Jenis pemicu potongan" className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                                                {[['service', 'Jasa tertentu'], ['category', 'Kategori/paket']].map(([value, label]) => (
                                                    <button
                                                        key={value}
                                                        type="button"
                                                        aria-pressed={triggerMode === value}
                                                        onClick={() => updatePriceAdjustment(index, value === 'category'
                                                            ? { trigger_mode: 'category', trigger_service_id: '', trigger_service_name: '' }
                                                            : { trigger_mode: 'service', trigger_service_category_id: '', trigger_category_name: '' })}
                                                        className={`min-h-10 rounded-md px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500 ${triggerMode === value ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}
                                                    >
                                                        {label}
                                                    </button>
                                                ))}
                                            </div>
                                            <button type="button" onClick={() => removePriceAdjustment(index)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 focus:outline-hidden focus:ring-2 focus:ring-danger-500 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40">
                                                Hapus aturan
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                            <div>
                                                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                                    {triggerMode === 'category' ? 'Bila jasa lain dari kategori ini ada di order sama' : 'Bila jasa ini ada di order sama'}
                                                </span>
                                                {triggerMode === 'category' ? (
                                                    <select
                                                        aria-label="Kategori atau paket pemicu potongan"
                                                        value={rule.trigger_service_category_id || ''}
                                                        onChange={(e) => {
                                                            const category = categories.find((item) => String(item.id) === e.target.value);
                                                            updatePriceAdjustment(index, {
                                                                trigger_service_category_id: e.target.value,
                                                                trigger_category_name: category?.name || '',
                                                                trigger_service_id: '',
                                                                trigger_service_name: '',
                                                            });
                                                        }}
                                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                    >
                                                        <option value="">Pilih kategori/paket</option>
                                                        {rule.trigger_service_category_id && !categories.some((item) => String(item.id) === String(rule.trigger_service_category_id)) && (
                                                            <option value={rule.trigger_service_category_id}>{rule.trigger_category_name || 'Kategori pemicu terpilih'}</option>
                                                        )}
                                                        {categories.map((category) => (
                                                            <option key={category.id} value={category.id}>{category.name}</option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <TriggerServicePicker
                                                        rule={rule}
                                                        excludeId={service?.id}
                                                        onPick={(id, title) => updatePriceAdjustment(index, {
                                                            trigger_service_id: id,
                                                            trigger_service_name: title,
                                                            trigger_service_category_id: '',
                                                            trigger_category_name: '',
                                                        })}
                                                    />
                                                )}
                                                {triggerMode === 'category' && String(rule.trigger_service_category_id) === String(data.service_category_id) && rule.trigger_service_category_id && (
                                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Kategori sama dengan jasa ini: potongan hanya jalan bila ada jasa lain dari kategori ini, jasa ini tidak memicu dirinya sendiri.</p>
                                                )}
                                            </div>
                                            <div>
                                                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Harga jasa ini menjadi</span>
                                                <select
                                                    aria-label="Hasil potongan harga jasa ini"
                                                    value={outcome}
                                                    onChange={(e) => {
                                                        const value = e.target.value;
                                                        updatePriceAdjustment(index, value === 'free'
                                                            ? { discount_type: 'percent', discount_value: 100 }
                                                            : { discount_type: value, discount_value: outcome === 'free' ? 0 : rule.discount_value });
                                                    }}
                                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                >
                                                    <option value="fixed">Potong nominal (Rp)</option>
                                                    <option value="percent">Potong persen (%)</option>
                                                    <option value="fixed_price">Harga akhir khusus (Rp)</option>
                                                    <option value="free">Gratis</option>
                                                </select>
                                            </div>
                                            <div>
                                                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                                    {outcome === 'fixed_price' ? 'Harga akhir sebesar' : outcome === 'free' ? 'Potongan' : 'Sebesar'}
                                                </span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max={outcome === 'percent' || outcome === 'free' ? 100 : undefined}
                                                    step={outcome === 'percent' ? '0.01' : '1'}
                                                    value={rule.discount_value}
                                                    disabled={outcome === 'free'}
                                                    onChange={(e) => updatePriceAdjustment(index, { discount_value: e.target.value })}
                                                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:disabled:bg-slate-800"
                                                    aria-label={outcome === 'fixed_price' ? 'Harga akhir khusus jasa ini dalam rupiah' : 'Nilai potongan harga jasa ini'}
                                                    placeholder={outcome === 'fixed_price' ? 'Contoh: 5000' : 'Nilai potongan'}
                                                />
                                                {outcome === 'fixed_price' && (
                                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Harga akhir di atas harga dasar tidak menaikkan harga; potongannya nol.</p>
                                                )}
                                            </div>
                                        </div>
                                        {ruleError && <p role="alert" className="text-xs text-danger-600 dark:text-danger-400">{ruleError}</p>}
                                    </div>
                                    );
                                })}
                            </div>

                            {data.incentive_mode === 'by_mechanic' && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Insentif Per Mekanik (%)</h2>
                                        <button type="button" onClick={addMechanicIncentive} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Tambah Mekanik
                                        </button>
                                    </div>
                                    {data.mechanic_incentives.length === 0 && (
                                        <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada insentif khusus per mekanik.</p>
                                    )}
                                    {data.mechanic_incentives.map((rule, index) => (
                                        <div key={index} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                                            <select
                                                value={rule.mechanic_id}
                                                onChange={(e) => updateMechanicIncentive(index, 'mechanic_id', e.target.value)}
                                                className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                            >
                                                <option value="">Pilih mekanik</option>
                                                {mechanics.map((mechanic) => (
                                                    <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>
                                                ))}
                                            </select>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="0.01"
                                                value={rule.incentive_percentage}
                                                onChange={(e) => updateMechanicIncentive(index, 'incentive_percentage', e.target.value)}
                                                className="h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                aria-label="Persen insentif mekanik"
                                            placeholder="Persen"
                                            />
                                            <button type="button" onClick={() => removeMechanicIncentive(index)} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40">
                                                Hapus
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <ServiceCatalogFields data={data} setData={setData} errors={errors} initialTypes={service?.vehicle_types || []} initialPrices={service?.vehicle_prices || []} />

                            {isEdit && (
                                <AuditReasonField
                                    value={data.audit_reason}
                                    onChange={(e) => setData('audit_reason', e.target.value)}
                                    errors={errors.audit_reason}
                                    required={priceChanged}
                                    label="Alasan perubahan harga"
                                    hint={priceChanged
                                        ? 'Harga berubah, alasan wajib diisi dan tercatat di audit log.'
                                        : 'Hanya wajib bila harga jasa diubah.'}
                                    placeholder="Contoh: Penyesuaian tarif berkala bengkel"
                                />
                            )}

                            {/* Buttons */}
                            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white sm:order-2"
                                >
                                    <IconDeviceFloppy size={20} />
                                    {processing ? 'Menyimpan...' : 'Simpan'}
                                </button>
                                <Link
                                    href={route('services.index')}
                                    className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:order-1"
                                >
                                    Batal
                                </Link>
                                {isEdit && (<button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={processing}
                                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-danger-600 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-danger-700 disabled:cursor-not-allowed disabled:opacity-50 sm:order-3 sm:ml-auto"
                                >
                                    <IconTrash size={18} />
                                    Hapus Layanan
                                </button>)}
                            </div>
                        </form>
                    </div>
            </div>
        </>
    );
}
export default ServiceForm;
