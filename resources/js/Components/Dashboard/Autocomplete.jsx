import React, { useState, useRef, useEffect } from 'react';
import { IconChevronDown, IconPlus, IconSearch, IconX } from '@tabler/icons-react';

export default function Autocomplete({
    label,
    value,
    onChange,
    options = [],
    displayField = 'name',
    searchFields = ['name'],
    placeholder = 'Ketik untuk mencari...',
    onCreateNew,
    createLabel = 'Buat Baru',
    errors,
    required = false,
    disabled = false,
    getOptionDisabled = null,
    renderOption = null,
    inputClassName = '',
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const wrapperRef = useRef(null);
    const inputRef = useRef(null);

    // Get selected option display text
    const selectedOption = options.find(opt => opt.id === value);
    const displayText = selectedOption
        ? (typeof displayField === 'function' ? displayField(selectedOption) : selectedOption[displayField])
        : '';

    // Filter options based on search term
    const filteredOptions = searchTerm
        ? options.filter(option => {
            const searchLower = searchTerm.toLowerCase();
            return searchFields.some(field => {
                const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], option);
                return fieldValue?.toString().toLowerCase().includes(searchLower);
            });
        })
        : options;

    // Handle click outside
    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
                setSearchTerm('');
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Handle keyboard navigation
    const handleKeyDown = (e) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter') {
                setIsOpen(true);
                e.preventDefault();
            }
            return;
        }

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setHighlightedIndex(prev =>
                    prev < filteredOptions.length - 1 ? prev + 1 : prev
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightedIndex(prev => prev > 0 ? prev - 1 : 0);
                break;
            case 'Enter':
                e.preventDefault();
                if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
                    handleSelect(filteredOptions[highlightedIndex]);
                }
                break;
            case 'Escape':
                setIsOpen(false);
                setSearchTerm('');
                break;
        }
    };

    const handleSelect = (option) => {
        // Check if option is disabled
        if (getOptionDisabled && getOptionDisabled(option)) {
            return;
        }
        onChange(option.id);
        setIsOpen(false);
        setSearchTerm('');
        setHighlightedIndex(-1);
    };

    const handleClear = () => {
        onChange('');
        setSearchTerm('');
        inputRef.current?.focus();
    };

    const handleCreateNew = () => {
        if (onCreateNew) {
            onCreateNew(searchTerm);
            setIsOpen(false);
            setSearchTerm('');
        }
    };

    return (
        <div className="relative z-50" ref={wrapperRef}>
            {label && (
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {label} {required && <span className="text-danger-600 dark:text-danger-400">*</span>}
                </label>
            )}

            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={isOpen ? searchTerm : (displayText || '')}
                    onChange={(e) => {
                        setSearchTerm(e.target.value);
                        if (!isOpen) setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled}
                    className={`block w-full rounded-lg border ${
                        errors ? 'border-danger-500' : 'border-slate-300 dark:border-slate-700'
                    } h-11 bg-white px-3.5 pr-20 text-sm text-slate-900 placeholder-slate-500 shadow-xs transition-colors focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/25 disabled:opacity-50 dark:bg-slate-950 dark:text-slate-50 ${inputClassName}`}
                />

                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-1">
                    {value && !disabled && (
                        <button aria-label="Hapus pilihan"
                            type="button"
                            onClick={handleClear}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                            <IconX size={16} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsOpen(!isOpen)}
                        disabled={disabled}
                        className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                        <IconChevronDown size={16} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                </div>
            </div>

            {errors && <p className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors}</p>}

            {/* Dropdown */}
            {isOpen && (
                <div className="absolute z-50 mt-1.5 max-h-60 w-full overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-800 dark:bg-slate-900">
                    {filteredOptions.length > 0 ? (
                        <div className="py-1">
                            {filteredOptions.map((option, index) => {
                                const isDisabled = getOptionDisabled ? getOptionDisabled(option) : false;
                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        onClick={() => handleSelect(option)}
                                        disabled={isDisabled}
                                        className={`w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${
                                            isDisabled
                                                ? 'cursor-not-allowed opacity-60 bg-slate-50 dark:bg-slate-950'
                                                : index === highlightedIndex
                                                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-50'
                                                : value === option.id
                                                ? 'bg-slate-100 font-medium text-slate-900 dark:bg-slate-800 dark:text-slate-50'
                                                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        {renderOption ? (
                                            renderOption(option, isDisabled)
                                        ) : (
                                            typeof displayField === 'function'
                                                ? displayField(option)
                                                : option[displayField]
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-2">
                                <IconSearch size={16} />
                                <span>Tidak ditemukan</span>
                            </div>
                        </div>
                    )}

                    {/* Create New Button */}
                    {onCreateNew && searchTerm && (
                        <div className="border-t border-slate-200 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={handleCreateNew}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-primary-600 transition-colors hover:bg-primary-50 dark:text-primary-400 dark:hover:bg-primary-950/40"
                            >
                                <IconPlus size={16} />
                                <span>{createLabel}: "{searchTerm}"</span>
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
