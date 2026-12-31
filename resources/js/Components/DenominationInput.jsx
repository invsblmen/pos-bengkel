// Satu input pecahan utuh setia prototipe Stitch yang disetujui
// pemilik: kartu total di atas, grid tile dua kolom menaik, klik tile
// menambah satu, lencana jumlah dan strip minus kanan setinggi
// penuh card pendek (geometri kode Stitch pemilik),
// chip ringkasan, dan satu baris koreksi angka persis untuk pecahan
// terpilih. Tidak ada stepper per pecahan dan tidak ada tabel kedua.
import React, { useEffect, useMemo, useState } from "react";
import { IconMinus, IconPlus } from "@tabler/icons-react";
import { formatCurrency, formatNumber } from "@/Utils/format";
import { denominationTileOf } from "@/Components/DenominationAccent";
import {
    denominationPieces,
    denominationShortLabel,
    denominationTotal,
    denominationUnitLabel,
    MAX_DENOMINATION_QUANTITY,
    parseCashInteger,
    resolveDenominationQuantity,
    shouldShowDenominationCorrection,
} from "@/Utils/denominations";

const focusClass = "scroll-mt-24 scroll-mb-28 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900";
const inputFocusClass = "scroll-mt-24 scroll-mb-28 focus:border-primary-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500";

