import { useEffect } from "react";
import { Head, Link, useForm } from "@inertiajs/react";
import {
    IconTools,
    IconMail,
    IconLock,
    IconEye,
    IconEyeOff,
    IconLoader2,
} from "@tabler/icons-react";
import { useState } from "react";

export default function Login({ status, canResetPassword }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        email: "",
        password: "",
        remember: false,
    });
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        return () => reset("password");
    }, []);

    const submit = (e) => {
        e.preventDefault();
        post(route("login"));
    };

    return (
        <>
            <Head title="Masuk" />

            <div className="relative isolate min-h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950">
                <div aria-hidden="true" className="velora-aurora absolute inset-0 -z-10" />
                {/* Left - Form */}
                <div className="flex-1 flex items-center justify-center p-8">
                    <div className="velora-rise w-full max-w-md">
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
                                Selamat Datang Kembali
                            </h1>
                            <p className="mt-2 text-slate-500 dark:text-slate-400">
                                Masuk untuk mengakses dashboard bengkel.
                            </p>
                        </div>

                        {/* Status Message */}
                        {status && (
                            <div role="status" className="mb-6 rounded-lg border border-success-200 p-4 bg-success-50 dark:border-success-900 dark:bg-success-950/50 text-success-700 dark:text-success-400 text-sm">
                                {status}
                            </div>
                        )}

                        {/* Form */}
                        <form onSubmit={submit} className="space-y-5">
                            {/* Email */}
                            <div>
                                <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Email
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconMail size={20} />
                                    </div>
                                    <input
                                        id="login-email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        required
                                        aria-invalid={errors.email ? true : undefined}
                                        aria-describedby={errors.email ? "login-email-error" : undefined}
                                        value={data.email}
                                        onChange={(e) =>
                                            setData("email", e.target.value)
                                        }
                                        placeholder="nama@email.com"
                                        className={`w-full h-12 pl-12 pr-4 rounded-lg border ${
                                            errors.email
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder-slate-500 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors`}
                                    />
                                </div>
                                {errors.email && (
                                    <p id="login-email-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.email}
                                    </p>
                                )}
                            </div>

                            {/* Password */}
                            <div>
                                <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Password
                                </label>
                                <div className="relative">
                                    <div aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">
                                        <IconLock size={20} />
                                    </div>
                                    <input
                                        id="login-password"
                                        name="password"
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        autoComplete="current-password"
                                        required
                                        aria-invalid={errors.password ? true : undefined}
                                        aria-describedby={errors.password ? "login-password-error" : undefined}
                                        value={data.password}
                                        onChange={(e) =>
                                            setData("password", e.target.value)
                                        }
                                        placeholder="••••••••"
                                        className={`w-full h-12 pl-12 pr-12 rounded-lg border ${
                                            errors.password
                                                ? "border-danger-500 focus:border-danger-500"
                                                : "border-slate-300 dark:border-slate-700 focus:border-primary-500"
                                        } bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder-slate-500 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition-colors`}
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
                                    <p id="login-password-error" role="alert" className="mt-1.5 text-sm text-danger-600 dark:text-danger-400">
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            {/* Remember & Forgot */}
                            <div className="flex items-center justify-between">
                                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(e) =>
                                            setData(
                                                "remember",
                                                e.target.checked
                                            )
                                        }
                                        className="h-4 w-4 rounded border-slate-400 text-slate-900 focus:ring-primary-500/25 dark:border-slate-600 dark:text-slate-50"
                                    />
                                    <span className="text-sm text-slate-600 dark:text-slate-400">
                                        Ingat saya
                                    </span>
                                </label>

                                {canResetPassword && (
                                    <Link
                                        href={route("password.request")}
                                        className="inline-flex min-h-10 items-center rounded-lg px-1 text-sm font-medium text-primary-600 underline-offset-4 hover:text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:text-primary-400"
                                    >
                                        Lupa password?
                                    </Link>
                                )}
                            </div>

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={processing}
                                className="w-full h-12 rounded-lg bg-slate-900 text-white font-medium shadow-sm hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:ring-offset-2 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white dark:focus:ring-offset-slate-950 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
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
                                    "Masuk"
                                )}
                            </button>

                            {/* Register Link */}
                            <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                                Belum punya akun?{" "}
                                <Link
                                    href="/register"
                                    className="text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
                                >
                                    Daftar sekarang
                                </Link>
                            </p>
                        </form>
                    </div>
                </div>

                {/* Right - Image/Decoration */}
                <div className="relative hidden lg:flex flex-1 overflow-hidden bg-slate-950 items-center justify-center p-12">
                    <div aria-hidden="true" className="velora-aurora-on-dark absolute inset-0" />
                    <div className="relative max-w-md text-center text-white">
                        <div className="w-24 h-24 rounded-xl border border-white/15 bg-white/10 flex items-center justify-center mx-auto mb-8">
                            <IconTools size={48} />
                        </div>
                        <h2 className="text-3xl font-semibold tracking-tight mb-4">
                            Operasional bengkel dalam{" "}
                            <span className="velora-gradient-text-on-dark">satu sistem</span>
                        </h2>
                        <p className="text-lg text-slate-300">
                            Service order dan PKB, sparepart dan stok, penjualan,
                            kas dan laporan, sampai notifikasi WhatsApp ke
                            pelanggan.
                        </p>
                        <div className="mt-8 flex flex-wrap justify-center gap-3">
                            {[
                                "Service Order & PKB",
                                "Stok FIFO",
                                "Notifikasi WhatsApp",
                            ].map((feature, i) => (
                                <span
                                    key={i}
                                    className="px-3.5 py-1.5 border border-white/15 bg-white/10 rounded-full text-sm font-medium text-slate-100"
                                >
                                    {feature}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
