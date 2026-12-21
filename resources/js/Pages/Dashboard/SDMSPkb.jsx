import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, useHttp } from '@inertiajs/react';
import { IconFileDescription, IconPlus, IconRefresh, IconSearch, IconTruck } from '@tabler/icons-react';
import { Card, CardBody, CardHeader, CardTitle } from '@/Components/Card';
import Modal from '@/Components/Dashboard/Modal';
import { PageHeader, StatStrip } from '@/Components/Dashboard/PageHeader';
import SDMSAuthModal from '@/Components/Dashboard/SDMSAuthModal';
import { toDisplayDate } from '@/Utils/datetime';

const normalizeText = (value) => (value ?? '').toString().toLowerCase();

const extractPkbNo = (item) => item.NoPkb ?? item.NoPKB ?? item.No ?? item.noPkb ?? item.no_pkb ?? '';

const extractCustomerName = (item) =>
    [item.fname ?? item.FName ?? item.customerName ?? item.customer_name ?? item.customer ?? '', item.lname ?? item.Lname ?? '']
        .filter(Boolean)
        .join(' ')
        .trim();

const extractVehicle = (item) => item.vehicleNumber ?? item.vehicle_number ?? item.vehicle ?? item.kendaraan ?? '';

const extractStatus = (item) => item.DescStatusPkb ?? item.descStatusPkb ?? item.status ?? '';

const extractDate = (item) => item.PkbDate ?? item.pkbDate ?? item.pkb_date ?? item.date ?? item.createdAt ?? '';

const getStatusTone = (status) => {
    const text = normalizeText(status);
    if (text.includes('open') || text.includes('waiting') || text.includes('new')) {
        return 'bg-success-50 text-success-700 ring-success-200 dark:bg-success-950/40 dark:text-success-300 dark:ring-success-900/60';
    }
    if (text.includes('close') || text.includes('done') || text.includes('finish') || text.includes('complete')) {
        return 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700';
    }
    if (text.includes('hold') || text.includes('pending')) {
        return 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900/60';
    }

    return 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900/60';
};

