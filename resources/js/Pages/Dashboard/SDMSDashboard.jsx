import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import { Card, CardBody, CardHeader, CardTitle } from '@/Components/Card';
import SDMSAuthModal from '@/Components/Dashboard/SDMSAuthModal';
import SDMSSessionStatus from '@/Components/Dashboard/SDMSSessionStatus';
import { PageHeader } from '@/Components/Dashboard/PageHeader';

export default function SDMSDashboard({ sdms }) {
    const [showLoginModal, setShowLoginModal] = useState(false);
    const isAuthenticated = Boolean(sdms?.authenticated);

    return (
        <>
            <Head title="Autentikasi SDMS" />

            <div className="space-y-6">
                <PageHeader title="Autentikasi SDMS" description="Status koneksi dan token untuk SDMS Dealer API." />

                <SDMSSessionStatus sdms={sdms} />

                <Card>
                    <CardHeader>
                        <CardTitle>Status Autentikasi</CardTitle>
                    </CardHeader>
                    <CardBody>
                        {!isAuthenticated ? (
                            <div className="space-y-3">
                                <p className="text-sm text-slate-600">Anda belum login ke SDMS.</p>
                                <div className="flex flex-wrap gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setShowLoginModal(true)}
                                        className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-slate-200"
                                    >
                                        Login SDMS
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowLoginModal(true)}
                                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-white"
                                    >
                                        Buka popup login
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <p className="text-sm text-slate-600">Sesi SDMS aktif. Token tersimpan di session server dan tidak dikirim ke browser.</p>
                                {sdms.token_type && <p className="text-xs text-slate-500">Type: {sdms.token_type}</p>}
                                {sdms.expires_in && <p className="text-xs text-slate-500">Expires in: {sdms.expires_in} seconds</p>}
                                <div className="flex gap-3">
                                    <a href={(window && window.__SDMS_BASE_URL__) || '/'} target="_blank" rel="noreferrer" className="px-4 py-2 border rounded-lg">
                                        Buka SDMS (external)
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setShowLoginModal(true)}
                                        className="px-4 py-2 bg-slate-200 rounded-lg"
                                    >
                                        Login Ulang / Ganti Kredensial
                                    </button>
                                </div>
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>

            <SDMSAuthModal show={showLoginModal} onClose={() => setShowLoginModal(false)} sdms={sdms} />
        </>
    );
}
