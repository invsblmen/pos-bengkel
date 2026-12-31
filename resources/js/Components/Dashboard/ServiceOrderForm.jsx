import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, useForm, useHttp, usePage, router } from '@inertiajs/react';
import QuickIntakeSearch from '@/Components/Dashboard/QuickIntakeSearch';
import ServiceOrderLayout from '@/Layouts/ServiceOrderLayout';
import DiscountModeToggle from '@/Components/ServiceOrder/DiscountModeToggle';
import VehicleSelect from '@/Components/ServiceOrder/VehicleSelect';
import CustomerSelect from '@/Components/ServiceOrder/CustomerSelect';
import MechanicSelect from '@/Components/ServiceOrder/MechanicSelect';
import OdometerCheckInModal from '@/Components/ServiceOrder/OdometerCheckInModal';
import QuickCreateVehicleModal from '@/Components/Dashboard/QuickCreateVehicleModal';
import QuickCreatePartModal from '@/Components/Dashboard/QuickCreatePartModal';
import VehicleHistoryModal from '@/Components/ServiceOrder/VehicleHistoryModal';
import PaymentReceiptModal from '@/Components/PaymentReceiptModal';
import {
    IconDeviceFloppy,
    IconTrash,
    IconPlus,
    IconClipboardList,
    IconReceipt,
    IconSearch,
    IconTools,
    IconPackage,
    IconAlertTriangle,
    IconPlayerPlay,
    IconArrowLeft,
    IconCheck,
    IconChevronDown,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import { nowLocalDateTime, toDisplayDate } from '@/Utils/datetime';
import { roundToCashDenomination } from '@/Utils/cashRounding';
import VoucherInput from '@/Components/VoucherInput';
import AuditReasonField from '@/Components/Dashboard/AuditReasonField';
import { formatCurrency } from '@/Utils/format';
import { formatPlate } from '@/Utils/plate';
import { confirmAction } from '@/Utils/confirm';
import { resolveSdmsWilayah } from '@/Utils/sdmsWilayah';

// Respons simpan pelanggan/kendaraan dinormalkan ke bentuk prop
// halaman (customers[].vehicles, vehicles[].customer/vehicle_type)
// agar kartu identitas dan Info Motor tidak membaca field kosong.
const normalizeSavedCustomer = (raw, vehicles = []) => (raw?.id ? {
    ...raw,
    vehicles: Array.isArray(raw.vehicles) ? raw.vehicles : vehicles,
} : null);

const normalizeSavedVehicle = (raw, customer = null) => (raw?.id ? {
    ...raw,
    customer_id: raw.customer_id ?? customer?.id ?? null,
    customer: raw.customer ?? (customer ? { id: customer.id, name: customer.name, phone: customer.phone } : null),
    vehicle_type_id: raw.vehicle_type_id ?? null,
    vehicle_type: raw.vehicle_type ?? null,
} : null);

const generateSubmissionToken = () => {
    if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

// Formulir bersama Buat dan Edit Order Service. Alur lapangan: jasa
// ditentukan di awal, sparepart menyusul setelah motor dicek, mekanik
// boleh kosong sampai mulai dikerjakan, pembayaran pilihan (kosong, DP,
// atau lunas), tanpa janji estimasi selesai. Kontrak payload store dan
// update tidak berubah; mode hanya mengubah nilai awal dan tujuan simpan.
export default function ServiceOrderForm({ mode = 'create', order = null, customers, mechanics, vehicles, tags, partCategories = [], activeServiceOrders, cashDenominations = [] }) {
    const isEdit = mode === 'edit';
    const { auth } = usePage().props;
    const canSearchSdms = Boolean(auth?.permissions?.['sdms-pkb-manage']);
    const { data, setData, post, put, processing, errors, isDirty } = useForm({
        submission_token: generateSubmissionToken(),
        customer_id: order?.customer_id || '',
        vehicle_id: order?.vehicle_id || '',
        mechanic_id: order?.mechanic_id || '',
        status: order?.status || 'pending',
        odometer_km: order?.odometer_km || '',
        estimated_start_at: order?.estimated_start_at || nowLocalDateTime(),
        estimated_finish_at: order?.estimated_finish_at || nowLocalDateTime(),
        notes: order?.notes || '',
        voucher_code: order?.voucher_code || '',
        maintenance_type: order?.maintenance_type || '',
        next_service_km: order?.next_service_km || '',
        next_service_date: order?.next_service_date || '',
        tags: order?.tags?.map((t) => t.id) || [],
        items: (order?.items || []).map((item) => ({
            service_id: item.service_id,
            service_title: item.service_title || '',
            service_price: Number(item.service_price || 0),
            service_discount_type: item.service_discount_type || 'none',
            service_discount_value: item.service_discount_value || 0,
            auto_discount_override_reason: item.auto_discount_override_reason || '',
            is_external_work: !!item.is_external_work,
            external_cost: item.external_cost ?? '',
            external_worker_name: item.external_worker_name || '',
            parts: (item.parts || []).map((part) => ({
                part_id: part.part_id,
                qty: part.qty,
                price: part.price,
                discount_type: part.discount_type || 'none',
                discount_value: part.discount_value || 0,
                part_number: part.part_number,
                part_name: part.part_name || '',
                part_stock: part.part_stock ?? null,
            })),
        })),
        discount_type: order?.discount_type || 'none',
        discount_value: order?.discount_value || 0,
        audit_reason: '',
        tax_type: order?.tax_type || 'none',
        tax_value: order?.tax_value || 0,
        payment_method: order?.payment_method || 'cash',
        idempotency_key: '',
        payment_records: [],
        paid_amount: order?.paid_amount || 0,
        payment_meta: order?.payment_meta || {},
        transfer_destination: order?.transfer_destination || '',
    });

    const [customerVehicles, setCustomerVehicles] = useState([]);
    const [liveCustomers, setLiveCustomers] = useState(customers || []);
    const [liveVehicles, setLiveVehicles] = useState(vehicles || []);
    const [showVehicleModal, setShowVehicleModal] = useState(false);
    const [vehicleSearchTerm, setVehicleSearchTerm] = useState('');
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [vehicleHistory, setVehicleHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    const [showPartModal, setShowPartModal] = useState(false);
    const [partSearchTerm, setPartSearchTerm] = useState('');
    const [showCheckIn, setShowCheckIn] = useState(false);
    const [checkIn, setCheckIn] = useState({ odometer_km: '', notes: '' });
    const [insights, setInsights] = useState({ last_km: {}, vehicle_km: null, last_order_km: null, previous_odometer_km: null });
    const [vehicleInfoState, setVehicleInfoState] = useState('idle'); // idle | loading | ready | error
    const [mobileView, setMobileView] = useState('services'); // 'services' | 'summary'
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Discount & Tax Modes
    const [discountMode, setDiscountMode] = useState(order?.discount_type === 'percent' ? 'percent' : 'nominal');
    const [taxMode, setTaxMode] = useState(order?.tax_type === 'percent' ? 'percent' : 'nominal');
    const [adjustmentsOpen, setAdjustmentsOpen] = useState(Boolean(order?.voucher_code || Number(order?.discount_value || 0) > 0 || Number(order?.tax_value || 0) > 0 || (['ready_to_pickup', 'completed'].includes(order?.status) && (order?.items || []).some((item) => item.is_external_work))));

    // Item terpilih yang penyuntingnya terbuka di kolom tengah, dan
    // jasa tujuan sparepart (null berarti jasa terakhir).
    const [expandedItemIndex, setExpandedItemIndex] = useState(null);
    const [targetItemIndex, setTargetItemIndex] = useState(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    // Katalog tengah: tab Jasa dan Sparepart berkartu.
    const [catalogTab, setCatalogTab] = useState('services');
    const [catalogSearch, setCatalogSearch] = useState('');
    // Pencarian katalog server: hasil terbatas, part tidak pernah
    // dimuat seluruhnya. Saklar tampilkan semua mematikan saringan
    // kesesuaian tipe motor.
    const [catalogResults, setCatalogResults] = useState([]);
    const [catalogLoading, setCatalogLoading] = useState(false);
    const [catalogSearched, setCatalogSearched] = useState(false);
    const [catalogError, setCatalogError] = useState('');
    const [showAllCatalog, setShowAllCatalog] = useState(false);
    const identityHttp = useHttp({});
    const pickerHttp = useHttp({});

    // Pencarian pemilih manual ke server berbatas; hasil digabung ke
    // daftar lokal agar kartu identitas dan pemilik kendaraan terbaca.
    const mergeLive = useCallback((setter, rows) => {
        setter((prev) => {
            const byId = new Map(prev.filter((row) => row?.id).map((row) => [Number(row.id), row]));
            rows.forEach((row) => { if (row?.id) byId.set(Number(row.id), { ...byId.get(Number(row.id)), ...row }); });
            return [...byId.values()];
        });
    }, []);
    const searchCustomers = useCallback(async (keyword) => {
        const response = await pickerHttp.get(`${route('customers.search')}?${new URLSearchParams({ q: keyword, limit: '20' })}`);
        const rows = response?.data || [];
        mergeLive(setLiveCustomers, rows);
        mergeLive(setLiveVehicles, rows.flatMap((row) => row.vehicles || []));
        return rows;
    }, [mergeLive]);
    const searchVehicles = useCallback(async (keyword) => {
        const response = await pickerHttp.get(`${route('service-orders.local-search')}?${new URLSearchParams({ q: keyword })}`);
        const rows = (response?.data || []).filter((row) => row.vehicle_id).map((row) => ({
            id: row.vehicle_id,
            customer_id: row.customer_id,
            plate_number: row.plate_number,
            brand: row.brand,
            model: row.model,
            vehicle_type_id: row.vehicle_type_id,
            customer: row.customer_id ? { id: row.customer_id, name: row.customer_name, phone: row.customer_phone } : null,
        }));
        mergeLive(setLiveVehicles, rows);
        mergeLive(setLiveCustomers, rows.filter((row) => row.customer).map((row) => ({ ...row.customer, vehicles: [row] })));
        return rows;
    }, [mergeLive]);
    const catalogHttp = useHttp({});
    const catalogSeq = useRef(0);
    // Draf identitas dari hasil SDMS: bisa dikoreksi, lalu disimpan
    // sebagai data lokal lewat jalur pelanggan/kendaraan yang sudah ada.
    const [identityDraft, setIdentityDraft] = useState(null);
    const [savingIdentity, setSavingIdentity] = useState(false);
    const [identityError, setIdentityError] = useState('');
    // Kolom kiri ringkas: pencarian di atas, isi manual dilipat, dan
    // sesudah terpilih tampil kartu identitas, bukan dropdown dobel.
    const [manualOpen, setManualOpen] = useState(false);
    const [identitySource, setIdentitySource] = useState(null);
    // Kilometer sebelumnya dari kandidat pencarian (SDMS/lokal). Hanya
    // acuan tampilan dan batas bawah; field odometer tetap diisi manual.
    const [candidatePrevKm, setCandidatePrevKm] = useState(null);
    const [searchKey, setSearchKey] = useState(0);
    const [submitStatus, setSubmitStatus] = useState(null);
    const [voucherPreview, setVoucherPreview] = useState(null);
    // Override potongan otomatis per jasa (id jasa unik per order):
    // terbuka bila alasan tersimpan ada; alasan kosong berarti aturan jalan.
    const [overrideOpenIds, setOverrideOpenIds] = useState(() => new Set(
        (order?.items || []).filter((item) => String(item.auto_discount_override_reason || '').trim()).map((item) => item.service_id),
    ));

    useEffect(() => {
        if (errors?.voucher_code || errors?.discount_value || errors?.tax_value) setAdjustmentsOpen(true);
    }, [errors?.voucher_code, errors?.discount_value, errors?.tax_value]);

    // Peringatan meninggalkan halaman dengan perubahan belum tersimpan.
    useEffect(() => {
        if (!isDirty || isSubmitting) return undefined;
        const warn = (event) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty, isSubmitting]);


    const normalizePartDiscountType = (part) => {
        const rawType = part?.discount_type || part?.discount_mode || 'none';

        if (rawType === 'nominal') return 'fixed';
        if (rawType === 'fixed' || rawType === 'percent') return rawType;

        return 'none';
    };
    const normalizePartDiscountValue = (part) => Number(part?.discount_value || 0);

    const calculatePartFinalAmount = (part) => {
        const amount = Number(part?.price || 0) * Number(part?.qty || 0);
        const discountType = normalizePartDiscountType(part);
        const discountValue = normalizePartDiscountValue(part);
        const discount = discountType === 'percent'
            ? amount * (discountValue / 100)
            : discountType === 'fixed'
                ? discountValue
                : 0;

        return Math.max(0, amount - discount);
    };

    const handlePaymentConfirm = (paymentData) => {
        const paymentReceivedAt = new Date().toISOString();
        setData('payment_method', paymentData.payment_method || 'cash');
        setData('idempotency_key', paymentData.idempotency_key || paymentData.payment_meta?.idempotency_key || '');
        setData('payment_records', paymentData.payment_records || paymentData.payment_meta?.payment_records || []);
        setData('paid_amount', Number(paymentData.paid_amount || 0));
        setData('applied_amount', Number((paymentData.applied_amount ?? paymentData.paid_amount) || 0));
        setData('transfer_destination', paymentData.transfer_destination || '');
        setData('payment_meta', {
            ...(paymentData.payment_meta || {}),
            payment_received_at: paymentReceivedAt,
        });
        setShowPaymentModal(false);
        toast.success('Data pembayaran tersimpan');
    };

    useEffect(() => {
        setLiveCustomers(customers || []);
    }, [customers]);

    useEffect(() => {
        setLiveVehicles(vehicles || []);
    }, [vehicles]);


    // Filter vehicles that are currently in active service orders
    const vehiclesInService = useMemo(() => {
        if (!activeServiceOrders || !Array.isArray(activeServiceOrders)) return [];
        return activeServiceOrders
            .filter((active) => active.id !== order?.id && ['pending', 'in_progress', 'ready_to_pickup'].includes(active.status))
            .map(order => order.vehicle_id);
    }, [activeServiceOrders]);

    // Check if vehicle is currently in service
    const isVehicleInService = (vehicleId) => {
        return vehiclesInService.includes(parseInt(vehicleId));
    };

    // Get available vehicles (not in active service)
    const availableVehicles = useMemo(() => {
        return liveVehicles.filter(v => v?.id && !isVehicleInService(v.id));
    }, [liveVehicles, vehiclesInService]);

    // Get vehicle service status info
    const getVehicleServiceStatus = (vehicleId) => {
        if (!activeServiceOrders || !Array.isArray(activeServiceOrders)) return null;
        const active = activeServiceOrders.find(o => o.vehicle_id === parseInt(vehicleId) && o.id !== order?.id);
        if (!active) return null;

        return {
            id: active.id,
            status: active.status,
            orderNumber: active.order_number,
            statusText: active.status === 'pending' ? 'Menunggu' : active.status === 'ready_to_pickup' ? 'Siap Diambil' : 'Dikerjakan'
        };
    };

    // Kilometer sebelumnya dari server: terbesar order lain kendaraan
    // ini, definisi yang sama dengan validasi simpan.
    const prevKm = [insights.previous_odometer_km, candidatePrevKm]
        .filter((value) => value !== null && value !== undefined && value !== '')
        .reduce((max, value) => Math.max(max, Number(value)), null) ?? null;
    // Satu kendaraan satu order aktif. Mengedit order aktif itu
    // sendiri pada kendaraan yang sama tidak terhalang.
    const activeOrder = data.vehicle_id ? getVehicleServiceStatus(data.vehicle_id) : null;
    const activeOrderBlocking = Boolean(
        activeOrder && (!isEdit || Number(data.vehicle_id) !== Number(order?.vehicle_id)),
    );
    const odometerTooLow = Boolean(
        data.vehicle_id && prevKm != null && data.odometer_km !== '' && data.odometer_km !== null
        && Number(data.odometer_km) < Number(prevKm),
    );

    // Fetch vehicle data
    useEffect(() => {
        if (!data.vehicle_id) {
            setInsights({ last_km: {}, vehicle_km: null, last_order_km: null, previous_odometer_km: null });
            setVehicleHistory([]);
            setVehicleInfoState('idle');
            return;
        }
        let cancelled = false;
        setVehicleInfoState('loading');
        Promise.all([
            fetch(route('vehicles.maintenance.insights', { vehicle: data.vehicle_id, exclude_order_id: order?.id || undefined }), {
                headers: { 'Accept': 'application/json' },
            }).then((r) => { if (!r.ok) throw new Error('insights'); return r.json(); }),
            fetch(route('vehicles.with-history', data.vehicle_id), {
                headers: { 'Accept': 'application/json' },
            }).then((r) => { if (!r.ok) throw new Error('history'); return r.json(); }),
        ])
            .then(([insightsData, historyData]) => {
                if (cancelled) return;
                setInsights(insightsData);
                setVehicleHistory(historyData.recent_orders || []);
                setVehicleInfoState('ready');
            })
            .catch(() => {
                if (cancelled) return;
                setInsights({ last_km: {}, vehicle_km: null, last_order_km: null, previous_odometer_km: null });
                setVehicleHistory([]);
                setVehicleInfoState('error');
            });
        return () => { cancelled = true; };
    }, [data.vehicle_id]);

    // Calculate totals
    const itemsSubtotal = useMemo(() => {
        return data.items.reduce((sum, item) => {
            const servicePrice = Number(item.service_price || 0);
            const serviceDiscount = item.service_discount_type === 'percent'
                ? servicePrice * (item.service_discount_value / 100)
                : item.service_discount_type === 'fixed'
                    ? item.service_discount_value
                    : 0;
            const serviceSubtotal = servicePrice - serviceDiscount;
            const partsTotal = item.parts.reduce((ps, p) => {
                const partPrice = Number(p.price || 0);
                const partQty = Number(p.qty || 0) || 0;
                const amount = partPrice * partQty;
                const discount = p.discount_type === 'percent'
                    ? amount * (Number(p.discount_value || 0) / 100)
                    : p.discount_type === 'fixed'
                        ? Number(p.discount_value || 0)
                        : 0;
                const final = Math.max(0, amount - discount);
                return ps + final;
            }, 0);
            return sum + serviceSubtotal + partsTotal;
        }, 0);
    }, [data.items]);

    const serviceSubtotal = useMemo(() => data.items.reduce((sum, item) => {
        const price = Number(item.service_price || 0);
        const discount = item.service_discount_type === 'percent'
            ? price * (item.service_discount_value / 100)
            : item.service_discount_type === 'fixed' ? Number(item.service_discount_value || 0) : 0;
        return sum + Math.max(0, price - discount);
    }, 0), [data.items]);
    const partsSubtotal = Math.max(0, itemsSubtotal - serviceSubtotal);
    const paidAmount = Number(data.applied_amount ?? data.paid_amount ?? 0) || 0;

    const voucherContext = {
        customer_id: data.customer_id || null,
        items: data.items.flatMap((item) => [
            ...(item.service_id ? [{
                type: 'service',
                id: item.service_id,
                base_amount: Number(item.service_price || 0),
                discount_type: item.service_discount_type || 'none',
                discount_value: Number(item.service_discount_value || 0),
                auto_discount_override_reason: String(item.auto_discount_override_reason || '').trim(),
            }] : []),
            ...(item.parts || []).filter((part) => part.part_id).map((part) => ({
                type: 'part',
                id: part.part_id,
                amount: calculatePartFinalAmount(part),
            })),
        ]),
        transaction_discount_type: Number(data.discount_value) > 0 ? (discountMode === 'nominal' ? 'fixed' : 'percent') : 'none',
        transaction_discount_value: Number(data.discount_value) || 0,
    };
    const previewMatches = voucherPreview?.context_key === JSON.stringify(voucherContext);
    // Subtotal server sudah sesudah potongan otomatis jasa, basis
    // yang sama dengan simpan; selisihnya ditampilkan sebagai
    // potongan otomatis agar total sebelum simpan tidak menipu.
    // Selama pratinjau konteks terbaru belum kembali (debounce/race
    // ditangani VoucherInput), total ditandai sementara, bukan pasti.
    const previewPending = data.items.some((item) => item.service_id) && !previewMatches;
    const previewUnavailable = previewMatches && voucherPreview.subtotal === null;
    const effectiveSubtotal = previewMatches && voucherPreview.subtotal !== null
        ? Number(voucherPreview.subtotal || 0)
        : itemsSubtotal;
    const autoDiscountAmount = Math.max(0, Math.round(itemsSubtotal - effectiveSubtotal));
    const transactionDiscount = Math.min(effectiveSubtotal, discountMode === 'percent'
        ? effectiveSubtotal * (data.discount_value / 100)
        : Number(data.discount_value) || 0);

    // Nilai voucher datang dari pratinjau server, jalur hitung yang
    // sama dengan simpan, termasuk item yang memenuhi syarat.
    // Nilai lama tidak dipakai saat kode atau item berubah.
    const voucherDiscountAmount = previewMatches && voucherPreview?.status === 'ok'
        && voucherPreview.code === String(data.voucher_code || '').trim().toUpperCase()
        ? Math.max(0, Math.min(Number(voucherPreview.discount_amount || 0), Math.max(0, effectiveSubtotal)))
        : 0;
    const afterDiscount = Math.max(0, effectiveSubtotal - transactionDiscount - voucherDiscountAmount);
    const taxAmount = (() => {
        const taxValue = Number(data.tax_value) || 0;
        if (taxMode === 'percent') {
            return afterDiscount * (taxValue / 100);
        } else {
            return taxValue;
        }
    })();
    const rawGrandMinusVoucher = Math.max(0, afterDiscount + taxAmount);
    const { roundingAdjustment, grandTotal } = roundToCashDenomination(rawGrandMinusVoucher);

    useEffect(() => {
        if (!data.customer_id) {
            setCustomerVehicles([]);
            return;
        }

        const customer = liveCustomers.find((item) => item?.id && Number(item.id) === Number(data.customer_id));
        setCustomerVehicles(customer?.vehicles || []);
    }, [data.customer_id, liveCustomers]);

    // Handlers
    const handleCustomerChange = (customerOrId) => {
        // Handle both customer object and customer ID
        const customerId = typeof customerOrId === 'object' ? customerOrId?.id : customerOrId;

        setData('customer_id', customerId);
        if (!customerId) {
            setCustomerVehicles([]);
            setData('vehicle_id', '');
            return;
        }
        const customer = liveCustomers.find(c => c?.id && c.id === parseInt(customerId));
        if (customer && customer.vehicles) {
            setCustomerVehicles(customer.vehicles);
        } else {
            setCustomerVehicles([]);
        }
    };

    const handleVehicleChange = (vehicleId) => {
        // Check if vehicle is in active service
        if (isVehicleInService(vehicleId)) {
            toast.error('Kendaraan ini sedang dalam proses service. Silakan pilih kendaraan lain.');
            return;
        }

        setData('vehicle_id', vehicleId);
        if (!vehicleId) return;
        const vehicle = liveVehicles.find(v => v?.id && v.id === parseInt(vehicleId));
        if (vehicle && vehicle.customer_id && !data.customer_id) {
            setData('customer_id', vehicle.customer_id);
            // Find customer object to update vehicles list
            const customer = liveCustomers.find(c => c?.id && c.id === parseInt(vehicle.customer_id));
            if (customer && customer.vehicles) {
                setCustomerVehicles(customer.vehicles);
            }
            toast.success('Pelanggan otomatis dipilih');
        }
    };

    const handleViewVehicleDetails = (vehicle) => {
        if (!vehicle?.id) return;
        window.open(route('vehicles.show', vehicle.id), '_blank');
    };

    const handleViewCustomerDetails = (customer) => {
        if (!customer?.id) return;
        window.open(route('customers.show', customer.id), '_blank');
    };

    const handleVehicleCreated = (rawVehicle) => {
        const newVehicle = normalizeSavedVehicle(rawVehicle);
        if (!newVehicle) {
            toast.error('Kendaraan tersimpan, tetapi datanya tidak terbaca. Muat ulang halaman.');
            setShowVehicleModal(false);
            return;
        }
        setLiveVehicles((prev) => {
            if (prev.some((vehicle) => vehicle?.id && vehicle.id === newVehicle.id)) {
                return prev;
            }

            return [...prev, newVehicle];
        });

        setCustomerVehicles((prev) => {
            if (Number(newVehicle.customer_id) !== Number(data.customer_id)) {
                return prev;
            }

            if (prev.some((vehicle) => vehicle?.id && vehicle.id === newVehicle.id)) {
                return prev;
            }

            return [...prev, newVehicle];
        });

        setData('vehicle_id', newVehicle.id);
        if (newVehicle.customer_id) {
            setData('customer_id', newVehicle.customer_id);
        }
        setShowVehicleModal(false);
        toast.success('Kendaraan berhasil ditambahkan');
    };

    // Jasa tujuan sparepart: pilihan pengguna bila masih sah, selain
    // itu jasa terakhir. Part selalu bersarang di bawah satu jasa.
    const effectiveTargetIndex = data.items.length === 0
        ? null
        : targetItemIndex !== null && targetItemIndex < data.items.length
            ? targetItemIndex
            : data.items.length - 1;

    const cloneItems = () => data.items.map((item) => ({
        ...item,
        parts: (item.parts || []).map((part) => ({ ...part })),
    }));

    const handleRemoveItem = (index) => {
        setData('items', data.items.filter((_, i) => i !== index));
        setExpandedItemIndex((prev) => (prev === null || prev === index ? null : prev > index ? prev - 1 : prev));
        setTargetItemIndex((prev) => (prev === null || prev === index ? null : prev > index ? prev - 1 : prev));
        toast.success('Jasa dihapus dari pesanan');
    };

    const handleServiceDiscountChange = (itemIndex, modeOrValue, value) => {
        const newItems = cloneItems();
        if (value === undefined) {
            // Ganti mode: nominal menjadi fixed di payload, persen tetap.
            newItems[itemIndex].service_discount_type = modeOrValue === 'percent' ? 'percent' : 'fixed';
        } else {
            newItems[itemIndex].service_discount_value = value;
            if (newItems[itemIndex].service_discount_type === 'none' && Number(value) > 0) {
                newItems[itemIndex].service_discount_type = 'fixed';
            }
        }
        setData('items', newItems);
    };

    const handleOverrideToggle = (itemIndex, open) => {
        const item = data.items[itemIndex];
        setOverrideOpenIds((prev) => {
            const next = new Set(prev);
            if (open) next.add(item.service_id); else next.delete(item.service_id);
            return next;
        });
        if (!open) {
            const newItems = cloneItems();
            newItems[itemIndex].auto_discount_override_reason = '';
            setData('items', newItems);
        }
    };

    const handleOverrideReasonChange = (itemIndex, value) => {
        const newItems = cloneItems();
        newItems[itemIndex].auto_discount_override_reason = value.slice(0, 255);
        setData('items', newItems);
    };

    const handleRemovePart = (itemIndex, partIndex) => {
        const newItems = cloneItems();
        newItems[itemIndex].parts.splice(partIndex, 1);
        setData('items', newItems);
    };

    const handlePartChange = (itemIndex, partIndex, field, value) => {
        const newItems = cloneItems();
        const part = newItems[itemIndex].parts[partIndex];
        if (field === 'discount_mode') {
            part.discount_type = value === 'percent' ? 'percent' : 'fixed';
        } else if (field === 'qty') {
            const stock = part.part_stock === null || part.part_stock === undefined ? null : Number(part.part_stock);
            const otherQty = newItems.reduce((sum, item, i) => sum + item.parts.reduce(
                (partSum, entry, j) => partSum + (parseInt(entry.part_id) === parseInt(part.part_id) && !(i === itemIndex && j === partIndex) ? Number(entry.qty || 0) : 0),
                0,
            ), 0);
            const wanted = Math.max(1, parseInt(value) || 1);
            if (stock !== null && otherQty + wanted > stock) {
                toast.error(`Stok ${part.part_name || 'sparepart'} hanya ${stock}`);
                part.qty = Math.max(1, stock - otherQty);
            } else {
                part.qty = wanted;
            }
        } else {
            part[field] = parseFloat(value) || 0;
            if (field === 'discount_value' && normalizePartDiscountType(part) === 'none' && Number(value) > 0) {
                part.discount_type = 'fixed';
            }
        }
        setData('items', newItems);
    };

    // Sparepart baru dari katalog langsung masuk ke jasa tujuan.
    const handlePartCreated = (newPart) => {
        if (effectiveTargetIndex !== null && newPart?.id) {
            const newItems = cloneItems();
            newItems[effectiveTargetIndex].parts.push({
                part_id: newPart.id,
                qty: 1,
                price: Number(newPart.sell_price ?? newPart.price ?? 0),
                discount_type: 'none',
                discount_value: 0,
                part_number: newPart.part_number || newPart.local_code || newPart.code || '',
                part_name: newPart.name || '',
                part_stock: newPart.stock ?? null,
            });
            setData('items', newItems);
            setExpandedItemIndex(effectiveTargetIndex);
        }
        setShowPartModal(false);
        toast.success('Sparepart berhasil ditambahkan');
    };

    // Hasil pencarian hibrida: data lokal langsung dipilih; hasil SDMS
    // menjadi draf yang bisa dikoreksi sebelum disimpan lokal. Tidak ada
    // penulisan ke SDMS dari formulir ini.
    const handleHybridSelect = (candidate) => {
        setIdentityError('');
        // Kilometer dari SDMS maupun catatan lokal adalah kilometer
        // sebelumnya, bukan kilometer saat ini. Field odometer order
        // baru mulai kosong dan wajib diisi manual; mode edit tetap
        // menampilkan kilometer order itu sendiri.
        setCandidatePrevKm(candidate.previous_odometer ? Number(candidate.previous_odometer) : null);
        if (!isEdit) setData('odometer_km', '');
        if (candidate.source === 'local' && (candidate.customer_id || candidate.vehicle_id)) {
            if (candidate.customer_id) handleCustomerChange(candidate.customer_id);
            if (candidate.vehicle_id) handleVehicleChange(candidate.vehicle_id);
            setIdentityDraft(null);
            setIdentitySource('local');
            setManualOpen(false);
            toast.success('Data lokal dipilih');
            return;
        }
        const draft = {
            source: candidate.source,
            name: candidate.name || '',
            phone: candidate.phone || '',
            plate_number: (candidate.plate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
            brand: candidate.brand || '',
            model: candidate.model || '',
            // Data pelengkap SDMS yang ikut disimpan lokal.
            customer: candidate.customer || null,
            vehicle: candidate.vehicle || null,
        };
        draft.original = {
            name: draft.name, phone: draft.phone,
            plate_number: draft.plate_number, brand: draft.brand, model: draft.model,
        };
        setIdentityDraft(draft);
    };

    const saveIdentityDraft = async () => {
        if (!identityDraft || savingIdentity) return;
        if (!identityDraft.name.trim() || !identityDraft.phone.trim()) {
            setIdentityError('Nama dan nomor telepon pelanggan wajib diisi sebelum disimpan lokal.');
            return;
        }
        if (!identityDraft.plate_number.trim() || !identityDraft.brand.trim() || !identityDraft.model.trim()) {
            setIdentityError('Nomor polisi, merek, dan model kendaraan wajib diisi sebelum disimpan lokal.');
            return;
        }
        setSavingIdentity(true);
        setIdentityError('');
        try {
            const extraCustomer = identityDraft.customer || {};
            const wilayah = await resolveSdmsWilayah(extraCustomer);
            const editedFields = ['name', 'phone', 'brand', 'model']
                .filter((field) => identityDraft[field].trim() !== (identityDraft.original?.[field] || '').trim());
            let serverError = '';
            identityHttp.transform(() => ({
                customer: {
                    name: identityDraft.name.trim(),
                    phone: identityDraft.phone.trim(),
                    email: extraCustomer.email || null,
                    address: wilayah.address || null,
                    city: wilayah.city || null,
                    birth_date: extraCustomer.birth_date || null,
                    identity_number: extraCustomer.identity_number || null,
                },
                vehicle: {
                    plate_number: identityDraft.plate_number,
                    brand: identityDraft.brand.trim(),
                    model: identityDraft.model.trim(),
                    year: identityDraft.vehicle?.year || null,
                    color: identityDraft.vehicle?.color || null,
                    chassis_number: identityDraft.vehicle?.chassis_number || null,
                    engine_number: identityDraft.vehicle?.engine_number || null,
                    type_label: identityDraft.vehicle?.type_label || identityDraft.model.trim(),
                },
                edited_fields: editedFields,
            }));
            const responseData = await identityHttp.post(route('service-orders.save-identity'), {
                onError: (errors) => { serverError = Object.values(errors || {}).flat()[0] || ''; },
                onHttpException: (response) => {
                    try { serverError = JSON.parse(response.data)?.message || serverError; } catch { /* pesan bawaan di bawah */ }
                },
            }).catch((error) => { throw Object.assign(error || new Error(), { serverError }); });
            const customer = normalizeSavedCustomer(responseData?.data?.customer);
            const vehicle = normalizeSavedVehicle(responseData?.data?.vehicle, customer);
            if (!customer || !vehicle) throw new Error('Respons simpan data lokal tidak lengkap.');
            setLiveVehicles((prev) => {
                const clean = prev.filter((v) => v?.id);
                return clean.some((v) => Number(v.id) === Number(vehicle.id))
                    ? clean.map((v) => (Number(v.id) === Number(vehicle.id) ? vehicle : v))
                    : [...clean, vehicle];
            });
            setLiveCustomers((prev) => {
                const clean = prev.filter((c) => c?.id);
                const existing = clean.find((c) => Number(c.id) === Number(customer.id));
                const merged = {
                    ...existing,
                    ...customer,
                    vehicles: [
                        ...(existing?.vehicles || []).filter((v) => v?.id && Number(v.id) !== Number(vehicle.id)),
                        vehicle,
                    ],
                };
                return existing
                    ? clean.map((c) => (Number(c.id) === Number(customer.id) ? merged : c))
                    : [...clean, merged];
            });
            setCustomerVehicles([vehicle]);
            setData('customer_id', customer.id);
            setData('vehicle_id', vehicle.id);
            setIdentityDraft(null);
            setIdentitySource(identityDraft.source === 'sdms' ? 'sdms' : 'local');
            setManualOpen(false);
            toast.success('Data pelanggan dan kendaraan tersimpan lokal');
        } catch (error) {
            setIdentityError(error?.serverError || 'Gagal menyimpan data lokal. Periksa isian lalu coba lagi.');
        } finally {
            setSavingIdentity(false);
        }
    };

    const selectedCustomer = data.customer_id
        ? liveCustomers.find((c) => c?.id && Number(c.id) === Number(data.customer_id))
        : null;
    const selectedVehicle = data.vehicle_id
        ? [...liveVehicles, ...customerVehicles].find((v) => v?.id && Number(v.id) === Number(data.vehicle_id))
        : null;
    const hasIdentity = Boolean(selectedCustomer && selectedVehicle);
    const selectedVehicleTypeId = selectedVehicle?.vehicle_type_id || null;

    // Pencarian jasa dan sparepart ke server, debounce dan pencarian
    // basi dibatalkan. Jasa tanpa kata kunci menampilkan jasa umum
    // terbatas; sparepart baru dicari sesudah kasir mengetik.
    useEffect(() => {
        const keyword = catalogSearch.trim();
        if (catalogTab === 'parts' && keyword.length < 2) {
            setCatalogResults([]);
            setCatalogSearched(false);
            setCatalogLoading(false);
            setCatalogError('');
            return undefined;
        }
        const seq = ++catalogSeq.current;
        const timer = window.setTimeout(async () => {
            setCatalogLoading(true);
            setCatalogError('');
            try {
                const params = new URLSearchParams({
                    ...(keyword ? { q: keyword } : {}),
                    ...(selectedVehicleTypeId ? { vehicle_type_id: String(selectedVehicleTypeId) } : {}),
                    compatible_only: showAllCatalog ? '0' : '1',
                    limit: '20',
                });
                const data = await catalogHttp.get(
                    `${route(catalogTab === 'services' ? 'catalog.search.services' : 'catalog.search.parts')}?${params}`,
                );
                if (seq !== catalogSeq.current) return;
                setCatalogResults(data?.data || []);
                setCatalogSearched(true);
            } catch {
                if (seq !== catalogSeq.current) return;
                setCatalogResults([]);
                setCatalogSearched(true);
                setCatalogError('Pencarian katalog gagal. Coba lagi.');
            } finally {
                if (seq === catalogSeq.current) setCatalogLoading(false);
            }
        }, 300);
        return () => {
            window.clearTimeout(timer);
            catalogSeq.current += 1;
            catalogHttp.cancel();
        };
    }, [catalogTab, catalogSearch, selectedVehicleTypeId, showAllCatalog]);
    const showIdentityCard = hasIdentity && !manualOpen && !identityDraft;

    // Error identitas dari server membuka isi manual agar bisa diperbaiki.
    useEffect(() => {
        if ((errors?.customer_id || errors?.vehicle_id) && !hasIdentity) setManualOpen(true);
    }, [errors?.customer_id, errors?.vehicle_id, hasIdentity]);

    const handleChangeIdentity = async () => {
        if (data.items.length > 0) {
            const ok = await confirmAction(
                'Item jasa dan sparepart yang sudah dipilih tetap ada, tetapi pelanggan dan kendaraan akan dikosongkan. Lanjutkan?',
                { title: 'Ganti pelanggan dan kendaraan?', confirmText: 'Ya, ganti' },
            );
            if (!ok) return;
        }
        setData('customer_id', '');
        setData('vehicle_id', '');
        setCustomerVehicles([]);
        setIdentitySource(null);
        setIdentityDraft(null);
        setCandidatePrevKm(null);
        setManualOpen(false);
        setSearchKey((key) => key + 1);
    };

    // Kartu katalog jasa: satu jenis jasa hanya satu kali dalam satu
    // order, qty jasa tidak pernah lebih dari 1.
    const handleCatalogAddService = (service) => {
        if (data.items.some((item) => parseInt(item.service_id) === service.id)) {
            toast.error(`${service.title} sudah ada di pesanan. Satu jenis jasa hanya bisa ditambahkan satu kali.`);
            return;
        }
        const nextIndex = data.items.length;
        setData('items', [...data.items, {
            service_id: service.id,
            service_title: service.title,
            service_price: Number(service.price || 0),
            service_discount_type: 'none',
            service_discount_value: 0,
            auto_discount_override_reason: '',
            is_external_work: !!service.is_external_work,
            external_cost: '',
            external_worker_name: '',
            parts: [],
        }]);
        setTargetItemIndex(nextIndex);
        setExpandedItemIndex(nextIndex);
        toast.success(`${service.title} ditambahkan`);
    };

    // Kartu katalog sparepart: masuk ke jasa tujuan yang dipilih.
    // Stok dihitung terhadap seluruh pesanan, bukan satu jasa saja.
    const handleCatalogAddPart = (part) => {
        const stock = Number(part.stock ?? part.qty ?? 0);
        if (effectiveTargetIndex === null) {
            toast.error('Pilih jasa terlebih dahulu, sparepart menempel ke jasa');
            setCatalogTab('services');
            return;
        }
        if (stock <= 0) {
            toast.error(`Stok ${part.name} habis`);
            return;
        }
        const alreadyQty = data.items.reduce((sum, item) => sum + item.parts.reduce(
            (partSum, entry) => partSum + (parseInt(entry.part_id) === part.id ? Number(entry.qty || 0) : 0),
            0,
        ), 0);
        if (alreadyQty + 1 > stock) {
            toast.error(`Stok ${part.name} hanya ${stock}, sudah ${alreadyQty} di pesanan`);
            return;
        }
        const next = cloneItems();
        const target = next[effectiveTargetIndex];
        const existing = target.parts.find((entry) => parseInt(entry.part_id) === part.id);
        if (existing) {
            existing.qty = Number(existing.qty) + 1;
        } else {
            target.parts.push({
                part_id: part.id,
                qty: 1,
                price: Number(part.sell_price ?? part.price ?? 0),
                discount_type: 'none',
                discount_value: 0,
                part_number: part.code || part.part_number || part.local_code || '',
                part_name: part.name || '',
                part_stock: part.stock ?? null,
            });
        }
        setData('items', next);
        setExpandedItemIndex(effectiveTargetIndex);
        toast.success(`${part.name} ditambahkan`);
    };

    const selectedServiceCount = (serviceId) => data.items.filter(
        (item) => parseInt(item.service_id) === serviceId,
    ).length;

    const selectedPartQty = (partId) => data.items.reduce((sum, item) => sum + item.parts.reduce(
        (partSum, entry) => partSum + (parseInt(entry.part_id) === partId ? Number(entry.qty || 0) : 0),
        0,
    ), 0);

    const handleSubmit = (e, initialStatus = 'pending') => {
        e?.preventDefault();

        if (processing || isSubmitting) {
            return;
        }

        if (!data.customer_id) {
            toast.error('Pilih pelanggan terlebih dahulu');
            setMobileView('identity');
            return;
        }
        if (!data.vehicle_id) {
            toast.error('Pilih kendaraan terlebih dahulu');
            setMobileView('identity');
            return;
        }
        if (activeOrderBlocking) {
            toast.error(`Motor ini masih punya order aktif ${activeOrder.orderNumber} (${activeOrder.statusText})`);
            setMobileView('identity');
            return;
        }
        if (data.items.length === 0 || !data.items.some((item) => item.service_id)) {
            toast.error('Tambahkan minimal satu jasa');
            setMobileView('services');
            return;
        }
        const hasManualDiscount = Number(data.discount_value) > 0
            || data.items.some((item) => Number(item.service_discount_value) > 0
                || (item.parts || []).some((part) => Number(part.discount_value) > 0));
        if (hasManualDiscount && !String(data.audit_reason || '').trim()) {
            toast.error('Alasan diskon manual wajib diisi');
            setAdjustmentsOpen(true);
            setMobileView('summary');
            return;
        }
        const overrideMissingIndex = data.items.findIndex((item) => overrideOpenIds.has(item.service_id)
            && !String(item.auto_discount_override_reason || '').trim());
        if (overrideMissingIndex !== -1) {
            toast.error('Alasan membatalkan potongan otomatis wajib diisi');
            setMobileView('services');
            setExpandedItemIndex(overrideMissingIndex);
            return;
        }
        if (!data.odometer_km) {
            toast.error('Isi odometer (km) kendaraan terlebih dahulu');
            setMobileView('identity');
            return;
        }
        if (odometerTooLow) {
            toast.error(`Odometer tidak boleh lebih kecil dari kilometer sebelumnya (${Number(prevKm).toLocaleString('id-ID')} km)`);
            setMobileView('identity');
            document.getElementById('service-order-odometer')?.focus();
            return;
        }
        if (!isEdit && initialStatus === 'in_progress' && !data.mechanic_id) {
            toast.error('Pilih mekanik untuk langsung mulai dikerjakan');
            setMobileView('identity');
            return;
        }

        const finalData = {
            ...data,
            items: data.items.map((item) => ({
                ...item,
                auto_discount_override_reason: String(item.auto_discount_override_reason || '').trim(),
                external_cost: item.is_external_work && item.external_cost !== '' && item.external_cost !== null
                    ? Number(item.external_cost) : null,
                external_worker_name: item.is_external_work
                    ? String(item.external_worker_name || '').trim() || null : null,
            })),
            status: isEdit ? data.status : initialStatus,
            discount_type: data.discount_value > 0 ? (discountMode === 'nominal' ? 'fixed' : discountMode) : 'none',
            tax_type: data.tax_value > 0 ? (taxMode === 'nominal' ? 'fixed' : taxMode) : 'none',
        };

        setIsSubmitting(true);
        setSubmitStatus(initialStatus);

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(isEdit ? 'Order service berhasil diperbarui' : 'Order service berhasil dibuat');
            },
            onError: (formErrors) => {
                if (formErrors && Object.keys(formErrors).length > 0) {
                    toast.error('Periksa kembali isian yang ditandai');
                } else {
                    toast.error(isEdit ? 'Gagal memperbarui order service' : 'Gagal membuat order service');
                }
            },
            onFinish: () => {
                setIsSubmitting(false);
                setSubmitStatus(null);
            },
        };

        if (isEdit) {
            put(route('service-orders.update', order.id), { ...options, data: finalData });
        } else {
            post(route('service-orders.store'), { ...options, data: finalData });
        }
    };

    const handleShowHistory = async () => {
        if (!data.vehicle_id) return;

        setLoadingHistory(true);
        setShowHistoryModal(true);

        try {
            const response = await fetch(route('vehicles.service-history', data.vehicle_id), {
                headers: { 'Accept': 'application/json' },
            });
            const historyData = await response.json();
            setVehicleHistory(historyData.service_orders || []);
        } catch (error) {
            console.error('Error fetching history:', error);
            toast.error('Gagal memuat riwayat kendaraan');
            setVehicleHistory([]);
        } finally {
            setLoadingHistory(false);
        }
    };

    const catalogItems = catalogResults;

    const currentVehicle = liveVehicles.find((v) => v?.id && v.id === parseInt(data.vehicle_id));
    const itemCount = useMemo(() => data.items.length, [data.items]);
    const formReady = Boolean(data.customer_id && data.vehicle_id && data.items.some((item) => item.service_id) && !odometerTooLow && !activeOrderBlocking);

    return (
        <ServiceOrderLayout
            selectedVehicleId={data.vehicle_id}
            onHistoryClick={handleShowHistory}
        >
            <Head title={isEdit ? `Edit Order Service ${order.order_number}` : 'Buat Order Service'} />

                <div className="flex flex-col gap-3 pb-6">
                    <div className="flex flex-col lg:grid lg:grid-cols-[380px_minmax(0,1fr)_420px] lg:items-stretch lg:gap-2 lg:pt-4 lg:px-4 lg:pb-2">
                    {mobileView === 'services' && data.items.length > 0 && (
                        <div className="fixed right-4 bottom-4 z-50 lg:hidden">
                            <button
                                onClick={() => setMobileView('summary')}
                                aria-label={`Buka ringkasan - ${itemCount} item`}
                                className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white shadow-xs transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <div className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm font-semibold tabular-nums text-slate-900 dark:bg-slate-900 dark:text-slate-50">
                                    {itemCount}
                                </div>
                                <div className="flex flex-col text-right">
                                    <div className="text-xs">Total{previewPending ? ' sementara' : ''}</div>
                                    <div className={`text-sm font-semibold tabular-nums ${previewPending ? 'opacity-60' : ''}`}>{formatCurrency(grandTotal)}</div>
                                </div>
                            </button>
                        </div>
                    )}

                    <div className="lg:hidden flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <button
                            type="button"
                            aria-pressed={mobileView === 'identity'}
                            onClick={() => setMobileView('identity')}
                            className={`flex-1 flex min-h-11 items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
 mobileView === 'identity'
 ? 'border-b-2 border-slate-900 text-slate-900 dark:border-slate-50 dark:text-slate-50'
 : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
 }`}
                        >
                            <span>Identitas</span>
                        </button>
                        <button
                            type="button"
                            aria-pressed={mobileView === 'services'}
                            onClick={() => setMobileView('services')}
                            className={`flex-1 flex min-h-11 items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
 mobileView === 'services'
 ? 'border-b-2 border-slate-900 text-slate-900 dark:border-slate-50 dark:text-slate-50'
 : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
 }`}
                        >
                            <IconClipboardList size={18} />
                            <span>Layanan</span>
                        </button>
                        <button
                            type="button"
                            aria-pressed={mobileView === 'summary'}
                            onClick={() => setMobileView('summary')}
                            className={`flex-1 flex min-h-11 items-center justify-center gap-2 py-3 text-sm font-medium transition-colors relative ${
 mobileView === 'summary'
 ? 'border-b-2 border-slate-900 text-slate-900 dark:border-slate-50 dark:text-slate-50'
 : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50'
 }`}
                        >
                            <IconReceipt size={18} />
                            <span>Ringkasan</span>
                            {itemCount > 0 && (
                                <span className="absolute right-1/4 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold tabular-nums text-white dark:bg-slate-50 dark:text-slate-900">
                                    {itemCount}
                                </span>
                            )}
                        </button>
                    </div>

                    <div className={`${mobileView === 'identity' ? 'flex' : 'hidden'} lg:flex velora-layered flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-6 lg:max-h-[calc(100vh-100px)] lg:self-start lg:overflow-y-auto`}>
                        <div className="space-y-3">
                            {showIdentityCard ? (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="flex flex-wrap items-baseline gap-x-2">
                                                <span className="whitespace-nowrap text-base font-semibold tracking-wide text-slate-900 dark:text-slate-50">{formatPlate(selectedVehicle.plate_number)}</span>
                                                <span className="truncate text-xs text-slate-500 dark:text-slate-400">{[selectedVehicle.brand, selectedVehicle.model].filter(Boolean).join(' ')}</span>
                                            </p>
                                            <p className="mt-0.5 truncate text-sm text-slate-700 dark:text-slate-200">{selectedCustomer.name}</p>
                                            {selectedCustomer.phone && (
                                                <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{selectedCustomer.phone}</p>
                                            )}
                                        </div>
                                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${identitySource === 'sdms' ? 'border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-300' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
                                            {identitySource === 'sdms' ? 'Dari SDMS' : 'Data lokal'}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleChangeIdentity}
                                        className="mt-2 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        Ganti
                                    </button>
                                    {activeOrderBlocking && (
                                        <p role="alert" className="mt-2 rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-2 text-xs font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                            Motor ini masih punya order aktif {activeOrder.orderNumber} ({activeOrder.statusText}), order baru tidak bisa dibuat.{' '}
                                            <Link href={route('service-orders.show', activeOrder.id)} className="font-semibold underline underline-offset-2 focus:outline-hidden focus:ring-2 focus:ring-warning-500/40">
                                                Buka order aktif
                                            </Link>
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <section aria-label="Cari pelanggan atau kendaraan" className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                    <QuickIntakeSearch
                                        key={searchKey}
                                        compact
                                        excludeOrderId={order?.id || null}
                                        canSearchSdms={canSearchSdms}
                                        onSelect={handleHybridSelect}
                                        onOutcome={({ count }) => { if (count === 0) setManualOpen(true); }}
                                    />
                                {identityDraft && (
                                    <div className="mt-3 space-y-2 rounded-lg border border-warning-200 bg-warning-50 p-3 dark:border-warning-800 dark:bg-warning-950/40">
                                        <p className="text-xs font-semibold text-warning-800 dark:text-warning-200">
                                            Data dari {identityDraft.source === 'sdms' ? 'SDMS' : 'pencarian'}, periksa dan koreksi sebelum disimpan lokal
                                        </p>
                                        {[
                                            ['name', 'Nama pelanggan'],
                                            ['phone', 'Nomor telepon'],
                                            ['plate_number', 'Nomor polisi'],
                                            ['brand', 'Merek'],
                                            ['model', 'Model'],
                                        ].map(([field, label]) => (
                                            <div key={field}>
                                                <label htmlFor={`identity-${field}`} className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">{label}</label>
                                                <input
                                                    id={`identity-${field}`}
                                                    type="text"
                                                    value={field === 'plate_number' ? formatPlate(identityDraft[field]) : identityDraft[field]}
                                                    onChange={(e) => setIdentityDraft((prev) => ({ ...prev, [field]: field === 'plate_number' ? e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : e.target.value }))}
                                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                />
                                            </div>
                                        ))}
                                        {(() => {
                                            const extras = [
                                                identityDraft.customer?.address,
                                                identityDraft.customer?.email,
                                                identityDraft.vehicle?.chassis_number ? `Rangka ${identityDraft.vehicle.chassis_number}` : null,
                                                identityDraft.vehicle?.engine_number ? `Mesin ${identityDraft.vehicle.engine_number}` : null,
                                                [identityDraft.vehicle?.year, identityDraft.vehicle?.color].filter(Boolean).join(' ') || null,
                                            ].filter(Boolean);
                                            return extras.length ? (
                                                <p className="text-xs leading-relaxed text-warning-800 dark:text-warning-200">
                                                    Ikut disimpan lokal: {extras.join(' · ')}. Field lokal yang sudah terisi tidak ditimpa.
                                                </p>
                                            ) : null;
                                        })()}
                                        {identityError && (
                                            <p role="alert" className="text-xs font-medium text-danger-700 dark:text-danger-300">{identityError}</p>
                                        )}
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={saveIdentityDraft}
                                                disabled={savingIdentity}
                                                className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                            >
                                                {savingIdentity ? 'Menyimpan...' : 'Simpan sebagai Data Lokal'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setIdentityDraft(null)}
                                                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                            >
                                                Batal
                                            </button>
                                        </div>
                                    </div>
                                )}
                                    <button
                                        type="button"
                                        aria-expanded={manualOpen}
                                        onClick={() => setManualOpen((open) => !open)}
                                        className="mt-2 inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                    >
                                        {manualOpen ? 'Sembunyikan isi manual' : 'Isi manual'}
                                    </button>
                                </section>
                            )}

                            {manualOpen && !showIdentityCard && (
                                <section aria-label="Isi manual" className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
                                <div>
                                    <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                                        Kendaraan
                                    </div>
                                    <VehicleSelect
                                        vehicles={customerVehicles.length > 0 ? customerVehicles : liveVehicles}
                                        customers={liveCustomers}
                                        selected={data.vehicle_id ? (customerVehicles.length > 0 ? customerVehicles : liveVehicles).find(v => v?.id && Number(v.id) === Number(data.vehicle_id)) : null}
                                        onSelect={(vehicleId) => { setCandidatePrevKm(null); handleVehicleChange(vehicleId); }}
                                        onClear={() => setData('vehicle_id', '')}
                                        onViewDetails={handleViewVehicleDetails}
                                        onSearch={customerVehicles.length > 0 ? undefined : searchVehicles}
                                        onVehicleAdded={handleVehicleCreated}
                                        placeholder="Pilih kendaraan..."
                                        error={errors?.vehicle_id}
                                        /* label removed to avoid duplicate title */
                                        clearButtonPlacement="below"
                                        getOptionDisabled={(v) => isVehicleInService(v.id)}
                                        renderOption={(v, isDisabled) => {
                                            const statusInfo = getVehicleServiceStatus(v.id);
                                            return (
                                                <div className="flex items-center justify-between gap-2 flex-1">
                                                    <span className={isDisabled ? 'text-slate-500 dark:text-slate-400' : ''}>
                                                        {formatPlate(v.plate_number)} - {v.brand} {v.model}
                                                    </span>
                                                    {isDisabled && statusInfo && (
                                                        <span className={`text-xs px-2 py-0.5 rounded-md shrink-0 ${
     statusInfo.status === 'pending'
     ? 'bg-warning-100 border border-warning-200 text-warning-700 dark:bg-warning-900/30 dark:text-warning-400 dark:border-warning-800'
     : 'bg-primary-100 border border-primary-200 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400 dark:border-primary-800'
     }`}>
                                                            {statusInfo.statusText}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        }}
                                    />
                                    {/* currentVehicle display removed to avoid duplicate vehicle type info */}
                                </div>

                                <div>
                                    <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                                        Pelanggan
                                    </div>
                                    <CustomerSelect
                                        customers={liveCustomers}
                                        selected={data.customer_id ? liveCustomers.find(c => c?.id && Number(c.id) === Number(data.customer_id)) : null}
                                        onSelect={handleCustomerChange}
                                        onClear={() => {
                                            setData('customer_id', '');
                                            setData('vehicle_id', '');
                                            setCustomerVehicles([]);
                                        }}
                                        onViewDetails={handleViewCustomerDetails}
                                        onSearch={searchCustomers}
                                        placeholder="Pilih pelanggan..."
                                        error={errors?.customer_id}
                                        /* label removed to avoid duplicate title */
                                        clearButtonPlacement="below"
                                    />
                                </div>
                                {hasIdentity && (
                                    <button
                                        type="button"
                                        onClick={() => setManualOpen(false)}
                                        className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                    >
                                        Pakai data ini
                                    </button>
                                )}
                                </section>
                            )}

                            <section aria-label="Keluhan dan catatan" className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                <label htmlFor="service-order-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Keluhan dan Catatan
                                </label>
                                <textarea
                                    id="service-order-notes"
                                    value={data.notes}
                                    onChange={(e) => setData('notes', e.target.value)}
                                    rows="2"
                                    placeholder="Keluhan pelanggan..."
                                    className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                />
                            </section>

                            <section aria-label="Odometer dan mekanik" className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
                                <div>
                                <label htmlFor="service-order-odometer" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                    Odometer (km)
                                </label>
                                <input
                                    id="service-order-odometer"
                                    type="number"
                                    inputMode="numeric"
                                    min={prevKm != null ? prevKm : 0}
                                    disabled={!data.vehicle_id}
                                    aria-invalid={odometerTooLow || Boolean(errors?.odometer_km)}
                                    aria-describedby={`service-order-odometer-hint${odometerTooLow ? ' service-order-odometer-error' : ''}`}
                                    value={data.odometer_km || ''}
                                    onChange={(e) => setData('odometer_km', e.target.value)}
                                    placeholder={data.vehicle_id ? 'Contoh: 50000' : 'Pilih kendaraan dulu'}
                                    className={`h-10 w-full rounded-lg border bg-white px-3 text-sm tabular-nums focus:outline-hidden focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:bg-slate-900 dark:disabled:bg-slate-950 ${odometerTooLow || errors?.odometer_km ? 'border-danger-400 focus:border-danger-500 focus:ring-danger-500/25 dark:border-danger-700' : 'border-slate-200 focus:border-primary-500 focus:ring-primary-500/25 dark:border-slate-700'}`}
                                />
                                <p id="service-order-odometer-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    {!data.vehicle_id && prevKm == null
                                        ? 'Odometer diisi sesudah kendaraan terpilih.'
                                        : prevKm != null
                                          ? `Kilometer sebelumnya: ${Number(prevKm).toLocaleString('id-ID')} km. ${data.vehicle_id ? 'Isi kilometer saat ini dari odometer motor.' : 'Simpan data lokal dulu, lalu isi kilometer saat ini.'}`
                                          : 'Belum ada catatan kilometer sebelumnya.'}
                                </p>
                                {odometerTooLow && (
                                    <p id="service-order-odometer-error" role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-danger-700 dark:text-danger-300">
                                        <IconAlertTriangle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                                        Odometer tidak boleh lebih kecil dari kilometer sebelumnya ({Number(prevKm).toLocaleString('id-ID')} km).
                                    </p>
                                )}
                                {errors?.odometer_km && (
                                    <p role="alert" className="mt-1.5 text-xs font-medium text-danger-700 dark:text-danger-300">{errors.odometer_km}</p>
                                )}
                            </div>

                            <div>
                                <MechanicSelect
                                    mechanics={mechanics}
                                    selected={
                                        data.mechanic_id
                                            ? mechanics.find((m) => m.id === parseInt(data.mechanic_id))
                                            : null
                                    }
                                    onSelect={(mechanicId) => setData('mechanic_id', mechanicId)}
                                    onClear={() => setData('mechanic_id', '')}
                                    label="Mekanik (boleh dikosongkan)"
                                    placeholder="Belum ditentukan"
                                    clearButtonPlacement="below"
                                />
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Dipilih saat mulai dikerjakan bila dikosongkan.</p>
                            </div>
                            </section>

                            <section aria-label="Info motor" className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Info Motor</h2>
                                {!selectedVehicle ? (
                                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                        Cari plat, telepon, atau nama di atas. Sesudah motor terpilih, tipe motor, kilometer sebelumnya, dan servis terakhir tampil di sini.
                                    </p>
                                ) : vehicleInfoState === 'loading' ? (
                                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400" role="status">Memuat riwayat motor...</p>
                                ) : (
                                    <dl className="mt-2 space-y-2 text-xs">
                                        <div className="flex items-baseline justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Tipe motor</dt>
                                            <dd className="text-right font-medium text-slate-700 dark:text-slate-200">
                                                {selectedVehicle.vehicle_type
                                                    ? [selectedVehicle.vehicle_type.brand, selectedVehicle.vehicle_type.model, selectedVehicle.vehicle_type.variant].filter(Boolean).join(' ')
                                                    : 'Belum tercatat'}
                                            </dd>
                                        </div>
                                        <div className="flex items-baseline justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Kilometer sebelumnya</dt>
                                            <dd className="text-right font-medium tabular-nums text-slate-700 dark:text-slate-200">
                                                {prevKm != null ? `${Number(prevKm).toLocaleString('id-ID')} km` : 'Belum ada catatan'}
                                            </dd>
                                        </div>
                                        <div className="flex items-baseline justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Servis terakhir</dt>
                                            <dd className="text-right font-medium text-slate-700 dark:text-slate-200">
                                                {vehicleInfoState === 'error'
                                                    ? 'Riwayat gagal dimuat'
                                                    : insights.last_service_date
                                                      ? toDisplayDate(insights.last_service_date)
                                                      : vehicleHistory[0]?.created_at
                                                        ? toDisplayDate(vehicleHistory[0].created_at)
                                                        : 'Belum pernah servis di sini'}
                                            </dd>
                                        </div>
                                        {vehicleHistory[0] && vehicleInfoState !== 'error' && (
                                            <div className="flex items-baseline justify-between gap-3">
                                                <dt className="text-slate-500 dark:text-slate-400">Order terakhir</dt>
                                                <dd className="text-right font-medium tabular-nums text-slate-700 dark:text-slate-200">{vehicleHistory[0].order_number}</dd>
                                            </div>
                                        )}
                                        {getVehicleServiceStatus(selectedVehicle.id) && (
                                            <p role="alert" className="rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-2 font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                                Motor ini masih punya order aktif {getVehicleServiceStatus(selectedVehicle.id).orderNumber} ({getVehicleServiceStatus(selectedVehicle.id).statusText}).{' '}
                                                <Link href={route('service-orders.show', getVehicleServiceStatus(selectedVehicle.id).id)} className="font-semibold underline underline-offset-2 focus:outline-hidden focus:ring-2 focus:ring-warning-500/40">
                                                    Buka order aktif
                                                </Link>
                                            </p>
                                        )}
                                        {vehicleInfoState === 'error' && (
                                            <p className="text-slate-500 dark:text-slate-400">Formulir tetap bisa dilanjutkan, riwayatnya saja yang tidak tampil.</p>
                                        )}
                                    </dl>
                                )}
                            </section>
                        </div>
                    </div>

                    <div className={`min-w-0 w-full self-start flex-col gap-3 lg:flex lg:h-[calc(100vh-100px)] lg:min-h-0 lg:overflow-y-auto ${
 mobileView !== 'services'
 ? 'hidden lg:flex'
 : 'flex'
 }`}>

                        <section id="service-order-catalog" aria-label="Katalog jasa dan sparepart" className="velora-layered w-full rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Jenis katalog">
                                {[
                                    ['services', 'Jasa', IconTools],
                                    ['parts', 'Sparepart', IconPackage],
                                ].map(([value, label, Icon]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        role="tab"
                                        aria-selected={catalogTab === value}
                                        onClick={() => setCatalogTab(value)}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                                            e.preventDefault();
                                            const next = value === 'services' ? 'parts' : 'services';
                                            setCatalogTab(next);
                                        }}
                                        className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${catalogTab === value ? 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}
                                    >
                                        <Icon size={16} aria-hidden="true" /> {label}
                                    </button>
                                ))}
                                <div className="relative min-w-44 flex-1">
                                    <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="search"
                                        value={catalogSearch}
                                        onChange={(e) => setCatalogSearch(e.target.value)}
                                        placeholder={catalogTab === 'services' ? 'Cari jasa...' : 'Ketik kode part, nama, atau nama pasaran...'}
                                        aria-label={catalogTab === 'services' ? 'Cari jasa' : 'Cari sparepart'}
                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                    />
                                </div>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                                {selectedVehicle && !selectedVehicleTypeId && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Tipe motor belum tercatat, katalog ditampilkan tanpa saringan kesesuaian.
                                    </p>
                                )}
                                {selectedVehicleTypeId && (
                                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                                        <input
                                            type="checkbox"
                                            checked={showAllCatalog}
                                            onChange={(e) => setShowAllCatalog(e.target.checked)}
                                            className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                        />
                                        Tampilkan semua, termasuk yang tercatat untuk tipe lain
                                    </label>
                                )}
                            </div>
                            {catalogTab === 'parts' && (
                                data.items.length === 0 ? (
                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 dark:border-warning-800 dark:bg-warning-950/40">
                                        <p className="text-sm text-warning-800 dark:text-warning-200">
                                            Pilih jasa terlebih dahulu. Sparepart menempel ke jasa yang dipilih.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setCatalogTab('services')}
                                            className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                        >
                                            Pilih Jasa
                                        </button>
                                    </div>
                                ) : data.items.length > 1 ? (
                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <label htmlFor="part-target-service" className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                            Sparepart masuk ke jasa
                                        </label>
                                        <select
                                            id="part-target-service"
                                            value={effectiveTargetIndex}
                                            onChange={(e) => setTargetItemIndex(Number(e.target.value))}
                                            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                        >
                                            {data.items.map((item, index) => (
                                                <option key={index} value={index}>
                                                    {index + 1}. {item.service_title || 'Jasa'}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                ) : (
                                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                                        Sparepart masuk ke jasa{' '}
                                        <span className="font-semibold text-slate-900 dark:text-slate-50">
                                            {data.items[0].service_title || 'terpilih'}
                                        </span>
                                        .
                                    </p>
                                )
                            )}
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                {catalogTab === 'services'
                                    ? 'Klik hasil untuk menambah jasa. Harga mengikuti tipe motor terpilih.'
                                    : 'Ketik kode atau nama, lalu klik hasil untuk menambah ke jasa tujuan.'}
                            </p>
                            {catalogLoading ? (
                                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400" role="status">
                                    Mencari {catalogTab === 'services' ? 'jasa' : 'sparepart'}...
                                </p>
                            ) : catalogError ? (
                                <p className="py-8 text-center text-sm font-medium text-danger-700 dark:text-danger-300" role="alert">
                                    {catalogError}
                                </p>
                            ) : catalogItems.length === 0 ? (
                                <div className="py-8 text-center">
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                        {catalogTab === 'parts' && !catalogSearched
                                            ? 'Ketik kode part, nama resmi, atau nama pasaran untuk mencari'
                                            : 'Tidak ada yang cocok dengan pencarian'}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        {catalogTab === 'parts' && !catalogSearched
                                            ? 'Hasil dibatasi 20 baris teratas agar tetap cepat.'
                                            : selectedVehicleTypeId && !showAllCatalog
                                                ? 'Coba kata kunci lain, atau tampilkan semua tipe.'
                                                : 'Coba kata kunci lain.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="mt-3 grid max-h-[46vh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                                    {catalogItems.map((entry) => {
                                        const isService = catalogTab === 'services';
                                        const stock = Number(entry.stock ?? entry.qty ?? 0);
                                        const outOfStock = !isService && stock <= 0;
                                        const lowStock = !isService && stock > 0 && entry.minimal_stock != null && stock <= Number(entry.minimal_stock);
                                        const selectedCount = isService ? selectedServiceCount(entry.id) : selectedPartQty(entry.id);
                                        const isSelected = selectedCount > 0;
                                        const disabled = outOfStock || (!isService && data.items.length === 0) || (isService && isSelected);
                                        const entryName = isService ? entry.title : entry.name;
                                        return (
                                            <button
                                                key={entry.id}
                                                type="button"
                                                disabled={disabled}
                                                aria-label={`${entryName}${isSelected ? (isService ? ', sudah di pesanan, satu jenis jasa hanya satu kali' : `, sudah ${selectedCount} di pesanan`) : ''}${disabled && !isService && data.items.length === 0 ? ', pilih jasa terlebih dahulu' : ''}`}
                                                onClick={() => (isService ? handleCatalogAddService(entry) : handleCatalogAddPart(entry))}
                                                className={`min-h-10 rounded-lg border p-3 text-left transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-50 ${isSelected ? 'border-primary-300 bg-primary-50 hover:border-primary-400 dark:border-primary-700 dark:bg-primary-950/40 dark:hover:border-primary-600' : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900'}`}
                                            >
                                                <span className="flex items-start justify-between gap-2">
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                            {entryName}
                                                        </span>
                                                        <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                                                            {isService
                                                                ? [entry.code, entry.category, entry.est_time_minutes ? `${entry.est_time_minutes} menit` : null].filter(Boolean).join(' · ') || 'Jasa bengkel'
                                                                : [entry.code, entry.matched_alias ? `alias ${entry.matched_alias}` : null, entry.category, entry.rack_location ? `Rak ${entry.rack_location}` : null].filter(Boolean).join(' · ') || 'Sparepart'}
                                                        </span>
                                                    </span>
                                                    {isSelected ? (
                                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-600 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white dark:bg-primary-500">
                                                            <IconCheck size={12} aria-hidden="true" /> {selectedCount}
                                                        </span>
                                                    ) : (
                                                        <IconPlus size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-400" />
                                                    )}
                                                </span>
                                                <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                                    <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                        {formatCurrency(isService ? entry.price : entry.sell_price ?? entry.price ?? 0)}
                                                    </span>
                                                    <span className="flex flex-wrap items-center gap-1.5">
                                                        {isSelected && (
                                                            <span className="text-[11px] font-medium text-primary-700 dark:text-primary-300">
                                                                {isService ? 'Sudah di pesanan' : `Di pesanan x${selectedCount}`}
                                                            </span>
                                                        )}
                                                        {entry.compatibility && entry.compatibility !== 'unknown' && (
                                                            <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${entry.compatibility === 'compatible' ? 'border-success-200 bg-success-50 text-success-700 dark:border-success-800 dark:bg-success-950/40 dark:text-success-300' : entry.compatibility === 'incompatible' ? 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
                                                                {entry.compatibility === 'compatible' ? 'Cocok untuk tipe ini' : entry.compatibility === 'incompatible' ? 'Tercatat untuk tipe lain' : 'Universal / belum tercatat'}
                                                            </span>
                                                        )}
                                                        {isService && entry.has_type_price && (
                                                            <span className="text-[11px] font-medium text-primary-700 dark:text-primary-300">
                                                                Harga khusus tipe ini
                                                            </span>
                                                        )}
                                                        {!isService && (
                                                            <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${outOfStock ? 'border-danger-200 bg-danger-50 text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300' : lowStock ? 'border-warning-200 bg-warning-50 text-warning-700 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-300' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
                                                                {(outOfStock || lowStock) && <IconAlertTriangle size={12} aria-hidden="true" />}
                                                                {outOfStock ? 'Stok habis' : `Stok ${stock}`}
                                                            </span>
                                                        )}
                                                    </span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            {catalogTab === 'parts' && (
                                <button
                                    type="button"
                                    disabled={data.items.length === 0}
                                    onClick={() => {
                                        setPartSearchTerm(catalogSearch.trim());
                                        setShowPartModal(true);
                                    }}
                                    className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-950/40"
                                >
                                    <IconPlus size={16} aria-hidden="true" /> Tambah sparepart baru
                                </button>
                            )}
                        </section>

                        <section aria-label="Item terpilih" className="velora-layered w-full rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Item Terpilih</h2>
                                {data.items.length > 0 && (
                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                        {data.items.length} jasa · {data.items.reduce((sum, item) => sum + item.parts.length, 0)} sparepart
                                    </span>
                                )}
                            </div>
                            {data.items.length === 0 ? (
                                <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                    Belum ada jasa terpilih. Cari dan klik jasa di atas untuk mulai.
                                </p>
                            ) : (
                                <div className="mt-3 space-y-2">
                                    {data.items.map((item, itemIndex) => {
                                        const service = { title: item.service_title || 'Jasa', price: Number(item.service_price || 0) };
                                        const serviceDiscount = item.service_discount_type === 'percent'
                                            ? service.price * (Number(item.service_discount_value || 0) / 100)
                                            : item.service_discount_type === 'fixed'
                                                ? Number(item.service_discount_value || 0)
                                                : 0;
                                        const itemPartsTotal = item.parts.reduce((sum, part) => sum + calculatePartFinalAmount(part), 0);
                                        const itemTotal = service.price - serviceDiscount + itemPartsTotal;
                                        const expanded = expandedItemIndex === itemIndex;
                                        return (
                                            <article key={itemIndex} className={`rounded-lg border ${effectiveTargetIndex === itemIndex ? 'border-primary-200 dark:border-primary-800' : 'border-slate-200 dark:border-slate-800'}`}>
                                                <div className="flex items-center gap-1 p-2">
                                                    <button
                                                        type="button"
                                                        aria-expanded={expanded}
                                                        onClick={() => setExpandedItemIndex(expanded ? null : itemIndex)}
                                                        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:hover:bg-slate-800"
                                                    >
                                                        <IconChevronDown size={16} aria-hidden="true" className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                                                                {itemIndex + 1}. {service.title}
                                                            </span>
                                                            <span className="block text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                                {formatCurrency(service.price)}
                                                                {item.parts.length > 0 ? ` · ${item.parts.length} sparepart` : ' · belum ada sparepart'}
                                                                {effectiveTargetIndex === itemIndex ? ' · tujuan sparepart' : ''}
                                                                {String(item.auto_discount_override_reason || '').trim() ? ' · potongan otomatis dibatalkan' : ''}
                                                            </span>
                                                        </span>
                                                        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                            {formatCurrency(itemTotal)}
                                                        </span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Hapus jasa ${service.title}`}
                                                        title="Hapus jasa"
                                                        onClick={() => handleRemoveItem(itemIndex)}
                                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-danger-50 hover:text-danger-700 focus:outline-hidden focus:ring-2 focus:ring-danger-500/30 dark:text-slate-400 dark:hover:bg-danger-900/20 dark:hover:text-danger-300"
                                                    >
                                                        <IconTrash size={16} aria-hidden="true" />
                                                    </button>
                                                </div>
                                                {expanded && (
                                                    <div className="border-t border-slate-200 p-3 dark:border-slate-800">
                                                        <div className="flex flex-wrap items-end gap-2">
                                                            <div className="min-w-40 flex-1">
                                                                <label htmlFor={`service-discount-${itemIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                                                    Diskon jasa
                                                                </label>
                                                                <input
                                                                    id={`service-discount-${itemIndex}`}
                                                                    type="number"
                                                                    min="0"
                                                                    inputMode="numeric"
                                                                    value={item.service_discount_value || 0}
                                                                    onChange={(e) => handleServiceDiscountChange(itemIndex, 'value', parseFloat(e.target.value) || 0)}
                                                                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right text-sm tabular-nums focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                />
                                                            </div>
                                                            <DiscountModeToggle
                                                                mode={item.service_discount_type === 'percent' ? 'percent' : 'nominal'}
                                                                onChange={(mode) => handleServiceDiscountChange(itemIndex, mode)}
                                                            />
                                                            {serviceDiscount > 0 && (
                                                                <p className="pb-2 text-xs font-medium tabular-nums text-success-700 dark:text-success-400">
                                                                    -{formatCurrency(serviceDiscount)}
                                                                </p>
                                                            )}
                                                        </div>

                                                        {item.is_external_work && (
                                                            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                                                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Pekerjaan luar (OPL)</p>
                                                                <div className="mt-2 flex flex-wrap items-end gap-2">
                                                                    <div className="min-w-40 flex-1">
                                                                        <label htmlFor={`external-cost-${itemIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                                                            Biaya tukang luar (Rp)
                                                                        </label>
                                                                        <input
                                                                            id={`external-cost-${itemIndex}`}
                                                                            type="number"
                                                                            min="0"
                                                                            inputMode="numeric"
                                                                            value={item.external_cost ?? ''}
                                                                            onChange={(e) => {
                                                                                const next = cloneItems();
                                                                                next[itemIndex].external_cost = e.target.value;
                                                                                setData('items', next);
                                                                            }}
                                                                            placeholder="Kosong bila belum tahu"
                                                                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right text-sm tabular-nums focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                        />
                                                                    </div>
                                                                    <div className="min-w-40 flex-1">
                                                                        <label htmlFor={`external-worker-${itemIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                                                            Nama tukang (opsional)
                                                                        </label>
                                                                        <input
                                                                            id={`external-worker-${itemIndex}`}
                                                                            type="text"
                                                                            maxLength={100}
                                                                            value={item.external_worker_name || ''}
                                                                            onChange={(e) => {
                                                                                const next = cloneItems();
                                                                                next[itemIndex].external_worker_name = e.target.value;
                                                                                setData('items', next);
                                                                            }}
                                                                            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                        />
                                                                    </div>
                                                                </div>
                                                                {item.external_cost !== '' && item.external_cost !== null && Number(item.external_cost) >= service.price && (
                                                                    <p role="alert" className="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300">
                                                                        Biaya tukang sama atau lebih besar dari harga konsumen. Periksa lagi, order tetap bisa disimpan.
                                                                    </p>
                                                                )}
                                                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                                                    Isi sebelum order siap diambil bila sudah tahu. Kosong berarti biaya belum diketahui.
                                                                </p>
                                                            </div>
                                                        )}

                                                        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                                                            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={overrideOpenIds.has(item.service_id)}
                                                                    onChange={(e) => handleOverrideToggle(itemIndex, e.target.checked)}
                                                                    className="h-4 w-4 shrink-0 rounded-sm border-slate-300 text-primary-600 focus:ring-2 focus:ring-primary-500"
                                                                />
                                                                <span>Batalkan potongan otomatis jasa ini</span>
                                                            </label>
                                                            {overrideOpenIds.has(item.service_id) ? (
                                                                <div className="mt-2">
                                                                    <label htmlFor={`auto-discount-override-${itemIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                                                                        Alasan pembatalan <span className="text-danger-600 dark:text-danger-400">wajib</span>
                                                                    </label>
                                                                    <input
                                                                        id={`auto-discount-override-${itemIndex}`}
                                                                        type="text"
                                                                        maxLength={255}
                                                                        value={item.auto_discount_override_reason || ''}
                                                                        onChange={(e) => handleOverrideReasonChange(itemIndex, e.target.value)}
                                                                        aria-invalid={!String(item.auto_discount_override_reason || '').trim()}
                                                                        aria-describedby={`auto-discount-override-help-${itemIndex}`}
                                                                        placeholder="Contoh: pekerjaan tambahan berat"
                                                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
                                                                    />
                                                                    <p id={`auto-discount-override-help-${itemIndex}`} className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                                                        {String(item.auto_discount_override_reason || '').trim()
                                                                            ? 'Potongan otomatis jasa ini tidak berlaku. Alasan, nama kasir, dan waktunya tercatat di detail order.'
                                                                            : 'Isi alasan dulu; selama kosong, potongan otomatis tetap berlaku dan order belum bisa disimpan.'}
                                                                    </p>
                                                                    {errors?.[`items.${itemIndex}.auto_discount_override_reason`] && (
                                                                        <p role="alert" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors[`items.${itemIndex}.auto_discount_override_reason`]}</p>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tanpa pembatalan, aturan paket harga jasa berlaku seperti biasa.</p>
                                                            )}
                                                        </div>

                                                        {item.parts.length === 0 ? (
                                                            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                                                                Belum ada sparepart untuk jasa ini.
                                                            </p>
                                                        ) : (
                                                            <ul className="mt-3 space-y-2" aria-label={`Sparepart untuk ${service.title}`}>
                                                                {item.parts.map((part, partIndex) => {
                                                                    const partName = part.part_name || 'Sparepart';
                                                                    const partNumber = part.part_number || '';
                                                                    const partStock = part.part_stock === null || part.part_stock === undefined ? null : Number(part.part_stock);
                                                                    const partFinal = calculatePartFinalAmount(part);
                                                                    return (
                                                                        <li key={partIndex} className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
                                                                            <div className="flex items-start gap-2">
                                                                                <div className="min-w-0 flex-1">
                                                                                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50" title={partName}>{partName}</p>
                                                                                    <p className="truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                                                                        {[partNumber ? `Kode ${partNumber}` : null, partStock !== null ? `Stok ${partStock}` : null].filter(Boolean).join(' · ') || 'Sparepart'}
                                                                                    </p>
                                                                                </div>
                                                                                <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                                                                    {formatCurrency(partFinal)}
                                                                                </p>
                                                                                <button
                                                                                    type="button"
                                                                                    aria-label={`Hapus sparepart ${partName} dari ${service.title}`}
                                                                                    title="Hapus sparepart"
                                                                                    onClick={() => handleRemovePart(itemIndex, partIndex)}
                                                                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-danger-50 hover:text-danger-700 focus:outline-hidden focus:ring-2 focus:ring-danger-500/30 dark:text-slate-400 dark:hover:bg-danger-900/20 dark:hover:text-danger-300"
                                                                                >
                                                                                    <IconTrash size={16} aria-hidden="true" />
                                                                                </button>
                                                                            </div>
                                                                            <div className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-2 sm:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)]">
                                                                                <div>
                                                                                    <label htmlFor={`part-qty-${itemIndex}-${partIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Jumlah</label>
                                                                                    <input
                                                                                        id={`part-qty-${itemIndex}-${partIndex}`}
                                                                                        type="number"
                                                                                        min="1"
                                                                                        inputMode="numeric"
                                                                                        value={part.qty}
                                                                                        onChange={(e) => handlePartChange(itemIndex, partIndex, 'qty', e.target.value)}
                                                                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-center text-sm tabular-nums focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                                    />
                                                                                </div>
                                                                                <div>
                                                                                    <label htmlFor={`part-price-${itemIndex}-${partIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Harga</label>
                                                                                    <input
                                                                                        id={`part-price-${itemIndex}-${partIndex}`}
                                                                                        type="number"
                                                                                        min="0"
                                                                                        inputMode="numeric"
                                                                                        value={part.price || 0}
                                                                                        onChange={(e) => handlePartChange(itemIndex, partIndex, 'price', e.target.value)}
                                                                                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                                    />
                                                                                </div>
                                                                                <div className="col-span-2 sm:col-span-1">
                                                                                    <label htmlFor={`part-discount-${itemIndex}-${partIndex}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Diskon</label>
                                                                                    <div className="flex items-center gap-1.5">
                                                                                        <DiscountModeToggle
                                                                                            mode={normalizePartDiscountType(part) === 'percent' ? 'percent' : 'nominal'}
                                                                                            onChange={(mode) => handlePartChange(itemIndex, partIndex, 'discount_mode', mode)}
                                                                                        />
                                                                                        <input
                                                                                            id={`part-discount-${itemIndex}-${partIndex}`}
                                                                                            type="number"
                                                                                            min="0"
                                                                                            inputMode="numeric"
                                                                                            value={part.discount_value || 0}
                                                                                            onChange={(e) => handlePartChange(itemIndex, partIndex, 'discount_value', e.target.value)}
                                                                                            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900"
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        </li>
                                                                    );
                                                                })}
                                                            </ul>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setTargetItemIndex(itemIndex);
                                                                setCatalogTab('parts');
                                                                setCatalogCategory('all');
                                                                document.getElementById('service-order-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                                            }}
                                                            className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            <IconPlus size={16} aria-hidden="true" /> Tambah sparepart ke jasa ini
                                                        </button>
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </div>

                    <div
                        className={`w-full lg:w-auto self-start flex flex-col rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-6 lg:max-h-[calc(100vh-100px)] lg:min-h-0 ${
 mobileView !== 'summary' ? 'hidden lg:flex' : 'flex'
 }`}
                    >
                        {/* Urutan baca uang: subtotal, penyesuaian, total,
                            pembayaran, sisa, lalu simpan di kaki panel. */}
                        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Ringkasan Pembayaran</h2>
                            <dl className="space-y-2 text-sm">
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-slate-500 dark:text-slate-400">Subtotal Jasa</dt>
                                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(serviceSubtotal)}</dd>
                                </div>
                                {data.items.some((item) => String(item.auto_discount_override_reason || '').trim()) && (
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="text-slate-500 dark:text-slate-400">Potongan otomatis dibatalkan</dt>
                                        <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-50">
                                            {data.items.filter((item) => String(item.auto_discount_override_reason || '').trim()).length} jasa
                                        </dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-slate-500 dark:text-slate-400">Subtotal Sparepart</dt>
                                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(partsSubtotal)}</dd>
                                </div>
                            </dl>

                            <div className="border-y border-slate-200 py-1 dark:border-slate-800">
                                <button
                                    type="button"
                                    aria-expanded={adjustmentsOpen}
                                    aria-controls="service-order-adjustments"
                                    onClick={() => setAdjustmentsOpen((open) => !open)}
                                    className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-1 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <span>Penyesuaian</span>
                                    <span className="flex items-center gap-2 text-xs font-normal tabular-nums text-slate-500 dark:text-slate-400">
                                        {[
                                            data.voucher_code ? `Voucher ${data.voucher_code}` : null,
                                            transactionDiscount > 0 ? `Diskon -${formatCurrency(transactionDiscount)}` : null,
                                            taxAmount > 0 ? `Pajak +${formatCurrency(taxAmount)}` : null,
                                        ].filter(Boolean).join(' · ') || 'Voucher, diskon, pajak'}
                                        <IconChevronDown size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${adjustmentsOpen ? 'rotate-180' : ''}`} />
                                    </span>
                                </button>
                                {/* VoucherInput selalu terpasang agar pratinjau server
                                    (potongan otomatis jasa) jalan walau panel tertutup;
                                    yang disembunyikan hanya tampilannya. */}
                                <div id="service-order-adjustments" className={adjustmentsOpen ? 'space-y-3 px-1 pb-2 pt-1' : 'hidden'}>
                                    <div className={adjustmentsOpen ? undefined : 'hidden'} aria-hidden={!adjustmentsOpen || undefined}>
                                        <VoucherInput
                                            value={data.voucher_code}
                                            onChange={(v) => setData('voucher_code', v)}
                                            previewContext={voucherContext}
                                            preservedVoucher={order?.voucher_code ? {
                                                code: order.voucher_code,
                                                amount: Number(order.voucher_discount_amount || 0),
                                            } : null}
                                            transactionDiscount={transactionDiscount}
                                            errors={errors.voucher_code}
                                            onPreviewChange={setVoucherPreview}
                                        />
                                    </div>
                                    {adjustmentsOpen && (<>
                                        <div>
                                            <label htmlFor="service-order-discount" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Diskon</label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    id="service-order-discount"
                                                    type="text"
                                                    inputMode="numeric"
                                                    value={data.discount_value || 0}
                                                    onChange={(e) => setData('discount_value', e.target.value.replace(/[^\d.]/g, ''))}
                                                    placeholder="0"
                                                    aria-invalid={Boolean(errors.discount_value)}
                                                    aria-describedby={errors.discount_value ? 'service-order-discount-error' : undefined}
                                                    className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm tabular-nums focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-900"
                                                />
                                                <DiscountModeToggle mode={discountMode} onChange={setDiscountMode} />
                                            </div>
                                            {errors.discount_value && <p id="service-order-discount-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.discount_value}</p>}
                                        </div>
                                        {(Number(data.discount_value) > 0 || data.items.some((item) => Number(item.service_discount_value) > 0 || (item.parts || []).some((part) => Number(part.discount_value) > 0))
                                            || (isEdit && ['ready_to_pickup', 'completed'].includes(order?.status) && data.items.some((item) => item.is_external_work))) && (
                                            <AuditReasonField
                                                label="Alasan perubahan sensitif"
                                                value={data.audit_reason}
                                                onChange={(e) => setData('audit_reason', e.target.value)}
                                                errors={errors.audit_reason}
                                                placeholder="Contoh: Pelanggan langganan, disetujui kepala bengkel"
                                            />
                                        )}
                                        <div>
                                            <label htmlFor="service-order-tax" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Pajak</label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    id="service-order-tax"
                                                    type="text"
                                                    inputMode="numeric"
                                                    value={data.tax_value || 0}
                                                    onChange={(e) => setData('tax_value', e.target.value.replace(/[^\d.]/g, ''))}
                                                    placeholder="0"
                                                    aria-invalid={Boolean(errors.tax_value)}
                                                    aria-describedby={errors.tax_value ? 'service-order-tax-error' : undefined}
                                                    className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm tabular-nums focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-900"
                                                />
                                                <DiscountModeToggle mode={taxMode} onChange={setTaxMode} />
                                            </div>
                                            {errors.tax_value && <p id="service-order-tax-error" className="mt-1 text-xs text-danger-600 dark:text-danger-400">{errors.tax_value}</p>}
                                        </div>
                                    </>)}
                                </div>
                            </div>

                            {previewPending && (
                                <p aria-live="polite" className="text-xs text-slate-500 dark:text-slate-400">Menghitung potongan otomatis… total di bawah masih sementara.</p>
                            )}
                            {previewUnavailable && (
                                <p role="status" className="text-xs text-warning-700 dark:text-warning-300">Pratinjau potongan otomatis belum bisa dihitung; total di bawah belum termasuk potongan itu. Periksa koneksi, total akhir tetap dihitung server saat simpan.</p>
                            )}
                            {(autoDiscountAmount > 0 || transactionDiscount > 0 || voucherDiscountAmount > 0 || taxAmount > 0 || roundingAdjustment !== 0) && (
                                <dl className="space-y-2 text-sm">
                                    {autoDiscountAmount > 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Potongan otomatis jasa</dt>
                                            <dd className="tabular-nums text-danger-600 dark:text-danger-400">-{formatCurrency(autoDiscountAmount)}</dd>
                                        </div>
                                    )}
                                    {transactionDiscount > 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Diskon</dt>
                                            <dd className="tabular-nums text-danger-600 dark:text-danger-400">-{formatCurrency(transactionDiscount)}</dd>
                                        </div>
                                    )}
                                    {voucherDiscountAmount > 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Voucher{data.voucher_code ? ` ${String(data.voucher_code).toUpperCase()}` : ''}</dt>
                                            <dd className="tabular-nums text-danger-600 dark:text-danger-400">-{formatCurrency(voucherDiscountAmount)}</dd>
                                        </div>
                                    )}
                                    {[autoDiscountAmount, transactionDiscount, voucherDiscountAmount].filter((amount) => amount > 0).length > 1 && (
                                        <div className="flex items-center justify-between gap-3 font-medium">
                                            <dt className="text-slate-700 dark:text-slate-200">Total potongan</dt>
                                            <dd className="tabular-nums text-danger-600 dark:text-danger-400">-{formatCurrency(autoDiscountAmount + transactionDiscount + voucherDiscountAmount)}</dd>
                                        </div>
                                    )}
                                    {taxAmount > 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Pajak</dt>
                                            <dd className="tabular-nums text-slate-700 dark:text-slate-200">+{formatCurrency(taxAmount)}</dd>
                                        </div>
                                    )}
                                    {roundingAdjustment !== 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500 dark:text-slate-400">Pembulatan</dt>
                                            <dd className="tabular-nums text-slate-700 dark:text-slate-200">{roundingAdjustment > 0 ? '+' : ''}{formatCurrency(roundingAdjustment)}</dd>
                                        </div>
                                    )}
                                </dl>
                            )}

                            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                                <span className="font-semibold text-slate-900 dark:text-slate-50">Total{previewPending ? ' sementara' : ''}</span>
                                <span aria-live="polite" className={`text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50 ${previewPending ? 'opacity-60' : ''}`}>{formatCurrency(grandTotal)}</span>
                            </div>

                            {(() => {
                                const remaining = Math.max(0, grandTotal - paidAmount);
                                const paymentLabel = data.payment_method === 'cash'
                                    ? 'Tunai'
                                    : data.payment_method === 'mixed'
                                      ? 'Campuran'
                                      : data.transfer_destination
                                        ? `Non-tunai ${String(data.transfer_destination).replaceAll('_', ' ').toUpperCase()}`
                                        : 'Non-tunai';
                                return (
                                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                                        <div className="flex min-h-10 items-center justify-between gap-3">
                                            <div className="min-w-0 text-sm">
                                                <p className="font-medium text-slate-900 dark:text-slate-50">Pembayaran</p>
                                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {paidAmount > 0
                                                        ? `${paymentLabel} · ${formatCurrency(Math.min(paidAmount, grandTotal))} · ${remaining > 0 ? 'Sebagian' : 'Lunas'}`
                                                        : 'Belum dibayar'}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setShowPaymentModal(true)}
                                                title={formReady ? undefined : 'Lengkapi pelanggan, kendaraan, dan jasa dulu'}
                                                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 ${formReady ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800' : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 dark:hover:bg-slate-800'}`}
                                            >
                                                <IconReceipt size={16} aria-hidden="true" />
                                                {paidAmount > 0 ? 'Ubah Pembayaran' : 'Terima Pembayaran / DP'}
                                            </button>
                                        </div>
                                        <div className="flex items-center justify-between gap-3 text-sm">
                                            <span className="font-medium text-slate-700 dark:text-slate-200">Sisa Tagihan</span>
                                            <span className={`font-semibold tabular-nums ${remaining > 0 ? 'text-warning-700 dark:text-warning-300' : 'text-success-700 dark:text-success-300'}`}>{formatCurrency(remaining)}</span>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                    {/* Summary & Submit - Fixed at bottom */}
                    <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 p-3 pb-4 space-y-3">
                        {/* Summary Row */}
                        {Object.keys(errors || {}).length > 0 && (
                            <div role="alert" className="rounded-lg border border-danger-200 bg-danger-50 p-3 dark:border-danger-800 dark:bg-danger-950/40">
                                <p className="text-xs font-semibold text-danger-800 dark:text-danger-200">Ada isian yang perlu diperbaiki</p>
                                <ul className="mt-1 space-y-0.5">
                                    {Object.entries(errors).map(([field, message]) => (
                                        <li key={field}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (['customer_id', 'vehicle_id', 'odometer_km', 'mechanic_id'].includes(field)) setMobileView('identity');
                                                    document.getElementById(field === 'odometer_km' ? 'service-order-odometer' : '')?.focus();
                                                }}
                                                className="text-left text-xs font-medium text-danger-700 underline-offset-2 hover:underline focus:outline-hidden focus:ring-2 focus:ring-danger-500/30 dark:text-danger-300"
                                            >
                                                {Array.isArray(message) ? message[0] : message}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {/* Tombol simpan mengikuti alur: menunggu, atau langsung
                            dikerjakan bila mekanik sudah dipilih. */}
                        {(() => {
                            const ready = formReady;
                            const busy = processing || isSubmitting;
                            const hint = !data.customer_id
                                ? 'Pilih pelanggan dulu'
                                : !data.vehicle_id
                                  ? 'Pilih kendaraan dulu'
                                  : activeOrderBlocking
                                    ? `Motor masih punya order aktif ${activeOrder.orderNumber}`
                                    : !data.items.some((item) => item.service_id)
                                      ? 'Tambahkan jasa dulu'
                                      : !data.odometer_km
                                        ? 'Isi odometer dulu'
                                        : odometerTooLow
                                          ? 'Odometer lebih kecil dari kilometer sebelumnya'
                                          : null;
                            return (
                                <div className="space-y-2">
                                    {hint && <p className="text-center text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
                                    <button
                                        type="button"
                                        onClick={(e) => handleSubmit(e, 'pending')}
                                        disabled={busy || !ready}
                                        className={`flex h-12 w-full items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${ready && !busy ? 'bg-slate-900 text-white shadow-xs hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white' : 'cursor-not-allowed bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}
                                    >
                                        {busy && submitStatus === 'pending' ? (
                                            <span className="h-5 w-5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" />
                                        ) : (
                                            <IconDeviceFloppy size={18} aria-hidden="true" />
                                        )}
                                        <span>{busy && submitStatus === 'pending' ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan sebagai Menunggu'}</span>
                                    </button>
                                    {!isEdit && (
                                        <button
                                            type="button"
                                            onClick={(e) => handleSubmit(e, 'in_progress')}
                                            disabled={busy || !ready || !data.mechanic_id}
                                            title={!data.mechanic_id ? 'Pilih mekanik dulu untuk langsung dikerjakan' : undefined}
                                            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            {busy && submitStatus === 'in_progress' ? (
                                                <span className="h-5 w-5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" />
                                            ) : (
                                                <IconPlayerPlay size={18} aria-hidden="true" />
                                            )}
                                            <span>{busy && submitStatus === 'in_progress' ? 'Menyimpan...' : 'Simpan dan Mulai Kerjakan'}</span>
                                        </button>
                                    )}
                                    {isEdit && (
                                        <Link
                                            href={route('service-orders.show', order.id)}
                                            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            <IconArrowLeft size={18} aria-hidden="true" /> Kembali ke Detail
                                        </Link>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </div>
            </div>
            {/* Modals */}
            <QuickCreateVehicleModal
                isOpen={showVehicleModal}
                onClose={() => setShowVehicleModal(false)}
                initialPlateNumber={vehicleSearchTerm}
                initialCustomerId={data.customer_id}
                customers={liveCustomers}
                onSuccess={handleVehicleCreated}
            />

            <QuickCreatePartModal
                isOpen={showPartModal}
                onClose={() => {
                    setShowPartModal(false);
                    
                }}
                initialName={partSearchTerm}
                categories={partCategories}
                onSuccess={handlePartCreated}
            />

            {/* Check-in Modal */}
            <OdometerCheckInModal
                isOpen={showCheckIn}
                onClose={() => setShowCheckIn(false)}
                prevKm={prevKm}
                onSuccess={(checkInData) => {
                    setData('odometer_km', checkInData.odometer_km);
                    if (checkInData.notes) {
                        setData('notes', (data.notes ? data.notes + '\n' : '') + checkInData.notes);
                    }
                    setShowCheckIn(false);
                    toast.success('Check-in berhasil');
                }}
            />

            {/* Vehicle History Modal */}
            <VehicleHistoryModal
                show={showHistoryModal}
                onClose={() => setShowHistoryModal(false)}
                vehicle={currentVehicle}
                serviceHistory={vehicleHistory}
            />
            <PaymentReceiptModal
                show={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onConfirm={handlePaymentConfirm}
                totalAmount={grandTotal}
                cashDenominations={cashDenominations}
                initialPayment={data}
                formatCurrency={formatCurrency}
            />
        </ServiceOrderLayout>
    );
}

// No need for layout wrapper since we're using ServiceOrderLayout directly
