import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import { Card, CardBody, CardHeader, CardTitle } from '@/Components/Card';
import SDMSAuthModal from '@/Components/Dashboard/SDMSAuthModal';
import SDMSSessionStatus from '@/Components/Dashboard/SDMSSessionStatus';
import { PageHeader } from '@/Components/Dashboard/PageHeader';

export default function SDMSAuth({ sdms }) {
    const [showLoginModal, setShowLoginModal] = useState(true);
    const isAuthenticated = Boolean(sdms?.authenticated);

    return (
        <>
            <Head title="Autentikasi SDMS" />

            <div className="space-y-6">
                <PageHeader title="Autentikasi SDMS" description="Halaman fallback untuk login SDMS via popup." />

                <SDMSSessionStatus sdms={sdms} />

                <Card>
                    <CardHeader>
                        <CardTitle>Status</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div className="space-y-3">
                            <p className="text-sm text-slate-600">
                                {isAuthenticated ? 'Sesi SDMS sudah aktif. Anda bisa mengganti kredensial lewat popup.' : 'Popup login SDMS akan terbuka otomatis.'}
                            </p>
                            <button
                                type="button"
                                onClick={() => setShowLoginModal(true)}
                                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-slate-200"
                            >
                                Buka popup login SDMS
                            </button>
                        </div>
                    </CardBody>
                </Card>
            </div>

            <SDMSAuthModal show={showLoginModal} onClose={() => setShowLoginModal(false)} sdms={sdms} />
        </>
    );
}
