import React, { useState, useEffect } from 'react';
import { Head, router } from '@inertiajs/react';
import Pagination from '@/Components/Dashboard/Pagination';
import Button from '@/Components/Dashboard/Button';
import Search from '@/Components/Dashboard/Search';
import Modal from '@/Components/Dashboard/Modal';
import Table from '@/Components/Dashboard/Table';
import {
    IconDatabaseOff,
    IconCirclePlus,
    IconLayoutGrid,
    IconList,
    IconPencilCog,
    IconTrash,
    IconPhone,
    IconIdBadge
} from '@tabler/icons-react';
import toast from 'react-hot-toast';

function MechanicCard({ mechanic, onQuickEdit, isHighlighted }) {
    return (
        <div className={`overflow-hidden rounded-xl border shadow-sm transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${isHighlighted ? 'bg-warning-50 dark:bg-warning-900/20 border-warning-300 dark:border-warning-700' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`}>
            <div className="border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200" aria-hidden="true">
                            {mechanic.name?.charAt(0) || 'M'}
                        </span>
                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{mechanic.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{mechanic.employee_number || 'No. Pegawai belum ada'}</p>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        <IconIdBadge size={14} /> Mekanik
                    </span>
                </div>
            </div>
            <div className="p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                    <IconPhone size={16} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    <span>{mechanic.phone || '-'}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 min-h-[40px]">{mechanic.notes || 'Belum ada catatan'}</p>
                <div className="flex gap-2 pt-2">
                    <button onClick={() => onQuickEdit(mechanic)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                        <IconPencilCog size={16} /> Edit Cepat
                    </button>
                    <Button type="delete" icon={<IconTrash size={16} />} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('mechanics.destroy', mechanic.id)} label="Hapus" />
                </div>
            </div>
        </div>
    );
}

export default function Index({ mechanics, filters }) {
    // edit modal state
    const [editModalOpen, setEditModalOpen] = useState(false);

    const [editId, setEditId] = useState(null);
    const [editForm, setEditForm] = useState({ name: '', phone: '', employee_number: '', notes: '', hourly_rate: '', commission_percentage: '' });
    const [editing, setEditing] = useState(false);

    const [viewMode, setViewMode] = useState('grid');
    const [liveItems, setLiveItems] = useState(mechanics?.data || []);
    const initialSearch = filters?.q || '';
    const totalMechanics = liveItems.length;
    useEffect(() => {
        setLiveItems(mechanics?.data || []);
    }, [mechanics?.data]);
    const openEdit = (m) => {
        setEditId(m.id);
        setEditForm({
            name: m.name || '',
            phone: m.phone || '',
            employee_number: m.employee_number || '',
            notes: m.notes || '',
            hourly_rate: m.hourly_rate || '',
            commission_percentage: m.commission_percentage || '',
        });
        setEditModalOpen(true);
    };

    const submitEdit = () => {
        if (!editForm.name) return toast.error('Nama mekanik diperlukan');
        setEditing(true);

        router.patch(route('mechanics.update', editId), editForm, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Mekanik diperbarui');
                setEditModalOpen(false);
                setEditForm({ name: '', phone: '', employee_number: '', notes: '', hourly_rate: '', commission_percentage: '' });
                router.reload();
            },
            onError: () => {
                toast.error('Gagal memperbarui mekanik');
            },
            onFinish: () => setEditing(false),
        });
    };

    return (
        <>
            <Head title="Mekanik" />

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Mekanik</h1>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{mechanics.total ?? totalMechanics} mekanik terdaftar untuk penugasan order layanan.</p>
                </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1">
                            <button
                                onClick={() => setViewMode('grid')}
                                aria-label="Tampilan kartu"
                                aria-pressed={viewMode === 'grid'}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                title="Tampilan kartu"
                            >
                                <IconLayoutGrid size={18} />
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                aria-label="Tampilan daftar"
                                aria-pressed={viewMode === 'list'}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${viewMode === 'list' ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                title="Tampilan daftar"
                            >
                                <IconList size={18} />
                            </button>
                        </div>
                        <div className="w-full sm:w-64">
                            <Search route={route('mechanics.index')} placeholder="Cari nama mekanik" initialValue={initialSearch} />
                        </div>
                        <Button type="link" href={route('mechanics.create')} icon={<IconCirclePlus size={18} />} label="Tambah Mekanik" />
                    </div>
                </div>

                {liveItems && liveItems.length > 0 ? (
                    <>
                        {viewMode === 'grid' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {liveItems.map((m) => (
                                        <MechanicCard key={m.id} mechanic={m} onQuickEdit={openEdit} isHighlighted={false} />
                                ))}
                            </div>
                        ) : (
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <Table>
                                        <Table.Thead>
                                            <tr>
                                                <Table.Th>No</Table.Th>
                                                <Table.Th>Nama</Table.Th>
                                                <Table.Th>Kontak</Table.Th>
                                                <Table.Th>No. Pegawai</Table.Th>
                                                <Table.Th className="text-right">Tarif per Jam</Table.Th>
                                                <Table.Th className="text-right">Komisi</Table.Th>
                                                <Table.Th>Catatan</Table.Th>
                                                <Table.Th className="text-right">Aksi</Table.Th>
                                            </tr>
                                        </Table.Thead>
                                        <Table.Tbody>
                                            {liveItems.map((m, idx) => (
                                                <tr key={m.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <Table.Td>{idx + 1 + ((mechanics.current_page || 1) - 1) * (mechanics.per_page || mechanics.data.length)}</Table.Td>
                                                    <Table.Td className="font-medium text-slate-900 dark:text-slate-50">{m.name}</Table.Td>
                                                    <Table.Td>{m.phone || '-'}</Table.Td>
                                                    <Table.Td>{m.employee_number || '-'}</Table.Td>
                                                    <Table.Td className="text-right tabular-nums">Rp {(m.hourly_rate || 0).toLocaleString('id-ID')}</Table.Td>
                                                    <Table.Td className="text-right tabular-nums">{Number(m.commission_percentage || 0).toLocaleString('id-ID')}%</Table.Td>
                                                    <Table.Td>{m.notes || '-'}</Table.Td>
                                                    <Table.Td className="text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button onClick={() => openEdit(m)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                                                <IconPencilCog size={14} className="mr-1" /> Edit
                                                            </button>
                                                            <Button type="delete" icon={<IconTrash size={14} />} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-danger-200 bg-danger-50 px-3 py-1.5 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-100 dark:border-danger-800 dark:bg-danger-900/20 dark:text-danger-300 dark:hover:bg-danger-900/40" url={route('mechanics.destroy', m.id)} label="Hapus" />
                                                        </div>
                                                    </Table.Td>
                                                </tr>
                                            ))}
                                        </Table.Tbody>
                                </Table>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                            <IconDatabaseOff size={28} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        </div>
                        <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-50">{initialSearch ? 'Tidak ada mekanik yang cocok' : 'Belum ada mekanik'}</h3>
                        <p className="mb-5 max-w-md text-sm text-slate-500 dark:text-slate-400">{initialSearch ? 'Tidak ada mekanik untuk pencarian ini. Reset pencarian untuk melihat semua mekanik.' : 'Tambahkan mekanik agar order layanan bisa ditugaskan.'}</p>
                        {initialSearch ? (
                            <button type="button" onClick={() => router.get(route('mechanics.index'))} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Reset Pencarian</button>
                        ) : (
                            <Button type="link" href={route('mechanics.create')} icon={<IconCirclePlus size={18} />} label="Tambah Mekanik Pertama" />
                        )}
                    </div>
                )}

                {mechanics.last_page > 1 && <Pagination links={mechanics.links} />}



            <Modal show={editModalOpen} onClose={() => setEditModalOpen(false)} maxWidth="md" scrollable={false} panelClassName="bg-transparent shadow-none overflow-y-auto">
                    <div className="relative w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">Edit Mekanik</h2>
                        <p className="mb-4 mt-0.5 text-sm text-slate-500 dark:text-slate-400">Perbarui data mekanik untuk penugasan dan komisi.</p>
                        <div className="space-y-3">
                            <div><label htmlFor="edit-mechanic-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Nama Mekanik</label><input id="edit-mechanic-name" placeholder="Nama Mekanik" value={editForm.name} onChange={(e) => setEditForm({...editForm, name: e.target.value})} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" /></div>
                            <div><label htmlFor="edit-mechanic-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">No. Telepon</label><input id="edit-mechanic-phone" placeholder="No. Telepon" value={editForm.phone} onChange={(e) => setEditForm({...editForm, phone: e.target.value})} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" /></div>
                            <div><label htmlFor="edit-mechanic-number" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">No. Pegawai</label><input id="edit-mechanic-number" placeholder="No. Pegawai" value={editForm.employee_number} onChange={(e) => setEditForm({...editForm, employee_number: e.target.value})} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" /></div>
                            <div><label htmlFor="edit-mechanic-rate" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tarif per Jam (Rp)</label><input id="edit-mechanic-rate" type="number" min="0" placeholder="Tarif per Jam (Rp)" value={editForm.hourly_rate} onChange={(e) => setEditForm({...editForm, hourly_rate: e.target.value})} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" /></div>
                            <div><label htmlFor="edit-mechanic-commission" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Komisi Default (%)</label><input id="edit-mechanic-commission" type="number" min="0" max="100" step="0.01" placeholder="Komisi Default (%)" value={editForm.commission_percentage} onChange={(e) => setEditForm({...editForm, commission_percentage: e.target.value})} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" /></div>
                            <div><label htmlFor="edit-mechanic-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Catatan</label><textarea id="edit-mechanic-notes" placeholder="Catatan mekanik" value={editForm.notes} onChange={(e) => setEditForm({...editForm, notes: e.target.value})} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50" rows={3} /></div>

                            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                                <button type="button" onClick={() => setEditModalOpen(false)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
                                <button onClick={submitEdit} disabled={editing} className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">{editing ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
                            </div>
                        </div>
                    </div>
            </Modal>
        </>
    );
}
