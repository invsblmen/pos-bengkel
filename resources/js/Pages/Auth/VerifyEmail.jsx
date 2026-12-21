import GuestLayout from '@/Layouts/GuestLayout';
import PrimaryButton from '@/Components/PrimaryButton';
import { Head, Link, useForm } from '@inertiajs/react';

export default function VerifyEmail({ status }) {
    const { post, processing } = useForm({});

    const submit = (e) => {
        e.preventDefault();

        post(route('verification.send'));
    };

    return (
        <GuestLayout>
            <Head title="Verifikasi Email" />

            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Verifikasi Email
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Terima kasih sudah mendaftar. Sebelum mulai, verifikasi alamat emailmu lewat tautan yang
                baru kami kirim. Bila emailnya belum sampai, kami bisa mengirim ulang.
            </p>

            {status === 'verification-link-sent' && (
                <div
                    role="status"
                    className="mt-4 rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400"
                >
                    Tautan verifikasi baru sudah dikirim ke alamat email yang kamu daftarkan.
                </div>
            )}

            <form onSubmit={submit} className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <PrimaryButton disabled={processing}>
                        {processing ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}
                    </PrimaryButton>

                    <Link
                        href={route('logout')}
                        method="post"
                        as="button"
                        className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-400 dark:hover:text-slate-50"
                    >
                        Keluar
                    </Link>
                </div>
            </form>
        </GuestLayout>
    );
}
