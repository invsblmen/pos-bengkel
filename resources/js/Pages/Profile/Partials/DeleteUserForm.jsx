import { useRef, useState } from 'react';
import DangerButton from '@/Components/DangerButton';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { useForm } from '@inertiajs/react';

export default function DeleteUserForm({ className = '' }) {
    const [confirmingUserDeletion, setConfirmingUserDeletion] = useState(false);
    const passwordInput = useRef();

    const {
        data,
        setData,
        delete: destroy,
        processing,
        reset,
        errors,
    } = useForm({
        password: '',
    });

    const confirmUserDeletion = () => {
        setConfirmingUserDeletion(true);
    };

    const deleteUser = (e) => {
        e.preventDefault();

        destroy(route('profile.destroy'), {
            preserveScroll: true,
            onSuccess: () => closeModal(),
            onError: () => passwordInput.current.focus(),
            onFinish: () => reset(),
        });
    };

    const closeModal = () => {
        setConfirmingUserDeletion(false);

        reset();
    };

    return (
        <section className={`space-y-6 ${className}`}>
            <header>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    Hapus Akun
                </h2>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Setelah akun dihapus, semua data terkait akan terhapus permanen dan tidak bisa
                    dipulihkan. Unduh dulu data yang masih perlu disimpan.
                </p>
            </header>

            <DangerButton onClick={confirmUserDeletion}>Hapus Akun</DangerButton>

            <Modal show={confirmingUserDeletion} onClose={closeModal}>
                <form onSubmit={deleteUser} className="bg-white p-6 dark:bg-slate-900">
                    <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                        Hapus akun ini secara permanen?
                    </h2>

                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Semua data akun akan terhapus permanen. Masukkan password untuk memastikan
                        kamu memang ingin menghapus akun ini.
                    </p>

                    <div className="mt-6">
                        <InputLabel htmlFor="delete-account-password" value="Password" />

                        <TextInput
                            id="delete-account-password"
                            type="password"
                            name="password"
                            ref={passwordInput}
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            className="mt-1.5 block w-full sm:w-3/4"
                            isFocused
                            autoComplete="current-password"
                            required
                            placeholder="Masukkan password"
                            aria-invalid={errors.password ? true : undefined}
                            aria-describedby={errors.password ? 'delete-account-password-error' : undefined}
                        />

                        <InputError
                            id="delete-account-password-error"
                            message={errors.password}
                            className="mt-2"
                        />
                    </div>

                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                        <SecondaryButton onClick={closeModal}>Batal</SecondaryButton>

                        <DangerButton disabled={processing}>
                            {processing ? 'Menghapus...' : 'Hapus Akun Permanen'}
                        </DangerButton>
                    </div>
                </form>
            </Modal>
        </section>
    );
}
