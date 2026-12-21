import React, { useState, useEffect } from 'react';
import { useForm, useHttp } from '@inertiajs/react';
import {
    IconX,
    IconCar,
    IconLoader2,
    IconCheck,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import Modal from '@/Components/Dashboard/Modal';

const serverMessage = (err) => {
    try { return JSON.parse(err.response?.data || '{}').message; } catch { return null; }
};

export default function QuickCreateVehicleModal({ isOpen, onClose, initialPlateNumber = '', initialCustomerId = null, customers = [], onSuccess }) {
    const searchHttp = useHttp({});
    const vehicleHttp = useHttp({});
    const customerHttp = useHttp({});
    const { data, setData, processing, errors, reset } = useForm({
        plate_number: initialPlateNumber,
        vehicle_type_id: '',
        brand: '',
        model: '',
        year: '',
        color: '',
        customer_id: initialCustomerId || '',
        engine_type: '',
        transmission_type: '',
        cylinder_volume: '',
        chassis_number: '',
        engine_number: '',
        manufacture_year: '',
        registration_number: '',
        registration_date: '',
        stnk_expiry_date: '',
        previous_owner: '',
        notes: '',
    });

    // Local state untuk customers agar bisa update tanpa reload
    const [localCustomers, setLocalCustomers] = useState(customers);
    const [showCreateCustomer, setShowCreateCustomer] = useState(false);
    const [newCustomerData, setNewCustomerData] = useState({
        name: '',
        phone: '',
        identity_type: '',
        identity_number: '',
        email: '',
    });
    const [creatingCustomer, setCreatingCustomer] = useState(false);
    // Pencarian master tipe motor lintas merek; merek lain tetap bisa
    // diisi manual di bawah bila tipenya belum tercatat.
    const [typeSearch, setTypeSearch] = useState('');
    const [typeResults, setTypeResults] = useState([]);
    const [selectedType, setSelectedType] = useState(null);

    useEffect(() => {
        const keyword = typeSearch.trim();
        if (keyword.length < 2 || selectedType) {
            setTypeResults([]);
            return undefined;
        }
        let cancelled = false;
        const timer = window.setTimeout(async () => {
            try {
                const params = new URLSearchParams({ q: keyword, limit: '20' });
                const response = await searchHttp.get(`${route('catalog.search.vehicle-types')}?${params}`);
                if (!cancelled) setTypeResults(response?.data || []);
            } catch {
                if (!cancelled) setTypeResults([]);
            }
        }, 300);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            searchHttp.cancel();
        };
    }, [typeSearch, selectedType]);

    const pickVehicleType = (type) => {
        setSelectedType(type);
        setTypeSearch(type.label);
        setTypeResults([]);
        setData((prev) => ({
            ...prev,
            vehicle_type_id: type.id,
            brand: type.brand,
            model: [type.model, type.variant].filter(Boolean).join(' '),
        }));
    };
    const [customerErrors, setCustomerErrors] = useState({});

    // Sync local customers dengan props saat berubah
    useEffect(() => {
        setLocalCustomers(customers);
    }, [customers]);

    useEffect(() => {
        if (initialCustomerId) {
            setData('customer_id', initialCustomerId);
        }
    }, [initialCustomerId]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            vehicleHttp.transform(() => data);
            let validationErrors = null;
            const result = await vehicleHttp.post(route('vehicles.store'), {
                onError: (errors) => { validationErrors = errors; },
            });
            if (validationErrors) {
                Object.entries(validationErrors).forEach(([field, messages]) => {
                    const message = Array.isArray(messages) ? messages[0] : messages;
                    toast.error(`${field}: ${message}`);
                });
                return;
            }

            // Success. Endpoint membalas { success, message, data }.
            const vehicle = result.data ?? result.vehicle;
            toast.success(result.message || 'Kendaraan berhasil ditambahkan!');
            if (onSuccess && vehicle?.id) {
                onSuccess(vehicle);
            }
            reset();
            onClose();
        } catch (error) {
            console.error('Error:', error);

            toast.error(serverMessage(error) || 'Gagal menambahkan kendaraan!');
        }
    };

    const handleCreateCustomer = async () => {
        if (!newCustomerData.name.trim()) {
            setCustomerErrors({ name: 'Nama pelanggan harus diisi' });
            return;
        }
        if (!newCustomerData.phone.trim()) {
            setCustomerErrors({ phone: 'Nomor telepon harus diisi' });
            return;
        }

        setCustomerErrors({});
        setCreatingCustomer(true);

        try {
            customerHttp.transform(() => newCustomerData);
            let validationErrors = null;
            const result = await customerHttp.post(route('customers.storeAjax'), {
                onError: (errors) => { validationErrors = errors; },
            });
            if (validationErrors) {
                setCustomerErrors(validationErrors);
                toast.error('Gagal membuat pelanggan');
                return;
            }

            toast.success(result.message || 'Pelanggan berhasil dibuat');

            // Update local customers array (real-time tanpa reload)
            setLocalCustomers(prev => {
                if (prev.some((customer) => customer.id === result.customer.id)) {
                    return prev;
                }

                return [...prev, result.customer];
            });

            // Set customer_id dengan ID pelanggan baru
            setData('customer_id', result.customer.id);
            setShowCreateCustomer(false);
            setNewCustomerData({ name: '', phone: '', identity_type: '', identity_number: '', email: '' });
            setCustomerErrors({});
        } catch (error) {
            console.error('Error creating customer:', error);

            const message = serverMessage(error) || 'Gagal membuat pelanggan';
            toast.error(message);
            setCustomerErrors({ general: message });
        } finally {
            setCreatingCustomer(false);
        }
    };

    const handleClose = () => {
        reset();
        onClose();
    };

    return (
        <Modal show={isOpen} onClose={handleClose} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-visible">
            <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl overflow-hidden flex flex-col">
                {/* Header */}
                <div className="border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-slate-900 dark:text-slate-50">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                            <IconCar size={20} />
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg">
                                Tambah Kendaraan
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Daftarkan kendaraan baru
                            </p>
                        </div>
                    </div>
                    <button aria-label="Tutup"
                        onClick={handleClose}
                        className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50"
                    >
                        <IconX size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex flex-col h-[calc(100vh-200px)]">
                    {/* Fixed Customer Selection - Outside Scrollable Area */}
                    <div className="px-6 pt-6 pb-3 border-b border-slate-200 dark:border-slate-700 shrink-0">
                        {!showCreateCustomer ? (
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Pemilik Kendaraan <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setShowCreateCustomer(true)}
                                        className="text-xs px-3 py-1 rounded-lg bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 hover:bg-primary-200 dark:hover:bg-primary-900/50 transition-colors"
                                    >
                                        + Buat Baru
                                    </button>
                                </div>
                                <select
                                    value={data.customer_id}
                                    onChange={(e) => setData('customer_id', e.target.value)}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.customer_id
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                    required
                                >
                                    <option value="">-- Pilih Pelanggan --</option>
                                    {localCustomers && localCustomers.length > 0 && localCustomers.map((customer) => (
                                        <option key={customer.id} value={customer.id}>
                                            {customer.name} ({customer.phone || '-'})
                                        </option>
                                    ))}
                                </select>
                                {errors.customer_id && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.customer_id}</p>
                                )}
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    {localCustomers && localCustomers.length > 0
                                        ? `${localCustomers.length} pelanggan tersedia`
                                        : 'Tidak ada pelanggan - gunakan tombol Buat Baru'}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Pelanggan Baru</h4>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowCreateCustomer(false);
                                            setCustomerErrors({});
                                        }}
                                        className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                                    >

                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Tipe Identitas
                                        </label>
                                        <select
                                            value={newCustomerData.identity_type}
                                            onChange={(e) => setNewCustomerData((prev) => ({ ...prev, identity_type: e.target.value }))}
                                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                        >
                                            <option value="">Pilih tipe identitas</option>
                                            <option value="KTP">KTP</option>
                                            <option value="SIM">SIM</option>
                                            <option value="Passport">Passport</option>
                                        </select>
                                        {customerErrors.identity_type && <p className="mt-1 text-xs text-danger-500">{customerErrors.identity_type}</p>}
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Nomor Identitas
                                        </label>
                                        <input
                                            type="text"
                                            value={newCustomerData.identity_number}
                                            onChange={(e) => setNewCustomerData((prev) => ({ ...prev, identity_number: e.target.value }))}
                                            placeholder="Nomor KTP / SIM / Passport"
                                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                        />
                                        {customerErrors.identity_number && <p className="mt-1 text-xs text-danger-500">{customerErrors.identity_number}</p>}
                                    </div>
                                        Kembali
                                    </button>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                                        Nama <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={newCustomerData.name}
                                        onChange={(e) => setNewCustomerData({ ...newCustomerData, name: e.target.value })}
                                        placeholder="Nama lengkap"
                                        className={`w-full h-10 px-3 rounded-lg border ${
                                            customerErrors.name ? 'border-danger-500' : 'border-slate-200 dark:border-slate-600'
                                        } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-primary-500 transition-colors text-sm`}
                                    />
                                    {customerErrors.name && <p className="text-xs text-danger-600 dark:text-danger-400 mt-1">{customerErrors.name}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                                        No. Telepon <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="tel"
                                        value={newCustomerData.phone}
                                        onChange={(e) => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
                                        placeholder="081234567890"
                                        className={`w-full h-10 px-3 rounded-lg border ${
                                            customerErrors.phone ? 'border-danger-500' : 'border-slate-200 dark:border-slate-600'
                                        } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-primary-500 transition-colors text-sm`}
                                    />
                                    {customerErrors.phone && (
                                        <p className="text-xs text-danger-600 dark:text-danger-400 mt-1">
                                            {Array.isArray(customerErrors.phone) ? customerErrors.phone[0] : customerErrors.phone}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                                        Email
                                    </label>
                                    <input
                                        type="email"
                                        value={newCustomerData.email}
                                        onChange={(e) => setNewCustomerData({ ...newCustomerData, email: e.target.value })}
                                        placeholder="email@example.com"
                                        className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-primary-500 transition-colors text-sm"
                                    />
                                </div>
                                {customerErrors.general && (
                                    <div className="text-xs text-danger-600 dark:text-danger-400 bg-danger-50 dark:bg-danger-900/20 p-2 rounded-sm">
                                        {customerErrors.general}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={handleCreateCustomer}
                                    disabled={creatingCustomer}
                                    className="w-full h-10 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white disabled:opacity-50 rounded-lg font-medium text-sm transition-colors"
                                >
                                    {creatingCustomer ? 'Membuat...' : 'Buat Pelanggan'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Scrollable Content */}
                    <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                    {/* Informasi Dasar Section */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <div className="w-2 h-2 rounded-full bg-primary-500"></div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Informasi Dasar
                            </h4>
                        </div>

                        {/* Plate Number */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Nomor Plat <span className="text-danger-600 dark:text-danger-400">*</span>
                            </label>
                            <input
                                type="text"
                                name="plate_number"
                                value={data.plate_number}
                                onChange={(e) => {
                                    const sanitized = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
                                    setData('plate_number', sanitized);
                                }}
                                placeholder="B1234XYZ"
                                maxLength={20}
                                className={`w-full h-11 px-4 rounded-lg border ${
                                    errors.plate_number
                                        ? 'border-danger-500 focus:ring-danger-500/20'
                                        : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors font-mono text-lg tracking-wider`}
                                required
                            />
                            {errors.plate_number ? (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.plate_number}</p>
                            ) : (
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    Hanya huruf dan angka (tanpa spasi)
                                </p>
                            )}
                        </div>

                        {/* Master tipe motor, pilihan; manual tetap bisa */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5" htmlFor="vehicle-type-search">
                                Tipe Motor dari Master (boleh dikosongkan)
                            </label>
                            <input
                                id="vehicle-type-search"
                                type="search"
                                value={typeSearch}
                                onChange={(e) => {
                                    setTypeSearch(e.target.value);
                                    setSelectedType(null);
                                    setData('vehicle_type_id', '');
                                }}
                                placeholder="Cari merek, model, atau varian..."
                                className="w-full h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                            />
                            {typeResults.length > 0 && (
                                <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-800" aria-label="Hasil pencarian tipe motor">
                                    {typeResults.map((type) => (
                                        <li key={type.id}>
                                            <button
                                                type="button"
                                                onClick={() => pickVehicleType(type)}
                                                className="flex min-h-10 w-full items-center px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-200 dark:hover:bg-slate-700"
                                            >
                                                {type.label}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {selectedType
                                    ? 'Tipe terpilih dipakai untuk saringan katalog dan harga jasa.'
                                    : 'Belum ada di master? Isi merek dan model manual di bawah, termasuk merek lain.'}
                            </p>
                        </div>

                        {/* Brand & Model Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Merek <span className="text-danger-600 dark:text-danger-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    name="brand"
                                    value={data.brand}
                                    onChange={(e) => { setData('brand', e.target.value); setData('vehicle_type_id', ''); setSelectedType(null); }}
                                    placeholder="Honda, Yamaha, Suzuki..."
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.brand
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                    required
                                />
                                {errors.brand && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.brand}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Model <span className="text-danger-600 dark:text-danger-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    name="model"
                                    value={data.model}
                                    onChange={(e) => { setData('model', e.target.value); setData('vehicle_type_id', ''); setSelectedType(null); }}
                                    placeholder="Vario, Beat, Scoopy..."
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.model
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                    required
                                />
                                {errors.model && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.model}</p>
                                )}
                            </div>
                        </div>

                        {/* Year & Color Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tahun
                                </label>
                                <input
                                    type="number"
                                    name="year"
                                    value={data.year}
                                    onChange={(e) => setData('year', e.target.value)}
                                    placeholder="2024"
                                    min="1900"
                                    max={new Date().getFullYear() + 1}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.year
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.year && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.year}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Warna
                                </label>
                                <input
                                    type="text"
                                    name="color"
                                    value={data.color}
                                    onChange={(e) => setData('color', e.target.value)}
                                    placeholder="Merah, Hitam, Putih..."
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.color
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.color && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.color}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Spesifikasi Teknis Section */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <div className="w-2 h-2 rounded-full bg-success-500"></div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Spesifikasi Teknis
                            </h4>
                        </div>

                        {/* Engine Type & Transmission Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tipe Mesin
                                </label>
                                <input
                                    type="text"
                                    name="engine_type"
                                    value={data.engine_type}
                                    onChange={(e) => setData('engine_type', e.target.value)}
                                    placeholder="4-Stroke, 2-Stroke..."
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.engine_type
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.engine_type && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.engine_type}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tipe Transmisi
                                </label>
                                <select
                                    name="transmission_type"
                                    value={data.transmission_type}
                                    onChange={(e) => setData('transmission_type', e.target.value)}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.transmission_type
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                >
                                    <option value="">Pilih Transmisi</option>
                                    <option value="manual">Manual</option>
                                    <option value="automatic">Automatic</option>
                                    <option value="semi-automatic">Semi-Automatic</option>
                                </select>
                                {errors.transmission_type && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.transmission_type}</p>
                                )}
                            </div>
                        </div>

                        {/* Cylinder Volume */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Kapasitas Mesin (cc)
                            </label>
                            <input
                                type="number"
                                name="cylinder_volume"
                                value={data.cylinder_volume}
                                onChange={(e) => setData('cylinder_volume', e.target.value)}
                                placeholder="150"
                                min="50"
                                className={`w-full h-11 px-4 rounded-lg border ${
                                    errors.cylinder_volume
                                        ? 'border-danger-500 focus:ring-danger-500/20'
                                        : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                            />
                            {errors.cylinder_volume && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.cylinder_volume}</p>
                            )}
                        </div>
                    </div>

                    {/* Data STNK Section */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <div className="w-2 h-2 rounded-full bg-warning-500"></div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Data STNK
                            </h4>
                        </div>

                        {/* Chassis Number & Engine Number Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Nomor Rangka (VIN)
                                </label>
                                <input
                                    type="text"
                                    name="chassis_number"
                                    value={data.chassis_number}
                                    onChange={(e) => setData('chassis_number', e.target.value)}
                                    placeholder="Nomor rangka kendaraan"
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.chassis_number
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.chassis_number && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.chassis_number}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Nomor Mesin
                                </label>
                                <input
                                    type="text"
                                    name="engine_number"
                                    value={data.engine_number}
                                    onChange={(e) => setData('engine_number', e.target.value)}
                                    placeholder="Nomor mesin kendaraan"
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.engine_number
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.engine_number && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.engine_number}</p>
                                )}
                            </div>
                        </div>

                        {/* Manufacture Year & Registration Number Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tahun Pembuatan
                                </label>
                                <input
                                    type="number"
                                    name="manufacture_year"
                                    value={data.manufacture_year}
                                    onChange={(e) => setData('manufacture_year', e.target.value)}
                                    placeholder="2024"
                                    min="1900"
                                    max={new Date().getFullYear()}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.manufacture_year
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.manufacture_year && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.manufacture_year}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Nomor Pendaftaran
                                </label>
                                <input
                                    type="text"
                                    name="registration_number"
                                    value={data.registration_number}
                                    onChange={(e) => setData('registration_number', e.target.value)}
                                    placeholder="Nomor STNK"
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.registration_number
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.registration_number && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.registration_number}</p>
                                )}
                            </div>
                        </div>

                        {/* Registration Date & STNK Expiry Date Row */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tanggal Pendaftaran
                                </label>
                                <input
                                    type="date"
                                    name="registration_date"
                                    value={data.registration_date}
                                    onChange={(e) => setData('registration_date', e.target.value)}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.registration_date
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.registration_date && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.registration_date}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    Tanggal Kadaluarsa STNK
                                </label>
                                <input
                                    type="date"
                                    name="stnk_expiry_date"
                                    value={data.stnk_expiry_date}
                                    onChange={(e) => setData('stnk_expiry_date', e.target.value)}
                                    className={`w-full h-11 px-4 rounded-lg border ${
                                        errors.stnk_expiry_date
                                            ? 'border-danger-500 focus:ring-danger-500/20'
                                            : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                    } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                                />
                                {errors.stnk_expiry_date && (
                                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.stnk_expiry_date}</p>
                                )}
                            </div>
                        </div>

                        {/* Previous Owner */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Pemilik Sebelumnya
                            </label>
                            <input
                                type="text"
                                name="previous_owner"
                                value={data.previous_owner}
                                onChange={(e) => setData('previous_owner', e.target.value)}
                                placeholder="Nama pemilik sebelumnya (jika ada)"
                                className={`w-full h-11 px-4 rounded-lg border ${
                                    errors.previous_owner
                                        ? 'border-danger-500 focus:ring-danger-500/20'
                                        : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors`}
                            />
                            {errors.previous_owner && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.previous_owner}</p>
                            )}
                        </div>
                    </div>

                    {/* Catatan Section */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <div className="w-2 h-2 rounded-full bg-primary-500"></div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                Catatan Tambahan
                            </h4>
                        </div>

                        {/* Notes */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                Catatan
                            </label>
                            <textarea
                                name="notes"
                                value={data.notes}
                                onChange={(e) => setData('notes', e.target.value)}
                                placeholder="Catatan tambahan tentang kendaraan..."
                                rows={3}
                                className={`w-full px-4 py-3 rounded-lg border ${
                                    errors.notes
                                        ? 'border-danger-500 focus:ring-danger-500/20'
                                        : 'border-slate-200 dark:border-slate-700 focus:ring-primary-500/20'
                                } bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:ring-4 focus:border-primary-500 transition-colors resize-none`}
                            />
                            {errors.notes && (
                                <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.notes}</p>
                            )}
                        </div>
                    </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 p-6 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="flex-1 h-11 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="flex-1 h-11 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                        >
                            {processing ? (
                                <>
                                    <IconLoader2
                                        size={18}
                                        className="animate-spin"
                                    />
                                    Menyimpan...
                                </>
                            ) : (
                                <>
                                    <IconCheck size={18} />
                                    Simpan
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
