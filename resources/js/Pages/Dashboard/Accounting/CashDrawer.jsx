import React, { useEffect, useMemo, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import { IconCash, IconX } from "@tabler/icons-react";
import toast from "react-hot-toast";
import Modal from "@/Components/Dashboard/Modal";
import { PageHeader } from "@/Components/Dashboard/PageHeader";
import { formatCurrency, formatNumber } from "@/Utils/format";
import CashDenominationEditor, { denominationTotal, splitAmount } from "./CashDenominationEditor";
import CashHistory from "./CashHistory";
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
} from "./CashSummary";

const quickNominals = [10000, 20000, 50000, 100000, 250000, 500000];



export default function CashDrawer({ denominations = [], summary = {}, recentTransactions = [], filters: filterProps = {}, abilities = {} }) {
    const { auth } = usePage().props;
    const canManage = abilities.can_manage !== undefined
        ? Boolean(abilities.can_manage)
        : Boolean(auth?.super || auth?.permissions?.["cash-management-manage"]);
    const canManagerial = abilities.can_managerial !== undefined
        ? Boolean(abilities.can_managerial)
        : Boolean(auth?.super || auth?.permissions?.["reports-access"]);
    const [activeMode, setActiveMode] = useState("in");
    const [filters, setFilters] = useState({
        date_from: filterProps.date_from || "",
        date_to: filterProps.date_to || "",
        transaction_type: filterProps.transaction_type || "all",
    });
    const [filterError, setFilterError] = useState("");
    const [pending, setPending] = useState(false);
    const [errors, setErrors] = useState({});

    const zeroMap = () => Object.fromEntries(denominations.map((denomination) => [denomination.id, 0]));
    const stockMap = () => Object.fromEntries(denominations.map((denomination) => [denomination.id, denomination.quantity]));
    const [amount, setAmount] = useState(0);
    const [ownerDirection, setOwnerDirection] = useState("deposit");
    const [description, setDescription] = useState("");
    const [transactionDenoms, setTransactionDenoms] = useState(zeroMap);
    const [exchangeDescription, setExchangeDescription] = useState("");
    const [exchangeOut, setExchangeOut] = useState(zeroMap);
    const [exchangeIn, setExchangeIn] = useState(zeroMap);
    const [stockInputs, setStockInputs] = useState(stockMap);
    const [reconcileReason, setReconcileReason] = useState("");
    const [reverseTarget, setReverseTarget] = useState(null);
    const [reverseReason, setReverseReason] = useState("");
    const [reverseError, setReverseError] = useState("");

    useEffect(() => {
        setStockInputs(stockMap());
        // Stok server terbaru menjadi titik awal Cocokkan Laci.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [denominations]);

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

    const reloadCash = () => router.reload({
        only: ["denominations", "summary", "recentTransactions"],
        preserveScroll: true,
        preserveState: true,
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

    const post = (url, data, successMessage, onSuccess) => {
        setPending(true);
        setErrors({});
        router.post(url, data, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                toast.success(successMessage);
                onSuccess?.();
                reloadCash();
            },
            onError: (serverErrors) => {
                const normalized = Object.fromEntries(
                    Object.entries(serverErrors || {}).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
                );
                setErrors(normalized);
                focusError(Object.keys(normalized)[0]);
            },
            onFinish: () => setPending(false),
        });
    };

    const chooseMode = (mode) => {
        if ((mode === "reconcile" || mode === "owner") && !canManagerial) return;
        setActiveMode(mode);
        setErrors({});
        if (mode === "in" || mode === "out" || mode === "owner") {
            setAmount(0);
            setDescription("");
            setTransactionDenoms(zeroMap());
        }
        document.getElementById("cash-work-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const applyAmount = (nextAmount) => {
        const value = Math.max(0, Number(nextAmount || 0));
        setAmount(value);
        setTransactionDenoms(splitAmount(denominations, value, activeMode === "out" || (activeMode === "owner" && ownerDirection === "withdrawal")).breakdown);
        setErrors((current) => ({ ...current, amount: undefined, denominations: undefined }));
    };

    const changeTransactionDenoms = (values) => {
        setTransactionDenoms(values);
        setAmount(denominationTotal(denominations, values));
    };

    const isCashOut = activeMode === "out" || (activeMode === "owner" && ownerDirection === "withdrawal");
    const transactionCategory = activeMode === "owner"
        ? (ownerDirection === "deposit" ? "owner_deposit" : "owner_withdrawal")
        : "operational";
    const transactionReason = () => {
        if (amount <= 0 || transactionTotal <= 0) return "Isi nominal lebih dari Rp 0.";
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

    const splitWarning = splitRemaining > 0 && transactionTotal !== amount
        ? `Susunan otomatis menyisakan ${formatCurrency(splitRemaining)}. Buka pecahan dan susun manual sampai totalnya sama dengan nominal.`
        : "";

    const submitTransaction = () => {
        const reason = transactionReason();
        if (reason) {
            const field = reason.includes("Keterangan") ? "description" : "amount";
            setErrors({ [field]: reason });
            focusError(field);
            return;
        }
        post(route("cash-management.transactions.store"), {
            transaction_type: isCashOut ? "expense" : "income",
            category: transactionCategory,
            description: description.trim() || null,
            target_amount: amount,
            denominations: payload(transactionDenoms),
        }, activeMode === "owner"
            ? (ownerDirection === "deposit" ? "Setoran pemilik tercatat." : "Pengambilan pemilik tercatat.")
            : activeMode === "in" ? "Uang masuk tercatat." : "Uang keluar tercatat.", () => {
            setAmount(0);
            setDescription("");
            setTransactionDenoms(zeroMap());
        });
    };

    const exchangeDifference = exchangeInTotal - exchangeOutTotal;
    const exchangeReason = exchangeOutTotal <= 0 || exchangeInTotal <= 0
        ? "Isi pecahan keluar dan pecahan masuk."
        : exchangeDifference !== 0
          ? `Selisih ${signedCurrency(exchangeDifference)}; kedua sisi harus sama.`
          : "";

    const submitExchange = () => {
        if (exchangeReason) {
            setErrors({ cash_in: exchangeReason });
            focusError("cash_in");
            return;
        }
        post(route("cash-management.exchange"), {
            description: exchangeDescription.trim() || null,
            cash_out: payload(exchangeOut),
            cash_in: payload(exchangeIn),
        }, "Tukar pecahan tercatat.", () => {
            setExchangeDescription("");
            setExchangeOut(zeroMap());
            setExchangeIn(zeroMap());
        });
    };

    const reconcileReasonText = reconcileDifference !== 0 && !reconcileReason.trim()
        ? "Alasan selisih wajib diisi sebelum menyimpan."
        : "";

    const submitReconcile = () => {
        if (reconcileReasonText) {
            setErrors({ description: reconcileReasonText });
            focusError("description");
            return;
        }
        post(route("cash-management.stock.update"), {
            denominations: denominations.map((denomination) => ({
                denomination_id: denomination.id,
                quantity: Number(stockInputs[denomination.id] || 0),
                expected_quantity: Number(denomination.quantity || 0),
            })),
            description: reconcileReason.trim() || null,
        }, "Cocokkan Laci tersimpan.", () => setReconcileReason(""));
    };

    const applyFilters = (next) => {
        setFilters(next);
        if (next.date_from && next.date_to && next.date_from > next.date_to) {
            setFilterError("Tanggal mulai tidak boleh sesudah tanggal selesai.");
            return;
        }
        setFilterError("");
        const params = {};
        if (next.date_from) params.date_from = next.date_from;
        if (next.date_to) params.date_to = next.date_to;
        if (next.transaction_type !== "all") params.transaction_type = next.transaction_type;
        router.get(route("cash-management.index"), params, {
            only: ["recentTransactions", "summary", "filters"],
            preserveScroll: true,
            preserveState: true,
            replace: true,
        });
    };

    const submitReverse = () => {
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
                toast.success("Koreksi kas tercatat. Transaksi asal tetap tersimpan.");
                setReverseTarget(null);
                setReverseReason("");
                reloadCash();
            },
            onError: (serverErrors) => {
                const message = serverErrors?.reason;
                setReverseError(Array.isArray(message) ? message[0] : message || "Koreksi gagal disimpan.");
                document.getElementById("reverse-reason")?.focus();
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
        }
        return [denomination.id, change];
    }));

    const history = (
        <div className="min-w-0">
            {filterError && <p role="alert" className="mb-3 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700 dark:border-danger-800 dark:bg-danger-950/40 dark:text-danger-300">{filterError}</p>}
            <CashHistory
                transactions={recentTransactions}
                filters={filters}
                onFiltersChange={applyFilters}
                onResetFilters={() => applyFilters({ date_from: "", date_to: "", transaction_type: "all" })}
                canCorrect={canManagerial}
                onReverse={(transaction) => { setReverseTarget(transaction); setReverseReason(""); setReverseError(""); }}
            />
        </div>
    );

    return (
        <>
            <Head title="Akuntansi Kas" />
            <div className="space-y-5 pb-24 md:pb-0">
                <PageHeader
                    title="Akuntansi Kas"
                    description="Saldo laci hanya uang tunai. Non-tunai dan aliran pemilik ditampilkan terpisah."
                >
                    <button
                        type="button"
                        onClick={() => router.get(route("reports.overall.index"))}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                    >
                        <IconCash size={16} aria-hidden="true" /> Buka Laporan
                    </button>
                </PageHeader>

                <CashSummary summary={summary} />

                {!canManage ? (
                    <>
                        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Lihat Saja</h2>
                            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                                Akun ini bisa melihat saldo dan riwayat, tetapi tidak punya izin mengelola kas.
                                Minta izin <span className="font-medium text-slate-800 dark:text-slate-100">cash-management-manage</span> ke admin bila perlu mencatat kas.
                            </p>
                        </section>
                        {history}
                    </>
                ) : (
                    <>
                        <CashWorkTabs activeMode={activeMode} onChoose={chooseMode} canManagerial={canManagerial} />
                        {!canManagerial && (
                            <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                Kas operasional dan tukar pecahan bisa dicatat di sini. Setoran dan pengambilan pemilik, koreksi kas, dan Cocokkan Laci hanya untuk manajerial.
                            </p>
                        )}

                        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,420px)]">
                            <section id="cash-work-panel" className={`${activeMode === "reconcile" ? "order-2 xl:order-none" : ""} min-w-0 scroll-mt-24 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900`}>
                                {(activeMode === "in" || activeMode === "out" || activeMode === "owner") && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitTransaction(); }} noValidate>
                                        <div className="space-y-5 p-4 sm:p-5">
                                            <div>
                                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                                                    {activeMode === "owner" ? "Setoran & Pengambilan Pemilik" : activeMode === "in" ? "Uang Masuk" : "Uang Keluar"}
                                                </h2>
                                                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                                                    {activeMode === "owner"
                                                        ? "Uang pemilik dicatat terpisah, tidak dicampur kas operasional."
                                                        : activeMode === "in"
                                                          ? "Tunai operasional yang benar-benar masuk ke laci."
                                                          : "Tunai operasional yang benar-benar keluar dari laci."}
                                                </p>
                                            </div>

                                            {activeMode === "owner" && (
                                                <fieldset>
                                                    <legend className={labelClass}>Arah uang pemilik</legend>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        {[
                                                            ["deposit", "Setoran pemilik", "Pemilik menambah uang laci"],
                                                            ["withdrawal", "Pengambilan pemilik", "Pemilik mengambil uang laci"],
                                                        ].map(([value, label, hint]) => (
                                                            <button
                                                                key={value}
                                                                type="button"
                                                                aria-pressed={ownerDirection === value}
                                                                onClick={() => {
                                                                    setOwnerDirection(value);
                                                                    setAmount(0);
                                                                    setTransactionDenoms(zeroMap());
                                                                }}
                                                                className={`min-h-14 rounded-lg border px-3 py-2 text-left transition focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 ${
                                                                    ownerDirection === value
                                                                        ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                                }`}
                                                            >
                                                                <span className="block text-sm font-semibold">{label}</span>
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
                                                        aria-invalid={Boolean(errors.amount || errors.denominations)}
                                                        aria-describedby={errors.amount || errors.denominations ? "cash-amount-error" : undefined}
                                                        onChange={(event) => applyAmount(event.target.value.replace(/\D/g, ""))}
                                                        className={`${inputClass} h-14 pl-11 pr-3 text-right text-2xl font-semibold tabular-nums`}
                                                    />
                                                </div>
                                                <FieldError id="cash-amount-error" message={errors.amount || errors.denominations} />
                                                <div className="mt-2 flex flex-wrap gap-2">
                                                    {quickNominals.map((nominal) => (
                                                        <button
                                                            key={nominal}
                                                            type="button"
                                                            onClick={() => applyAmount(nominal)}
                                                            className="min-h-10 rounded-full border border-slate-300 px-3 py-2 text-xs font-semibold tabular-nums text-slate-700 transition hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                                        >
                                                            {formatCurrency(nominal)}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div>
                                                <label htmlFor="cash-description" className={labelClass}>
                                                    Keterangan {(isCashOut || activeMode === "owner") && <span className="text-danger-600">*</span>}
                                                </label>
                                                <input
                                                    id="cash-description"
                                                    type="text"
                                                    value={description}
                                                    maxLength={500}
                                                    placeholder={activeMode === "owner" ? "Contoh: setoran modal pemilik" : activeMode === "out" ? "Contoh: beli bensin" : "Contoh: uang masuk lain"}
                                                    aria-invalid={Boolean(errors.description)}
                                                    aria-describedby={errors.description ? "cash-description-error" : undefined}
                                                    onChange={(event) => setDescription(event.target.value)}
                                                    className={inputClass}
                                                />
                                                <FieldError id="cash-description-error" message={errors.description} />
                                            </div>

                                            <CashDenominationEditor
                                                key={activeMode}
                                                idPrefix="transaction-denomination"
                                                denominations={denominations}
                                                values={transactionDenoms}
                                                onChange={changeTransactionDenoms}
                                                title="Pecahan otomatis"
                                                helper="Isi nominal, pecahan tersusun sendiri. Buka untuk mengubah manual."
                                                limitToStock={isCashOut}
                                            />
                                            {splitWarning && (
                                                <p role="status" className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                                    {splitWarning}
                                                </p>
                                            )}
                                        </div>
                                        <SaveBar
                                            summary={`Saldo laci ${formatCurrency(summary.total_cash || 0)} → ${formatCurrency(Number(summary.total_cash || 0) + (isCashOut ? -transactionTotal : transactionTotal))}`}
                                            reason={transactionReason()}
                                            disabled={Boolean(transactionReason())}
                                            pending={pending}
                                            label={activeMode === "owner" ? (ownerDirection === "deposit" ? "Simpan Setoran Pemilik" : "Simpan Pengambilan Pemilik") : activeMode === "in" ? "Simpan Uang Masuk" : "Simpan Uang Keluar"}
                                            onSubmit={submitTransaction}
                                        />
                                    </form>
                                )}

                                {activeMode === "exchange" && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitExchange(); }} noValidate>
                                        <div className="space-y-5 p-4 sm:p-5">
                                            <div>
                                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Tukar Pecahan</h2>
                                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                                    Pecahan keluar dan masuk harus sama. Saldo laci tidak berubah.
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                {[
                                                    ["Keluar", exchangeOutTotal],
                                                    ["Masuk", exchangeInTotal],
                                                    ["Selisih", exchangeDifference],
                                                ].map(([label, value]) => (
                                                    <div key={label} className="rounded-lg bg-slate-50 px-2 py-3 dark:bg-slate-950">
                                                        <p className="text-xs text-slate-600 dark:text-slate-300">{label}</p>
                                                        <p className={`mt-1 wrap-break-word text-sm font-semibold tabular-nums ${label === "Selisih" && value !== 0 ? "text-danger-700 dark:text-danger-300" : "text-slate-900 dark:text-slate-50"}`}>
                                                            {label === "Selisih" ? signedCurrency(value) : formatCurrency(value)}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                            <CashDenominationEditor
                                                idPrefix="exchange-out"
                                                denominations={denominations}
                                                values={exchangeOut}
                                                onChange={setExchangeOut}
                                                title="Pecahan keluar"
                                                helper="Uang yang diserahkan dari laci"
                                                limitToStock
                                            />
                                            <CashDenominationEditor
                                                idPrefix="exchange-in"
                                                denominations={denominations}
                                                values={exchangeIn}
                                                onChange={setExchangeIn}
                                                title="Pecahan masuk"
                                                helper="Uang pengganti yang masuk laci"
                                            />
                                            <div>
                                                <label htmlFor="exchange-description" className={labelClass}>Catatan</label>
                                                <input
                                                    id="exchange-description"
                                                    type="text"
                                                    value={exchangeDescription}
                                                    maxLength={500}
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
                                            label="Simpan Tukar Pecahan"
                                            onSubmit={submitExchange}
                                        />
                                    </form>
                                )}

                                {activeMode === "reconcile" && canManagerial && (
                                    <form onSubmit={(event) => { event.preventDefault(); submitReconcile(); }} noValidate>
                                        <div className="space-y-5 p-4 sm:p-5">
                                            <div>
                                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Cocokkan Laci</h2>
                                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                                    Samakan catatan dengan uang fisik. Selisih wajib diberi alasan.
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                {[
                                                    ["Catatan", summary.total_cash || 0],
                                                    ["Hasil hitung", countedTotal],
                                                    ["Selisih", reconcileDifference],
                                                ].map(([label, value]) => (
                                                    <div key={label} className="rounded-lg bg-slate-50 px-2 py-3 dark:bg-slate-950">
                                                        <p className="text-xs text-slate-600 dark:text-slate-300">{label}</p>
                                                        <p className={`mt-1 wrap-break-word text-sm font-semibold tabular-nums ${label === "Selisih" && value !== 0 ? "text-warning-700 dark:text-warning-300" : "text-slate-900 dark:text-slate-50"}`}>
                                                            {label === "Selisih" ? signedCurrency(value) : formatCurrency(value)}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                            <p className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm leading-6 text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                                Hitung uang fisik, lalu isi jumlah tiap pecahan pada panel <strong>Isi Laci</strong>. Baris kuning berarti hasil hitung berbeda dari catatan.
                                            </p>
                                            <div>
                                                <label htmlFor="reconcile-reason" className={labelClass}>
                                                    Alasan selisih {reconcileDifference !== 0 && <span className="text-danger-600">*</span>}
                                                </label>
                                                <textarea
                                                    id="reconcile-reason"
                                                    value={reconcileReason}
                                                    maxLength={500}
                                                    rows={3}
                                                    placeholder="Contoh: kurang satu lembar saat hitung sore"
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
                                            label="Simpan Cocokkan Laci"
                                            onSubmit={submitReconcile}
                                        />
                                    </form>
                                )}
                            </section>

                            <div className={activeMode === "reconcile" ? "order-1 xl:order-none" : ""}>
                                <CashDrawerPanel
                                    denominations={denominations}
                                    changes={previewChanges}
                                    countedValues={stockInputs}
                                    onCountedChange={setStockInputs}
                                    reconcile={activeMode === "reconcile"}
                                />
                            </div>
                        </div>

                        {history}

                        <CashMobileActionBar activeMode={activeMode} onChoose={chooseMode} canManagerial={canManagerial} />
                    </>
                )}
            </div>

            <Modal show={Boolean(reverseTarget)} onClose={() => !pending && setReverseTarget(null)} maxWidth="md">
                {reverseTarget && (
                    <form onSubmit={(event) => { event.preventDefault(); submitReverse(); }} noValidate>
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Koreksi Transaksi Kas</h2>
                                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                                    Transaksi asal tidak dihapus. Sistem membuat transaksi lawan {formatCurrency(reverseTarget.amount)}
                                    {" "}dan mencatat siapa serta kapan koreksi dilakukan.
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label="Tutup koreksi"
                                onClick={() => setReverseTarget(null)}
                                className="flex h-10 w-10 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-primary-500/40 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                                <IconX size={18} />
                            </button>
                        </div>
                        <div className="mt-5">
                            <label htmlFor="reverse-reason" className={labelClass}>Alasan koreksi <span className="text-danger-600">*</span></label>
                            <textarea
                                id="reverse-reason"
                                value={reverseReason}
                                maxLength={500}
                                rows={3}
                                autoFocus
                                placeholder="Contoh: nominal salah input"
                                aria-invalid={Boolean(reverseError)}
                                aria-describedby={reverseError ? "reverse-reason-error" : undefined}
                                onChange={(event) => setReverseReason(event.target.value)}
                                className={`${inputClass} h-auto py-2.5`}
                            />
                            <FieldError id="reverse-reason-error" message={reverseError} />
                        </div>
                        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                onClick={() => setReverseTarget(null)}
                                disabled={pending}
                                className="min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={pending || reverseReason.trim().length < 3}
                                className="min-h-11 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-50 dark:text-slate-900"
                            >
                                {pending ? "Menyimpan..." : "Simpan Koreksi"}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}
