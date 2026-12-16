import React, { useEffect } from "react";
import { Head, useForm, usePage } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import { IconDeviceFloppy, IconBuildingStore } from "@tabler/icons-react";
import toast from "react-hot-toast";

export default function BusinessProfile({ profile }) {
    const { flash } = usePage().props;

    const { data, setData, put, errors, processing } = useForm({
        business_name: profile?.business_name ?? "",
        business_phone: profile?.business_phone ?? "",
        business_address: profile?.business_address ?? "",
        facebook: profile?.facebook ?? "",
        instagram: profile?.instagram ?? "",
        tiktok: profile?.tiktok ?? "",
        google_my_business: profile?.google_my_business ?? "",
        website: profile?.website ?? "",
        receipt_note_transaction: profile?.receipt_note_transaction ?? "",
        receipt_note_service_order: profile?.receipt_note_service_order ?? "",
        receipt_note_part_sale: profile?.receipt_note_part_sale ?? "",
        receipt_note_part_purchase: profile?.receipt_note_part_purchase ?? "",
    });

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash]);

    const handleSubmit = (e) => {
        e.preventDefault();
        put(route("settings.business-profile.update"), { preserveScroll: true });
    };

    return (
        <>
            <Head title="Profil Bisnis" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"><IconBuildingStore size={20} /></span>
                    Profil Bisnis
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Informasi bisnis ini akan ditampilkan pada hasil cetak transaksi.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl space-y-6">
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Informasi Usaha</h2>
                    <Input
                        label="Nama Usaha"
                        type="text"
                        value={data.business_name}
                        onChange={(e) => setData("business_name", e.target.value)}
                        errors={errors?.business_name}
                        placeholder="Contoh: Bengkel Maju Jaya"
                    />

                    <Input
                        label="Nomor HP Usaha"
                        type="text"
                        value={data.business_phone}
                        onChange={(e) => setData("business_phone", e.target.value)}
                        errors={errors?.business_phone}
                        placeholder="Contoh: 081234567890"
                    />

                    <div>
                        <label htmlFor="business-address" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Alamat Usaha
                        </label>
                        <textarea
                            rows={4}
                            id="business-address"
                            value={data.business_address}
                            onChange={(e) =>
                                setData("business_address", e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                            placeholder="Contoh: Jl. Raya Contoh No. 12, Jakarta"
                        />
                        {errors?.business_address && (
                            <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                {errors.business_address}
                            </small>
                        )}
                    </div>

                    <h2 className="pt-2 text-base font-semibold text-slate-900 dark:text-slate-50">Media Sosial dan Web</h2>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Input
                            label="Facebook"
                            type="text"
                            value={data.facebook}
                            onChange={(e) => setData("facebook", e.target.value)}
                            errors={errors?.facebook}
                            placeholder="Contoh: bengkelmajujaya"
                        />

                        <Input
                            label="Instagram"
                            type="text"
                            value={data.instagram}
                            onChange={(e) => setData("instagram", e.target.value)}
                            errors={errors?.instagram}
                            placeholder="Contoh: @bengkelmajujaya"
                        />

                        <Input
                            label="TikTok"
                            type="text"
                            value={data.tiktok}
                            onChange={(e) => setData("tiktok", e.target.value)}
                            errors={errors?.tiktok}
                            placeholder="Contoh: @bengkelmajujaya"
                        />

                        <Input
                            label="Google My Business"
                            type="text"
                            value={data.google_my_business}
                            onChange={(e) =>
                                setData("google_my_business", e.target.value)
                            }
                            errors={errors?.google_my_business}
                            placeholder="Contoh: Bengkel Maju Jaya Official"
                        />

                        <Input
                            label="Website"
                            type="text"
                            value={data.website}
                            onChange={(e) => setData("website", e.target.value)}
                            errors={errors?.website}
                            placeholder="Contoh: https://bengkelmajujaya.com"
                        />
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-slate-50">
                            Catatan Nota per Tipe Transaksi
                        </h3>
                        <div className="grid gap-4">
                            <div>
                                <label htmlFor="receipt-note-transaction" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Kasir
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-transaction"
                            value={data.receipt_note_transaction}
                                    onChange={(e) => setData("receipt_note_transaction", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai bukti transaksi. Keluhan dan pengembalian sesuai kebijakan toko."
                                />
                                {errors?.receipt_note_transaction && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_transaction}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-service-order" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Order Servis
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-service-order"
                            value={data.receipt_note_service_order}
                                    onChange={(e) => setData("receipt_note_service_order", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini untuk klaim garansi servis sesuai ketentuan bengkel."
                                />
                                {errors?.receipt_note_service_order && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_service_order}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-part-sale" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Penjualan Sparepart
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-part-sale"
                            value={data.receipt_note_part_sale}
                                    onChange={(e) => setData("receipt_note_part_sale", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai bukti pembelian sparepart."
                                />
                                {errors?.receipt_note_part_sale && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_part_sale}
                                    </small>
                                )}
                            </div>

                            <div>
                                <label htmlFor="receipt-note-part-purchase" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Catatan Nota Pembelian Sparepart
                                </label>
                                <textarea
                                    rows={2}
                                    id="receipt-note-part-purchase"
                            value={data.receipt_note_part_purchase}
                                    onChange={(e) => setData("receipt_note_part_purchase", e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    placeholder="Contoh: Simpan nota ini sebagai arsip pembelian sparepart."
                                />
                                {errors?.receipt_note_part_purchase && (
                                    <small className="text-xs text-danger-600 dark:text-danger-300 mt-1 block">
                                        {errors.receipt_note_part_purchase}
                                    </small>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconDeviceFloppy size={18} />
                        {processing ? "Menyimpan..." : "Simpan Profil"}
                    </button>
                </div>
            </form>
        </>
    );
}
