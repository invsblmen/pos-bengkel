import React from "react";
import { formatCurrency } from "@/Utils/format";
import { toDisplayDate } from "@/Utils/datetime";

/**
 * Penanda baris mekanik yang sebagian ordernya data lama tanpa
 * snapshot gaji: angkanya estimasi dari master saat ini.
 */
export function EstimasiLamaBadge({ mechanic }) {
    if (!mechanic.estimasi_lama) {
        return null;
    }

    return (
        <span className="mt-1 inline-flex items-center rounded-full border border-warning-300 bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
            Estimasi data lama: {mechanic.legacy_orders} dari {mechanic.total_orders} order tanpa snapshot
        </span>
    );
}

/**
 * Tarif per jam yang benar-benar dipakai menghitung upah menit
 * standar, dikelompokkan per tarif snapshot. Entri estimasi adalah
 * tarif master saat ini untuk order lama tanpa snapshot.
 */
export function TarifSnapshotList({ rateSnapshots = [] }) {
    if (rateSnapshots.length === 0) {
        return <span className="text-slate-500 dark:text-slate-400">-</span>;
    }

    return (
        <span className="inline-flex flex-col items-end gap-0.5">
            {rateSnapshots.map((group) => (
                <span key={`${group.rate}-${group.estimasi ? "estimasi" : "snapshot"}`} className="whitespace-nowrap">
                    {formatCurrency(group.rate)}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                        {" "}({group.minutes} menit{group.estimasi ? ", estimasi tarif kini" : ""})
                    </span>
                </span>
            ))}
        </span>
    );
}

function formatPercent(value) {
    return `${Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

/**
 * Rincian per order di bawah baris mekanik: menit standar, tarif,
 * upah menit, dan insentif per jasa beserta basis persennya, agar
 * total baris bisa diperiksa satu per satu.
 */
export function MechanicOrderBreakdown({ mechanic, orders: deferredOrders, colSpan }) {
    const orders = deferredOrders ?? mechanic.orders ?? null;

    return (
        <tr className="bg-slate-50/70 dark:bg-slate-900/40">
            <td colSpan={colSpan} className="px-4 py-3">
                {orders === null ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Memuat rincian order...</p>
                ) : orders.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tidak ada order siap diambil/selesai pada periode ini.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {orders.map((order) => (
                            <div key={order.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
                                    <span className="font-semibold text-slate-800 dark:text-slate-100">{order.order_number}</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Siap diambil {toDisplayDate(order.recognized_at)}
                                    </span>
                                    {order.estimasi_lama && (
                                        <span className="rounded-full border border-warning-300 bg-warning-50 px-2 py-0.5 font-medium text-warning-800 dark:border-warning-800 dark:bg-warning-950/40 dark:text-warning-200">
                                            Estimasi data lama
                                        </span>
                                    )}
                                    <span className="ml-auto tabular-nums text-slate-600 dark:text-slate-300">
                                        {order.standard_minutes} menit standar
                                        {order.rate_per_hour !== null && order.rate_per_hour !== undefined
                                            ? ` x ${formatCurrency(order.rate_per_hour)}/jam`
                                            : ""}
                                        {" = "}
                                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                                            {formatCurrency(order.base_salary)}
                                        </span>
                                    </span>
                                </div>
                                {order.services.length > 0 && (
                                    <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
                                        {order.services.map((service, index) => (
                                            <li key={index} className="flex flex-wrap items-baseline gap-x-2 text-slate-600 dark:text-slate-300">
                                                <span className="font-medium text-slate-700 dark:text-slate-200">{service.title}</span>
                                                <span>{service.standard_minutes} menit</span>
                                                <span className="tabular-nums">nilai jasa {formatCurrency(service.final_amount)}</span>
                                                <span className="ml-auto tabular-nums">
                                                    Insentif {formatPercent(service.incentive_percentage)}
                                                    {" "}({service.incentive_basis_label})
                                                    {" = "}
                                                    <span className="font-semibold text-success-700 dark:text-success-300">
                                                        {formatCurrency(service.incentive_amount)}
                                                    </span>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </td>
        </tr>
    );
}
