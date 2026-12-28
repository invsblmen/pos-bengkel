import React, { useState, useRef, useEffect } from "react";
import {
    IconCar,
    IconSearch,
    IconCheck,
    IconChevronDown,
    IconEye,
    IconX,
} from "@tabler/icons-react";
import QuickCreateVehicleModal from "@/Components/Dashboard/QuickCreateVehicleModal";
import { compactPlate } from "@/Utils/plate";

export default function VehicleSelect({
    vehicles = [],
    customers = [],
    selected,
    onSelect,
    onClear,
    placeholder = "Pilih kendaraan...",
    error,
    label,
    getOptionDisabled,
    renderOption,
    onVehicleAdded,
    clearButtonPlacement = "inline",
    onViewDetails,
    onSearch,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [showAddModal, setShowAddModal] = useState(false);
    const containerRef = useRef(null);
    const inputRef = useRef(null);
    const [remote, setRemote] = useState(null);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const searchSeq = useRef(0);

    // Pencarian server berbatas bila onSearch diberikan; tanpa itu
    // saringan lokal lama tetap jalan untuk pemakai lain.
    useEffect(() => {
        if (!onSearch || !isOpen) return undefined;
        const keyword = search.trim();
        if (keyword.length < 2) {
            setRemote(null); setSearching(false); setSearchError('');
            return undefined;
        }
        const seq = ++searchSeq.current;
        const timer = window.setTimeout(async () => {
            setSearching(true); setSearchError('');
            try {
                const results = await onSearch(keyword);
                if (seq === searchSeq.current) setRemote(Array.isArray(results) ? results : []);
            } catch {
                if (seq === searchSeq.current) { setRemote([]); setSearchError('Pencarian gagal. Coba lagi.'); }
            } finally {
                if (seq === searchSeq.current) setSearching(false);
            }
        }, 300);
        return () => window.clearTimeout(timer);
    }, [search, isOpen, onSearch]);

    // Filter vehicles by search
    const filteredVehicles = onSearch ? (remote || []) : vehicles.filter(
        (vehicle) =>
            compactPlate(vehicle.plate_number).includes(compactPlate(search)) && compactPlate(search) !== "" ||
            (vehicle.brand || "").toLowerCase().includes(search.toLowerCase()) ||
            (vehicle.model || "").toLowerCase().includes(search.toLowerCase())
    );

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () =>
            document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Focus search on open
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    const handleSelect = (vehicle) => {
        onSelect(vehicle.id);
        setIsOpen(false);
        setSearch("");
    };

    const handleAddVehicleSuccess = (newVehicle) => {
        setShowAddModal(false);
        onSelect(newVehicle.id);
        onVehicleAdded?.(newVehicle);
    };

    return (
        <>
            <div ref={containerRef} className="relative">
                {/* Label */}
                {label && (
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                        {label}
                    </label>
                )}

                {/* Select Button with Add */}
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setIsOpen(!isOpen)}
                        className={`
                            flex-1 h-12 px-4 rounded-lg text-left
                            flex items-center gap-3
                            border-2 transition-colors duration-200
                            ${
                                isOpen
                                    ? "border-primary-500 ring-4 ring-primary-500/20"
                                    : error
                                    ? "border-danger-500"
                                    : "border-slate-200 dark:border-slate-700"
                            }
                            bg-white dark:bg-slate-900
                        `}
                    >
                        <div
                            className={`
                            w-8 h-8 rounded-lg flex items-center justify-center shrink-0
                            ${
                                selected
                                    ? "bg-primary-100 dark:bg-primary-900/50"
                                    : "bg-slate-100 dark:bg-slate-800"
                            }
                        `}
                        >
                            <IconCar
                                size={18}
                                className={
                                    selected
                                        ? "text-primary-600 dark:text-primary-400"
                                        : "text-slate-400"
                                }
                            />
                        </div>
                        <div className="flex-1 min-w-0">
                            {selected ? (
                                <>
                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                        {selected.formatted_plate_number || selected.plate_number}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                        {selected.brand} {selected.model}
                                    </p>
                                </>
                            ) : (
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {placeholder}
                                </p>
                            )}
                        </div>
                        <IconChevronDown
                            size={18}
                            className={`text-slate-400 transition-transform ${
                                isOpen ? "rotate-180" : ""
                            }`}
                        />
                    </button>

                    {selected && (onViewDetails || onClear) && clearButtonPlacement === "inline" && (
                        <div className="flex items-center gap-2">
                            {onViewDetails && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onViewDetails(selected);
                                    }}
                                    className="h-12 px-3 rounded-lg border-2 border-slate-200 dark:border-slate-700
                                        text-slate-500 hover:bg-slate-50 hover:border-slate-300 hover:text-slate-700
                                        dark:hover:bg-slate-800 dark:hover:border-slate-600 dark:hover:text-slate-300
                                        flex items-center gap-2 transition-colors"
                                    title="Lihat detail kendaraan"
                                >
                                    <IconEye size={18} />
                                    <span className="text-xs font-medium">Detail</span>
                                </button>
                            )}
                            {onClear && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onClear();
                                    }}
                                    className="h-12 px-3 rounded-lg border-2 border-slate-200 dark:border-slate-700
                                        text-slate-500 hover:bg-danger-50 hover:border-danger-300 hover:text-danger-600 dark:text-danger-400
                                        dark:hover:bg-danger-950/30 dark:hover:border-danger-700 dark:hover:text-danger-600
                                        flex items-center gap-2 transition-colors"
                                    title="Batalkan pilihan kendaraan"
                                >
                                    <IconX size={18} />
                                    <span className="text-xs font-medium">Batalkan pilihan</span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* Add Vehicle Button */}
                    <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="h-12 w-12 rounded-lg border-2 border-dashed border-primary-300 dark:border-primary-700
                            text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-950/30
                            flex items-center justify-center transition-colors"
                        title="Tambah kendaraan baru"
                    >
                        <IconCar size={20} />
                    </button>
                </div>

                {selected && (onViewDetails || onClear) && clearButtonPlacement === "below" && (
                    <div className="mt-2 flex items-center gap-2">
                        {onViewDetails && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onViewDetails(selected);
                                }}
                                className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-700 dark:hover:text-slate-300"
                                title="Lihat detail kendaraan"
                            >
                                <IconEye size={14} />
                                <span>Detail</span>
                            </button>
                        )}
                        {onClear && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onClear();
                                }}
                                className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs font-medium text-slate-500 transition-colors hover:text-danger-600"
                                title="Batalkan pilihan kendaraan"
                            >
                                <IconX size={14} />
                                <span>Batalkan pilihan</span>
                            </button>
                        )}
                    </div>
                )}

                {/* Error Message */}
                {error && (
                    <p className="mt-1 text-xs text-danger-600 dark:text-danger-400">{error}</p>
                )}

                {/* Dropdown */}
                {isOpen && (
                    <div className="absolute top-full left-0 right-0 mt-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 animate-slide-up overflow-hidden">
                        {/* Search */}
                        <div className="p-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="relative">
                                <IconSearch
                                    size={18}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    ref={inputRef}
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(/^[A-Za-z]{1,2}\d/.test(e.target.value.trim()) ? e.target.value.toUpperCase() : e.target.value)}
                                    placeholder="Cari plat/brand/model..."
                                    className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                                />
                            </div>
                        </div>

                        {/* Vehicle List */}
                        <div className="max-h-60 overflow-y-auto scrollbar-thin">
                            {onSearch && search.trim().length < 2 ? (
                                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Ketik minimal 2 karakter untuk mencari kendaraan.</p>
                            ) : searching ? (
                                <p role="status" className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Mencari kendaraan...</p>
                            ) : searchError ? (
                                <p role="alert" className="px-4 py-8 text-center text-sm text-danger-600 dark:text-danger-400">{searchError}</p>
                            ) : filteredVehicles.length > 0 ? (
                                <ul>
                                    {filteredVehicles.map((vehicle) => {
                                        const isDisabled = getOptionDisabled?.(vehicle) || false;
                                        return (
                                            <li key={vehicle.id}>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        !isDisabled && handleSelect(vehicle)
                                                    }
                                                    disabled={isDisabled}
                                                    className={`
                                                        w-full flex items-center gap-3 px-4 py-3 text-left
                                                        transition-colors
                                                        ${
                                                            isDisabled
                                                                ? "opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-800"
                                                                : selected?.id === vehicle.id
                                                                ? "bg-primary-50 dark:bg-primary-950/30"
                                                                : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                                        }
                                                    `}
                                                >
                                                    <div
                                                        className={`
                                                        w-9 h-9 rounded-lg flex items-center justify-center shrink-0
                                                        ${
                                                            selected?.id === vehicle.id
                                                                ? "bg-primary-500 text-white"
                                                                : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                                        }
                                                    `}
                                                    >
                                                        {selected?.id === vehicle.id ? (
                                                            <IconCheck size={16} />
                                                        ) : (
                                                            <IconCar size={16} />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        {renderOption ? (
                                                            renderOption(vehicle, isDisabled)
                                                        ) : (
                                                            <>
                                                                <p className={`text-sm font-medium truncate ${
                                                                    isDisabled
                                                                        ? "text-slate-500 dark:text-slate-400"
                                                                        : "text-slate-800 dark:text-slate-200"
                                                                }`}>
                                                                    {vehicle.formatted_plate_number || vehicle.plate_number}
                                                                </p>
                                                                <p className={`text-xs truncate ${
                                                                    isDisabled
                                                                        ? "text-slate-500 dark:text-slate-400"
                                                                        : "text-slate-500 dark:text-slate-400"
                                                                }`}>
                                                                    {vehicle.brand} {vehicle.model} • {vehicle.year}
                                                                </p>
                                                            </>
                                                        )}
                                                    </div>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : (
                                <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                                    <IconCar
                                        size={24}
                                        className="mx-auto mb-2 opacity-50"
                                    />
                                    <p className="text-sm">
                                        Kendaraan tidak ditemukan
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsOpen(false);
                                            setShowAddModal(true);
                                        }}
                                        className="mt-2 text-sm text-primary-500 hover:text-primary-600 font-medium"
                                    >
                                        + Tambah kendaraan baru
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Add Vehicle Modal */}
            <QuickCreateVehicleModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                customers={customers}
                onSuccess={handleAddVehicleSuccess}
            />
        </>
    );
}
