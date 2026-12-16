import React from "react";
import { Head, useForm, usePage, Link, router } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import Textarea from "@/Components/Dashboard/TextArea";
import Select from "@/Components/Dashboard/Select";
import toast from "react-hot-toast";
import { focusFirstError } from "@/Utils/formError";
import {
    IconDeviceFloppy,
    IconArrowLeft,
} from "@tabler/icons-react";

export default function Create() {
    const { errors } = usePage().props;

    const { data, setData, post, processing } = useForm({
        name: "",
        phone: "",
        identity_type: "",
        identity_number: "",
        email: "",
        address: "",
    });

    const submit = (e) => {
        e.preventDefault();
        post(route("customers.store"), {
            onSuccess: () => { toast.success("Pelanggan berhasil ditambahkan"); router.reload(); },
            onError: () => { toast.error("Gagal menyimpan pelanggan"); focusFirstError(); },
        });
    };

    return (
        <>
            <Head title="Tambah Pelanggan" />

            <div className="mx-auto mb-6 w-full max-w-4xl">
                <Link
                    href={route("customers.index")}
                    className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                >
                    <IconArrowLeft size={16} />
                    Kembali ke Pelanggan
                </Link>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    Tambah Pelanggan
                </h1>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Catat identitas dan kontak pelanggan untuk order servis berikutnya.</p>
            </div>

            <form onSubmit={submit}>
                <div className="mx-auto w-full max-w-4xl">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    type="text"
                                    label="Nama Pelanggan"
                                    placeholder="Masukkan nama lengkap"
                                    errors={errors.name}
                                    onChange={(e) =>
                                        setData("name", e.target.value)
                                    }
                                    value={data.name}
                                />
                                <div className="relative">
                                    <Input
                                        type="text"
                                        label="No. Telepon"
                                        placeholder="08xxxxxxxxxx"
                                        errors={errors.phone}
                                        onChange={(e) =>
                                            setData("phone", e.target.value)
                                        }
                                        value={data.phone}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Select
                                    label="Tipe Identitas"
                                    value={data.identity_type}
                                    onChange={(e) => setData("identity_type", e.target.value)}
                                    errors={errors.identity_type}
                                >
                                    <option value="">Pilih tipe identitas</option>
                                    <option value="KTP">KTP</option>
                                    <option value="SIM">SIM</option>
                                    <option value="Passport">Paspor</option>
                                </Select>
                                <Input
                                    type="text"
                                    label="Nomor Identitas"
                                    placeholder="Nomor KTP, SIM, atau paspor"
                                    errors={errors.identity_number}
                                    onChange={(e) => setData("identity_number", e.target.value)}
                                    value={data.identity_number}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    type="email"
                                    label="Email"
                                    placeholder="nama@email.com"
                                    errors={errors.email}
                                    onChange={(e) =>
                                        setData("email", e.target.value)
                                    }
                                    value={data.email}
                                />
                            </div>
                            <Textarea
                                label="Alamat"
                                placeholder="Alamat lengkap pelanggan"
                                errors={errors.address}
                                onChange={(e) =>
                                    setData("address", e.target.value)
                                }
                                value={data.address}
                                rows={3}
                            />
                        </div>

                        <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-slate-800">
                            <Link
                                href={route("customers.index")}
                                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Batal
                            </Link>
                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconDeviceFloppy size={18} />
                                {processing ? "Menyimpan..." : "Simpan"}
                            </button>
                        </div>
                    </div>
                </div>
            </form>
        </>
    );
}
