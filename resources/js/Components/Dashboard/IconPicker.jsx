import React, { useState } from 'react';

const availableIcons = [
    { emoji: '🔧', name: 'Wrench' },
    { emoji: '🔩', name: 'Bolt' },
    { emoji: '⚙️', name: 'Gear' },
    { emoji: '🛠️', name: 'Tools' },
    { emoji: '🔨', name: 'Hammer' },
    { emoji: '🪛', name: 'Screwdriver' },
    { emoji: '⚡', name: 'Electric' },
    { emoji: '🔋', name: 'Battery' },
    { emoji: '💡', name: 'Bulb' },
    { emoji: '🛞', name: 'Wheel' },
    { emoji: '🚗', name: 'Car' },
    { emoji: '🏍️', name: 'Motorcycle' },
    { emoji: '🔌', name: 'Plug' },
    { emoji: '📦', name: 'Box' },
    { emoji: '🧰', name: 'Toolbox' },
    { emoji: '🪚', name: 'Saw' },
    { emoji: '🔪', name: 'Knife' },
    { emoji: '✂️', name: 'Scissors' },
    { emoji: '🖇️', name: 'Paperclip' },
    { emoji: '📌', name: 'Pin' },
    { emoji: '📍', name: 'Location' },
    { emoji: '🎨', name: 'Paint' },
    { emoji: '🖌️', name: 'Brush' },
    { emoji: '🧲', name: 'Magnet' },
    { emoji: '⛽', name: 'Fuel' },
    { emoji: '🛢️', name: 'Oil' },
    { emoji: '💧', name: 'Drop' },
    { emoji: '🔥', name: 'Fire' },
    { emoji: '❄️', name: 'Cold' },
    { emoji: '🌡️', name: 'Temperature' },
    { emoji: '📡', name: 'Antenna' },
    { emoji: '🎚️', name: 'Control' },
    { emoji: '🎛️', name: 'Panel' },
    { emoji: '⏱️', name: 'Timer' },
    { emoji: '⏰', name: 'Clock' },
    { emoji: '🔒', name: 'Lock' },
    { emoji: '🔓', name: 'Unlock' },
    { emoji: '🔑', name: 'Key' },
    { emoji: '🧪', name: 'Lab' },
    { emoji: '🧬', name: 'DNA' },
    { emoji: '💎', name: 'Gem' },
    { emoji: '🔮', name: 'Crystal' },
    { emoji: '🪙', name: 'Coin' },
    { emoji: '💰', name: 'Money' },
    { emoji: '🏆', name: 'Trophy' },
    { emoji: '🎯', name: 'Target' },
    { emoji: '📊', name: 'Chart' },
    { emoji: '📈', name: 'Graph' },
];

export default function IconPicker({ label, value, onChange, errors }) {
    const [isOpen, setIsOpen] = useState(false);

    const handleSelect = (emoji) => {
        onChange(emoji);
        setIsOpen(false);
    };

    return (
        <div>
            {label && (
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    {label}
                </label>
            )}

            <div className="relative">
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    className={`w-full flex items-center justify-between px-4 py-2 border rounded-lg bg-white dark:bg-slate-700 text-left focus:outline-hidden focus:ring-2 focus:ring-primary-500 ${
                        errors ? 'border-danger-500' : 'border-slate-300 dark:border-slate-600'
                    }`}
                >
                    <span className="flex items-center gap-3">
                        {value ? (
                            <>
                                <span className="text-3xl">{value}</span>
                                <span className="text-slate-700 dark:text-slate-300">Icon dipilih</span>
                            </>
                        ) : (
                            <span className="text-slate-500 dark:text-slate-400">Pilih icon...</span>
                        )}
                    </span>
                    <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                </button>

                {isOpen && (
                    <>
                        <div
                            className="fixed inset-0 z-10"
                            onClick={() => setIsOpen(false)}
                        />
                        <div className="absolute z-20 mt-2 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg shadow-lg max-h-80 overflow-y-auto">
                            <div className="p-3">
                                <div className="grid grid-cols-8 gap-2">
                                    {availableIcons.map((icon, index) => (
                                        <button
                                            key={index}
                                            type="button"
                                            onClick={() => handleSelect(icon.emoji)}
                                            className={`p-3 text-2xl hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors ${
                                                value === icon.emoji ? 'bg-primary-100 dark:bg-primary-900 ring-2 ring-primary-500' : ''
                                            }`}
                                            title={icon.name}
                                        >
                                            {icon.emoji}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {value && (
                                <div className="border-t border-slate-200 dark:border-slate-700 p-3">
                                    <button
                                        type="button"
                                        onClick={() => handleSelect('')}
                                        className="text-sm text-danger-600 dark:text-danger-400 hover:text-danger-700 dark:hover:text-danger-300"
                                    >
                                        Hapus icon
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {errors && (
                <p className="mt-1 text-sm text-danger-600 dark:text-danger-400">{errors}</p>
            )}
        </div>
    );
}
