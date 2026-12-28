import DeleteUserForm from './Partials/DeleteUserForm';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import UpdateProfileInformationForm from './Partials/UpdateProfileInformationForm';
import { Head } from '@inertiajs/react';
import { PageHeader } from '@/Components/Dashboard/PageHeader';

export default function Edit({ mustVerifyEmail, status }) {
    return (
        <>
            <Head title="Profil" />

            <div className="mx-auto w-full max-w-4xl space-y-6">
                <PageHeader
                    title="Profil"
                    description="Kelola informasi akun, kata sandi, dan penghapusan akun."
                />

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                    <UpdateProfileInformationForm
                        mustVerifyEmail={mustVerifyEmail}
                        status={status}
                        className="max-w-xl"
                    />
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                    <UpdatePasswordForm className="max-w-xl" />
                </div>

                <div className="rounded-xl border border-danger-200 bg-white p-4 shadow-xs dark:border-danger-900 dark:bg-slate-900 sm:p-8">
                    <DeleteUserForm className="max-w-xl" />
                </div>
            </div>
        </>
    );
}
