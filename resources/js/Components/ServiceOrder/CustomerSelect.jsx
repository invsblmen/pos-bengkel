import React, { useState, useRef, useEffect } from "react";
import {
    IconUser,
    IconSearch,
    IconCheck,
    IconChevronDown,
    IconEye,
    IconUserPlus,
    IconX,
} from "@tabler/icons-react";
import AddCustomerModal from "@/Components/POS/AddCustomerModal";

export default function CustomerSelect({
    customers = [],
    selected,
    onSelect,
    onClear,
    placeholder = "Pilih pelanggan...",
    error,
    label,
    onCustomerAdded,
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

    // Filter customers by search
    const filteredCustomers = onSearch ? (remote || []) : customers.filter(
        (customer) =>
            customer.name?.toLowerCase().includes(search.toLowerCase()) ||
            (typeof customer.phone === 'string' && customer.phone.toLowerCase().includes(search.toLowerCase()))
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

    const handleSelect = (customer) => {
        onSelect(customer);
        setIsOpen(false);
        setSearch("");
    };

    const handleAddCustomerSuccess = (newCustomer) => {
        setShowAddModal(false);
        onSelect(newCustomer);  // Pass the customer object
        onCustomerAdded?.(newCustomer);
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

                {/* Select Button with Clear and Add */}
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
                            <IconUser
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
                                        {selected.name}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                        {selected.phone || selected.email || "-"}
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

                    {/* Clear Customer Button - inline */}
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
                                    title="Lihat detail pelanggan"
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
                                    title="Batalkan pilihan pelanggan"
                                >
                                    <IconX size={20} />
                                    <span className="text-xs font-medium">Batalkan pilihan</span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* Add Customer Button */}
                    <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="h-12 w-12 rounded-lg border-2 border-dashed border-primary-300 dark:border-primary-700
                            text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-950/30
                            flex items-center justify-center transition-colors"
                        title="Tambah pelanggan baru"
                    >
                        <IconUserPlus size={20} />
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
                                title="Lihat detail pelanggan"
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
                                title="Batalkan pilihan pelanggan"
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
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari nama, telepon, atau email..."
                                    className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors"
                                />
                            </div>
                        </div>

                        {/* Customer List */}
                        <div className="max-h-60 overflow-y-auto scrollbar-thin">
                            {onSearch && search.trim().length < 2 ? (
                                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Ketik minimal 2 karakter untuk mencari pelanggan.</p>
                            ) : searching ? (
                                <p role="status" className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Mencari pelanggan...</p>
                            ) : searchError ? (
                                <p role="alert" className="px-4 py-8 text-center text-sm text-danger-600 dark:text-danger-400">{searchError}</p>
                            ) : filteredCustomers.length > 0 ? (
                                <ul>
                                    {filteredCustomers.map((customer) => (
                                        <li key={customer.id}>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleSelect(customer)
                                                }
                                                className={`
                                                    w-full flex items-center gap-3 px-4 py-3 text-left
                                                    transition-colors
                                                    ${
                                                        selected?.id ===
                                                        customer.id
                                                            ? "bg-primary-50 dark:bg-primary-950/30"
                                                            : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                                    }
                                                `}
                                            >
                                                <div
                                                    className={`
                                                    w-9 h-9 rounded-lg flex items-center justify-center shrink-0
                                                    ${
                                                        selected?.id ===
                                                        customer.id
                                                            ? "bg-primary-500 text-white"
                                                            : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                                    }
                                                `}
                                                >
                                                    {selected?.id ===
                                                    customer.id ? (
                                                        <IconCheck size={16} />
                                                    ) : (
                                                        <span className="text-sm font-medium">
                                                            {customer.name
                                                                .charAt(0)
                                                                .toUpperCase()}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                                        {customer.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                                        {customer.phone ||
                                                            customer.email ||
                                                            "-"}
                                                    </p>
                                                </div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                                    <IconUser
                                        size={24}
                                        className="mx-auto mb-2 opacity-50"
                                    />
                                    <p className="text-sm">
                                        Pelanggan tidak ditemukan
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsOpen(false);
                                            setShowAddModal(true);
                                        }}
                                        className="mt-2 text-sm text-primary-500 hover:text-primary-600 font-medium"
                                    >
                                        + Tambah pelanggan baru
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Add Customer Modal */}
            <AddCustomerModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onSuccess={handleAddCustomerSuccess}
            />
        </>
    );
}