export default function SDMSPkb({ sdms }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState('');
    const [showDetail, setShowDetail] = useState(false);
    const [selected, setSelected] = useState(null);
    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
    const isAuthenticated = Boolean(sdms?.authenticated);
    const sdmsHttp = useHttp({});

    const fetchPkb = async () => {
        if (!isAuthenticated) {
            setShowLoginModal(true);
            return;
        }

        setLoading(true);
        let serverMessage = '';
        try {
            const d = await sdmsHttp.get('/api/reception/Pkb', {
                onHttpException: (response) => {
                    try { serverMessage = JSON.parse(response.data)?.message || ''; } catch { serverMessage = ''; }
                },
            });
            let list = [];
            if (Array.isArray(d)) {
                list = d;
            } else if (d && Array.isArray(d.Result)) {
                list = d.Result;
            } else if (d && Array.isArray(d.result)) {
                list = d.result;
            } else if (d && Array.isArray(d.data)) {
                list = d.data;
            } else if (d && Array.isArray(d.Data)) {
                list = d.Data;
            } else if (d && d.Result && Array.isArray(d.Result.Result)) {
                list = d.Result.Result;
            }

            setItems(list || []);
            setError(null);
        } catch (err) {
            setError(serverMessage || err.message || 'Failed to fetch');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isAuthenticated) {
            fetchPkb();
            return;
        }

        setLoading(false);
        setItems([]);
        setError(null);
    }, [isAuthenticated]);

    const filteredItems = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        if (!keyword) return items;

        return items.filter((item) => {
            const searchable = [
                extractPkbNo(item),
                extractCustomerName(item),
                extractVehicle(item),
                extractStatus(item),
                extractDate(item),
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return searchable.includes(keyword);
        });
    }, [items, query]);

    const openCount = useMemo(
        () => items.filter((item) => normalizeText(extractStatus(item)).includes('open')).length,
        [items]
    );

    const latestLabel = filteredItems.length > 0 ? extractPkbNo(filteredItems[0]) : '-';

    return (
        <>
            <Head title="List PKB" />

            <div className="space-y-6">
                <PageHeader
                    title="List PKB"
                    description="Ringkasan PKB dari SDMS dengan pencarian cepat dan tampilan yang mudah dibaca."
                >
                    {!isAuthenticated && (
                        <button
                            type="button"
                            onClick={() => setShowLoginModal(true)}
                            className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-slate-200"
                        >
                            Login SDMS
                        </button>
                    )}
                    {isAuthenticated && (
                        <Link
                            href={route('sdms.pkb.create')}
                            className="inline-flex items-center justify-center rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white px-4 py-2.5 text-sm font-semibold transition"
                        >
                            Create PKB
                        </Link>
                    )}
                </PageHeader>

                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${isAuthenticated ? 'bg-success-100 text-success-800 dark:bg-success-950/40 dark:text-success-200' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'}`}>
                        {isAuthenticated ? 'Sesi SDMS aktif' : 'Sesi SDMS belum aktif'}
                    </span>
                    {isAuthenticated ? (
                        <span>
                            Login sebagai <span className="font-semibold text-slate-900 dark:text-white">{sdms?.username || '-'}</span>
                            {sdms?.idInternal ? ` • ${sdms.idInternal}` : ''}
                        </span>
                    ) : (
                        <span>Login diperlukan untuk memuat daftar PKB.</span>
                    )}
                </div>

                <StatStrip
                    items={[
                        { title: 'Total PKB', value: items.length, tone: 'slate' },
                        { title: 'Open', value: openCount, tone: 'success' },
                        { title: 'Tercari', value: filteredItems.length, tone: 'slate' },
                    ]}
                />

                <Card>
                    <CardHeader>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <CardTitle>PKB</CardTitle>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                <Link
                                    href={route('sdms.pkb.create')}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white px-4 py-2.5 text-sm font-semibold shadow-xs transition"
                                >
                                    <IconPlus size={17} />
                                    Buat PKB
                                </Link>
                                <div className="relative min-w-0 sm:w-[320px]">
                                    <IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Cari nomor, customer, kendaraan, status..."
                                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-hidden transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                                    />
                                </div>
                                <button
                                    onClick={fetchPkb}
                                    disabled={loading}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                    <IconRefresh size={16} className={loading ? 'animate-spin' : ''} />
                                    {loading ? 'Memuat...' : 'Refresh'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowTechnicalDetails((current) => !current)}
                                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900"
                                >
                                    {showTechnicalDetails ? 'Sembunyikan Detail Teknis' : 'Tampilkan Detail Teknis'}
                                </button>
                            </div>
                        </div>
                    </CardHeader>
                    <CardBody>
                        {loading ? (
                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {[...Array(6)].map((_, index) => (
                                    <div key={index} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900" />
                                ))}
                            </div>
                        ) : error ? (
                            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300">
                                {error}
                            </div>
                        ) : filteredItems.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-400">
                                <p className="font-semibold text-slate-900 dark:text-white">Tidak ada PKB ditemukan.</p>
                                <p className="mt-1">Coba ubah kata kunci pencarian atau refresh data dari SDMS.</p>
                            </div>
                        ) : (
                            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                            <tr>
                                                <th scope="col" className="px-4 py-3">No PKB</th>
                                                <th scope="col" className="px-4 py-3">Customer / Vehicle</th>
                                                <th scope="col" className="px-4 py-3">Tanggal</th>
                                                <th scope="col" className="px-4 py-3">Status</th>
                                                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-950">
                                            {filteredItems.map((it, idx) => {
                                                const no = extractPkbNo(it);
                                                const customer = extractCustomerName(it);
                                                const vehicle = extractVehicle(it);
                                                const status = extractStatus(it);
                                                const date = extractDate(it);

                                                return (
                                                    <tr key={idx} className="transition hover:bg-success-50/60 dark:hover:bg-success-950/20">
                                                        <td className="px-4 py-3 align-top">
                                                            <div className="font-semibold text-slate-900 dark:text-white">{no || '-'}</div>
                                                            <div className="mt-1 text-xs text-slate-500">{date ? toDisplayDate(date) : '-'}</div>
                                                        </td>
                                                        <td className="px-4 py-3 align-top">
                                                            <div className="font-medium text-slate-900 dark:text-slate-100">{customer || '-'}</div>
                                                            <div className="mt-1 text-xs text-slate-500">{vehicle || '-'}</div>
                                                        </td>
                                                        <td className="px-4 py-3 align-top text-slate-600 dark:text-slate-300">{date ? toDisplayDate(date) : '-'}</td>
                                                        <td className="px-4 py-3 align-top">
                                                            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${getStatusTone(status)}`}>
                                                                {status || 'N/A'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 align-top text-right">
                                                            <button
                                                                onClick={() => {
                                                                    setSelected(it);
                                                                    setShowDetail(true);
                                                                }}
                                                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                                                            >
                                                                Detail
                                                                <IconFileDescription size={16} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        <div className="mt-4 flex flex-wrap gap-3">
                            <Link href={route('sdms.dashboard')} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                                Kembali
                            </Link>
                        </div>
                        {showDetail && (
                            <Modal title="PKB Detail" show={showDetail} onClose={() => setShowDetail(false)} maxWidth="3xl">
                                <div className="space-y-5">
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">No PKB</p>
                                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{extractPkbNo(selected) || '-'}</p>
                                        </div>
                                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</p>
                                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{extractStatus(selected) || '-'}</p>
                                        </div>
                                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</p>
                                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{extractCustomerName(selected) || '-'}</p>
                                        </div>
                                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle</p>
                                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{extractVehicle(selected) || '-'}</p>
                                        </div>
                                    </div>

                                    <div className="rounded-xl border border-success-200 bg-success-50/70 p-4 text-sm text-success-900 dark:border-success-900/40 dark:bg-success-950/20 dark:text-success-200">
                                        <div className="flex items-center gap-2 font-semibold">
                                            <IconTruck size={16} />
                                            Ringkasan PKB
                                        </div>
                                        <p className="mt-2 leading-6">
                                            Data ini diambil langsung dari SDMS dan bisa dipakai untuk melihat status pekerjaan, kendaraan, serta customer.
                                        </p>
                                    </div>

                                    {showTechnicalDetails ? (
                                        <details className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                                            <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-200">Raw JSON</summary>
                                            <pre className="mt-3 overflow-auto text-xs leading-6 text-slate-700 dark:text-slate-300">{JSON.stringify(selected, null, 2)}</pre>
                                        </details>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-400">
                                            Detail teknis disembunyikan. Aktifkan tombol detail teknis jika perlu melihat data mentah.
                                        </div>
                                    )}
                                </div>
                            </Modal>
                        )}
                    </CardBody>
                </Card>
            </div>

            <SDMSAuthModal show={showLoginModal} onClose={() => setShowLoginModal(false)} sdms={sdms} />
        </>
    );
}
