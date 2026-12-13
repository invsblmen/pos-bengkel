import { useEffect } from 'react';
import GuestLayout from '@/Layouts/GuestLayout';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Head, useForm } from '@inertiajs/react';

export default function ResetPassword({ token, email }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        token: token,
        email: email,
        password: '',
        password_confirmation: '',
    });

    useEffect(() => {
        return () => {
            reset('password', 'password_confirmation');
        };
    }, []);

    const submit = (e) => {
        e.preventDefault();

        post(route('password.store'));
    };

    return (
        <GuestLayout>
            <Head title="Buat Password Baru" />

            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Buat Password Baru
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Buat password baru untuk akunmu, lalu masuk kembali seperti biasa.
            </p>

            <form onSubmit={submit} className="mt-6 space-y-5">
                <div>
                    <InputLabel htmlFor="email" value="Email" />

                    <TextInput
                        id="email"
                        type="email"
                        name="email"
                        value={data.email}
                        className="mt-1.5 block w-full"
                        autoComplete="username"
                        required
                        aria-invalid={errors.email ? true : undefined}
                        aria-describedby={errors.email ? 'email-error' : undefined}
                        onChange={(e) => setData('email', e.target.value)}
                    />

                    <InputError id="email-error" message={errors.email} className="mt-2" />
                </div>

                <div>
                    <InputLabel htmlFor="password" value="Password baru" />

                    <TextInput
                        id="password"
                        type="password"
                        name="password"
                        value={data.password}
                        className="mt-1.5 block w-full"
                        autoComplete="new-password"
                        isFocused={true}
                        required
                        aria-invalid={errors.password ? true : undefined}
                        aria-describedby={errors.password ? 'password-error' : 'password-hint'}
                        onChange={(e) => setData('password', e.target.value)}
                    />

                    <p id="password-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        Minimal 8 karakter. Gunakan kombinasi yang tidak mudah ditebak.
                    </p>
                    <InputError id="password-error" message={errors.password} className="mt-2" />
                </div>

                <div>
                    <InputLabel htmlFor="password_confirmation" value="Konfirmasi password baru" />

                    <TextInput
                        type="password"
                        id="password_confirmation"
                        name="password_confirmation"
                        value={data.password_confirmation}
                        className="mt-1.5 block w-full"
                        autoComplete="new-password"
                        required
                        aria-invalid={errors.password_confirmation ? true : undefined}
                        aria-describedby={errors.password_confirmation ? 'password-confirmation-error' : undefined}
                        onChange={(e) => setData('password_confirmation', e.target.value)}
                    />

                    <InputError
                        id="password-confirmation-error"
                        message={errors.password_confirmation}
                        className="mt-2"
                    />
                </div>

                <div className="flex items-center justify-end">
                    <PrimaryButton disabled={processing}>
                        {processing ? 'Menyimpan...' : 'Simpan Password Baru'}
                    </PrimaryButton>
                </div>
            </form>
        </GuestLayout>
    );
}