export default function DenominationInput({
    denominations = [],
    values = {},
    onChange,
    title = "Pecahan",
    helper = "",
    idPrefix = "denomination",
    disabled = false,
    limitToStock = false,
    showStock = true,
    recordedValues = null,
    markChanged = false,
    manual = false,
    onReset = null,
    resetLabel = "Reset",
    // Nominal manual satu pintu di kartu total yang sama, bukan
    // kotak terpisah di atas input pecahan. Kosongkan prop ini
    // untuk permukaan yang totalnya murni dari tile.
    amount = null,
    onAmountChange = null,
    amountError = "",
    amountId = null,
    maxAmount = null,
    quickAmounts = [],
}) {
    const [selectedId, setSelectedId] = useState(null);
    const [stockMessage, setStockMessage] = useState("");
    const [inputError, setInputError] = useState("");
    const sorted = useMemo(
        () => [...denominations].sort((left, right) => Number(left.value) - Number(right.value)),
        [denominations],
    );
    const total = denominationTotal(sorted, values);
    const pieces = denominationPieces(sorted, values);
    const selected = sorted.find((denomination) => denomination.id === selectedId) || null;
    const chosen = sorted.filter((denomination) => Number(values[denomination.id] || 0) > 0);
    const showCorrection = shouldShowDenominationCorrection(sorted, values, selectedId);
    const amountInputId = amountId || `${idPrefix}-amount`;

    // Jumlah pecahan terpilih kembali 0 dari jalur mana pun
    // (minus, koreksi, Kosongkan draf, reset konteks) menutup
    // baris koreksi dan melepas pilihan lamanya.
    useEffect(() => {
        if (selectedId && Number(values[selectedId] || 0) <= 0) {
            setSelectedId(null);
        }
    }, [selectedId, values]);

    const setQuantity = (denomination, raw) => {
        if (disabled || !denomination) return;
        const resolved = resolveDenominationQuantity(denomination, raw, { limitToStock });
        if (resolved.error || resolved.quantity === null) {
            setInputError(resolved.error);
            return;
        }
        setInputError("");
        setStockMessage(resolved.message);
        setSelectedId(resolved.quantity > 0 ? denomination.id : null);
        onChange({ ...values, [denomination.id]: resolved.quantity });
        if (resolved.quantity === 0) {
            // Baris koreksi dan minus tile hilang bersama jumlah 0;
            // fokus kembali ke tile agar keyboard tidak kehilangan tempat.
            window.requestAnimationFrame(() => {
                document.getElementById(`${idPrefix}-tile-${denomination.id}`)?.focus();
            });
        }
    };

    const recordedOf = (denomination) => recordedValues
        ? Number(recordedValues[denomination.id] || 0)
        : Number(denomination.quantity || 0);

    return (
        <section aria-label={title} className="@container min-w-0">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-slate-50">{title}</h3>
                {manual && (
                    <span className="rounded-full bg-warning-100 px-2 py-0.5 text-xs font-semibold text-warning-800 dark:bg-warning-950/50 dark:text-warning-200">
                        Manual, nominal mengikuti pecahan
                    </span>
                )}
            </div>
            {helper && <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">{helper}</p>}

            <div className="relative mt-2 rounded-[10px] border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-start justify-between gap-3">
                    {onAmountChange ? (
                        <label htmlFor={amountInputId} className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                            Nominal
                        </label>
                    ) : (
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                            Total nominal
                        </p>
                    )}
                    {onReset && total > 0 && (
                        <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                                setSelectedId(null);
                                setInputError("");
                                setStockMessage("");
                                onReset();
                            }}
                            className={`-my-2 min-h-11 px-1 text-[12.5px] font-bold text-danger-600 underline-offset-4 hover:underline ${focusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:text-danger-300`}
                        >
                            {resetLabel}
                        </button>
                    )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-end justify-between gap-2">
                    {onAmountChange ? (
                        <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                            <span aria-hidden="true" className="text-sm font-bold text-slate-500 dark:text-slate-400">Rp</span>
                            <input
                                id={amountInputId}
                                type="text"
                                inputMode="numeric"
                                autoComplete="off"
                                value={amount ? formatNumber(amount) : ""}
                                placeholder="0"
                                disabled={disabled}
                                aria-invalid={Boolean(amountError)}
                                aria-describedby={amountError ? `${amountInputId}-error` : undefined}
                                onChange={(event) => {
                                    const parsed = parseCashInteger(event.target.value, maxAmount ? { max: maxAmount } : {});
                                    onAmountChange(parsed);
                                }}
                                className={`min-w-0 flex-1 border-0 bg-transparent p-0 shadow-none outline-none text-[26px] font-extrabold leading-8 tabular-nums text-slate-900 placeholder:text-slate-400 ${inputFocusClass} disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-50 dark:placeholder:text-slate-500`}
                            />
                        </span>
                    ) : (
                        <p className="text-[26px] font-extrabold leading-8 tabular-nums text-slate-900 dark:text-slate-50">
                            {formatCurrency(total)}
                        </p>
                    )}
                    <span
                        aria-live="polite"
                        className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                            pieces > 0
                                ? "bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900"
                                : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                    >
                        {formatNumber(pieces)} pecahan
                    </span>
                </div>
                {onAmountChange && amountError && (
                    <p id={`${amountInputId}-error`} role="alert" className="mt-1 text-[12.5px] font-medium text-danger-700 dark:text-danger-300">
                        {amountError}
                    </p>
                )}
                {onAmountChange && manual && amount > 0 && (
                    <p role="status" className="mt-1 text-[12.5px] font-medium text-warning-700 dark:text-warning-300">
                        Nominal mengikuti total pecahan manual. Ketik nominal atau tekan chip untuk kembali otomatis.
                    </p>
                )}
                {onAmountChange && quickAmounts.length > 0 && (
                    <>
                        <div role="group" aria-label="Tambah nominal cepat" className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-800 sm:grid-cols-6">
                            {quickAmounts.map((nominal, chipIndex) => (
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
                                    disabled={disabled}
                                    aria-label={`Tambah ${formatCurrency(nominal)} ke nominal`}
                                    onClick={() => onAmountChange({ value: Number(amount || 0) + nominal, error: "" })}
                                    className={`min-h-11 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center text-[12.5px] font-semibold tabular-nums text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${focusClass} disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
                                >
                                    +{formatCurrency(nominal)}
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {sorted.length === 0 ? (
                <p role="alert" className="mt-3 rounded-[9px] border border-warning-200 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                    Pecahan laci belum diatur. Minta manajerial memeriksa master pecahan kas.
                </p>
            ) : (
                <>
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                        <p className="text-[12.5px] font-semibold text-slate-900 dark:text-slate-50">Pilih Pecahan Uang</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Klik untuk tambah</p>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2.5 @min-[620px]:grid-cols-3 @min-[800px]:grid-cols-4">
                        {sorted.map((denomination) => {
                            const tile = denominationTileOf(denomination.value);
                            const quantity = Number(values[denomination.id] || 0);
                            const recorded = recordedOf(denomination);
                            const changed = markChanged && quantity !== recorded;
                            const atStockLimit = limitToStock && quantity >= Number(denomination.quantity || 0);
                            const atMax = quantity >= MAX_DENOMINATION_QUANTITY;
                            const darkText = tile.color !== "#FFFFFF";
                            return (
                                <div
                                    key={denomination.id}
                                    style={{ backgroundColor: tile.backgroundColor, color: tile.color }}
                                    className={`relative min-h-[80px] overflow-hidden rounded-[14px] transition motion-reduce:transition-none ${
                                        quantity > 0
                                            ? "shadow-md ring-2 ring-slate-900 ring-offset-1 ring-offset-white dark:ring-slate-50 dark:ring-offset-slate-900"
                                            : "shadow-xs"
                                    } ${changed ? "outline outline-2 outline-offset-2 outline-warning-500" : ""}`}
                                >
                                    <button
                                        id={`${idPrefix}-tile-${denomination.id}`}
                                        type="button"
                                        disabled={disabled || atStockLimit || atMax}
                                        onClick={() => setQuantity(denomination, quantity + 1)}
                                        aria-label={`Tambah satu pecahan ${formatCurrency(denomination.value)}, sekarang ${formatNumber(quantity)} ${denominationUnitLabel(denomination.value)}${showStock ? `, stok laci ${formatNumber(denomination.quantity)}` : ""}${recordedValues ? `, tercatat ${formatNumber(recorded)}` : ""}${atStockLimit ? ", sudah mencapai stok laci" : ""}`}
                                        className={`absolute inset-0 h-full w-full cursor-pointer text-left transition hover:brightness-105 motion-reduce:transition-none ${focusClass} disabled:cursor-not-allowed`}
                                    />
                                    <span
                                        aria-hidden="true"
                                        className={`pointer-events-none absolute bottom-3 left-2.5 top-3 border-l sm:left-3 border-dashed ${darkText ? "border-slate-900/30" : "border-white/50"}`}
                                    />
                                    {/* Ruang kanan 56px selalu dicadangkan untuk
                                        strip minus agar badge/+1 tidak bergeser
                                        saat strip pertama muncul. */}
                                    <div className="pointer-events-none relative py-2.5 pl-[18px] pr-[64px] sm:pl-[22px] sm:py-3">
                                        <span className="flex items-baseline justify-between gap-2">
                                            <span className="whitespace-nowrap text-[9px] font-bold uppercase leading-3 tracking-[0.04em] sm:text-[10px] sm:tracking-[0.14em] opacity-90">
                                                {tile.name}
                                            </span>
                                            {(showStock || recordedValues) && (
                                                <span className="whitespace-nowrap text-[10px] font-medium leading-3 tabular-nums opacity-85">
                                                    {recordedValues
                                                        ? `Tercatat ${formatNumber(recorded)}`
                                                        : `Stok ${formatNumber(denomination.quantity)}`}
                                                    {changed && ` · ${quantity - recorded > 0 ? "+" : "−"}${formatNumber(Math.abs(quantity - recorded))}`}
                                                </span>
                                            )}
                                        </span>
                                        <span className="block whitespace-nowrap text-xs font-extrabold leading-5 tabular-nums tracking-tight sm:text-[17px] sm:leading-6">
                                            {formatCurrency(denomination.value)}
                                        </span>
                                    </div>
                                    <span className="pointer-events-none absolute bottom-1.5 right-[64px] flex items-center gap-1">
                                        {quantity > 0 ? (
                                            <span className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-extrabold tabular-nums text-white shadow-sm dark:bg-slate-50 dark:text-slate-900">
                                                ×{formatNumber(quantity)}
                                            </span>
                                        ) : (
                                            <span aria-hidden="true" className="h-6 min-w-[34px]" />
                                        )}
                                        <span aria-hidden="true" className={`inline-flex h-6 items-center rounded-full px-1.5 text-xs font-extrabold leading-none shadow-sm ring-1 ${darkText ? "bg-slate-900 text-white ring-slate-900/20" : "bg-white text-slate-900 ring-slate-900/10"}`}>
                                            +1
                                        </span>
                                    </span>

                                    {quantity > 0 && (
                                        <button
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => {
                                                setSelectedId(denomination.id);
                                                setInputError("");
                                            }}
                                            aria-label={`Koreksi jumlah pecahan ${formatCurrency(denomination.value)}, sekarang ${formatNumber(quantity)}`}
                                            aria-pressed={selectedId === denomination.id}
                                            className={`absolute bottom-0 right-[96px] z-10 h-11 min-w-[46px] rounded-full text-transparent transition motion-reduce:transition-none ${focusClass} disabled:cursor-not-allowed`}
                                        >
                                            ×{formatNumber(quantity)}
                                        </button>
                                    )}
                                    {quantity > 0 && (
                                        <button
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => setQuantity(denomination, quantity - 1)}
                                            aria-label={`Kurangi satu pecahan ${formatCurrency(denomination.value)}`}
                                            style={{ backgroundColor: tile.minusBackgroundColor, color: tile.minusColor }}
                                            className={`absolute bottom-0 right-0 top-0 z-10 flex w-14 items-center justify-center rounded-r-[14px] border-l border-slate-900/20 transition hover:brightness-110 motion-reduce:transition-none ${focusClass} disabled:cursor-not-allowed disabled:opacity-50`}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="block h-[6px] w-6 rounded-full bg-current"
                                            />
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {chosen.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Ringkasan pecahan terpilih">
                            {chosen.map((denomination) => {
                                const tile = denominationTileOf(denomination.value);
                                return (
                                    <button
                                        key={denomination.id}
                                        type="button"
                                        disabled={disabled}
                                        onClick={() => {
                                            setSelectedId(denomination.id);
                                            setInputError("");
                                        }}
                                        aria-label={`Koreksi ${formatNumber(values[denomination.id])} pecahan ${formatCurrency(denomination.value)}`}
                                        aria-pressed={selectedId === denomination.id}
                                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-bold tabular-nums transition motion-reduce:transition-none ${focusClass} disabled:cursor-not-allowed disabled:opacity-50 ${
                                            selectedId === denomination.id
                                                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-50 dark:bg-slate-50 dark:text-slate-900"
                                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                        }`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            style={{ backgroundColor: tile.backgroundColor }}
                                            className="h-2.5 w-2.5 rounded-full border border-slate-900/15 dark:border-white/25"
                                        />
                                        {formatNumber(values[denomination.id])}× {denominationShortLabel(denomination.value)}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {selected && showCorrection && (
                        <div className="mt-3 rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                <div className="min-w-[120px] flex-1">
                                    <label htmlFor={`${idPrefix}-correction`} className="block text-[12.5px] font-bold tabular-nums text-slate-900 dark:text-slate-50">
                                        Koreksi {formatCurrency(selected.value)}
                                    </label>
                                    <p className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
                                        {recordedValues
                                            ? `Tercatat ${formatNumber(recordedOf(selected))} · hitung ${formatNumber(values[selected.id] || 0)}`
                                            : showStock
                                              ? `Stok laci ${formatNumber(selected.quantity)} ${denominationUnitLabel(selected.value)}`
                                              : denominationUnitLabel(selected.value)}
                                        {" · "}subtotal {formatCurrency(selected.value * Number(values[selected.id] || 0))}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={disabled || Number(values[selected.id] || 0) <= 0}
                                        onClick={() => setQuantity(selected, Number(values[selected.id] || 0) - 1)}
                                        aria-label={`Kurangi pecahan ${formatCurrency(selected.value)}`}
                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${focusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
                                    >
                                        <IconMinus size={16} aria-hidden="true" />
                                    </button>
                                    <input
                                        id={`${idPrefix}-correction`}
                                        type="text"
                                        inputMode="numeric"
                                        disabled={disabled}
                                        value={Number(values[selected.id] || 0) === 0 ? "" : formatNumber(values[selected.id])}
                                        placeholder="0"
                                        onChange={(event) => setQuantity(selected, event.target.value)}
                                        aria-invalid={Boolean(inputError)}
                                        aria-describedby={inputError ? `${idPrefix}-correction-error` : undefined}
                                        className={`h-11 w-20 flex-none rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-bold tabular-nums text-slate-900 shadow-xs ${inputFocusClass} disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50`}
                                    />
                                    <button
                                        type="button"
                                        disabled={disabled || (limitToStock && Number(values[selected.id] || 0) >= Number(selected.quantity || 0))}
                                        onClick={() => setQuantity(selected, Number(values[selected.id] || 0) + 1)}
                                        aria-label={`Tambah pecahan ${formatCurrency(selected.value)}`}
                                        className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition motion-reduce:transition-none hover:bg-slate-100 ${focusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
                                    >
                                        <IconPlus size={16} aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={disabled || Number(values[selected.id] || 0) <= 0}
                                        onClick={() => setQuantity(selected, 0)}
                                        className={`min-h-11 px-2 text-[12.5px] font-bold text-slate-600 underline-offset-4 transition motion-reduce:transition-none hover:underline ${focusClass} disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300`}
                                    >
                                        Kosongkan
                                    </button>
                                </div>
                            </div>
                            {inputError && (
                                <p id={`${idPrefix}-correction-error`} role="alert" className="mt-1.5 text-xs font-medium text-danger-700 dark:text-danger-300">
                                    {inputError}
                                </p>
                            )}
                        </div>
                    )}
                    {stockMessage && (
                        <p role="status" className="mt-2 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                            {stockMessage}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}
