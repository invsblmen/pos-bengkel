import React, { useState } from 'react';
import { extractDateFromISO } from '@/Utils/datetime';
import { Head, useForm, Link } from '@inertiajs/react';
import PartySearchPicker from '@/Components/Dashboard/PartySearchPicker';
import AddCustomerModal from '@/Components/POS/AddCustomerModal';
import VehicleTypePicker from '@/Components/Dashboard/VehicleTypePicker';
import {
    IconArrowLeft,
    IconDeviceFloppy,
    IconCar,
    IconEngine,
    IconInfoCircle,
    IconLicense,
    IconNote,
    IconX,
    IconPlus
} from '@tabler/icons-react';
import toast from 'react-hot-toast';

export default function Edit({ vehicle, customers }) {
    // Pemilik dicari ke server berbatas; props hanya pemilik terpilih.
    const [selectedOwner, setSelectedOwner] = useState(customers?.[0] || null);
    const [showAddCustomer, setShowAddCustomer] = useState(false);

    // Helper to extract numeric value from cylinder volume (e.g., "150cc" -> "150")
    const cleanCylinderVolume = (value) => {
        if (!value) return '';
        const numericValue = String(value).replace(/[^\d]/g, '');
        return numericValue || '';
    };

    const { data, setData, put, processing, errors } = useForm({
        customer_id: vehicle.customer_id || '',
        plate_number: vehicle.plate_number || '',
        brand: vehicle.brand || '',
        model: vehicle.model || '',
        vehicle_type_id: vehicle.vehicle_type_id || '',
        year: vehicle.year || '',
        color: vehicle.color || '',
        engine_type: vehicle.engine_type || '',
        transmission_type: vehicle.transmission_type || '',
        cylinder_volume: cleanCylinderVolume(vehicle.cylinder_volume),
        features: Array.isArray(vehicle.features) ? vehicle.features : [],
        notes: vehicle.notes || '',
        // STNK fields
        chassis_number: vehicle.chassis_number || '',
        engine_number: vehicle.engine_number || '',
        manufacture_year: vehicle.manufacture_year || '',
        registration_number: vehicle.registration_number || '',
        registration_date: extractDateFromISO(vehicle.registration_date) || '',
        stnk_expiry_date: extractDateFromISO(vehicle.stnk_expiry_date) || '',
        previous_owner: vehicle.previous_owner || '',
    });

    const [featureInput, setFeatureInput] = useState('');
    const [selectedVehicleType, setSelectedVehicleType] = useState(vehicle.vehicle_type ? [vehicle.vehicle_type] : []);

    const addFeature = () => {
        if (featureInput.trim()) {
            setData('features', [...data.features, featureInput.trim()]);
            setFeatureInput('');
        }
    };

    const removeFeature = (index) => {
        setData('features', data.features.filter((_, i) => i !== index));
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        put(route('vehicles.update', vehicle.id), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Kendaraan berhasil diperbarui!');
            },
            onError: () => {
                toast.error('Gagal memperbarui kendaraan!');
            },
        });
    };

    return (
        <>
            <Head title="Edit Kendaraan" />

            <div className="mx-auto w-full max-w-4xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                <IconCar size={20} aria-hidden="true" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    Edit Kendaraan
                                </h1>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                    Perbarui data kendaraan {vehicle.plate_number}
                                </p>
                            </div>
                        </div>
                        <Link
                            href={route('vehicles.index')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <IconArrowLeft size={18} />
                            Kembali
                        </Link>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Informasi Dasar */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconInfoCircle size={20} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        Informasi Dasar
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Data utama kendaraan
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid gap-6 md:grid-cols-2">
                                {/* Customer */}
                                <div className="md:col-span-2">
                                    <PartySearchPicker
                                        label="Pemilik Kendaraan"
                                        routeName="customers.search"
                                        selected={selectedOwner}
                                        onSelect={(customer) => { setSelectedOwner(customer); setData('customer_id', customer?.id || ''); }}
                                        placeholder="Cari nama atau telepon pelanggan"
                                        error={errors?.customer_id}
                                        onAddNew={() => setShowAddCustomer(true)}
                                        addLabel="Tambah pelanggan baru"
                                    />
                                    <AddCustomerModal
                                        isOpen={showAddCustomer}
                                        onClose={() => setShowAddCustomer(false)}
                                        onSuccess={(newCustomer) => { setSelectedOwner(newCustomer); setData('customer_id', newCustomer.id); setShowAddCustomer(false); }}
                                    />
                                </div>

                                {/* Plate Number */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nomor Plat <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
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
 : 'border-slate-300 dark:border-slate-700 focus:ring-primary-500/25'
 } bg-white text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:border-primary-500 transition-colors font-mono text-base tracking-wider dark:bg-slate-950 dark:text-slate-50`}
                                        required
                                    />
                                    {errors.plate_number ? (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.plate_number}</p>
                                    ) : (
                                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                            Hanya huruf dan angka (tanpa spasi)
                                        </p>
                                    )}
                                </div>

                                {/* Brand */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Merek <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={data.brand}
                                        onChange={(e) => setData('brand', e.target.value)}
                                        placeholder="Contoh: Honda"
                                        className={`w-full h-11 px-4 rounded-lg border ${
 errors.brand
 ? 'border-danger-500'
 : 'border-slate-300 dark:border-slate-700'
 } bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50`}
                                        required
                                    />
                                    {errors.brand && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.brand}</p>
                                    )}
                                </div>

                                {/* Model */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Model <span className="text-danger-600 dark:text-danger-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={data.model}
                                        onChange={(e) => setData('model', e.target.value)}
                                        placeholder="Contoh: Vario"
                                        className={`w-full h-11 px-4 rounded-lg border ${
 errors.model
 ? 'border-danger-500'
 : 'border-slate-300 dark:border-slate-700'
 } bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50`}
                                        required
                                    />
                                    {errors.model && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.model}</p>
                                    )}
                                </div>

                                {/* Year */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tahun
                                    </label>
                                    <input
                                        type="number"
                                        value={data.year}
                                        onChange={(e) => setData('year', e.target.value)}
                                        placeholder="2024"
                                        min="1900"
                                        max={new Date().getFullYear() + 1}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.year && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.year}</p>
                                    )}
                                </div>

                                {/* Color */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Warna
                                    </label>
                                    <input
                                        type="text"
                                        value={data.color}
                                        onChange={(e) => setData('color', e.target.value)}
                                        placeholder="Contoh: Hitam"
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.color && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.color}</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Spesifikasi Teknis */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconEngine size={20} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        Spesifikasi Teknis
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Detail mesin dan transmisi
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid gap-6 md:grid-cols-3">
                            {/* Engine Type */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Tipe Mesin
                                </label>
                                <input
                                    type="text"
                                    value={data.engine_type}
                                    onChange={(e) => setData('engine_type', e.target.value)}
                                    placeholder="Contoh: 4-tak"
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                />
                                {errors.engine_type && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.engine_type}</p>
                                )}
                            </div>

                            {/* Transmission Type */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Tipe Transmisi
                                </label>
                                <select
                                    value={data.transmission_type}
                                    onChange={(e) => setData('transmission_type', e.target.value)}
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                >
                                    <option value="">Pilih transmisi</option>
                                    <option value="manual">Manual</option>
                                    <option value="automatic">Otomatis</option>
                                    <option value="semi-automatic">Semi-otomatis</option>
                                </select>
                                {errors.transmission_type && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.transmission_type}</p>
                                )}
                            </div>

                            {/* Cylinder Volume */}
                            <div>
                                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Kapasitas Mesin (cc)
                                </label>
                                <input
                                    type="number"
                                    value={data.cylinder_volume}
                                    onChange={(e) => setData('cylinder_volume', e.target.value)}
                                    placeholder="150"
                                    min="50"
                                    className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                />
                                {errors.cylinder_volume && (
                                    <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.cylinder_volume}</p>
                                )}
                            </div>
                            </div>
                        </div>
                    </div>

                    {/* Data STNK */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconLicense size={20} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        Data STNK
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Surat Tanda Nomor Kendaraan
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid gap-6 md:grid-cols-2">
                            {/* Chassis Number */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nomor Rangka (VIN)
                                    </label>
                                    <input
                                        type="text"
                                        value={data.chassis_number}
                                        onChange={(e) => setData('chassis_number', e.target.value)}
                                        placeholder="Nomor rangka kendaraan"
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.chassis_number && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.chassis_number}</p>
                                    )}
                                </div>

                                {/* Engine Number */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nomor Mesin
                                    </label>
                                    <input
                                        type="text"
                                        value={data.engine_number}
                                        onChange={(e) => setData('engine_number', e.target.value)}
                                        placeholder="Nomor mesin kendaraan"
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.engine_number && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.engine_number}</p>
                                    )}
                                </div>

                                {/* Manufacture Year */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tahun Pembuatan
                                    </label>
                                    <input
                                        type="number"
                                        value={data.manufacture_year}
                                        onChange={(e) => setData('manufacture_year', e.target.value)}
                                        placeholder="2024"
                                        min="1900"
                                        max={new Date().getFullYear()}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.manufacture_year && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.manufacture_year}</p>
                                    )}
                                </div>

                                {/* Registration Number */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Nomor Registrasi
                                    </label>
                                    <input
                                        type="text"
                                        value={data.registration_number}
                                        onChange={(e) => setData('registration_number', e.target.value)}
                                        placeholder="Nomor registrasi STNK"
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.registration_number && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.registration_number}</p>
                                    )}
                                </div>

                                {/* Registration Date */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tanggal Registrasi
                                    </label>
                                    <input
                                        type="date"
                                        value={data.registration_date}
                                        onChange={(e) => setData('registration_date', e.target.value)}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.registration_date && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.registration_date}</p>
                                    )}
                                </div>

                                {/* STNK Expiry Date */}
                                <div>
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Tanggal Berakhir STNK
                                    </label>
                                    <input
                                        type="date"
                                        value={data.stnk_expiry_date}
                                        onChange={(e) => setData('stnk_expiry_date', e.target.value)}
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.stnk_expiry_date && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.stnk_expiry_date}</p>
                                    )}
                                </div>

                                {/* Previous Owner */}
                                <div className="md:col-span-2">
                                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                        Pemilik Sebelumnya
                                    </label>
                                    <input
                                        type="text"
                                        value={data.previous_owner}
                                        onChange={(e) => setData('previous_owner', e.target.value)}
                                        placeholder="Nama pemilik sebelumnya (opsional)"
                                        className="w-full h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                    />
                                    {errors.previous_owner && (
                                        <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.previous_owner}</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Features */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconInfoCircle size={20} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        Fitur & Kondisi Kendaraan
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Tambahkan fitur atau kondisi khusus kendaraan
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="flex gap-2 mb-4">
                                <input
                                    type="text"
                                    value={featureInput}
                                    onChange={(e) => setFeatureInput(e.target.value)}
                                    onKeyPress={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addFeature();
                                        }
                                    }}
                                    aria-label="Fitur atau kondisi kendaraan"
                                    placeholder="Contoh: ABS, smart key, lampu LED"
                                    className="flex-1 h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50"
                                />
                                <button
                                    type="button"
                                    onClick={addFeature}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                >
                                    <IconPlus size={18} />
                                    <span className="hidden sm:inline">Tambah</span>
                                </button>
                            </div>

                            {/* Features Tags */}
                            {data.features.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    {data.features.map((feature, index) => (
                                        <div
                                            key={index}
                                            className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                                        >
                                            <span className="text-sm font-medium">{feature}</span>
                                            <button
                                                type="button"
                                                onClick={() => removeFeature(index)}
                                                aria-label={`Hapus fitur ${feature}`}
                                                title="Hapus fitur"
                                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                            >
                                                <IconX size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {data.features.length === 0 && (
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Belum ada fitur ditambahkan
                                </p>
                            )}

                            {errors.features && (
                                <p className="mt-2 text-xs text-danger-600 dark:text-danger-400">{errors.features}</p>
                            )}
                        </div>
                    </div>

                    {/* Notes */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                    <IconNote size={20} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                        Catatan Tambahan
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Informasi tambahan kendaraan
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <textarea
                                value={data.notes}
                                onChange={(e) => setData('notes', e.target.value)}
                                rows="4"
                                aria-label="Catatan tambahan kendaraan"
                                placeholder="Contoh: ban belakang baru diganti"
                                className="w-full px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white text-sm text-slate-900 shadow-xs focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 focus:border-primary-500 transition-colors dark:bg-slate-950 dark:text-slate-50 resize-none"
                            />
                            {errors.notes && (
                                <p className="mt-1.5 text-xs text-danger-600 dark:text-danger-400">{errors.notes}</p>
                            )}
                        </div>
                    </div>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900" aria-label="Tipe motor kendaraan">
                        <VehicleTypePicker
                            selected={selectedVehicleType}
                            multiple={false}
                            label="Tipe motor dari master (boleh kosong)"
                            hint="Pilih dari master agar pencarian sparepart dan jasa tersaring mengikuti tipe ini. Kendaraan merek lain tanpa tipe tetap bisa disimpan dengan merek dan model manual di atas."
                            error={errors.vehicle_type_id}
                            onChange={(types) => {
                                setSelectedVehicleType(types);
                                const type = types[0];
                                setData((current) => ({
                                    ...current,
                                    vehicle_type_id: type?.id || '',
                                    brand: type?.brand || current.brand,
                                    model: type ? `${type.model}${type.variant ? ` ${type.variant}` : ''}` : current.model,
                                }));
                            }}
                        />
                    </section>

                    {/* Submit Buttons */}
                    <div className="sticky bottom-0 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end">
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white sm:order-2 sm:min-w-48"
                        >
                            <IconDeviceFloppy size={20} />
                            {processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                        <Link
                            href={route('vehicles.index')}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:order-1"
                        >
                            Batal
                        </Link>
                    </div>
                </form>
            </div>
        </>
    );
}
