import React, { useMemo, useState } from 'react';
import { IconInfoCircle, IconAlertCircle, IconCheck, IconLoader2, IconHelpCircle } from '@tabler/icons-react';

function Tooltip({ text, children }) {
    const [show, setShow] = useState(false);
    return (
        <div className="relative inline-block">
            <button
                type="button"
                onMouseEnter={() => setShow(true)}
                onMouseLeave={() => setShow(false)}
                aria-label={text} title={text} onFocus={() => setShow(true)} onBlur={() => setShow(false)} className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
                <IconHelpCircle size={14} />
            </button>
            {show && (
                <div role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow-sm dark:bg-slate-50 dark:text-slate-900">
                    {text}
                </div>
            )}
        </div>
    );
}

export default function VoucherForm({ data, setData, errors, parts = [], partCategories = [], services = [], serviceCategories = [], submitting }) {
    const [sampleSubtotal, setSampleSubtotal] = useState(100000);
    const preview = useMemo(() => {
        const code = (data.code || '').trim();
        if (!code) {
            return null;
        }

        const subtotal = Math.max(0, Number(sampleSubtotal || 0));
        const discountType = data.discount_type || 'percent';
        const discountValue = Number(data.discount_value || 0);

        let discountAmount = 0;
        if (discountType === 'percent') {
            discountAmount = Math.round((subtotal * discountValue) / 100);
        } else if (discountType === 'fixed') {
            discountAmount = Math.round(discountValue);
        }

        const maxDiscountValue = data.max_discount === '' || data.max_discount == null
            ? null
            : Number(data.max_discount);

        if (maxDiscountValue !== null && !Number.isNaN(maxDiscountValue)) {
            discountAmount = Math.min(discountAmount, maxDiscountValue);
        }

        discountAmount = Math.max(0, Math.min(subtotal, discountAmount));

        return {
            ok: true,
            discount_amount: discountAmount,
            voucher: {
                code,
                discount_type: discountType,
                discount_value: discountValue,
            },
        };
    }, [data.code, data.discount_type, data.discount_value, data.max_discount, sampleSubtotal]);

    const selectedPartCount = (data.eligible_parts || []).length;
    const selectedCategoryCount = (data.eligible_part_categories || []).length + (data.eligible_service_categories || []).length;
    const selectedServiceCount = (data.eligible_services || []).length;
    const hasEligibility = selectedPartCount + selectedCategoryCount + selectedServiceCount > 0;

    return (
        <div className="space-y-6">
            {/* Basic Info */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">Informasi Dasar</h3>
                <div className="grid gap-4 md:grid-cols-2">
                    <div>
                        <label htmlFor="voucher-code" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Kode Voucher
                            <Tooltip text="Kode unik untuk identifikasi voucher, gunakan huruf besar tanpa spasi" />
                        </label>
                        <input id="voucher-code"
                            value={data.code}
                            onChange={(e) => setData('code', e.target.value.toUpperCase())}
                            placeholder="PROMO2024"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                        {errors.code && <p className="text-xs text-danger-600 dark:text-danger-300 mt-1 flex items-center gap-1"><IconAlertCircle size={14} /> {errors.code}</p>}
                    </div>

                    <div>
                        <label htmlFor="voucher-name" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Nama Voucher
                            <Tooltip text="Nama deskriptif yang tampil di antarmuka" />
                        </label>
                        <input id="voucher-name"
                            value={data.name}
                            onChange={(e) => setData('name', e.target.value)}
                            placeholder="Diskon Grand Opening"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                        {errors.name && <p className="text-xs text-danger-600 dark:text-danger-300 mt-1 flex items-center gap-1"><IconAlertCircle size={14} /> {errors.name}</p>}
                    </div>
                </div>

                <div className="mt-4">
                    <label htmlFor="voucher-description" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                        Deskripsi
                        <Tooltip text="Penjelasan tambahan tentang syarat dan ketentuan voucher" />
                    </label>
                    <textarea id="voucher-description"
                        value={data.description || ''}
                        onChange={(e) => setData('description', e.target.value)}
                        placeholder="Diskon spesial untuk pelanggan setia..."
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        rows={2}
                    />
                </div>
            </div>

            {/* Discount Settings */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">Pengaturan Diskon</h3>
                <div className="grid gap-4 md:grid-cols-3">
                    <div>
                        <label htmlFor="voucher-scope" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Cakupan
                            <Tooltip text="Tentukan apakah voucher berlaku untuk item spesifik atau seluruh transaksi" />
                        </label>
                        <select id="voucher-scope"
                            value={data.scope}
                            onChange={(e) => setData('scope', e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            <option value="transaction">Transaksi Keseluruhan</option>
                            <option value="item_part">Item: Sparepart</option>
                            <option value="item_service">Item: Servis</option>
                        </select>
                    </div>

                    <div>
                        <label htmlFor="voucher-discount-type" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Tipe Diskon
                            <Tooltip text="Pilih antara persentase atau nilai tetap dalam Rupiah" />
                        </label>
                        <select id="voucher-discount-type"
                            value={data.discount_type}
                            onChange={(e) => setData('discount_type', e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        >
                            <option value="percent">Persentase (%)</option>
                            <option value="fixed">Tetap (Rp)</option>
                        </select>
                    </div>

                    <div>
                        <label htmlFor="voucher-discount-value" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Nilai Diskon
                            <Tooltip text="Besarnya diskon yang diberikan" />
                        </label>
                        <input id="voucher-discount-value"
                            type="number"
                            min="0"
                            step="0.01"
                            value={data.discount_value}
                            onChange={(e) => setData('discount_value', e.target.value)}
                            placeholder="10"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                        {errors.discount_value && <p className="text-xs text-danger-600 dark:text-danger-300 mt-1 flex items-center gap-1"><IconAlertCircle size={14} /> {errors.discount_value}</p>}
                    </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div>
                        <label htmlFor="voucher-min-purchase" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Minimal Pembelian
                            <Tooltip text="Nilai minimum transaksi agar voucher dapat digunakan" />
                        </label>
                        <input id="voucher-min-purchase"
                            type="number"
                            min="0"
                            value={data.min_purchase || 0}
                            onChange={(e) => setData('min_purchase', e.target.value)}
                            placeholder="0"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>

                    <div>
                        <label htmlFor="voucher-max-discount" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Maksimal Diskon
                            <Tooltip text="Batas maksimal potongan yang diberikan (opsional)" />
                        </label>
                        <input id="voucher-max-discount"
                            type="number"
                            min="0"
                            value={data.max_discount || ''}
                            onChange={(e) => setData('max_discount', e.target.value)}
                            placeholder="Tidak ada batas"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>
                </div>
            </div>

            {/* Period & Quota */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">Periode & Kuota</h3>
                <div className="grid gap-4 md:grid-cols-3">
                    <div>
                        <label htmlFor="voucher-starts-at" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Mulai Berlaku
                            <Tooltip text="Tanggal dan waktu voucher mulai aktif" />
                        </label>
                        <input id="voucher-starts-at"
                            type="datetime-local"
                            value={data.starts_at || ''}
                            onChange={(e) => setData('starts_at', e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>

                    <div>
                        <label htmlFor="voucher-ends-at" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Berakhir
                            <Tooltip text="Tanggal dan waktu voucher tidak lagi aktif" />
                        </label>
                        <input id="voucher-ends-at"
                            type="datetime-local"
                            value={data.ends_at || ''}
                            onChange={(e) => setData('ends_at', e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>

                    <div>
                        <label htmlFor="voucher-quota" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Kuota Total
                            <Tooltip text="Jumlah total penggunaan voucher, kosongkan untuk tanpa batas" />
                        </label>
                        <input id="voucher-quota"
                            type="number"
                            min="1"
                            value={data.quota_total || ''}
                            onChange={(e) => setData('quota_total', e.target.value)}
                            placeholder="Tidak ada batas"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                    </div>
                </div>

                <div className="mt-4">
                    <label htmlFor="voucher-limit" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                        Batas per Pelanggan
                        <Tooltip text="Jumlah maksimal penggunaan per pelanggan" />
                    </label>
                    <input id="voucher-limit"
                        type="number"
                        min="1"
                        value={data.limit_per_customer || ''}
                        onChange={(e) => setData('limit_per_customer', e.target.value)}
                        placeholder="Tidak ada batas"
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                    />
                </div>
            </div>

            {/* Eligibility */}
            {(data.scope === 'item_part' || data.scope === 'item_service') && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">Kelayakan Item</h3>
                        {hasEligibility && <span className="inline-flex items-center gap-1 px-2 py-1 bg-success-100 text-success-700 border border-success-200 dark:bg-success-950/40 dark:text-success-300 dark:border-success-900/50 text-xs font-semibold rounded-md"><IconCheck size={14} /> Terkonfigurasi</span>}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">Kosongkan jika voucher berlaku untuk semua item sesuai cakupan. Tahan Ctrl atau Cmd untuk memilih lebih dari satu.</p>

                    <div className="grid gap-4 md:grid-cols-2">
                        {data.scope === 'item_part' && (
                            <>
                                <div>
                                    <label htmlFor="voucher-part-categories" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Kategori Sparepart</label>
                                    <select id="voucher-part-categories"
                                        multiple
                                        value={data.eligible_part_categories || []}
                                        onChange={(e) => setData('eligible_part_categories', Array.from(e.target.selectedOptions).map(o => o.value))}
                                        className="h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        {partCategories.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="voucher-parts" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Sparepart Spesifik</label>
                                    <select id="voucher-parts"
                                        multiple
                                        value={data.eligible_parts || []}
                                        onChange={(e) => setData('eligible_parts', Array.from(e.target.selectedOptions).map(o => o.value))}
                                        className="h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        {parts.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                            </>
                        )}
                        {data.scope === 'item_service' && (
                            <>
                                <div>
                                    <label htmlFor="voucher-service-categories" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Kategori Servis</label>
                                    <select id="voucher-service-categories"
                                        multiple
                                        value={data.eligible_service_categories || []}
                                        onChange={(e) => setData('eligible_service_categories', Array.from(e.target.selectedOptions).map(o => o.value))}
                                        className="h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        {serviceCategories.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="voucher-services" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Servis Spesifik</label>
                                    <select id="voucher-services"
                                        multiple
                                        value={data.eligible_services || []}
                                        onChange={(e) => setData('eligible_services', Array.from(e.target.selectedOptions).map(o => o.value))}
                                        className="h-32 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        {services.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
                                    </select>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Live Preview */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">Pratinjau Estimasi</h3>
                <div className="grid gap-4 md:grid-cols-2">
                    <div>
                        <label htmlFor="voucher-sample" className="mb-1 flex items-center text-sm font-medium text-slate-700 dark:text-slate-200">
                            Contoh Subtotal
                            <Tooltip text="Gunakan nilai ini untuk melihat estimasi potongan" />
                        </label>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Rp</span>
                            <input id="voucher-sample"
                                type="number"
                                min="0"
                                value={sampleSubtotal}
                                onChange={(e) => setSampleSubtotal(e.target.value)}
                                className="flex-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            />
                        </div>
                    </div>

                    <div>
                        <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">Hasil Pratinjau</p>
                        <div className="flex min-h-10 w-full items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                            {preview ? (
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <IconCheck size={16} className="text-success-700 dark:text-success-300" />
                                        <div className="font-bold tabular-nums text-slate-900 dark:text-slate-50">Rp {Number(preview.discount_amount || 0).toLocaleString('id-ID')}</div>
                                    </div>
                                    {preview.voucher && (
                                        <div className="text-xs text-slate-600 dark:text-slate-400">
                                            {preview.voucher.code} : {preview.voucher.discount_type === 'percent' ? `${preview.voucher.discount_value}%` : `Rp ${Number(preview.voucher.discount_value).toLocaleString('id-ID')}`}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                    <IconInfoCircle size={16} />
                                    Masukkan kode voucher untuk melihat pratinjau
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Options */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-50">Opsi Tambahan</h3>
                <div className="space-y-3">
                    <label className="flex min-h-10 cursor-pointer items-center gap-3">
                        <input
                            type="checkbox"
                            checked={!!data.is_active}
                            onChange={(e) => setData('is_active', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Aktifkan voucher</span>
                    </label>
                    <label className="flex min-h-10 cursor-pointer items-center gap-3">
                        <input
                            type="checkbox"
                            checked={!!data.can_combine_with_discount}
                            onChange={(e) => setData('can_combine_with_discount', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Bisa digabung dengan diskon manual</span>
                    </label>
                </div>
            </div>
        </div>
    );
}
