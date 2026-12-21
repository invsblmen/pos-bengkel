import { useRef, useState } from 'react';
import { useHttp } from '@inertiajs/react';
import { fetchLov, getJson, parseCustomerNameResults, parseVehicleFilterResults } from './parsers';

// Pencarian nama konsumen ke LOV/customername SDMS (typeahead Data
// Pemilik), pola yang sama dengan useVehicleSearch.
export function useCustomerSearch() {
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [open, setOpen] = useState(false);
    const timer = useRef(null);
    const seq = useRef(0);
    const customerHttp = useHttp({});

    const search = (value) => {
        const query = (value || '').trim();
        window.clearTimeout(timer.current);
        if (query.length < 3) {
            setResults([]);
            setOpen(false);
            setSearching(false);
            return;
        }
        setSearching(true);
        timer.current = window.setTimeout(async () => {
            const currentSeq = ++seq.current;
            try {
                const payload = await getJson(customerHttp, `/api/docs-proxy/LOV/customername?${new URLSearchParams({ name: query })}`);
                if (currentSeq !== seq.current) return;
                setResults(parseCustomerNameResults(payload));
                setOpen(true);
            } catch {
                if (currentSeq !== seq.current) return;
                setResults([]);
                setOpen(false);
            } finally {
                if (currentSeq === seq.current) setSearching(false);
            }
        }, 600);
    };

    const close = () => {
        setOpen(false);
        setResults([]);
    };

    return { results, searching, open, setOpen, search, close };
}

// Rantai wilayah SDMS: province -> city -> district -> village; tiap level
// diambil dari LOV dengan idparent = Key level di atasnya. Nilai yang
// disimpan di form adalah Key (GUID), sama seperti payload Create PKB SDMS.
export function useRegionChain() {
    const [lists, setLists] = useState({ province: [], city: [], district: [], village: [] });
    const regionHttp = useHttp({});

    const load = async (level, idparent = '') => {
        try {
            const items = await fetchLov(level, idparent, regionHttp);
            setLists((current) => ({ ...current, [level]: items }));
            return items;
        } catch {
            setLists((current) => ({ ...current, [level]: [] }));
            return [];
        }
    };

    const clearFrom = (level) => {
        const order = ['province', 'city', 'district', 'village'];
        setLists((current) => {
            const next = { ...current };
            order.slice(order.indexOf(level)).forEach((key) => { next[key] = []; });
            return next;
        });
    };

    return { lists, load, clearFrom };
}

// Pencarian typeahead ke vehicleidentification SDMS, sama seperti perilaku
// SDMS: mengetik di field memicu pencarian, memilih hasil mengisi data.
// buildFilter menerima teks ketikan dan mengembalikan objek filterData.
export function useVehicleSearch(buildFilter) {
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [open, setOpen] = useState(false);
    const timer = useRef(null);
    const seq = useRef(0);
    const vehicleHttp = useHttp({});

    const search = (value) => {
        const query = (value || '').trim();
        window.clearTimeout(timer.current);
        if (query.length < 3) {
            setResults([]);
            setOpen(false);
            setSearching(false);
            return;
        }
        setSearching(true);
        timer.current = window.setTimeout(async () => {
            const currentSeq = ++seq.current;
            try {
                const payload = await getJson(vehicleHttp, `/api/docs-proxy/reception/vehicleidentification?${new URLSearchParams({
                    page: 1,
                    size: 10,
                    filterData: JSON.stringify(buildFilter(query)),
                })}`);
                if (currentSeq !== seq.current) return;
                setResults(parseVehicleFilterResults(payload));
                setOpen(true);
            } catch {
                if (currentSeq !== seq.current) return;
                setResults([]);
                setOpen(false);
            } finally {
                if (currentSeq === seq.current) setSearching(false);
            }
        }, 600);
    };

    const close = () => {
        setOpen(false);
        setResults([]);
    };

    return { results, searching, open, setOpen, search, close };
}
