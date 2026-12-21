import React, { useState } from 'react';
import VehicleTypePicker from '@/Components/Dashboard/VehicleTypePicker';
import { formatCurrency } from '@/Utils/format';
import { IconPlus, IconTrash } from '@tabler/icons-react';

const sectionClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900';
const inputClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50';

function typeLabel(type) {
    return type?.label || `${type?.brand || ''} ${type?.model || ''}${type?.variant ? ` ${type.variant}` : ''}`.trim();
}

// Bagian kesesuaian katalog pada form sparepart: tipe motor yang cocok,
// alias nama pasaran, dan kode lokal untuk part generik.
export function PartCatalogFields({ data, setData, errors = {}, initialTypes = [], localCode = null, embedded = false }) {
    const [selectedTypes, setSelectedTypes] = useState(initialTypes || []);
    const aliases = data.aliases || [];

    const changeTypes = (types) => {
        setSelectedTypes(types);
        setData('vehicle_type_ids', types.map((type) => type.id));
    };

    return (
        <section className={embedded ? '' : sectionClass} aria-label="Kesesuaian katalog sparepart">
            {!embedded && (
                <>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kesesuaian Katalog</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Tandai tipe motor yang cocok agar kasir menemukan part ini saat mencari. Barang generik seperti baut boleh dikosongkan.
                    </p>
                </>
            )}
            {localCode && (
                <p className={`${embedded ? '' : 'mt-3'} inline-flex rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200`}>
                    Kode lokal part generik: <strong className="ml-1 tabular-nums">{localCode}</strong>
                </p>
            )}
            <div className={`${localCode || !embedded ? 'mt-4' : ''} grid items-start gap-x-4 gap-y-5 lg:grid-cols-2`}>
            <div>
                <VehicleTypePicker selected={selectedTypes} onChange={changeTypes} error={errors.vehicle_type_ids} />
            </div>
            <div>
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Alias nama pasaran</span>
                <div className="flex flex-col gap-2">
                    {aliases.map((alias, index) => (
                        <div key={index} className="flex gap-2">
                            <input
                                value={alias}
                                onChange={(event) => setData('aliases', aliases.map((item, i) => (i === index ? event.target.value : item)))}
                                placeholder="Contoh: kampas rem depan"
                                aria-label={`Alias ${index + 1}`}
                                className={inputClass}
                            />
                            <button
                                type="button"
                                onClick={() => setData('aliases', aliases.filter((_, i) => i !== index))}
                                aria-label={`Hapus alias ${alias || index + 1}`}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 text-danger-700 transition-colors hover:bg-danger-100 focus:outline-hidden focus:ring-2 focus:ring-danger-500/25 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300"
                            >
                                <IconTrash size={17} aria-hidden="true" />
                            </button>
                        </div>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => setData('aliases', [...aliases, ''])}
                    className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconPlus size={17} aria-hidden="true" /> Tambah Alias
                </button>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Nama yang biasa disebut kasir atau pelanggan, ikut dicari di formulir order.</p>
                {errors.aliases && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{errors.aliases}</p>}
            </div>
            </div>
        </section>
    );
}

// Bagian kesesuaian katalog pada form jasa: tipe motor yang cocok dan
// harga khusus per tipe di atas harga dasar.
export function ServiceCatalogFields({ data, setData, errors = {}, initialTypes = [], initialPrices = [] }) {
    const [selectedTypes, setSelectedTypes] = useState(initialTypes || []);
    const [priceRows, setPriceRows] = useState(() => (initialPrices || []).map((row) => ({
        vehicle_type_id: row.vehicle_type_id,
        price: row.price,
        vehicle_type: row.vehicle_type || null,
    })));

    const changeTypes = (types) => {
        setSelectedTypes(types);
        setData('vehicle_type_ids', types.map((type) => type.id));
    };

    const syncPrices = (rows) => {
        setPriceRows(rows);
        setData('vehicle_prices', rows.map((row) => ({
            vehicle_type_id: row.vehicle_type_id,
            price: Number(row.price || 0),
        })));
    };

    const addPriceType = (types) => {
        const type = types[0];
        if (!type || priceRows.some((row) => Number(row.vehicle_type_id) === Number(type.id))) return;
        syncPrices([...priceRows, { vehicle_type_id: type.id, price: data.price || 0, vehicle_type: type }]);
    };

    return (
        <section className={sectionClass} aria-label="Kesesuaian katalog jasa">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kesesuaian Katalog</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Tandai tipe motor yang cocok dan harga khusus bila jasa ini beda harga menurut tipe motor.
            </p>
            <div className="mt-4">
                <VehicleTypePicker selected={selectedTypes} onChange={changeTypes} error={errors.vehicle_type_ids} />
            </div>
            <div className="mt-5">
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Harga khusus per tipe motor</span>
                <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                    Harga dasar jasa saat ini {formatCurrency(Number(data.price || 0))}. Baris di bawah menimpanya untuk tipe tersebut.
                </p>
                <div className="flex flex-col gap-2">
                    {priceRows.map((row, index) => (
                        <div key={row.vehicle_type_id} className="flex flex-wrap items-center gap-2">
                            <span className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                                {typeLabel(row.vehicle_type)}
                            </span>
                            <input
                                type="number"
                                min="0"
                                value={row.price}
                                onChange={(event) => syncPrices(priceRows.map((item, i) => (i === index ? { ...item, price: event.target.value } : item)))}
                                aria-label={`Harga khusus ${typeLabel(row.vehicle_type)}`}
                                className={`${inputClass} w-40 tabular-nums`}
                            />
                            <button
                                type="button"
                                onClick={() => syncPrices(priceRows.filter((_, i) => i !== index))}
                                aria-label={`Hapus harga khusus ${typeLabel(row.vehicle_type)}`}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 text-danger-700 transition-colors hover:bg-danger-100 focus:outline-hidden focus:ring-2 focus:ring-danger-500/25 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300"
                            >
                                <IconTrash size={17} aria-hidden="true" />
                            </button>
                        </div>
                    ))}
                </div>
                <div className="mt-3">
                    <VehicleTypePicker
                        selected={[]}
                        onChange={addPriceType}
                        multiple={false}
                        label="Tambah harga khusus untuk tipe"
                        hint="Pilih tipe motor, lalu isi harganya pada baris yang muncul. Satu tipe hanya boleh satu harga."
                        placeholder="Cari tipe motor untuk harga khusus..."
                    />
                </div>
                {errors.vehicle_prices && <p className="mt-1.5 text-sm text-danger-700 dark:text-danger-300">{errors.vehicle_prices}</p>}
            </div>
        </section>
    );
}
