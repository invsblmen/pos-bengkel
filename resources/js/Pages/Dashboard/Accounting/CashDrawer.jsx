import React, { useEffect, useMemo, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import {
    IconCash,
    IconCalculator,
    IconDeviceFloppy,
    IconArrowUp,
    IconArrowDown,
    IconMinus,
    IconPlus,
    IconRefresh,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import { formatCurrency } from '@/Utils/format';
import { toDisplayDateTime } from '@/Utils/datetime';
import { confirmAction } from '@/Utils/confirm';


const transactionLabel = {
    income: "Pemasukan",
    expense: "Pengeluaran",
    adjustment: "Penyesuaian",
    change_given: "Kembalian Diberikan",
};

const getTransactionLabel = (transaction) => {
    if (transaction.source === "cash-denomination-exchange") {
        return "Tukar Pecahan";
    }

    return transactionLabel[transaction.transaction_type] || transaction.transaction_type;
};

const modeOptions = [
    {
        id: "stock",
        title: "Opname Stok",
        description: "Atur pecahan kas dengan input cepat dan kontrol per nominal.",
    },
    {
        id: "transaction",
        title: "Catat Transaksi",
        description: "Masukkan nominal, lalu pecah otomatis agar input lebih cepat.",
    },
    {
        id: "exchange",
        title: "Tukar Pecahan",
        description: "Catat uang keluar dan masuk dengan nilai sama tanpa mengubah saldo total kas.",
    },
];

const quickNominals = [50000, 100000, 250000, 500000, 1000000];

// Rasa 3 netral: permukaan slate, warna fungsi hanya penanda kecil arah uang.
const transactionToneMeta = {
    income: {
        card: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
        header: "bg-slate-50 dark:bg-slate-950",
        chip: "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900",
        chipInactive: "border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
        input: "focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25",
        helper: "text-slate-600 dark:text-slate-300",
        panel: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950",
        title: "text-slate-900 dark:text-slate-50",
        accent: "bg-slate-900 dark:bg-slate-50 dark:text-slate-900",
        icon: IconArrowUp,
        label: "Pemasukan",
    },
    expense: {
        card: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
        header: "bg-slate-50 dark:bg-slate-950",
        chip: "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900",
        chipInactive: "border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
        input: "focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25",
        helper: "text-slate-600 dark:text-slate-300",
        panel: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950",
        title: "text-slate-900 dark:text-slate-50",
        accent: "bg-slate-900 dark:bg-slate-50 dark:text-slate-900",
        icon: IconArrowDown,
        label: "Pengeluaran",
    },
};

const historyBadgeClass = "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";

const transactionFocus = {
    income: "focus:outline-none focus:ring-2 focus:ring-primary-500/40",
    expense: "focus:outline-none focus:ring-2 focus:ring-primary-500/40",
};

export default function CashDrawer({ denominations = [], summary = {}, recentTransactions = [], filters: filterProps = {} }) {
    const { auth } = usePage().props;
    const canManage = Boolean(auth?.super || auth?.permissions?.["cash-management-manage"]);
    const periodLabel = summary.period_label || summary.periodLabel || "Bulan berjalan";
    const [historyFilter, setHistoryFilter] = useState({
        date_from: filterProps.date_from || filterProps.start_date || "",
        date_to: filterProps.date_to || filterProps.end_date || "",
        transaction_type: filterProps.transaction_type || filterProps.type || "all",
    });
    const historyFilterActive = Boolean(historyFilter.date_from || historyFilter.date_to || historyFilter.transaction_type !== "all");
    const createDenominationMap = (valueFactory) => {
        const map = {};

        denominations.forEach((denomination) => {
            map[denomination.id] = typeof valueFactory === "function" ? valueFactory(denomination) : valueFactory;
        });

        return map;
    };

    const [activeMode, setActiveMode] = useState("stock");
    const [stockInputs, setStockInputs] = useState(() => createDenominationMap((denomination) => denomination.quantity));
    const [transactionType, setTransactionType] = useState("income");
    const [transactionDescription, setTransactionDescription] = useState("");
    const [transactionAmount, setTransactionAmount] = useState(0);
    const [transactionDenoms, setTransactionDenoms] = useState(() => createDenominationMap(0));
    const [exchangeDescription, setExchangeDescription] = useState("");
    const [exchangeOutDenoms, setExchangeOutDenoms] = useState(() => createDenominationMap(0));
    const [exchangeInDenoms, setExchangeInDenoms] = useState(() => createDenominationMap(0));
    const [dueAmount, setDueAmount] = useState(0);
    const [receivedAmount, setReceivedAmount] = useState(0);
    const [receivedDenoms, setReceivedDenoms] = useState(() => createDenominationMap(0));
    const [changeSuggestion, setChangeSuggestion] = useState(null);
    const [changeMessage, setChangeMessage] = useState("");
    const [loadingSuggest, setLoadingSuggest] = useState(false);
    const [loadingSettle, setLoadingSettle] = useState(false);
    const [pendingAction, setPendingAction] = useState(null);

    // Input opname selalu mengikuti props terakhir agar tidak basi:
    // bila stok berubah di server, angka tampil ikut berubah dan
    // expected_quantity yang dikirim adalah stok terakhir itu.
    useEffect(() => {
        setStockInputs(createDenominationMap((denomination) => denomination.quantity));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [denominations]);

    const denomById = useMemo(() => {
        const map = {};

        denominations.forEach((denomination) => {
            map[denomination.id] = denomination;
        });

        return map;
    }, [denominations]);

    const denominationsDesc = useMemo(() => {
        return [...denominations].sort((left, right) => right.value - left.value);
    }, [denominations]);

    const calculateTotalFromInput = (source) => {
        return Object.entries(source).reduce((total, [denominationId, quantity]) => {
            const denomination = denomById[Number(denominationId)];

            if (!denomination) {
                return total;
            }

            return total + denomination.value * Number(quantity || 0);
        }, 0);
    };

    const buildDenominationPayload = (source) => {
        return Object.entries(source).map(([denomination_id, quantity]) => ({
            denomination_id: Number(denomination_id),
            quantity: Number(quantity || 0),
        }));
    };

    const transactionTotal = calculateTotalFromInput(transactionDenoms);
    const exchangeOutTotal = calculateTotalFromInput(exchangeOutDenoms);
    const exchangeInTotal = calculateTotalFromInput(exchangeInDenoms);
    const receivedTotal = calculateTotalFromInput(receivedDenoms);
    const stockTotal = calculateTotalFromInput(stockInputs);
    const expectedChange = Math.max(0, receivedTotal - Number(dueAmount || 0));
    const transactionTone = transactionToneMeta[transactionType] || transactionToneMeta.income;
    const TransactionToneIcon = transactionTone.icon;

    const recentTotals = useMemo(() => {
        return recentTransactions.reduce(
            (accumulator, transaction) => {
                const amount = Number(transaction.amount || 0);

                if (transaction.transaction_type === "income") {
                    accumulator.income += amount;
                }

                if (transaction.transaction_type === "expense") {
                    accumulator.expense += amount;
                }

                if (transaction.transaction_type === "change_given") {
                    accumulator.changeGiven += amount;
                }

                if (transaction.transaction_type === "adjustment") {
                    accumulator.adjustment += amount;
                }

                return accumulator;
            },
            {
                income: 0,
                expense: 0,
                adjustment: 0,
                changeGiven: 0,
            }
        );
    }, [recentTransactions]);

    const resetMap = (factory) => createDenominationMap(factory);

    const applyBreakdownToState = (setter, breakdown) => {
        setter(resetMap((denomination) => breakdown[denomination.id] || 0));
    };

    const splitAmount = (amount, useStockLimit = false) => {
        let remaining = Math.max(0, Number(amount || 0));
        const breakdown = {};

        denominationsDesc.forEach((denomination) => {
            const maxQuantity = Math.floor(remaining / denomination.value);
            const availableQuantity = useStockLimit ? Number(denomById[denomination.id]?.quantity || 0) : maxQuantity;
            const quantity = Math.min(maxQuantity, availableQuantity);

            breakdown[denomination.id] = quantity;
            remaining -= quantity * denomination.value;
        });

        return { breakdown, remaining };
    };

    const resetAllForms = () => {
        setActiveMode("stock");
        setStockInputs(resetMap((denomination) => denomination.quantity));
        setTransactionType("income");
        setTransactionDescription("");
        setTransactionAmount(0);
        setTransactionDenoms(resetMap(0));
        setExchangeDescription("");
        setExchangeOutDenoms(resetMap(0));
        setExchangeInDenoms(resetMap(0));
        setDueAmount(0);
        setReceivedAmount(0);
        setReceivedDenoms(resetMap(0));
        setChangeSuggestion(null);
        setChangeMessage("");
    };

    const setQuickAmount = (setAmount) => (amount) => {
        setAmount(amount);
    };

    const adjustStockQuantity = (denominationId, delta) => {
        setStockInputs((previous) => ({
            ...previous,
            [denominationId]: Math.max(0, Number(previous[denominationId] || 0) + delta),
        }));
    };

    const applyHistoryFilter = (event) => {
        event.preventDefault();
        const params = {};
        if (historyFilter.date_from) {
            params.date_from = historyFilter.date_from;
            params.start_date = historyFilter.date_from;
        }
        if (historyFilter.date_to) {
            params.date_to = historyFilter.date_to;
            params.end_date = historyFilter.date_to;
        }
        if (historyFilter.transaction_type !== "all") {
            params.transaction_type = historyFilter.transaction_type;
            params.type = historyFilter.transaction_type;
        }
        router.get(route("cash-management.index"), params, { preserveScroll: true, preserveState: true });
    };

    const resetHistoryFilter = () => {
        setHistoryFilter({ date_from: "", date_to: "", transaction_type: "all" });
        router.get(route("cash-management.index"), {}, { preserveScroll: true, preserveState: true });
    };

    const submitStockUpdate = async (event) => {
        event.preventDefault();
        if (pendingAction) return;

        const changed = denominations.some(
            (denomination) => Number(stockInputs[denomination.id] || 0) !== Number(denomination.quantity || 0)
        );
        if (!changed) {
            toast.error("Tidak ada perubahan stok pecahan. Opname sama dengan stok laci saat ini.");
            return;
        }

        const ok = await confirmAction(
            `Simpan opname laci? Saldo laci fisik berubah dari ${formatCurrency(summary.total_cash || 0)} menjadi ${formatCurrency(stockTotal)}.`,
            { title: "Konfirmasi Opname Kas", confirmText: "Simpan Opname" }
        );
        if (!ok) return;
        setPendingAction("stock");

        router.post(
            route("cash-management.stock.update"),
            {
                // expected_quantity: stok terakhir dari server. Bila laci
                // berubah sejak halaman dimuat, server menolak opname basi.
                denominations: denominations.map((denomination) => ({
                    denomination_id: denomination.id,
                    quantity: Number(stockInputs[denomination.id] || 0),
                    expected_quantity: Number(denomination.quantity || 0),
                })),
                expected_quantities: Object.fromEntries(
                    denominations.map((denomination) => [denomination.id, Number(denomination.quantity || 0)])
                ),
                description: "Opname stok pecahan dari dashboard akuntansi kas",
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success("Stok pecahan kas berhasil diperbarui.");
                    router.reload({ only: ["denominations", "summary", "recentTransactions"], preserveScroll: true });
                },
                onError: (errors) => {
                    const message = errors?.denominations || errors?.error || "Gagal memperbarui stok pecahan kas.";
                    toast.error(message);
                },
                onFinish: () => setPendingAction(null),
            }
        );
    };

    const autoFillTransaction = () => {
        if (Number(transactionAmount || 0) <= 0) {
            toast.error("Masukkan nominal transaksi terlebih dahulu.");
            return;
        }

        const { breakdown, remaining } = splitAmount(transactionAmount, transactionType === "expense");

        if (remaining > 0) {
            toast.error(`Nominal belum bisa dipecah penuh. Sisa ${formatCurrency(remaining)}.`);
            return;
        }

        applyBreakdownToState(setTransactionDenoms, breakdown);
        toast.success("Nominal transaksi diisi otomatis.");
    };

    const submitTransaction = async (event) => {
        event.preventDefault();
        if (pendingAction) return;

        if (transactionTotal <= 0) {
            toast.error("Isi pecahan transaksi terlebih dahulu. Transaksi Rp0 tidak bisa disimpan.");
            return;
        }
        if (Number(transactionAmount || 0) > 0 && Number(transactionAmount) !== transactionTotal) {
            toast.error(`Hasil pecahan ${formatCurrency(transactionTotal)} belum sama dengan nominal target ${formatCurrency(transactionAmount)}. Perbaiki pecahannya.`);
            return;
        }
        if (transactionType === "expense" && !transactionDescription.trim()) {
            toast.error("Keterangan pengeluaran wajib diisi, misal: beli bensin operasional.");
            document.getElementById("cash-transaction-description")?.focus();
            return;
        }

        const ok = await confirmAction(
            transactionType === "expense"
                ? `Catat pengeluaran kas ${formatCurrency(transactionTotal)} untuk "${transactionDescription.trim()}"? Saldo laci fisik berkurang.`
                : `Catat pemasukan kas ${formatCurrency(transactionTotal)}? Saldo laci fisik bertambah.`,
            { title: "Konfirmasi Transaksi Kas", confirmText: "Simpan Transaksi", danger: transactionType === "expense" }
        );
        if (!ok) return;
        setPendingAction("transaction");

        router.post(
            route("cash-management.transactions.store"),
            {
                transaction_type: transactionType,
                description: transactionDescription,
                denominations: buildDenominationPayload(transactionDenoms),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success("Transaksi kas berhasil dicatat.");
                    setTransactionDescription("");
                    setTransactionAmount(0);
                    setTransactionDenoms(resetMap(0));
                    router.reload({ only: ["denominations", "summary", "recentTransactions"], preserveScroll: true });
                },
                onError: (errors) => {
                    const message = errors?.denominations || errors?.error || "Gagal mencatat transaksi kas.";
                    toast.error(message);
                },
                onFinish: () => setPendingAction(null),
            }
        );
    };

    const submitExchange = async (event) => {
        event.preventDefault();

        if (exchangeOutTotal <= 0 || exchangeInTotal <= 0) {
            toast.error("Isi pecahan keluar dan pecahan masuk terlebih dahulu.");
            return;
        }

        if (exchangeOutTotal !== exchangeInTotal) {
            toast.error("Total pecahan keluar dan masuk harus sama.");
            return;
        }

        if (pendingAction) return;
        const ok = await confirmAction(
            `Tukar pecahan senilai ${formatCurrency(exchangeOutTotal)}? Saldo laci fisik tidak berubah, hanya komposisi pecahan.`,
            { title: "Konfirmasi Tukar Pecahan", confirmText: "Simpan Tukar Pecahan" }
        );
        if (!ok) return;
        setPendingAction("exchange");
        router.post(
            route("cash-management.exchange"),
            {
                description: exchangeDescription,
                cash_out: buildDenominationPayload(exchangeOutDenoms),
                cash_in: buildDenominationPayload(exchangeInDenoms),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success("Tukar pecahan kas berhasil dicatat.");
                    setExchangeDescription("");
                    setExchangeOutDenoms(resetMap(0));
                    setExchangeInDenoms(resetMap(0));
                    router.reload({ only: ["denominations", "summary", "recentTransactions"], preserveScroll: true });
                },
                onError: (errors) => {
                    const message = errors?.cash_out || errors?.cash_in || errors?.error || "Gagal mencatat tukar pecahan kas.";
                    toast.error(Array.isArray(message) ? message[0] : message);
                },
                onFinish: () => setPendingAction(null),
            }
        );
    };

    const autoFillReceivedCash = () => {
        if (Number(receivedAmount || 0) <= 0) {
            toast.error("Masukkan nominal uang diterima terlebih dahulu.");
            return;
        }

        const { breakdown, remaining } = splitAmount(receivedAmount, false);

        if (remaining > 0) {
            toast.error(`Nominal diterima belum bisa dipecah penuh. Sisa ${formatCurrency(remaining)}.`);
            return;
        }

        applyBreakdownToState(setReceivedDenoms, breakdown);
        toast.success("Nominal diterima diisi otomatis.");
    };

    const suggestChange = async () => {
        setLoadingSuggest(true);
        setChangeMessage("");

        try {
            const response = await window.axios.post(route("cash-management.change.suggest"), {
                total_due: Number(dueAmount || 0),
                received: buildDenominationPayload(receivedDenoms),
            });

            setChangeSuggestion(response.data?.suggestion || null);

            if (!response.data?.suggestion?.exact) {
                setChangeMessage("Kembalian pas tidak bisa dipenuhi penuh oleh stok saat ini.");
            }
        } catch (error) {
            setChangeSuggestion(null);
            setChangeMessage(error?.response?.data?.message || "Gagal menghitung saran kembalian.");
        } finally {
            setLoadingSuggest(false);
        }
    };

    const settleSale = async () => {
        if (receivedTotal <= 0 || Number(dueAmount || 0) <= 0) {
            setChangeMessage("Isi nominal tagihan dan pecahan diterima terlebih dahulu. Nilai Rp0 tidak bisa disimpan.");
            return;
        }
        const ok = await confirmAction(
            `Simpan penerimaan cash ${formatCurrency(receivedTotal)} untuk tagihan ${formatCurrency(dueAmount)}?`,
            { title: "Konfirmasi Penerimaan Cash", confirmText: "Simpan Penerimaan" }
        );
        if (!ok) return;
        setLoadingSettle(true);
        setChangeMessage("");

        try {
            const response = await window.axios.post(route("cash-management.sale.settle"), {
                total_due: Number(dueAmount || 0),
                description: "Pencatatan transaksi cash pelanggan",
                received: buildDenominationPayload(receivedDenoms),
            });

            setChangeMessage(response.data?.message || "Transaksi cash berhasil disimpan.");
            setChangeSuggestion(null);
            setDueAmount(0);
            setReceivedAmount(0);
            setReceivedDenoms(resetMap(0));
            router.reload({ only: ["denominations", "summary", "recentTransactions"] });
        } catch (error) {
            setChangeMessage(error?.response?.data?.message || "Gagal menyimpan transaksi cash.");
        } finally {
            setLoadingSettle(false);
        }
    };

    const renderAmountChips = (setAmount, currentAmount, onAutoFill) => {
        return (
            <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                    {quickNominals.map((amount) => (
                        <button
                            key={amount}
                            type="button"
                            onClick={() => setAmount(amount)}
                            className={`inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                Number(currentAmount || 0) === amount
                                    ? "border-slate-900 bg-slate-100 text-slate-900 dark:border-slate-50 dark:bg-slate-800 dark:text-slate-50"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            }`}
                        >
                            {formatCurrency(amount)}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={onAutoFill}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                    <IconCalculator size={16} />
                    Isi otomatis dari nominal
                </button>
            </div>
        );
    };

    return (
        <>
            <Head title="Akuntansi Kas" />

            <div className="space-y-6">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50">
                    <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                        <div className="max-w-3xl space-y-3">
                            <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                Akuntansi Kas
                            </div>
                            <div>
                                <h1 className="text-2xl font-semibold tracking-tight">Akuntansi Kas</h1>
                                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                                    Saldo di halaman ini adalah saldo laci fisik: uang tunai yang benar-benar ada di laci, dihitung dari jumlah tiap pecahan.
                                    Penerimaan non-tunai (QRIS, transfer, EDC) tidak masuk laci dan dicatat terpisah di laporan.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800">Opname per pecahan</span>
                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800">Saran kembalian langsung</span>
                                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800">Kembalian tercatat terpisah</span>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => router.get(route("reports.overall.index"))}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                <IconCash size={16} />
                                Buka Laporan
                            </button>
                            {canManage && (
                            <button
                                type="button"
                                onClick={resetAllForms}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <IconRefresh size={16} />
                                Reset Form
                            </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Saldo Laci Fisik</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(summary.total_cash || 0)}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Uang tunai di laci saat ini, dari jumlah tiap pecahan.</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Pemasukan Kas ({periodLabel})</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(summary.month_income || 0)}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Penerimaan tunai yang masuk laci pada periode ini.</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Pengeluaran Kas ({periodLabel})</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(summary.month_expense || 0)}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Keluar dari laci, termasuk kembalian yang diberikan.</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Neto Kas ({periodLabel})</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(summary.month_net || 0)}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Pemasukan dikurangi pengeluaran pada periode ini.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
                    <div className="space-y-6">
                        {!canManage && (
                            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Lihat Saja</h2>
                                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                                    Akun Anda bisa melihat saldo laci dan riwayat kas, tetapi tidak punya izin mengelola kas
                                    (opname, transaksi, tukar pecahan). Minta izin <span className="font-medium text-slate-700 dark:text-slate-200">cash-management-manage</span> ke admin bila perlu mengubah kas.
                                </p>
                            </div>
                        )}
                        {canManage && (
                        <>
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Mode Kerja</h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Pilih satu fokus kerja agar input lebih cepat dan tidak bercampur.</p>
                                </div>
                                <div className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
                                    {modeOptions.map((mode) => (
                                        <button
                                            key={mode.id}
                                            type="button"
                                            onClick={() => setActiveMode(mode.id)}
                                            aria-pressed={activeMode === mode.id}
                                            className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                                                activeMode === mode.id
                                                    ? "bg-slate-900 text-white shadow-sm dark:bg-slate-50 dark:text-slate-900"
                                                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                                            }`}
                                        >
                                            {mode.title}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            {activeMode === "stock" && (
                                <div className="space-y-5">
                                    <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
                                        <div>
                                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Kelola Stok Pecahan</h2>
                                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                                Hitung fisik tiap pecahan lalu isi jumlahnya. Angka mengikuti stok server terakhir; bila laci berubah sejak halaman dibuka, server menolak opname basi.
                                            </p>
                                        </div>
                                        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                                            Total dari input saat ini: <span className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(stockTotal)}</span>
                                        </div>
                                    </div>

                                    <form onSubmit={submitStockUpdate} className="space-y-5">
                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                            {denominationsDesc.map((denomination) => {
                                                const quantity = Number(stockInputs[denomination.id] || 0);
                                                const subtotal = denomination.value * quantity;

                                                return (
                                                    <div
                                                        key={denomination.id}
                                                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950"
                                                    >
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div>
                                                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(denomination.value)}</p>
                                                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Stok tercatat {denomination.quantity} lembar</p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(subtotal)}</p>
                                                                <p className="text-xs text-slate-500 dark:text-slate-400">Subtotal dari stok</p>
                                                            </div>
                                                        </div>

                                                        <div className="mt-4 grid grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustStockQuantity(denomination.id, -1)}
                                                                aria-label={`Kurangi stok pecahan ${formatCurrency(denomination.value)}`}
                                                                title={`Kurangi stok pecahan ${formatCurrency(denomination.value)}`}
                                                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconMinus size={16} />
                                                            </button>
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                value={stockInputs[denomination.id] ?? 0}
                                                                onChange={(event) =>
                                                                    setStockInputs((previous) => ({
                                                                        ...previous,
                                                                        [denomination.id]: Number(event.target.value || 0),
                                                                    }))
                                                                }
                                                                aria-label={`Jumlah stok pecahan ${formatCurrency(denomination.value)}`}
                                                                className="h-10 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-sm outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustStockQuantity(denomination.id, 1)}
                                                                aria-label={`Tambah stok pecahan ${formatCurrency(denomination.value)}`}
                                                                title={`Tambah stok pecahan ${formatCurrency(denomination.value)}`}
                                                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                <IconPlus size={16} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
                                            <p className="text-sm text-slate-600 dark:text-slate-300">
                                                Selisih terhadap stok tercatat akan tercatat sebagai penyesuaian opname.
                                            </p>
                                            <button
                                                type="submit"
                                                disabled={!!pendingAction}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                <IconDeviceFloppy size={16} />
                                                {pendingAction === "stock" ? "Menyimpan..." : "Simpan Opname"}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {activeMode === "transaction" && (
                                <div className={`space-y-5 rounded-xl border p-5 shadow-sm transition-colors duration-300 ${transactionTone.card}`}>
                                    <div className={`flex flex-col gap-2 rounded-xl px-4 py-4 lg:flex-row lg:items-end lg:justify-between ${transactionTone.header}`}>
                                        <div className="space-y-2">
                                            <div className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white shadow-sm bg-slate-900 dark:bg-slate-50 dark:text-slate-900`}>
                                                <TransactionToneIcon size={14} />
                                                {transactionTone.label}
                                            </div>
                                            <div>
                                                <h2 className={`text-lg font-semibold ${transactionTone.title}`}>Catat Transaksi Kas</h2>
                                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                                    Pilih jenis transaksi, lalu isi nominal dan pecahannya. Pengeluaran wajib berketerangan.
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`rounded-xl px-4 py-3 text-sm ${transactionTone.helper} bg-white/80 dark:bg-slate-950/70`}>
                                            Pecahan terisi: <span className={`font-semibold ${transactionTone.title}`}>{formatCurrency(transactionTotal)}</span>
                                        </div>
                                    </div>

                                    <form onSubmit={submitTransaction} className="space-y-5">
                                        <div className="grid grid-cols-1 items-end gap-4 lg:grid-cols-[220px_minmax(0,1fr)_180px]">
                                            <div className="grid grid-cols-2 gap-2 rounded-xl p-1">
                                                <button
                                                    type="button"
                                                    aria-label="Pemasukan"
                                                    title="Pemasukan"
                                                    aria-pressed={transactionType === "income"}
                                                    onClick={() => setTransactionType("income")}
                                                    className={`inline-flex min-h-10 items-center justify-center rounded-lg p-2 transition ${
                                                        transactionType === "income" ? transactionTone.chip : transactionTone.chipInactive
                                                    } ${transactionFocus.income}`}
                                                >
                                                    <IconArrowUp size={18} />
                                                </button>
                                                <button
                                                    type="button"
                                                    aria-label="Pengeluaran"
                                                    title="Pengeluaran"
                                                    aria-pressed={transactionType === "expense"}
                                                    onClick={() => setTransactionType("expense")}
                                                    className={`inline-flex min-h-10 items-center justify-center rounded-lg p-2 transition ${
                                                        transactionType === "expense" ? transactionTone.chip : transactionTone.chipInactive
                                                    } ${transactionFocus.expense}`}
                                                >
                                                    <IconArrowDown size={18} />
                                                </button>
                                            </div>
                                            <div>
                                            <label htmlFor="cash-transaction-description" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                                Keterangan{transactionType === "expense" ? " (wajib untuk pengeluaran)" : ""}
                                            </label>
                                            <input
                                                id="cash-transaction-description"
                                                type="text"
                                                value={transactionDescription}
                                                aria-required={transactionType === "expense"}
                                                onChange={(event) => setTransactionDescription(event.target.value)}
                                                placeholder={transactionType === "expense" ? "Contoh: beli bensin operasional" : "Contoh: setoran harian, uang masuk non-penjualan"}
                                                className={`h-12 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 ${transactionTone.input}`}
                                            />
                                            </div>
                                            <div>
                                            <label htmlFor="cash-transaction-amount" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Nominal target (Rp)</label>
                                            <input
                                                id="cash-transaction-amount"
                                                type="number"
                                                min={0}
                                                value={transactionAmount}
                                                onChange={(event) => setTransactionAmount(Number(event.target.value || 0))}
                                                placeholder="Nominal total"
                                                className={`h-12 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 ${transactionTone.input}`}
                                            />
                                            </div>
                                        </div>

                                        {renderAmountChips(setQuickAmount(setTransactionAmount), transactionAmount, autoFillTransaction)}

                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                            {denominationsDesc.map((denomination) => (
                                                <div
                                                    key={`tx-${denomination.id}`}
                                                    className={`rounded-xl border p-4 transition-colors duration-300 ${transactionTone.panel}`}
                                                >
                                                    <div className="flex items-center justify-between gap-3">
                                                        <div>
                                                            <p className={`text-sm font-semibold ${transactionTone.title}`}>{formatCurrency(denomination.value)}</p>
                                                            <p className="text-xs text-slate-500 dark:text-slate-400">Pecahan transaksi</p>
                                                        </div>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">Input manual tetap tersedia</p>
                                                    </div>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={transactionDenoms[denomination.id] ?? 0}
                                                        onChange={(event) =>
                                                            setTransactionDenoms((previous) => ({
                                                                ...previous,
                                                                [denomination.id]: Number(event.target.value || 0),
                                                            }))
                                                        }
                                                        aria-label={`Jumlah pecahan ${formatCurrency(denomination.value)} untuk transaksi`}
                                                        className={`mt-4 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-sm outline-none transition placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 ${transactionTone.input}`}
                                                    />
                                                </div>
                                            ))}
                                        </div>

                                        <div className={`flex flex-col gap-3 rounded-xl border border-dashed px-4 py-4 lg:flex-row lg:items-center lg:justify-between ${transactionTone.panel}`}>
                                            <div className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                                                <p>
                                                    Nominal target: <span className={`font-semibold ${transactionTone.title}`}>{formatCurrency(transactionAmount)}</span>
                                                </p>
                                                <p>
                                                    Hasil pecahan: <span className={`font-semibold ${transactionTone.title}`}>{formatCurrency(transactionTotal)}</span>
                                                </p>
                                                {transactionAmount > 0 && transactionAmount !== transactionTotal && (
                                                    <p className="text-danger-600 dark:text-danger-300">
                                                        Selisih: {formatCurrency(Math.abs(transactionAmount - transactionTotal))}
                                                    </p>
                                                )}
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={!!pendingAction}
                                                className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 ${transactionTone.accent}`}
                                            >
                                                <IconPlus size={16} />
                                                {pendingAction === "transaction" ? "Menyimpan..." : "Simpan Transaksi Kas"}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {activeMode === "exchange" && (
                                <div className="space-y-5">
                                    <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
                                        <div>
                                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Tukar Pecahan Kas</h2>
                                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                                Gunakan saat saldo total tetap sama, tetapi komposisi uang berubah. Contoh: keluar 1 x Rp2.000, masuk 2 x Rp1.000.
                                            </p>
                                        </div>
                                        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                                            Selisih: <span className={`font-semibold ${exchangeOutTotal === exchangeInTotal ? "text-success-700 dark:text-success-300" : "text-danger-600 dark:text-danger-300"}`}>
                                                {formatCurrency(Math.abs(exchangeOutTotal - exchangeInTotal))}
                                            </span>
                                        </div>
                                    </div>

                                    <form onSubmit={submitExchange} className="space-y-5">
                                        <label htmlFor="cash-exchange-description" className="sr-only">Catatan tukar pecahan</label>
                                        <input
                                            id="cash-exchange-description"
                                            type="text"
                                            value={exchangeDescription}
                                            onChange={(event) => setExchangeDescription(event.target.value)}
                                            placeholder="Catatan opsional, misal: Tukar Rp2.000 menjadi 2 x Rp1.000 untuk kembalian"
                                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400"
                                        />

                                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                                            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
                                                <div className="flex items-center justify-between gap-3">
                                                    <div>
                                                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pecahan Keluar</h3>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">Uang yang diambil dari laci kas.</p>
                                                    </div>
                                                    <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                                        {formatCurrency(exchangeOutTotal)}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                    {denominationsDesc.map((denomination) => (
                                                        <div key={`exchange-out-${denomination.id}`} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(denomination.value)}</p>
                                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Stok {denomination.quantity}</p>
                                                            </div>
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                max={denomination.quantity}
                                                                value={exchangeOutDenoms[denomination.id] ?? 0}
                                                                onChange={(event) =>
                                                                    setExchangeOutDenoms((previous) => ({
                                                                        ...previous,
                                                                        [denomination.id]: Number(event.target.value || 0),
                                                                    }))
                                                                }
                                                                aria-label={`Jumlah pecahan keluar ${formatCurrency(denomination.value)}`}
                                                                className="mt-3 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-sm outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
                                                <div className="flex items-center justify-between gap-3">
                                                    <div>
                                                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Pecahan Masuk</h3>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">Uang pengganti yang masuk ke laci kas.</p>
                                                    </div>
                                                    <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                                                        {formatCurrency(exchangeInTotal)}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                    {denominationsDesc.map((denomination) => (
                                                        <div key={`exchange-in-${denomination.id}`} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                                                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(denomination.value)}</p>
                                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Jumlah masuk</p>
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                value={exchangeInDenoms[denomination.id] ?? 0}
                                                                onChange={(event) =>
                                                                    setExchangeInDenoms((previous) => ({
                                                                        ...previous,
                                                                        [denomination.id]: Number(event.target.value || 0),
                                                                    }))
                                                                }
                                                                aria-label={`Jumlah pecahan masuk ${formatCurrency(denomination.value)}`}
                                                            className="mt-3 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-center text-sm font-semibold tabular-nums text-slate-900 shadow-sm outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 dark:border-slate-700 dark:bg-slate-950 lg:flex-row lg:items-center lg:justify-between">
                                            <div className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                                                <p>Keluar: <span className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(exchangeOutTotal)}</span></p>
                                                <p>Masuk: <span className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(exchangeInTotal)}</span></p>
                                                <p className={exchangeOutTotal === exchangeInTotal ? "text-success-700 dark:text-success-300" : "text-danger-600 dark:text-danger-300"}>
                                                    {exchangeOutTotal === exchangeInTotal ? "Saldo kas tetap seimbang." : "Total keluar dan masuk harus sama sebelum disimpan."}
                                                </p>
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={!!pendingAction || exchangeOutTotal <= 0 || exchangeOutTotal !== exchangeInTotal}
                                                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 bg-slate-900 text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                                            >
                                                <IconRefresh size={16} />
                                                {pendingAction === "exchange" ? "Menyimpan..." : "Simpan Tukar Pecahan"}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}


                        </div>
                        </>
                        )}
                    </div>

                    <div className="space-y-6">
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Ringkasan Riwayat Tampil</h2>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Jumlah dari riwayat yang sedang tampil di bawah, mengikuti filter tanggal dan tipe. Bukan total periode penuh.</p>

                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Pemasukan</p>
                                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(recentTotals.income)}</p>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Pengeluaran</p>
                                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(recentTotals.expense)}</p>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Kembalian Diberikan</p>
                                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(recentTotals.changeGiven)}</p>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Penyesuaian</p>
                                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(recentTotals.adjustment)}</p>
                                </div>
                            </div>

                            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                                Transaksi tampil: <span className="font-semibold text-slate-900 dark:text-slate-50">{recentTransactions.length}</span>
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Riwayat Transaksi Kas</h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Terbaru di atas. Saring per tanggal dan tipe untuk mengecek jejak kas.</p>
                                </div>
                            </div>

                            <form onSubmit={applyHistoryFilter} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="cash-history-from" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Dari tanggal</label>
                                    <input
                                        id="cash-history-from"
                                        type="date"
                                        value={historyFilter.date_from}
                                        onChange={(event) => setHistoryFilter((previous) => ({ ...previous, date_from: event.target.value }))}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="cash-history-to" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Sampai tanggal</label>
                                    <input
                                        id="cash-history-to"
                                        type="date"
                                        value={historyFilter.date_to}
                                        onChange={(event) => setHistoryFilter((previous) => ({ ...previous, date_to: event.target.value }))}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="cash-history-type" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Tipe transaksi</label>
                                    <select
                                        id="cash-history-type"
                                        value={historyFilter.transaction_type}
                                        onChange={(event) => setHistoryFilter((previous) => ({ ...previous, transaction_type: event.target.value }))}
                                        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                                    >
                                        <option value="all">Semua tipe</option>
                                        <option value="income">Pemasukan</option>
                                        <option value="expense">Pengeluaran</option>
                                        <option value="change_given">Kembalian Diberikan</option>
                                        <option value="adjustment">Penyesuaian / Opname</option>
                                    </select>
                                </div>
                                <div className="flex items-end gap-2">
                                    <button type="submit" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white">
                                        Terapkan Filter
                                    </button>
                                    {historyFilterActive && (
                                        <button type="button" onClick={resetHistoryFilter} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                                            Reset
                                        </button>
                                    )}
                                </div>
                            </form>

                            <div className="mt-4 max-h-[760px] space-y-3 overflow-y-auto pr-1">
                                {recentTransactions.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">
                                        {historyFilterActive ? "Tidak ada transaksi kas untuk filter ini. Ubah tanggal/tipe atau reset filter." : "Belum ada transaksi kas. Transaksi yang disimpan akan muncul di sini."}
                                    </p>
                                ) : (
                                    recentTransactions.map((transaction) => (
                                        <div key={transaction.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                                        {getTransactionLabel(transaction)}
                                                    </p>
                                                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                        {transaction.happened_at ? toDisplayDateTime(transaction.happened_at) : "-"}
                                                        {transaction.created_by ? ` · ${transaction.created_by}` : ""}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">{formatCurrency(transaction.amount_signed ?? transaction.amount)}</p>
                                                    <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${historyBadgeClass}`}>
                                                        {getTransactionLabel(transaction)}
                                                    </span>
                                                </div>
                                            </div>

                                            {transaction.description && (
                                                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{transaction.description}</p>
                                            )}

                                            {(transaction.items || []).length > 0 && (
                                                <div className="mt-3 space-y-2">
                                                    {transaction.items.map((item, index) => (
                                                        <div key={`${transaction.id}-${index}`} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900">
                                                            <span className="text-slate-600 dark:text-slate-300">
                                                                {item.direction === "in" ? "+" : "-"} {formatCurrency(item.denomination_value)} x {item.quantity}
                                                            </span>
                                                            <span className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(item.line_total)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
