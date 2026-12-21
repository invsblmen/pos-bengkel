import GuestLayout from '@/Layouts/GuestLayout';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Head, Link, useForm } from '@inertiajs/react';

export default function ForgotPassword({ status }) {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
    });

    const submit = (e) => {
        e.preventDefault();

        post(route('password.email'));
    };

    return (
        <GuestLayout>
            <Head title="Lupa Password" />

            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Lupa Password
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Masukkan alamat email akunmu. Kami akan mengirim tautan untuk membuat password baru.
            </p>

            {status && (
                <div
                    role="status"
                    className="mt-4 rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm font-medium text-success-700 dark:border-success-900 dark:bg-success-950/50 dark:text-success-400"
                >
                    {status}
                </div>
            )}

            <form onSubmit={submit} className="mt-6">
                <div>
                    <InputLabel htmlFor="email" value="Email" />

                    <TextInput
                        id="email"
                        type="email"
                        name="email"
                        value={data.email}
                        className="mt-1.5 block w-full"
                        isFocused={true}
                        autoComplete="username"
                        required
                        placeholder="nama@email.com"
                        aria-invalid={errors.email ? true : undefined}
                        aria-describedby={errors.email ? 'email-error' : 'email-hint'}
                        onChange={(e) => setData('email', e.target.value)}
                    />

                    <p id="email-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        Gunakan email yang terdaftar pada akun pos-bengkel.
                    </p>
                    <InputError id="email-error" message={errors.email} className="mt-2" />
                </div>

                <div className="mt-6 flex items-center justify-between gap-3">
                    <Link
                        href={route('login')}
                        className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-primary-600 underline-offset-4 hover:text-primary-700 hover:underline focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-400"
                    >
                        Kembali masuk
                    </Link>
                    <PrimaryButton disabled={processing}>
                        {processing ? 'Mengirim...' : 'Kirim Tautan Reset'}
                    </PrimaryButton>
                </div>
            </form>
        </GuestLayout>
    );
}
