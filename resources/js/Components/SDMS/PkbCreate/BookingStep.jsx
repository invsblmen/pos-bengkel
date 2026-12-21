import { useEffect, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import { formatRupiah } from '@/Utils/format';
import { Field, Input, inputClass } from './shared';

export function BookingStep({ data, setData }) {
    const setBooking = (key, value) => setData((current) => ({ ...current, booking: { ...current.booking, [key]: value } }));
    const vehicle = data.vehicle || {};
    const [checking, setChecking] = useState(true);
    const [bookingRows, setBookingRows] = useState([]);
    const [bookingComplaint, setBookingComplaint] = useState('');
    const [bookingAmount, setBookingAmount] = useState(null);
    const bookingHttp = useHttp({});

    // Baca booking JSON lewat useHttp. Respons 422 useHttp resolve
    // lewat onError, jadi diubah kembali menjadi penolakan agar catch
    // senyap lama tetap menjalankan fallback-nya. Hanya panggilan
    // berbody JSON yang dimigrasi di bawah; InfoFromBook dan
    // GetReason tetap axios karena hasilnya dipakai sebagai string
    // mentah (GUID booking dan catatan alasan) yang bisa berupa body
    // teks/XML, sedangkan useHttp selalu JSON.parse body respons
    // sehingga string mentah gagal parse dan booking/catatan hilang.
    const getBooking = async (url) => {
        const payload = await bookingHttp.get(url);
        if (payload === undefined) throw new Error('Gagal memuat data booking SDMS.');
        return payload;
    };

    // Cek booking yang menempel pada kendaraan ini di SDMS (Info Booking):
    // InfoFromBook mencari booking dari nomor polisi, sisanya melengkapi
    // alasan, keluhan saat booking, dan status booking brompit.
    useEffect(() => {
        let cancelled = false;
        const plateNumber = vehicle.plateNumber || '';
        const engineNumber = vehicle.engineNumber || '';
        const idVehicle = vehicle.idVehicle || '';
        const finish = () => { if (!cancelled) setChecking(false); };
        if (!plateNumber && !engineNumber) { setChecking(false); return undefined; }

        const jobs = [];
        if (plateNumber) {
            jobs.push(axios.get('/api/docs-proxy/booking/BookingSlot/InfoFromBook', { params: { vehiclenumber: plateNumber } })
                .then(async (response) => {
                    if (cancelled) return;
                    const bookingId = typeof response.data === 'string' ? response.data : '';
                    if (!bookingId || bookingId === '00000000-0000-0000-0000-000000000000') return;
                    setData((current) => ({ ...current, booking: { ...current.booking, found: true, bookingNumber: bookingId } }));
                    try {
                        const detail = await getBooking(`/api/docs-proxy/booking/BookingSlot/InfoBookEst?${new URLSearchParams({ idbooking: bookingId })}`);
                        if (!cancelled && Array.isArray(detail)) setBookingRows(detail);
                    } catch (error) { /* detail booking gagal dimuat, nomor booking tetap tampil */ }
                })
                .catch(() => {}));
        }
        if (idVehicle) {
            jobs.push(axios.get('/api/docs-proxy/booking/BookingSlot/GetReason', { params: { idvehicle: idVehicle } })
                .then((response) => {
                    if (cancelled || typeof response.data !== 'string' || !response.data) return;
                    setData((current) => ({ ...current, booking: { ...current.booking, notes: current.booking.notes || response.data } }));
                })
                .catch(() => {}));
        }
        if (engineNumber) {
            jobs.push(getBooking(`/api/docs-proxy/booking/brompit/lamentation?${new URLSearchParams({ idmachine: engineNumber })}`)
                .then((result) => {
                    if (cancelled) return;
                    const payload = result?.Data ?? result?.data ?? null;
                    if (!payload) return;
                    const text = typeof payload === 'string' ? payload : (payload.Lamentation || payload.lamentation || payload.complaint || payload.Keluhan || '');
                    if (text) setBookingComplaint(text);
                })
                .catch(() => {}));
            jobs.push(getBooking(`/api/docs-proxy/booking/brompit/GetDataBookingAmount/${encodeURIComponent(engineNumber)}`)
                .then((result) => {
                    if (cancelled) return;
                    const amount = result?.Data ?? result?.data ?? result;
                    if (typeof amount === 'number') setBookingAmount(amount);
                })
                .catch(() => {}));
        }
        Promise.allSettled(jobs).then(finish);
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="space-y-4">
            {checking && <p className="text-sm text-slate-500">Memeriksa booking di SDMS...</p>}
            {bookingComplaint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-900 dark:bg-amber-950/40"><p className="font-semibold text-amber-900 dark:text-amber-200">Keluhan saat booking</p><p className="mt-1 whitespace-pre-line">{bookingComplaint}</p></div>}
            {typeof bookingAmount === 'number' && bookingAmount > 0 && <p className="text-sm text-slate-500">Jumlah booking tercatat di SDMS: <b>{formatRupiah(bookingAmount)}</b></p>}
            {bookingRows.length > 0 && <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"><p className="text-sm font-semibold">Detail estimasi booking dari SDMS</p><ul className="mt-2 space-y-1 text-sm">{bookingRows.map((row, rowIndex) => <li key={rowIndex} className="flex items-center justify-between gap-3"><span>{row.name || row.Name || row.serviceName || row.ServiceName || row.description || row.Description || 'Item booking'}</span><span>{formatRupiah(Number(row.price ?? row.Price ?? row.amount ?? row.Amount ?? 0))}</span></li>)}</ul></div>}
            {data.booking.found ? <div className="grid gap-4 rounded-xl border border-slate-200 p-5 md:grid-cols-2 dark:border-slate-800"><Field label="Nomor Booking"><Input value={data.booking.bookingNumber} onChange={(e) => setBooking('bookingNumber', e.target.value)} /></Field><Field label="Tanggal Booking"><Input type="date" value={data.booking.date} onChange={(e) => setBooking('date', e.target.value)} /></Field><Field label="Nama Pelanggan"><Input value={data.booking.customerName} onChange={(e) => setBooking('customerName', e.target.value)} /></Field><Field label="No Handphone"><Input value={data.booking.phone} onChange={(e) => setBooking('phone', e.target.value)} /></Field><Field label="Catatan" className="md:col-span-2"><textarea className={inputClass} value={data.booking.notes} onChange={(e) => setBooking('notes', e.target.value)} /></Field></div> : !checking && <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700"><p className="font-semibold text-slate-700 dark:text-slate-200">Tidak ada informasi booking</p><p className="mt-1 text-sm text-slate-500">PKB tetap dapat diselesaikan tanpa booking.</p></div>}
        </div>
    );
}
