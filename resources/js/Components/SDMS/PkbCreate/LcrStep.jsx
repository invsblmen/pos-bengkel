import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useHttp } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { Field, Input, Select } from './shared';
import { LCR_STEP_SEED, parseBookingSlots, parseLcrSteps } from './parsers';

export function LcrStep({ data, setData, errors }) {
    const setLcr = (key, value) => setData((current) => ({ ...current, lcr: { ...current.lcr, [key]: value } }));
    const [stepOptions, setStepOptions] = useState(LCR_STEP_SEED);
    const [lcrNotice, setLcrNotice] = useState('');
    const [slotLoading, setSlotLoading] = useState(false);
    const [slotInfo, setSlotInfo] = useState(null);
    const lcrInitRef = useRef(false);
    const lcrHttp = useHttp({});

    // Baca LCR lewat useHttp. Respons 422 useHttp resolve lewat
    // onError, jadi diubah kembali menjadi penolakan agar catch lama
    // tetap mempertahankan fallback opsi tertangkap/pemberitahuan.
    const getLcr = async (url) => {
        const payload = await lcrHttp.get(url);
        if (payload === undefined) throw new Error('Gagal memuat data LCR SDMS.');
        return payload;
    };

    // Muat opsi langkah LCR dan cek apakah kendaraan sudah punya PKB
    // (LCR/reguler) hari ini - pemberitahuan saja, tidak memblokir.
    useEffect(() => {
        if (lcrInitRef.current) return;
        lcrInitRef.current = true;
        (async () => {
            try {
                const payload = await getLcr('/api/docs-proxy/lov/stepslcr');
                const options = parseLcrSteps(payload);
                if (options.length) setStepOptions(options);
            } catch {
                // Nilai tertangkap tetap dipakai.
            }
            const frame = String(data.vehicle?.chassisNumber || '').replace(/^MH1/i, '');
            if (frame) {
                try {
                    const payload = await getLcr(`/api/docs-proxy/reception/pkb/checkLCR?${new URLSearchParams({ norangka: frame })}`);
                    const result = typeof payload === 'string' ? JSON.parse(payload) : payload;
                    if (result?.pkblcrtoday) setLcrNotice('Kendaraan ini sudah memiliki PKB LCR hari ini.');
                    else if (result?.pkbregulartoday) setLcrNotice('Kendaraan ini sudah memiliki PKB reguler hari ini.');
                } catch {
                    // Hanya pemberitahuan; abaikan bila gagal.
                }
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Pilihan Kesediaan mengatur field lain persis seperti SDMS: Alasan
    // hanya aktif untuk Tidak Bersedia, Tanggal Booking hanya muncul
    // untuk Di Cek di Lain Waktu, Hasil hanya aktif untuk Bersedia
    // Langsung; nilai yang tidak relevan dibersihkan.
    const setAvailability = (value) => {
        setSlotInfo(null);
        setData((current) => ({
            ...current,
            lcr: {
                ...current.lcr,
                customerAvailability: value,
                rejectionReason: value === 'Tidak Bersedia' ? current.lcr.rejectionReason : '',
                bookingDate: value === 'Bersedia Di Cek di Lain Waktu' ? current.lcr.bookingDate : '',
                inspectionResult: value === 'Bersedia Langsung dilakukan Pengecekan' ? current.lcr.inspectionResult : '',
            },
        }));
    };

    // Tombol Cek Alokasi: baca slot booking pada Tanggal Booking lewat
    // master/BookingSlot/ReadSlots dan tampilkan ringkasannya per jam.
    // Tetap axios: responsnya XML string, sedangkan useHttp selalu
    // JSON.parse body respons sehingga XML gagal parse sebelum sampai
    // ke parseBookingSlots.
    const checkAllocation = async () => {
        if (!data.lcr.bookingDate) {
            toast.error('Pilih Tanggal Booking dulu untuk cek alokasi');
            return;
        }
        setSlotLoading(true);
        try {
            const response = await axios.get('/api/docs-proxy/master/BookingSlot/ReadSlots', { params: { tanggal: data.lcr.bookingDate } });
            setSlotInfo(parseBookingSlots(response.data));
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gagal memeriksa alokasi slot ke SDMS');
        } finally {
            setSlotLoading(false);
        }
    };

    const availability = data.lcr.customerAvailability;
    return (
        <div className="space-y-5">
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                        <tr>{['No', 'Steps', 'Kode Dealer', 'Tanggal PKB', 'Kesediaan Konsumen', 'Alasan Penolakan Konsumen', 'Hasil Pengecekan', 'Batal PKB?'].map((header) => <th scope="col" key={header} className="px-3 py-3">{header}</th>)}</tr>
                    </thead>
                    <tbody><tr><td colSpan="8" className="px-4 py-10 text-center text-slate-500">No records found</td></tr></tbody>
                </table>
            </div>
            {lcrNotice && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">{lcrNotice}</p>}
            <div className="grid gap-4 md:grid-cols-3">
                <Field label="Kesediaan Customer Check" required error={errors['lcr.customerAvailability']}><Select value={availability} onChange={(e) => setAvailability(e.target.value)}><option value="">Pilih</option><option>Bersedia Langsung dilakukan Pengecekan</option><option>Bersedia Di Cek di Lain Waktu</option><option>Tidak Bersedia</option></Select></Field>
                <Field label="Alasan Tidak Bersedia" required={availability === 'Tidak Bersedia'} error={errors['lcr.rejectionReason']}><Select value={data.lcr.rejectionReason} disabled={availability !== 'Tidak Bersedia'} onChange={(e) => setLcr('rejectionReason', e.target.value)}><option value="">Pilih alasan</option><option>Tidak memiliki waktu dan terdapat urusan lain</option><option>Motor di rasa masih dalam kondisi baik</option><option>Bukan Pemilik Motor, dan tidak bisa memberikan Keputusan</option><option>Hanya mau service</option></Select></Field>
                <Field label="Hasil Pengecekan" error={errors['lcr.inspectionResult']}><Select value={data.lcr.inspectionResult} disabled={availability !== 'Bersedia Langsung dilakukan Pengecekan'} onChange={(e) => setLcr('inspectionResult', e.target.value)}><option value="">Pilih hasil</option>{stepOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></Field>
            </div>
            {availability === 'Bersedia Di Cek di Lain Waktu' && (
                <div className="space-y-2">
                    <div className="grid gap-4 md:grid-cols-3">
                        <Field label="Tanggal Booking" required error={errors['lcr.bookingDate']}>
                            <div className="flex gap-2"><Input type="date" value={data.lcr.bookingDate} onChange={(e) => { setLcr('bookingDate', e.target.value); setSlotInfo(null); }} /><button type="button" onClick={checkAllocation} disabled={slotLoading} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold disabled:opacity-60 dark:border-slate-700">{slotLoading ? 'Sedang memeriksa...' : 'Cek Alokasi'}</button></div>
                        </Field>
                    </div>
                    {slotInfo && (
                        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                            <p className="font-semibold tracking-wide text-slate-500">ALOKASI SLOT {data.lcr.bookingDate}</p>
                            {slotInfo.length === 0 && <p>Tidak ada slot pada tanggal ini.</p>}
                            {slotInfo.map((slot) => <p key={slot.start}>{slot.start} - {slot.end}: <span className="font-semibold">{slot.available > 0 ? `${slot.available} dari ${slot.capacity} slot tersedia` : 'Penuh'}</span></p>)}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
