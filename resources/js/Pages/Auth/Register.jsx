import { useEffect, useState } from "react";
import { Head, Link, useForm } from "@inertiajs/react";
import {
    IconTools,
    IconUser,
    IconMail,
    IconLock,
    IconEye,
    IconEyeOff,
    IconLoader2,
    IconCheck,
} from "@tabler/icons-react";

export default function Register() {
    const { data, setData, post, processing, errors, reset } = useForm({
        name: "",
        email: "",
        password: "",
        password_confirmation: "",
    });
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    useEffect(() => {
        return () => reset("password", "password_confirmation");
    }, []);

    const submit = (e) => {
        e.preventDefault();
        post(route("register"));
    };

    return (
        <>
            <Head title="Daftar" />

            <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
                {/* Left - Decoration */}
                <div className="relative hidden lg:flex flex-1 overflow-hidden bg-slate-950 items-center justify-center p-12">
                    <div aria-hidden="true" className="velora-aurora absolute inset-0 opacity-90" />
                    <div className="relative max-w-md text-center text-white">
                        <div className="w-24 h-24 rounded-xl border border-white/15 bg-white/10 flex items-center justify-center mx-auto mb-8">
                            <IconTools size={48} />
                        </div>
                        <h2 className="mb-4 text-3xl font-semibold tracking-tight">
                            Bergabung dengan pos-bengkel
                        </h2>
                        <p className="text-lg text-slate-300">
                            Sistem operasional bengkel motor: service order,
                            sparepart, penjualan, dan laporan dalam satu
                            tempat.
                        </p>
                        <div className="mt-8 space-y-3">
                            {[
                                "Service order & PKB",
                                "Stok sparepart FIFO",
                                "Notifikasi WhatsApp",
                            ].map((feature, i) => (
                                <div
                                    key={i}
                                    className="flex items-center justify-center gap-2 text-sm font-medium"
                                >
                                    <IconCheck
                                        size={18}
                                        className="text-white/80"
                                    />
                                    {feature}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right - Form */}
                <div className="flex-1 flex items-center justify-center p-8">
                    <div className="w-full max-w-md">
                        {/* Logo */}
                        <div className="mb-8">
                            <Link
                                href="/"
                                className="inline-flex items-center gap-3 mb-6"
                            >
                                <div className="w-12 h-12 rounded-lg bg-slate-900 dark:bg-slate-50 flex items-center justify-center shadow-sm">
                                    <IconTools
                                        size={24}
                                        className="text-white dark:text-slate-900"
                                    />
                                </div>
                                <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    pos-bengkel
                                </span>
                            </Link>
                            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                Buat Akun Baru
                            </h1>
                            <p className="mt-2 text-slate-500 dark:text-slate-400">
                                Buat akun untuk mulai bekerja di bengkel
                            </p>
                        </div>

                        {/* Form */}
                        <form onSubmit={submit} className="space-y-5">
                            {/* Name */}
                            <div>
                                <label htmlFor="register-name" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Nama Lengkap
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconUser size={20} />
                                    </div>
                                    <input
                                        id="register-name"
                                        name="name"
                                        type="text"
                                        autoComplete="name"
                                        required
                                        aria-invalid={errors.name ? true : undefined}
                                        aria-describedby={errors.name ? "register-name-error" : undefined}
                                        value={data.name}
                                        onChange={(e) =>
                                            setData("name", e.target.value)
                                        }
                                        placeholder="Nama Anda"
                                        className={`w-full h-12 pl-12 pr-4 rounded-lg border ${
                                            errors.name
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-400`}
                                    />
                                </div>
                                {errors.name && (
                                    <p id="register-name-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.name}
                                    </p>
                                )}
                            </div>

                            {/* Email */}
                            <div>
                                <label htmlFor="register-email" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Email
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconMail size={20} />
                                    </div>
                                    <input
                                        id="register-email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        required
                                        aria-invalid={errors.email ? true : undefined}
                                        aria-describedby={errors.email ? "register-email-error" : undefined}
                                        value={data.email}
                                        onChange={(e) =>
                                            setData("email", e.target.value)
                                        }
                                        placeholder="nama@email.com"
                                        className={`w-full h-12 pl-12 pr-4 rounded-lg border ${
                                            errors.email
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-400`}
                                    />
                                </div>
                                {errors.email && (
                                    <p id="register-email-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.email}
                                    </p>
                                )}
                            </div>

                            {/* Password */}
                            <div>
                                <label htmlFor="register-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Password
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconLock size={20} />
                                    </div>
                                    <input
                                        id="register-password"
                                        name="password"
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        autoComplete="new-password"
                                        required
                                        aria-invalid={errors.password ? true : undefined}
                                        aria-describedby={errors.password ? "register-password-error" : undefined}
                                        value={data.password}
                                        onChange={(e) =>
                                            setData("password", e.target.value)
                                        }
                                        placeholder="Minimal 8 karakter"
                                        className={`w-full h-12 pl-12 pr-12 rounded-lg border ${
                                            errors.password
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-400`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                                        title={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                                        aria-pressed={showPassword}
                                        className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-slate-200"
                                    >
                                        {showPassword ? (
                                            <IconEyeOff size={20} />
                                        ) : (
                                            <IconEye size={20} />
                                        )}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p id="register-password-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            {/* Confirm Password */}
                            <div>
                                <label htmlFor="register-password-confirmation" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Konfirmasi Password
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconLock size={20} />
                                    </div>
                                    <input
                                        id="register-password-confirmation"
                                        name="password_confirmation"
                                        type={
                                            showConfirmPassword
                                                ? "text"
                                                : "password"
                                        }
                                        autoComplete="new-password"
                                        required
                                        aria-invalid={errors.password_confirmation ? true : undefined}
                                        aria-describedby={errors.password_confirmation ? "register-password-confirmation-error" : undefined}
                                        value={data.password_confirmation}
                                        onChange={(e) =>
                                            setData(
                                                "password_confirmation",
                                                e.target.value
                                            )
                                        }
                                        placeholder="Ulangi password"
                                        className={`w-full h-12 pl-12 pr-12 rounded-lg border ${
                                            errors.password_confirmation
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white text-slate-900 shadow-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-400`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowConfirmPassword(
                                                !showConfirmPassword
                                            )
                                        }
                                        aria-label={showConfirmPassword ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"}
                                        title={showConfirmPassword ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"}
                                        aria-pressed={showConfirmPassword}
                                        className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-slate-200"
                                    >
                                        {showConfirmPassword ? (
                                            <IconEyeOff size={20} />
                                        ) : (
                                            <IconEye size={20} />
                                        )}
                                    </button>
                                </div>
                                {errors.password_confirmation && (
                                    <p id="register-password-confirmation-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.password_confirmation}
                                    </p>
                                )}
                            </div>

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={processing}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950"
                            >
                                {processing ? (
                                    <>
                                        <IconLoader2
                                            size={20}
                                            className="animate-spin"
                                        />
                                        Memproses...
                                    </>
                                ) : (
                                    "Daftar Sekarang"
                                )}
                            </button>

                            {/* Login Link */}
                            <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                                Sudah punya akun?{" "}
                                <Link
                                    href="/login"
                                    className="font-medium text-primary-600 underline-offset-4 hover:text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-primary-400"
                                >
                                    Masuk di sini
                                </Link>
                            </p>
                        </form>
                    </div>
                </div>
            </div>
        </>
    );
}
