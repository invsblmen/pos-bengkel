import React, { useEffect, useMemo, useRef, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import { IconAlertTriangle, IconCash, IconX } from "@tabler/icons-react";
import toast from "react-hot-toast";
import Modal from "@/Components/Dashboard/Modal";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { formatCurrency, formatNumber } from "@/Utils/format";
import DenominationInput from "@/Components/DenominationInput";
import { denominationTotal, parseCashInteger, splitAmount, MAX_CASH_AMOUNT } from "@/Utils/denominations";
import CashHistory from "./CashHistory";
import { confirmAction } from "@/Utils/confirm";
import { toDisplayDateTime } from "@/Utils/datetime";
import CashDrawerPanel from "./CashDrawerPanel";
import {
    CashWorkTabs,
    CashMobileActionBar,
    CashSummary,
    FieldError,
    SaveBar,
    inputClass,
    labelClass,
    signedCurrency,
    cashFocusClass,
    cashFocusInsetClass,
} from "./CashSummary";

const quickNominals = [10000, 20000, 50000, 100000, 250000, 500000];



export default function CashDrawer({ denominations = [], summary = {}, recentTransactions = [], pendingCorrectionRequests = [], externalWorkUnpaid = [], historyMeta = {}, filters: filterProps = {}, abilities = {}, limits = {} }) {
    const { auth } = usePage().props;
    const canManage = abilities.can_manage !== undefined
        ? Boolean(abilities.can_manage)
        : Boolean(auth?.super || auth?.permissions?.["cash-management-record"]);
    const canManagerial = abilities.can_managerial !== undefined
        ? Boolean(abilities.can_managerial)
        : Boolean(auth?.super || auth?.permissions?.["cash-management-correction-approve"]);
    const [activeMode, setActiveMode] = useState("in");
    const [filters, setFilters] = useState({
        date_from: filterProps.date_from || "",
        date_to: filterProps.date_to || "",
        transaction_type: filterProps.transaction_type || "all",
        search: filterProps.search || "",
        page: filterProps.page || 1,
        per_page: filterProps.per_page || 25,
    });
    const [filterError, setFilterError] = useState("");
    const [filterLoading, setFilterLoading] = useState(false);
    const filterRequest = useRef(0);
    const drawerReady = denominations.length > 0 && summary.drawer_ready !== false;
    const maxAmount = Number(limits.max_amount || MAX_CASH_AMOUNT);
    const [pending, setPending] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [errors, setErrors] = useState({});

    const zeroMap = () => Object.fromEntries(denominations.map((denomination) => [denomination.id, 0]));
    const stockMap = () => Object.fromEntries(denominations.map((denomination) => [denomination.id, denomination.quantity]));
    const emptyDraft = () => ({ amount: 0, description: "", denoms: zeroMap(), manual: false });
    const [ownerDirection, setOwnerDirection] = useState("deposit");
    const [drafts, setDrafts] = useState(() => ({
        in: emptyDraft(),
        out: emptyDraft(),
        "owner-deposit": emptyDraft(),
        "owner-withdrawal": emptyDraft(),
    }));
    const [exchangeDescription, setExchangeDescription] = useState("");
    const [exchangeOut, setExchangeOut] = useState(zeroMap);
    const [exchangeIn, setExchangeIn] = useState(zeroMap);
    const [exchangeSide, setExchangeSide] = useState("out");
    const [stockInputs, setStockInputs] = useState(stockMap);
    const [reconcileReason, setReconcileReason] = useState("");
    const [reverseTarget, setReverseTarget] = useState(null);
    const [correctionRequestTarget, setCorrectionRequestTarget] = useState(null);
    const [correctionRequestReason, setCorrectionRequestReason] = useState("");
    const [correctionRequestError, setCorrectionRequestError] = useState("");
    const [rejectCorrectionTarget, setRejectCorrectionTarget] = useState(null);
    const [rejectCorrectionReason, setRejectCorrectionReason] = useState("");
    const [rejectCorrectionError, setRejectCorrectionError] = useState("");
    const [reverseReason, setReverseReason] = useState("");
    const [reverseError, setReverseError] = useState("");
    const [physicalNoteDismissed, setPhysicalNoteDismissed] = useState(false);
    const [externalDetailId, setExternalDetailId] = useState("");
    const [externalReimbursement, setExternalReimbursement] = useState(false);
    const modalTriggerRef = useRef(null);
    const rememberModalTrigger = (element) => { modalTriggerRef.current = element || document.activeElement; };
    const restoreModalFocus = () => {
        requestAnimationFrame(() => {
            const trigger = modalTriggerRef.current;
            if (trigger?.isConnected && !trigger.disabled) { trigger.focus(); return; }
            document.getElementById("cash-history-heading")?.focus();
        });
    };
    const closeReverse = () => { if (pending) return; setReverseTarget(null); restoreModalFocus(); };
    const closeCorrectionRequest = () => { if (pending) return; setCorrectionRequestTarget(null); restoreModalFocus(); };
    const closeRejectCorrection = () => { if (pending) return; setRejectCorrectionTarget(null); restoreModalFocus(); };
    const modalCloseButton = (label, onClose) => (
        <button type="button" aria-label={label} disabled={pending} onClick={onClose} className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-white/70 hover:text-slate-800 ${cashFocusInsetClass} disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100`}><IconX size={18} /></button>
    );

    useEffect(() => {
        setStockInputs(stockMap());
        // Stok server terbaru menjadi titik awal Cocokkan Laci.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [denominations]);

    const draftKey = activeMode === "owner" ? `owner-${ownerDirection}` : activeMode;
    const activeDraft = drafts[draftKey] || emptyDraft();
    const amount = activeDraft.amount;
    const description = activeDraft.description;
    const transactionDenoms = activeDraft.denoms;
    const manualDenoms = activeDraft.manual;
    const updateDraft = (key, patch) => setDrafts((current) => ({
        ...current,
        [key]: { ...(current[key] || emptyDraft()), ...patch },
    }));
    const draftModes = [
        ...(drafts.in.amount > 0 || drafts.in.description.trim() ? ["in"] : []),
        ...(drafts.out.amount > 0 || drafts.out.description.trim() ? ["out"] : []),
        ...(drafts["owner-deposit"].amount > 0 || drafts["owner-deposit"].description.trim()
            || drafts["owner-withdrawal"].amount > 0 || drafts["owner-withdrawal"].description.trim() ? ["owner"] : []),
    ];
    const transactionTotal = denominationTotal(denominations, transactionDenoms);
    const exchangeOutTotal = denominationTotal(denominations, exchangeOut);
    const exchangeInTotal = denominationTotal(denominations, exchangeIn);
    const countedTotal = denominationTotal(denominations, stockInputs);
    const reconcileDifference = countedTotal - Number(summary.total_cash || 0);
    const splitRemaining = useMemo(() => {
        if (amount <= 0) return 0;
        return splitAmount(denominations, amount, activeMode === "out" || (activeMode === "owner" && ownerDirection === "withdrawal")).remaining;
    }, [denominations, amount, activeMode, ownerDirection]);

    const payload = (values) => denominations.map((denomination) => ({
        denomination_id: denomination.id,
        quantity: Number(values[denomination.id] || 0),
    }));

    const reloadCash = (onFinish) => router.reload({
        only: ["denominations", "summary", "recentTransactions", "pendingCorrectionRequests", "historyMeta", "filters", "limits"],
        preserveScroll: true,
        preserveState: true,
        onFinish,
    });

    const focusError = (field) => {
        const ids = {
            amount: "cash-amount",
            description: activeMode === "reconcile" ? "reconcile-reason" : "cash-description",
            denominations: "cash-amount",
            cash_out: "exchange-description",
            cash_in: "exchange-description",
        };
        document.getElementById(ids[field] || "cash-amount")?.focus();
    };

    // ID stabil: simpan kas berikutnya mengganti toast sukses kas
    // yang masih tampil, bukan menumpuk toast dobel.
    const showCashSuccessToast = (message, duration) => {
        toast.success(message, { id: "cash-save-success", duration });
    };

    const post = (url, data, successMessage, onSuccess, focusAfterSuccessId) => {
        if (pending) return;
        setPending(true);
        setErrors({});
        let succeeded = false;
        router.post(url, data, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                succeeded = true;
                showCashSuccessToast(successMessage, canManagerial ? 5000 : 9000);
                onSuccess?.();
                // Fokus hanya sesudah reload props selesai: fokus yang
                // dipindah saat post selesai bisa hilang lagi ketika
                // reload berikutnya me-render ulang halaman dan target
                // masih disabled oleh pending. Pola yang sama dengan
                // restoreModalFocus pada modal koreksi.
                reloadCash(() => {
                    setPending(false);
                    if (focusAfterSuccessId) {
                        requestAnimationFrame(() => {
                            requestAnimationFrame(() => document.getElementById(focusAfterSuccessId)?.focus());
                        });
                    }
                });
            },
            onError: (serverErrors) => {
                const normalized = Object.fromEntries(
                    Object.entries(serverErrors || {}).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
                );
                setErrors(normalized);
                focusError(Object.keys(normalized)[0]);
            },
            onFinish: () => {
                // Sukses: pending dilepas di callback reload di atas.
                if (!succeeded) setPending(false);
            },
        });
    };

    const chooseMode = (mode) => {
        if (pending || confirming) return;
        if ((mode === "reconcile" || mode === "owner") && !canManagerial) return;
        setActiveMode(mode);
        setErrors({});
        requestAnimationFrame(() => {
            const panel = document.getElementById("cash-work-panel");
            if (!panel) return;
            const rect = panel.getBoundingClientRect();
            if (rect.top < 80 || rect.top > window.innerHeight * 0.55) {
                const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
            }
        });
    };

    const applyAmount = (nextAmount) => {
        if (pending) return;
        const value = Math.max(0, Number(nextAmount || 0));
        if (value > maxAmount) {
            setErrors((current) => ({ ...current, amount: `Nominal melebihi batas ${formatCurrency(maxAmount)}. Periksa lagi nominalnya.` }));
            return;
        }
        updateDraft(draftKey, {
            amount: value,
            manual: false,
            denoms: splitAmount(denominations, value, activeMode === "out" || (activeMode === "owner" && ownerDirection === "withdrawal")).breakdown,
        });
        setErrors((current) => ({ ...current, amount: undefined, denominations: undefined }));
    };

    const changeTransactionDenoms = (values) => {
        if (pending) return;
        updateDraft(draftKey, {
            denoms: values,
            amount: denominationTotal(denominations, values),
            manual: true,
        });
        setErrors((current) => ({ ...current, amount: undefined, denominations: undefined }));
    };

    const clearActiveDraft = () => {
        if (pending) return;
        updateDraft(draftKey, emptyDraft());
        setErrors({});
        document.getElementById("cash-amount")?.focus();
    };

    const isCashOut = activeMode === "out" || (activeMode === "owner" && ownerDirection === "withdrawal");
    const selectedExternalDetail = externalWorkUnpaid.find((detail) => String(detail.id) === String(externalDetailId)) || null;
    const transactionCategory = activeMode === "owner"
        ? (ownerDirection === "deposit" ? "owner_deposit" : "owner_withdrawal")
        : activeMode === "out" && selectedExternalDetail ? "jasa_luar" : "operational";
    const totalCash = Number(summary.total_cash || 0);
    const transactionReason = () => {
        if (!drawerReady) return "Pecahan laci belum diatur. Minta manajerial memeriksa master pecahan kas.";
        if (amount > maxAmount) return `Nominal melebihi batas ${formatCurrency(maxAmount)}.`;
        if (amount <= 0 || transactionTotal <= 0) return "Isi nominal lebih dari Rp 0.";
        if (amount % 100 !== 0) return "Nominal harus kelipatan Rp 100, pecahan terkecil di laci.";
        if (isCashOut && amount > totalCash) {
            return `Nominal melebihi saldo laci ${formatCurrency(totalCash)}. Kurangi nominal; menyusun pecahan manual tidak menambah uang laci.`;
        }
        // Sisa susunan greedy hanya peringatan. Bila kasir menyusun
        // pecahan manual sampai totalnya sama dengan nominal, simpan
        // tidak boleh terhalang susunan otomatis yang gagal.
        if (transactionTotal !== amount) return "Total pecahan harus sama dengan nominal.";
        if ((isCashOut || activeMode === "owner") && !description.trim()) {
            return activeMode === "owner"
                ? "Keterangan aliran pemilik wajib diisi."
                : "Keterangan uang keluar wajib diisi.";
        }
        return "";
    };

    const splitWarning = amount > 0 && amount % 100 === 0 && !(isCashOut && amount > totalCash)
        && splitRemaining > 0 && transactionTotal !== amount
        ? `Pecahan yang tersedia belum bisa menyusun ${formatCurrency(amount)}; kurang susunan ${formatCurrency(splitRemaining)}. Buka pecahan dan susun manual, atau ubah nominal.`
        : "";

    const confirmSave = async ({ title, text, confirmText = "Ya, simpan" }) => {
        if (pending || confirming) return false;
        setConfirming(true);
        try {
            return await confirmAction(text, { title, confirmText, cancelText: "Periksa lagi", focusCancel: true });
        } finally {
            setConfirming(false);
        }
    };

    const submitTransaction = async () => {
        if (pending || confirming) return;
        const reason = transactionReason();
        if (reason) {
            const field = reason.includes("Keterangan") ? "description" : "amount";
            setErrors({ [field]: reason });
            focusError(field);
            return;
        }
        const label = activeMode === "owner"
            ? (ownerDirection === "deposit" ? "Setoran pemilik" : "Pengambilan pemilik")
            : activeMode === "in" ? "Uang masuk" : "Uang keluar";
        const afterBalance = totalCash + (isCashOut ? -amount : amount);
        const needsConfirm = activeMode !== "in" || amount >= 500000;
        if (needsConfirm && !await confirmSave({
            title: `Simpan ${label.toLowerCase()}?`,
            confirmText: `Ya, simpan ${label.toLowerCase()} ${formatCurrency(amount)}`,
            text: `${label} ${formatCurrency(amount)}${description.trim() ? `, ${description.trim()}` : ""}. Pastikan ini uang fisik, bukan QRIS/transfer/kartu. Saldo laci ${formatCurrency(totalCash)} menjadi ${formatCurrency(afterBalance)}.`,
        })) return;
        const savedDraftKey = draftKey;
        post(route("cash-management.transactions.store"), {
            transaction_type: isCashOut ? "expense" : "income",
            category: transactionCategory,
            service_order_detail_id: transactionCategory === "jasa_luar" ? selectedExternalDetail.id : null,
            external_worker_name: transactionCategory === "jasa_luar" ? selectedExternalDetail.external_worker_name || null : null,
            reimbursement_mechanic_id: transactionCategory === "jasa_luar" && externalReimbursement
                ? selectedExternalDetail.mechanic_id || null : null,
            description: description.trim() || null,
            target_amount: amount,
            denominations: payload(transactionDenoms),
        }, `${label} ${formatCurrency(amount)} tercatat. Saldo laci ${formatCurrency(afterBalance)}.${canManagerial ? "" : " Salah catat? Gunakan Minta koreksi pada riwayat agar manajerial membuka Koreksi."}`, () => {
            updateDraft(savedDraftKey, emptyDraft());
        }, "cash-amount");
    };

    const exchangeDifference = exchangeInTotal - exchangeOutTotal;
    const exchangeReason = !drawerReady ? "Pecahan laci belum diatur. Minta manajerial memeriksa master pecahan kas." : exchangeOutTotal > maxAmount || exchangeInTotal > maxAmount ? `Nominal tukar pecahan melebihi batas ${formatCurrency(maxAmount)}.` : exchangeOutTotal <= 0 || exchangeInTotal <= 0
        ? "Isi pecahan keluar dan pecahan masuk."
        : exchangeDifference !== 0
          ? `Selisih ${signedCurrency(exchangeDifference)}; kedua sisi harus sama.`
          : "";

    const submitExchange = async () => {
        if (pending || confirming) return;
        if (exchangeReason) {
            setErrors({ cash_in: exchangeReason });
            focusError("cash_in");
            return;
        }
        if (!await confirmSave({
            title: "Simpan tukar pecahan?",
            confirmText: `Ya, simpan tukar pecahan ${formatCurrency(exchangeOutTotal)}`,
            text: `Tukar pecahan ${formatCurrency(exchangeOutTotal)}${exchangeDescription.trim() ? `, ${exchangeDescription.trim()}` : ""}. Saldo laci tetap ${formatCurrency(totalCash)}.`,
        })) return;
        post(route("cash-management.exchange"), {
            description: exchangeDescription.trim() || null,
            cash_out: payload(exchangeOut),
            cash_in: payload(exchangeIn),
        }, `Tukar pecahan ${formatCurrency(exchangeOutTotal)} tercatat. Saldo laci tetap ${formatCurrency(totalCash)}.${canManagerial ? "" : " Salah catat? Gunakan Minta koreksi pada riwayat agar manajerial membuka Koreksi."}`, () => {
            setExchangeDescription("");
            setExchangeOut(zeroMap());
            setExchangeIn(zeroMap());
        }, "exchange-description");
    };

    const reconcileReasonText = !drawerReady ? "Pecahan laci belum diatur. Minta manajerial memeriksa master pecahan kas." : reconcileDifference !== 0 && !reconcileReason.trim()
        ? "Alasan selisih wajib diisi sebelum menyimpan."
        : "";

    const submitReconcile = async () => {
        if (pending || confirming) return;
        if (reconcileReasonText) {
            setErrors({ description: reconcileReasonText });
            focusError("description");
            return;
        }
        const differenceLabel = reconcileDifference === 0
            ? "Laci cocok"
            : reconcileDifference < 0
              ? `Kurang ${formatCurrency(Math.abs(reconcileDifference))}`
              : `Lebih ${formatCurrency(reconcileDifference)}`;
        if (!await confirmSave({
            title: "Simpan Cocokkan Laci?",
            confirmText: `Ya, simpan Cocokkan Laci ${formatCurrency(countedTotal)}`,
            text: `${differenceLabel}. Catatan ${formatCurrency(totalCash)} menjadi hasil hitung ${formatCurrency(countedTotal)}.${reconcileReason.trim() ? ` Alasan: ${reconcileReason.trim()}.` : " Disimpan sebagai bukti audit."}`,
        })) return;
        post(route("cash-management.stock.update"), {
            denominations: denominations.map((denomination) => ({
                denomination_id: denomination.id,
                quantity: Number(stockInputs[denomination.id] || 0),
                expected_quantity: Number(denomination.quantity || 0),
            })),
            description: reconcileReason.trim() || null,
        }, `Cocokkan Laci tersimpan. ${differenceLabel}; saldo laci ${formatCurrency(countedTotal)}.`, () => setReconcileReason(""), "reconcile-reason");
    };

    const applyFilters = (next) => {
        if (pending || filterLoading) return;
        const normalized = { search: "", page: 1, per_page: 25, ...next };
        setFilters(normalized);
        if (normalized.date_from && normalized.date_to && normalized.date_from > normalized.date_to) {
            setFilterError("Tanggal mulai tidak boleh sesudah tanggal selesai.");
            return;
        }
        setFilterError("");
        const params = { page: normalized.page || 1, per_page: normalized.per_page || 25 };
        if (normalized.date_from) params.date_from = normalized.date_from;
        if (normalized.date_to) params.date_to = normalized.date_to;
        if (normalized.transaction_type !== "all") params.transaction_type = normalized.transaction_type;
        if (normalized.search) params.search = normalized.search;
        const requestId = ++filterRequest.current;
        setFilterLoading(true);
        router.get(route("cash-management.index"), params, {
            only: ["recentTransactions", "historyMeta", "summary", "filters"],
            preserveScroll: true,
            preserveState: true,
            replace: true,
            onError: () => {
                if (filterRequest.current === requestId) setFilterError("Saringan riwayat gagal dimuat. Hasil sebelumnya tetap ditampilkan; coba lagi.");
            },
            onFinish: () => {
                if (filterRequest.current === requestId) setFilterLoading(false);
            },
        });
    };

    const submitReverse = () => {
        if (pending || !reverseTarget) return;
        if (reverseReason.trim().length < 3) {
            setReverseError("Alasan koreksi wajib diisi, minimal 3 karakter.");
            document.getElementById("reverse-reason")?.focus();
            return;
        }
        setPending(true);
        setReverseError("");
        router.post(route("cash-management.transactions.reverse", reverseTarget.id), {
            reason: reverseReason.trim(),
        }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                showCashSuccessToast(`Koreksi kas tercatat. Saldo laci ${formatCurrency(totalCash - Number(reverseTarget.amount_signed || 0))}. Transaksi asal tetap tersimpan.`);
                setReverseTarget(null);
                setReverseReason("");
                reloadCash(restoreModalFocus);
            },
            onError: (serverErrors) => {
                const message = serverErrors?.reason;
                setReverseError(Array.isArray(message) ? message[0] : message || "Koreksi gagal disimpan.");
                document.getElementById("reverse-reason")?.focus();
            },
            onFinish: () => setPending(false),
        });
    };

    const submitCorrectionRequest = () => {
        if (pending || !correctionRequestTarget) return;
        if (correctionRequestReason.trim().length < 3) {
            setCorrectionRequestError("Alasan permintaan koreksi wajib diisi, minimal 3 karakter.");
            document.getElementById("correction-request-reason")?.focus();
            return;
        }
        setPending(true);
        setCorrectionRequestError("");
        router.post(route("cash-management.transactions.correction-request", correctionRequestTarget.id), {
            reason: correctionRequestReason.trim(),
        }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                showCashSuccessToast("Permintaan koreksi tercatat untuk manajerial. Transaksi asal belum berubah.");
                setCorrectionRequestTarget(null);
                setCorrectionRequestReason("");
                reloadCash(restoreModalFocus);
            },
            onError: (serverErrors) => {
                const message = serverErrors?.reason;
                setCorrectionRequestError(Array.isArray(message) ? message[0] : message || "Permintaan koreksi gagal disimpan.");
                document.getElementById("correction-request-reason")?.focus();
            },
            onFinish: () => setPending(false),
        });
    };

    const submitRejectCorrectionRequest = () => {
        if (pending || !rejectCorrectionTarget) return;
        if (rejectCorrectionReason.trim().length < 3) {
            setRejectCorrectionError("Alasan penolakan wajib diisi, minimal 3 karakter.");
            document.getElementById("reject-correction-reason")?.focus();
            return;
        }
        setPending(true);
        setRejectCorrectionError("");
        router.post(route("cash-management.transactions.correction-request.reject", rejectCorrectionTarget.id), {
            reason: rejectCorrectionReason.trim(),
        }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                showCashSuccessToast("Permintaan koreksi ditolak dan selesai tanpa koreksi. Transaksi asal tidak berubah.");
                setRejectCorrectionTarget(null);
                setRejectCorrectionReason("");
                reloadCash(restoreModalFocus);
            },
            onError: (serverErrors) => {
                const message = serverErrors?.reason;
                setRejectCorrectionError(Array.isArray(message) ? message[0] : message || "Penolakan permintaan koreksi gagal disimpan.");
                document.getElementById("reject-correction-reason")?.focus();
            },
            onFinish: () => setPending(false),
        });
    };

    const previewChanges = Object.fromEntries(denominations.map((denomination) => {
        let change = 0;
        if (activeMode === "in" || activeMode === "out" || activeMode === "owner") {
            change = Number(transactionDenoms[denomination.id] || 0) * (isCashOut ? -1 : 1);
        } else if (activeMode === "exchange") {
            change = Number(exchangeIn[denomination.id] || 0) - Number(exchangeOut[denomination.id] || 0);
        } else if (activeMode === "reconcile") {
            change = Number(stockInputs[denomination.id] || 0) - Number(denomination.quantity || 0);
        }
        return [denomination.id, change];
    }));

    const history = (
        <div className="min-w-0">
            {filterError && <p role="alert" className="mb-3 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300">{filterError}</p>}
            {canManagerial && (
                <section aria-label="Antrean Minta koreksi" className="mb-2.5 rounded-[10px] border border-warning-200 bg-warning-50 px-4 py-3 dark:border-warning-800 dark:bg-warning-950/30">
                    <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-50">Antrean Minta koreksi ({pendingCorrectionRequests.length})</h2>
                    {pendingCorrectionRequests.length === 0 ? (
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">Tidak ada permintaan koreksi yang menunggu.</p>
                    ) : (
                        <ul className="mt-2 divide-y divide-warning-200 dark:divide-warning-800">
                            {pendingCorrectionRequests.map((transaction) => (
                                <li key={transaction.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                    <div className="min-w-0 text-sm">
                                        <p className="font-semibold text-slate-900 dark:text-slate-50">{transaction.description || "Transaksi kas"} · {signedCurrency(transaction.amount_signed)}</p>
                                        <p className="text-slate-600 dark:text-slate-300">Diminta{transaction.correction_request?.requested_by_name ? ` oleh ${transaction.correction_request.requested_by_name}` : ""}: {transaction.correction_request?.reason}</p>
                                    </div>
                                    <span className="flex gap-1.5">
                                        {transaction.can_reverse && (
                                            <button type="button" disabled={pending || confirming} onClick={(event) => { rememberModalTrigger(event.currentTarget); setReverseTarget(transaction); setReverseReason(""); setReverseError(""); }} className={`min-h-11 rounded-[7px] border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${cashFocusClass}`}>Koreksi</button>
                                        )}
                                        <button type="button" disabled={pending || confirming} onClick={(event) => { rememberModalTrigger(event.currentTarget); setRejectCorrectionTarget(transaction); setRejectCorrectionReason(""); setRejectCorrectionError(""); }} className={`min-h-11 rounded-[7px] px-2.5 py-1 text-xs font-semibold text-danger-700 disabled:opacity-50 dark:text-danger-300 ${cashFocusClass}`}>Tolak permintaan</button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
            <CashHistory
                transactions={recentTransactions}
                filters={filters}
                onFiltersChange={applyFilters}
                onResetFilters={() => applyFilters({ date_from: "", date_to: "", transaction_type: "all", search: "", page: 1, per_page: filters.per_page || 25 })}
                canCorrect={canManagerial}
                canRequestCorrection={canManage && !canManagerial}
                disabled={pending || confirming}
                loading={filterLoading}
                historyMeta={historyMeta}
                onReverse={(transaction, trigger) => { rememberModalTrigger(trigger); setReverseTarget(transaction); setReverseReason(""); setReverseError(""); }}
                onRequestCorrection={(transaction, trigger) => { rememberModalTrigger(trigger); setCorrectionRequestTarget(transaction); setCorrectionRequestReason(""); setCorrectionRequestError(""); }}
                onRejectCorrectionRequest={(transaction, trigger) => { rememberModalTrigger(trigger); setRejectCorrectionTarget(transaction); setRejectCorrectionReason(""); setRejectCorrectionError(""); }}
            />
        </div>
    );

    return (
        <>
            <Head title="Akuntansi Kas" />
            <div className="space-y-2.5 pb-24 md:pb-0">
                <PageHeader
                    title="Akuntansi Kas"
                    description="Saldo laci hanya uang tunai. Non-tunai dan aliran pemilik ditampilkan terpisah."
                >
                    <button
                        type="button"
                        onClick={() => router.get(route("reports.overall.index"))}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition motion-reduce:transition-none hover:bg-slate-800 ${cashFocusClass} dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white`}
                    >
                        <IconCash size={16} aria-hidden="true" /> Buka Laporan
                    </button>
                </PageHeader>

                <CashSummary summary={summary} loading={filterLoading} />
                {!drawerReady && (
                    <p role="alert" className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm font-medium text-warning-900 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-100">
                        Pecahan laci belum diatur, jadi saldo belum bisa dipastikan dan pencatatan kas ditahan. Minta manajerial memeriksa master pecahan kas.
                    </p>
                )}

                {!canManage ? (
                    <>
                        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">Lihat Saja</h2>
                            <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                Akun ini bisa melihat saldo dan riwayat, tetapi tidak punya izin mengelola kas.
                                Minta izin <span className="font-medium text-slate-800 dark:text-slate-100">cash-management-record</span> ke admin bila perlu mencatat kas.
                            </p>
                        </section>
                        {history}
                    </>
                ) : (
                    <>
                        <CashWorkTabs activeMode={activeMode} onChoose={chooseMode} canManagerial={canManagerial} disabled={pending || confirming} draftModes={[...draftModes, ...(exchangeOutTotal > 0 || exchangeInTotal > 0 || exchangeDescription.trim() ? ["exchange"] : []), ...(reconcileDifference !== 0 || reconcileReason.trim() ? ["reconcile"] : [])]} />
                        {!canManagerial && (
                            <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                Kas operasional dan tukar pecahan bisa dicatat di sini. Setoran dan pengambilan pemilik, koreksi kas, dan Cocokkan Laci hanya untuk manajerial.
                            </p>
                        )}

                        <div aria-busy={pending} className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-2.5 xl:grid-cols-[minmax(0,1fr)_392px]">
                            <section id="cash-work-panel" role="tabpanel" aria-labelledby={`cash-tab-${activeMode}`} className="min-w-0 scroll-mt-24 overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)] dark:border-slate-800 dark:bg-slate-900">
                                {(activeMode === "in" || activeMode === "out" || activeMode === "owner") && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitTransaction(); }} noValidate>
                                        <div className="space-y-3 px-4 pb-3.5 pt-3">
                                            <div>
                                                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">
                                                    {activeMode === "owner" ? (ownerDirection === "deposit" ? "Setoran Pemilik" : "Pengambilan Pemilik") : activeMode === "in" ? "Uang Masuk" : "Uang Keluar"}
                                                </h2>
                                                <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                                    {activeMode === "owner"
                                                        ? ownerDirection === "deposit"
                                                            ? "Setoran pemilik dicatat terpisah, tidak dicampur kas operasional."
                                                            : "Pengambilan pemilik dicatat terpisah, tidak dicampur kas operasional."
                                                        : activeMode === "in"
                                                          ? "Tunai operasional yang benar-benar masuk ke laci."
                                                          : "Tunai operasional yang benar-benar keluar dari laci."}
                                                </p>
                                                {!physicalNoteDismissed && (
                                                    <p className="mt-1.5 flex items-center gap-1.5 text-xs leading-4 text-slate-500 dark:text-slate-400">
                                                        <IconAlertTriangle size={14} aria-hidden="true" className="flex-none text-warning-600 dark:text-warning-300" />
                                                        <span className="min-w-0" title="QRIS, transfer, dan kartu sudah tercatat sebagai non-tunai; jangan dicatat lagi di Akuntansi Kas.">
                                                            Uang fisik saja. QRIS/transfer/kartu sudah masuk non-tunai.
                                                        </span>
                                                        <button
                                                            type="button"
                                                            aria-label="Tutup catatan uang fisik"
                                                            title="Tutup catatan ini"
                                                            onClick={() => setPhysicalNoteDismissed(true)}
                                                            className={`-my-2 flex h-11 w-11 flex-none items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 ${cashFocusClass} dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100`}
                                                        >
                                                            <IconX size={14} aria-hidden="true" />
                                                        </button>
                                                    </p>
                                                )}
                                            </div>

                                            {activeMode === "owner" && (
                                                <fieldset>
                                                    <legend id="cash-owner-direction-label" className={labelClass}>Arah uang pemilik</legend>
                                                    <div role="radiogroup" aria-labelledby="cash-owner-direction-label" className="grid grid-cols-2 gap-2">
                                                        {[
                                                            ["deposit", "Setoran pemilik", "Pemilik menambah uang laci"],
                                                            ["withdrawal", "Pengambilan pemilik", "Pemilik mengambil uang laci"],
                                                        ].map(([value, label, hint]) => (
                                                            <button
                                                                key={value}
                                                                type="button"
                                                                role="radio"
                                                                aria-checked={ownerDirection === value}
                                                                tabIndex={ownerDirection === value ? 0 : -1}
                                                                onKeyDown={(event) => {
                                                                    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || pending || confirming) return;
                                                                    event.preventDefault();
                                                                    const next = event.key === "Home" ? "deposit" : event.key === "End" ? "withdrawal" : value === "deposit" ? "withdrawal" : "deposit";
                                                                    setOwnerDirection(next);
                                                                    setErrors({});
                                                                    event.currentTarget.parentElement?.querySelector(`[data-owner-direction="${next}"]`)?.focus();
                                                                }}
                                                                data-owner-direction={value}
                                                                aria-label={`${label}. ${hint}${(drafts[`owner-${value}`].amount > 0 || drafts[`owner-${value}`].description.trim()) ? ", ada draf belum disimpan" : ""}`}
                                                                title={(drafts[`owner-${value}`].amount > 0 || drafts[`owner-${value}`].description.trim()) ? "Draf arah ini tersimpan selama halaman terbuka" : undefined}
                                                                disabled={pending || confirming}
                                                                onClick={() => {
                                                                    if (pending || confirming) return;
                                                                    setOwnerDirection(value);
                                                                    setErrors({});
                                                                }}
                                                                className={`min-h-11 rounded-[9px] border px-3 py-1.5 text-left transition motion-reduce:transition-none ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 ${
                                                                    ownerDirection === value
                                                                        ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                }`}
                                                            >
                                                                <span className="flex items-center gap-1.5 text-sm font-semibold">{label}{(drafts[`owner-${value}`].amount > 0 || drafts[`owner-${value}`].description.trim()) && <span className="inline-flex items-center gap-1 rounded-full bg-warning-100 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-warning-800 dark:bg-warning-950 dark:text-warning-200"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-warning-500" />Draf</span>}</span>
                                                                <span className={`mt-0.5 block text-xs ${ownerDirection === value ? "text-slate-300 dark:text-slate-600" : "text-slate-500 dark:text-slate-400"}`}>{hint}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </fieldset>
                                            )}

                                            <div>
                                                <label htmlFor="cash-amount" className={labelClass}>Nominal</label>
                                                <div className="relative">
                                                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">Rp</span>
                                                    <input
                                                        id="cash-amount"
                                                        type="text"
                                                        inputMode="numeric"
                                                        autoComplete="off"
                                                        value={amount ? formatNumber(amount) : ""}
                                                        placeholder="0"
                                                        disabled={pending || confirming}
                                                        aria-invalid={Boolean(errors.amount || errors.denominations)}
                                                        aria-describedby={errors.amount || errors.denominations ? "cash-amount-error" : undefined}
                                                        onChange={(event) => {
                                                            const parsed = parseCashInteger(event.target.value, { max: maxAmount });
                                                            if (parsed.error || parsed.value === null) {
                                                                setErrors((current) => ({ ...current, amount: parsed.error }));
                                                                return;
                                                            }
                                                            applyAmount(parsed.value);
                                                        }}
                                                        className={`${inputClass} h-[46px] pl-11 pr-3 text-right text-[21px] font-bold tabular-nums`}
                                                    />
                                                </div>
                                                <FieldError id="cash-amount-error" message={errors.amount || errors.denominations} />
                                                {manualDenoms && amount > 0 && (
                                                    <p role="status" className="mt-1.5 text-sm font-medium text-warning-700 dark:text-warning-300">
                                                        Nominal mengikuti total pecahan manual: {formatCurrency(amount)}. Ketik nominal atau tekan chip untuk kembali otomatis.
                                                    </p>
                                                )}
                                                <p id="cash-quick-nominal-label" className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Tambah nominal cepat</p>
                                                <div role="group" aria-labelledby="cash-quick-nominal-label" className="mt-1 flex flex-wrap gap-1.5">
                                                    {quickNominals.map((nominal, chipIndex) => (
                                                        <button
                                                            key={nominal}
                                                            type="button"
                                                            tabIndex={chipIndex === 0 ? 0 : -1}
                                                            onKeyDown={(event) => {
                                                                const buttons = [...event.currentTarget.parentElement.querySelectorAll("button:not(:disabled)")];
                                                                const at = buttons.indexOf(event.currentTarget);
                                                                const keys = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 };
                                                                if (!(event.key in keys)) return;
                                                                event.preventDefault();
                                                                buttons[(keys[event.key] + buttons.length) % buttons.length]?.focus();
                                                            }}
                                                            disabled={pending || confirming}
                                                            aria-label={`Tambah ${formatCurrency(nominal)} ke nominal`}
                                                            onClick={() => applyAmount(amount + nominal)}
                                                            className={`min-h-11 rounded-full border border-slate-300 px-2.5 py-1 text-[12.5px] font-semibold tabular-nums text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                                                        >
                                                            +{formatCurrency(nominal)}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {activeMode === "out" && externalWorkUnpaid.length > 0 && (
                                                <div>
                                                    <label htmlFor="cash-external-detail" className={labelClass}>Bayar tukang jasa luar (OPL)</label>
                                                    <select
                                                        id="cash-external-detail"
                                                        value={externalDetailId}
                                                        disabled={pending || confirming}
                                                        onChange={(event) => {
                                                            setExternalDetailId(event.target.value);
                                                            const detail = externalWorkUnpaid.find((row) => String(row.id) === event.target.value);
                                                            if (detail) {
                                                                applyAmount(detail.external_cost);
                                                                if (!description.trim()) {
                                                                    updateDraft(draftKey, { description: `Biaya tukang ${detail.service_title || "jasa luar"} ${detail.order_number || ""}`.trim() });
                                                                }
                                                            }
                                                        }}
                                                        className={inputClass}
                                                    >
                                                        <option value="">Bukan pembayaran tukang OPL</option>
                                                        {externalWorkUnpaid.map((detail) => (
                                                            <option key={detail.id} value={detail.id}>
                                                                {detail.order_number} · {detail.service_title} · {formatCurrency(detail.external_cost)}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    {selectedExternalDetail && (
                                                        <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                                                            <input
                                                                type="checkbox"
                                                                checked={externalReimbursement}
                                                                onChange={(event) => setExternalReimbursement(event.target.checked)}
                                                                className="h-4 w-4 rounded-sm border-slate-300 text-primary-600 focus:ring-primary-500"
                                                            />
                                                            <span>Mekanik{selectedExternalDetail.mechanic_name ? ` ${selectedExternalDetail.mechanic_name}` : ""} membayar dulu, kas mengganti ke mekanik</span>
                                                        </label>
                                                    )}
                                                </div>
                                            )}

                                            <div>
                                                <label htmlFor="cash-description" className={labelClass}>
                                                    Keterangan {(isCashOut || activeMode === "owner") && <><span aria-hidden="true" className="text-danger-600">*</span><span className="sr-only"> (wajib)</span></>}
                                                </label>
                                                <input
                                                    id="cash-description"
                                                    type="text"
                                                    value={description}
                                                    maxLength={500}
                                                    disabled={pending || confirming}
                                                    placeholder={activeMode === "owner" ? (ownerDirection === "deposit" ? "Contoh: setoran modal pemilik" : "Contoh: pengambilan pemilik untuk keperluan pribadi") : activeMode === "out" ? "Contoh: beli bensin" : "Contoh: uang masuk lain"}
                                                    aria-invalid={Boolean(errors.description)}
                                                    aria-describedby={errors.description ? "cash-description-error" : undefined}
                                                    onChange={(event) => updateDraft(draftKey, { description: event.target.value })}
                                                    className={inputClass}
                                                />
                                                <FieldError id="cash-description-error" message={errors.description} />
                                            </div>

                                            <DenominationInput
                                                key={draftKey}
                                                idPrefix="transaction-denomination"
                                                denominations={denominations}
                                                values={transactionDenoms}
                                                onChange={changeTransactionDenoms}
                                                title="Pecahan"
                                                helper="Nominal tersusun otomatis; klik tile untuk mengubah manual, nominal mengikuti pecahan."
                                                limitToStock={isCashOut}
                                                disabled={pending || confirming}
                                                manual={manualDenoms}
                                                onReset={() => changeTransactionDenoms(zeroMap())}
                                            />
                                            {(amount > 0 || description.trim()) && (
                                                <button
                                                    type="button"
                                                    disabled={pending || confirming}
                                                    onClick={clearActiveDraft}
                                                    className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 underline-offset-4 hover:bg-slate-100 hover:underline ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800`}
                                                >
                                                    Kosongkan draf {activeMode === "owner" ? (ownerDirection === "deposit" ? "setoran" : "pengambilan") : activeMode === "in" ? "uang masuk" : "uang keluar"}
                                                </button>
                                            )}
                                            {splitWarning && (
                                                <p role="status" className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                                    {splitWarning}
                                                </p>
                                            )}
                                        </div>
                                        <SaveBar
                                            summary={`Saldo laci ${formatCurrency(summary.total_cash || 0)} → ${formatCurrency(Number(summary.total_cash || 0) + (isCashOut ? -transactionTotal : transactionTotal))}`}
                                            reason={transactionReason()}
                                            disabled={Boolean(transactionReason()) || Boolean(errors.amount)}
                                            pending={pending}
                                            confirming={confirming}
                                            label={activeMode === "owner" ? (ownerDirection === "deposit" ? "Simpan Setoran Pemilik" : "Simpan Pengambilan Pemilik") : activeMode === "in" ? "Simpan Uang Masuk" : "Simpan Uang Keluar"}
                                            onSubmit={submitTransaction}
                                        />
                                    </form>
                                )}

                                {activeMode === "exchange" && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitExchange(); }} noValidate>
                                        <div className="space-y-3 px-4 pb-3.5 pt-3">
                                            <div>
                                                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">Tukar Pecahan</h2>
                                                <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                                    Pecahan keluar dan masuk harus sama. Saldo laci tidak berubah.
                                                </p>
                                            </div>
                                            <div>
                                                <p id="exchange-side-label" className={labelClass}>Sisi tukar pecahan</p>
                                                <div role="group" aria-labelledby="exchange-side-label" className="grid grid-cols-2 gap-2">
                                                    {[
                                                        ["out", "Keluar", exchangeOutTotal, "Uang yang diserahkan dari laci"],
                                                        ["in", "Masuk", exchangeInTotal, "Uang pengganti yang masuk laci"],
                                                    ].map(([value, label, total, hint]) => (
                                                        <button
                                                            key={value}
                                                            type="button"
                                                            aria-pressed={exchangeSide === value}
                                                            disabled={pending || confirming}
                                                            onClick={() => setExchangeSide(value)}
                                                            className={`min-h-11 rounded-[9px] border px-3 py-2 text-left transition motion-reduce:transition-none ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-50 ${
                                                                exchangeSide === value
                                                                    ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            }`}
                                                        >
                                                            <span className="flex flex-wrap items-baseline justify-between gap-2">
                                                                <span className="text-sm font-bold">{label}</span>
                                                                <span className="text-[15px] font-extrabold tabular-nums">{formatCurrency(total)}</span>
                                                            </span>
                                                            <span className={`mt-0.5 block text-xs ${exchangeSide === value ? "text-slate-300 dark:text-slate-600" : "text-slate-500 dark:text-slate-400"}`}>{hint}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                                <p role="status" className={`mt-2 text-[12.5px] font-semibold tabular-nums ${exchangeDifference !== 0 ? "text-danger-700 dark:text-danger-300" : "text-slate-600 dark:text-slate-300"}`}>
                                                    Selisih {signedCurrency(exchangeDifference)}{exchangeDifference === 0 && exchangeOutTotal > 0 ? " · seimbang" : ""}
                                                </p>
                                            </div>
                                            <DenominationInput
                                                key={exchangeSide}
                                                idPrefix={`exchange-${exchangeSide}`}
                                                denominations={denominations}
                                                values={exchangeSide === "out" ? exchangeOut : exchangeIn}
                                                onChange={exchangeSide === "out" ? setExchangeOut : setExchangeIn}
                                                title={exchangeSide === "out" ? "Pecahan keluar" : "Pecahan masuk"}
                                                helper={exchangeSide === "out" ? "Uang yang diserahkan dari laci." : "Uang pengganti yang masuk laci."}
                                                limitToStock={exchangeSide === "out"}
                                                showStock={exchangeSide === "out"}
                                                disabled={pending || confirming}
                                                onReset={() => (exchangeSide === "out" ? setExchangeOut(zeroMap()) : setExchangeIn(zeroMap()))}
                                            />
                                            <div>
                                                <label htmlFor="exchange-description" className={labelClass}>Catatan</label>
                                                <input
                                                    id="exchange-description"
                                                    type="text"
                                                    value={exchangeDescription}
                                                    maxLength={500}
                                                    disabled={pending || confirming}
                                                    placeholder="Contoh: tukar untuk kembalian"
                                                    aria-invalid={Boolean(errors.cash_in || errors.cash_out)}
                                                    aria-describedby={errors.cash_in || errors.cash_out ? "exchange-error" : undefined}
                                                    onChange={(event) => setExchangeDescription(event.target.value)}
                                                    className={inputClass}
                                                />
                                                <FieldError id="exchange-error" message={errors.cash_in || errors.cash_out} />
                                            </div>
                                        </div>
                                        <SaveBar
                                            summary={`Saldo laci tetap ${formatCurrency(summary.total_cash || 0)}`}
                                            reason={exchangeReason}
                                            disabled={Boolean(exchangeReason)}
                                            pending={pending}
                                            confirming={confirming}
                                            label="Simpan Tukar Pecahan"
                                            onSubmit={submitExchange}
                                        />
                                    </form>
                                )}

                                {activeMode === "reconcile" && canManagerial && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitReconcile(); }} noValidate>
                                        <div className="space-y-3 px-4 pb-3.5 pt-3">
                                            <div>
                                                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">Cocokkan Laci</h2>
                                                <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                                    Samakan catatan dengan uang fisik. Selisih wajib diberi alasan.
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2">
                                                {[
                                                    ["Catatan", summary.total_cash || 0],
                                                    ["Hasil hitung", countedTotal],
                                                    ["Selisih", reconcileDifference],
                                                ].map(([label, value]) => (
                                                    <div key={label} className="rounded-[9px] border border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                                                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</p>
                                                        <p className={`mt-px wrap-break-word text-[17px] font-extrabold tabular-nums ${label === "Selisih" && value !== 0 ? "text-warning-700 dark:text-warning-300" : "text-slate-900 dark:text-slate-50"}`}>
                                                            {label === "Selisih" ? signedCurrency(value) : formatCurrency(value)}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                            <p role="status" className={`rounded-[9px] border px-3 py-2 text-[12.5px] font-medium leading-5 ${reconcileDifference === 0 ? "border-success-200 bg-success-50 text-success-800 dark:border-success-800 dark:bg-success-950/40 dark:text-success-200" : "border-warning-200 bg-warning-50 text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200"}`}>
                                                {reconcileDifference === 0
                                                    ? "Laci cocok. Hasil hitung bisa disimpan sebagai bukti audit."
                                                    : reconcileDifference < 0
                                                      ? `Kurang ${formatCurrency(Math.abs(reconcileDifference))} dari catatan. Alasan selisih kurang wajib diisi.`
                                                      : `Lebih ${formatCurrency(reconcileDifference)} dari catatan. Alasan selisih lebih wajib diisi.`}
                                            </p>
                                            <DenominationInput
                                                idPrefix="reconcile-denomination"
                                                denominations={denominations}
                                                values={stockInputs}
                                                onChange={setStockInputs}
                                                title="Hitung fisik"
                                                helper="Klik tile tiap lembar/keping yang benar-benar ada di laci. Tercatat tampil di tiap tile."
                                                recordedValues={stockMap()}
                                                markChanged
                                                disabled={pending || confirming}
                                                onReset={() => setStockInputs(stockMap())}
                                                resetLabel="Samakan tercatat"
                                            />
                                            <div>
                                                <label htmlFor="reconcile-reason" className={labelClass}>
                                                    {reconcileDifference < 0 ? "Alasan selisih kurang" : reconcileDifference > 0 ? "Alasan selisih lebih" : "Alasan selisih"} {reconcileDifference !== 0 && <><span aria-hidden="true" className="text-danger-600">*</span><span className="sr-only"> (wajib)</span></>}
                                                </label>
                                                <textarea
                                                    id="reconcile-reason"
                                                    value={reconcileReason}
                                                    maxLength={500}
                                                    rows={3}
                                                    disabled={pending || confirming}
                                                    placeholder={reconcileDifference > 0 ? "Contoh: ada uang masuk belum tercatat" : "Contoh: kurang satu lembar saat hitung sore"}
                                                    aria-invalid={Boolean(errors.description)}
                                                    aria-describedby={errors.description ? "reconcile-reason-error" : "reconcile-reason-hint"}
                                                    onChange={(event) => setReconcileReason(event.target.value)}
                                                    className={`${inputClass} h-auto py-2.5`}
                                                />
                                                <p id="reconcile-reason-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                                    Wajib bila hasil hitung berbeda dari catatan. Tanpa selisih pun hasil hitung tetap bisa disimpan sebagai bukti audit.
                                                </p>
                                                <FieldError id="reconcile-reason-error" message={errors.description} />
                                            </div>
                                        </div>
                                        <SaveBar
                                            summary={`Saldo laci ${formatCurrency(summary.total_cash || 0)} → ${formatCurrency(countedTotal)}`}
                                            reason={reconcileReasonText}
                                            disabled={Boolean(reconcileReasonText)}
                                            pending={pending}
                                            confirming={confirming}
                                            label="Simpan Cocokkan Laci"
                                            onSubmit={submitReconcile}
                                        />
                                    </form>
                                )}
                            </section>

                            <div className="min-w-0 xl:relative">
                                <div className="xl:sticky xl:top-4">
                                <CashDrawerPanel
                                    denominations={denominations}
                                    changes={previewChanges}
                                    previewNote={activeMode === "exchange" && exchangeDifference !== 0 ? "Pratinjau sementara, tukar pecahan belum seimbang." : activeMode === "reconcile" ? "Hanya pecahan yang selisih dari tercatat." : ""}
                                />
                                </div>
                            </div>
                        </div>

                        {history}

                        <CashMobileActionBar activeMode={activeMode} onChoose={chooseMode} canManagerial={canManagerial} disabled={pending || confirming} draftModes={[...draftModes, ...(exchangeOutTotal > 0 || exchangeInTotal > 0 || exchangeDescription.trim() ? ["exchange"] : []), ...(reconcileDifference !== 0 || reconcileReason.trim() ? ["reconcile"] : [])]} />
                    </>
                )}
            </div>

            <Modal
                show={Boolean(reverseTarget)}
                title="Koreksi Transaksi Kas"
                headerAction={modalCloseButton("Tutup koreksi", closeReverse)}
                closeable={!pending}
                onClose={closeReverse}
                maxWidth="md"
                scrollable={false}
            >
                {reverseTarget && (
                    <form onSubmit={(event) => { event.preventDefault(); submitReverse(); }} noValidate aria-busy={pending} className="flex max-h-[calc(100dvh-9rem)] flex-col">
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                            <div className="min-w-0">
                                <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                                    Transaksi asal tidak dihapus. Sistem membuat transaksi lawan dan mencatat siapa serta kapan koreksi dilakukan.
                                </p>
                                <dl className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Keterangan</dt>
                                        <dd className="text-right font-semibold text-slate-900 dark:text-slate-50">{reverseTarget.description || "Tanpa keterangan"}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Waktu</dt>
                                        <dd className="text-right tabular-nums text-slate-900 dark:text-slate-50">{reverseTarget.happened_at ? `${toDisplayDateTime(reverseTarget.happened_at)} WIB` : "-"}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Jenis</dt>
                                        <dd className="text-right text-slate-900 dark:text-slate-50">
                                            {reverseTarget.category === "owner_deposit" ? "Setoran pemilik" : reverseTarget.category === "owner_withdrawal" ? "Pengambilan pemilik" : reverseTarget.transaction_type === "expense" ? "Uang keluar" : "Uang masuk"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Nominal asal</dt>
                                        <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{signedCurrency(reverseTarget.amount_signed)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Pencatat</dt>
                                        <dd className="text-right text-slate-900 dark:text-slate-50">{reverseTarget.created_by || "Tanpa nama pencatat"}</dd>
                                    </div>
                                    {(reverseTarget.items || []).length > 0 && (
                                        <div className="flex justify-between gap-4">
                                            <dt className="text-slate-500 dark:text-slate-400">Pecahan asal</dt>
                                            <dd className="text-right tabular-nums text-slate-900 dark:text-slate-50">
                                                {reverseTarget.items.map((item) => `${item.direction === "in" ? "+" : "−"} ${formatCurrency(item.denomination_value)} × ${item.quantity}`).join(" · ")}
                                            </dd>
                                        </div>
                                    )}
                                    <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 dark:border-slate-800">
                                        <dt className="font-medium text-slate-700 dark:text-slate-200">Saldo sesudah koreksi</dt>
                                        <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                                            {formatCurrency(totalCash)} → {formatCurrency(totalCash - Number(reverseTarget.amount_signed || 0))}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        <div className="mt-5">
                            <label htmlFor="reverse-reason" className={labelClass}>Alasan koreksi <span aria-hidden="true" className="text-danger-600">*</span><span className="sr-only"> (wajib)</span></label>
                            <textarea
                                id="reverse-reason"
                                autoFocus
                                value={reverseReason}
                                maxLength={500}
                                rows={3}
                                disabled={pending}
                                placeholder="Contoh: nominal salah input"
                                aria-invalid={Boolean(reverseError)}
                                aria-describedby={reverseError ? "reverse-reason-error" : "reverse-reason-hint"}
                                onChange={(event) => setReverseReason(event.target.value)}
                                className={`${inputClass} h-auto py-2.5`}
                            />
                            <p id="reverse-reason-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                Wajib, minimal 3 karakter. Alasan ini menjadi jejak audit.
                            </p>
                            <FieldError id="reverse-reason-error" message={reverseError} />
                        </div>
                        </div>
                        <div className="flex flex-none flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end sm:px-6">
                            <button
                                type="button"
                                onClick={closeReverse}
                                disabled={pending}
                                className={`min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`}
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={pending || reverseReason.trim().length < 3}
                                className={`min-h-11 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900`}
                            >
                                {pending ? "Menyimpan..." : "Simpan Koreksi"}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            <Modal
                show={Boolean(correctionRequestTarget)}
                title="Minta Koreksi ke Manajerial"
                headerAction={modalCloseButton("Tutup permintaan koreksi", closeCorrectionRequest)}
                closeable={!pending}
                onClose={closeCorrectionRequest}
                maxWidth="md"
                scrollable={false}
            >
                {correctionRequestTarget && (
                    <form onSubmit={(event) => { event.preventDefault(); submitCorrectionRequest(); }} noValidate aria-busy={pending} className="flex max-h-[calc(100dvh-9rem)] flex-col">
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                        <div tabIndex={-1} autoFocus aria-label="Ringkasan transaksi yang diminta koreksinya" className="min-w-0 rounded-lg focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500">
                            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                                Permintaan ini tersimpan sebagai antrean berjejak untuk manajerial. Transaksi asal belum berubah sampai manajerial membuka <strong>Koreksi</strong> dan menyimpannya.
                            </p>
                            <dl className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
                                <div className="flex justify-between gap-4">
                                    <dt className="text-slate-500 dark:text-slate-400">Keterangan</dt>
                                    <dd className="text-right font-semibold text-slate-900 dark:text-slate-50">{correctionRequestTarget.description || "Tanpa keterangan"}</dd>
                                </div>
                                <div className="flex justify-between gap-4">
                                    <dt className="text-slate-500 dark:text-slate-400">Waktu</dt>
                                    <dd className="text-right tabular-nums text-slate-900 dark:text-slate-50">{correctionRequestTarget.happened_at ? `${toDisplayDateTime(correctionRequestTarget.happened_at)} WIB` : "-"}</dd>
                                </div>
                                <div className="flex justify-between gap-4">
                                    <dt className="text-slate-500 dark:text-slate-400">Nominal</dt>
                                    <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{signedCurrency(correctionRequestTarget.amount_signed)}</dd>
                                </div>
                                <div className="flex justify-between gap-4">
                                    <dt className="text-slate-500 dark:text-slate-400">Saldo sesudah transaksi</dt>
                                    <dd className="text-right tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(correctionRequestTarget.balance_after || 0)}</dd>
                                </div>
                            </dl>
                        </div>
                            <div className="mt-5">
                                <label htmlFor="correction-request-reason" className={labelClass}>Alasan minta koreksi <span aria-hidden="true" className="text-danger-600">*</span><span className="sr-only"> (wajib)</span></label>
                                <textarea id="correction-request-reason" value={correctionRequestReason} maxLength={500} rows={3} disabled={pending} placeholder="Contoh: nominal salah input, seharusnya Rp 20.000" aria-invalid={Boolean(correctionRequestError)} aria-describedby={correctionRequestError ? "correction-request-error" : "correction-request-hint"} onChange={(event) => setCorrectionRequestReason(event.target.value)} className={`${inputClass} h-auto py-2.5`} />
                                <p id="correction-request-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Wajib, minimal 3 karakter. Nama peminta dan waktu permintaan ikut tercatat.</p>
                                <FieldError id="correction-request-error" message={correctionRequestError} />
                            </div>
                        </div>
                        <div className="flex flex-none flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end sm:px-6">
                            <button type="button" disabled={pending} onClick={closeCorrectionRequest} className={`min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 ${cashFocusClass}`}>Batal</button>
                            <button type="submit" disabled={pending || correctionRequestReason.trim().length < 3} className={`min-h-11 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900`}>{pending ? "Mengirim..." : "Kirim Permintaan Koreksi"}</button>
                        </div>
                    </form>
                )}
            </Modal>

            <Modal
                show={Boolean(rejectCorrectionTarget)}
                title="Tolak Permintaan Koreksi"
                headerAction={modalCloseButton("Tutup penolakan permintaan koreksi", closeRejectCorrection)}
                closeable={!pending}
                onClose={closeRejectCorrection}
                maxWidth="md"
                scrollable={false}
            >
                {rejectCorrectionTarget && (
                    <form onSubmit={(event) => { event.preventDefault(); submitRejectCorrectionRequest(); }} noValidate aria-busy={pending} className="flex max-h-[calc(100dvh-9rem)] flex-col">
                        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                            <div tabIndex={-1} autoFocus aria-label="Ringkasan permintaan koreksi yang akan ditolak" className="min-w-0 rounded-lg focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500">
                                <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                                    Permintaan ini ditutup sebagai <strong>ditolak, selesai tanpa koreksi</strong>. Transaksi dan saldo laci tidak berubah. Kasir melihat alasan penolakan dan bisa mengajukan lagi bila perlu.
                                </p>
                                <dl className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Keterangan</dt>
                                        <dd className="text-right font-semibold text-slate-900 dark:text-slate-50">{rejectCorrectionTarget.description || "Tanpa keterangan"}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Nominal</dt>
                                        <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-50">{signedCurrency(rejectCorrectionTarget.amount_signed)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Diminta oleh</dt>
                                        <dd className="text-right text-slate-900 dark:text-slate-50">{rejectCorrectionTarget.correction_request?.requested_by_name || "Tanpa nama peminta"}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-slate-500 dark:text-slate-400">Alasan permintaan</dt>
                                        <dd className="text-right text-slate-900 dark:text-slate-50">{rejectCorrectionTarget.correction_request?.reason || "-"}</dd>
                                    </div>
                                </dl>
                            </div>
                                <div className="mt-5">
                                    <label htmlFor="reject-correction-reason" className={labelClass}>Alasan penolakan <span aria-hidden="true" className="text-danger-600">*</span><span className="sr-only"> (wajib)</span></label>
                                    <textarea id="reject-correction-reason" value={rejectCorrectionReason} maxLength={500} rows={3} disabled={pending} placeholder="Contoh: nominal sudah sesuai bukti kas" aria-invalid={Boolean(rejectCorrectionError)} aria-describedby={rejectCorrectionError ? "reject-correction-error" : "reject-correction-hint"} onChange={(event) => setRejectCorrectionReason(event.target.value)} className={`${inputClass} h-auto py-2.5`} />
                                    <p id="reject-correction-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Wajib, minimal 3 karakter. Nama penolak, waktu, dan alasan ini menjadi jejak audit.</p>
                                    <FieldError id="reject-correction-error" message={rejectCorrectionError} />
                                </div>
                        </div>
                        <div className="flex flex-none flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end sm:px-6">
                            <button type="button" disabled={pending} onClick={closeRejectCorrection} className={`min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 ${cashFocusClass}`}>Batal</button>
                            <button type="submit" disabled={pending || rejectCorrectionReason.trim().length < 3} className={`min-h-11 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 ${cashFocusClass} disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900`}>{pending ? "Menyimpan..." : "Tolak, Selesai Tanpa Koreksi"}</button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}
