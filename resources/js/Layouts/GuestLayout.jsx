import ApplicationLogo from '@/Components/ApplicationLogo';
import { Link } from '@inertiajs/react';

export default function Guest({ children }) {
    return (
        <div className="relative isolate min-h-screen flex flex-col sm:justify-center items-center overflow-hidden pt-6 sm:pt-0 bg-slate-50 dark:bg-slate-950">
            <div aria-hidden="true" className="velora-aurora absolute inset-0 -z-10" />
            <div>
                <Link href="/">
                    <ApplicationLogo className="w-20 h-20 fill-current text-slate-900 dark:text-slate-50" />
                </Link>
            </div>

            <div className="w-full sm:max-w-md mt-6 px-6 py-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden sm:rounded-xl">
                {children}
            </div>
        </div>
    );
}
