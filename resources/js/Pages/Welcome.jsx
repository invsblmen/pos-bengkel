import { Head, Link } from "@inertiajs/react";
import {
    IconArrowRight,
    IconBrandGithub,
    IconBrandWhatsapp,
    IconCalendarEvent,
    IconChartBar,
    IconCheck,
    IconClipboardList,
    IconPackage,
    IconReceipt,
    IconShieldLock,
    IconShoppingCart,
    IconTools,
    IconWallet,
} from "@tabler/icons-react";

const features = [
    {
        icon: IconClipboardList,
        title: "Service Order & PKB",
        desc: "Penerimaan kendaraan sampai selesai dalam satu alur, termasuk wizard PKB sembilan langkah yang terhubung ke SDMS dealer.",
        points: ["Wizard PKB terhubung SDMS", "Estimasi jasa dan part", "Status pengerjaan terpantau"],
    },
    {
        icon: IconPackage,
        title: "Sparepart & Stok FIFO",
        desc: "Stok part tercatat per batch pembelian, harga pokok mengikuti urutan masuk, dan stok menipis terlihat sebelum kehabisan.",
        points: ["Costing FIFO per batch", "Peringatan stok menipis", "Riwayat keluar masuk part"],
    },
    {
        icon: IconShoppingCart,
        title: "Penjualan & Pre-order Part",
        desc: "Penjualan part di kasir, pre-order dengan uang muka, dan pesanan yang menunggu stok terpenuhi otomatis saat barang datang.",
        points: ["Pre-order menunggu stok", "Reservasi stok otomatis", "Struk termal dan invoice"],
    },
    {
        icon: IconCalendarEvent,
        title: "Appointment & Antrean",
        desc: "Jadwal servis pelanggan tercatat rapi, antrean harian jelas, dan kapasitas mekanik tidak lagi ditebak-tebak.",
        points: ["Kalender appointment", "Antrean per hari", "Pengingat jadwal servis"],
    },
    {
        icon: IconBrandWhatsapp,
        title: "Notifikasi WhatsApp",
        desc: "Terhubung ke WhatsApp lewat GOWA: pelanggan dikabari saat pesanan part siap diambil, tanpa chat manual satu per satu.",
        points: ["Pesanan siap langsung terkirim", "Cek nomor pelanggan", "Log dan antrean pesan"],
    },
    {
        icon: IconChartBar,
        title: "Kas & Laporan",
        desc: "Pendapatan service dan part, laba penjualan, gaji mekanik, sampai laporan keuangan harian dalam satu tempat.",
        points: ["Laporan pendapatan dan laba", "Penggajian mekanik", "Ekspor laporan"],
    },
];

const workflow = [
    {
        step: "01",
        title: "Pelanggan datang",
        desc: "Appointment atau datang langsung, data pelanggan dan kendaraan tercatat beserta riwayat servisnya.",
    },
    {
        step: "02",
        title: "PKB dan estimasi",
        desc: "Keluhan, jasa, dan part disusun jadi PKB dengan estimasi biaya yang jelas sebelum pengerjaan dimulai.",
    },
    {
        step: "03",
        title: "Pengerjaan terpantau",
        desc: "Status order bergerak dari antre, dikerjakan, sampai selesai. Stok part terpotong otomatis mengikuti FIFO.",
    },
    {
        step: "04",
        title: "Bayar dan dikabari",
        desc: "Pembayaran tercatat di kas, struk tercetak, dan pelanggan menerima kabar lewat WhatsApp.",
    },
];

const modules = [
    "Service Order",
    "Wizard PKB SDMS",
    "Sparepart & Stok FIFO",
    "Pre-order Part",
    "Appointment",
    "Kas & Laporan",
    "Notifikasi WhatsApp",
    "Role & Permission",
];

const techStack = ["Laravel 13", "React 19", "Inertia 3", "Tailwind CSS 3", "MySQL", "Tabler Icons"];

const previewRows = [
    ["Budi Santoso", "Beat Deluxe · Servis berkala", "Selesai", "bg-success-50 text-success-700 border-success-200 dark:bg-success-950/40 dark:text-success-400 dark:border-success-900"],
    ["Sari Wulandari", "Vario 160 · Kampas rem", "Proses", "bg-warning-50 text-warning-700 border-warning-200 dark:bg-warning-950/40 dark:text-warning-400 dark:border-warning-900"],
    ["Agus Prasetyo", "PCX 160 · Klaim KPB 2", "Menunggu", "bg-danger-50 text-danger-700 border-danger-200 dark:bg-danger-950/40 dark:text-danger-400 dark:border-danger-900"],
];

export default function Welcome() {
    return (
        <>
            <Head title="pos-bengkel, Sistem Operasional Bengkel Motor" />

            <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
                {/* Navbar */}
                <nav className="fixed inset-x-0 top-0 z-50 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur-xl dark:border-slate-800/70 dark:bg-slate-950/80">
                    <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
                        <Link href="/" className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900">
                                <IconTools size={19} />
                            </span>
                            <span className="text-lg font-semibold tracking-tight">
                                pos-bengkel
                            </span>
                        </Link>

                        <div className="hidden items-center gap-8 md:flex">
                            {[
                                ["#fitur", "Fitur"],
                                ["#alur", "Alur Kerja"],
                                ["#teknologi", "Teknologi"],
                            ].map(([href, label]) => (
                                <a
                                    key={href}
                                    href={href}
                                    className="inline-flex min-h-10 items-center px-1 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                                >
                                    {label}
                                </a>
                            ))}
                        </div>

                        <div className="flex items-center gap-2">
                            <Link
                                href={route("login")}
                                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-50"
                            >
                                Masuk
                            </Link>
                            <Link
                                href={route("login")}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition motion-safe:hover:-translate-y-px hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white"
                            >
                                Buka Dashboard
                                <IconArrowRight size={16} />
                            </Link>
                        </div>
                    </div>
                </nav>

                {/* Hero */}
                <section className="relative overflow-hidden px-6 pb-16 pt-36">
                    <div aria-hidden="true" className="velora-aurora absolute inset-0" />
                    <div className="relative mx-auto max-w-6xl">
                        <div className="mx-auto max-w-3xl text-center">
                            <div className="velora-rise inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3.5 py-1.5 text-[13px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-success-500" />
                                Sistem operasional bengkel motor
                            </div>

                            <h1
                                className="velora-rise mt-7 text-5xl font-semibold leading-[1.08] tracking-tight md:text-6xl"
                                style={{ "--velora-delay": "70ms" }}
                            >
                                Satu sistem untuk seluruh{" "}
                                <span className="velora-gradient-text">
                                    operasional bengkel
                                </span>
                            </h1>

                            <p
                                className="velora-rise mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-500 dark:text-slate-400"
                                style={{ "--velora-delay": "140ms" }}
                            >
                                Service order dan PKB, sparepart dan stok,
                                penjualan dan pre-order, appointment, kas dan
                                laporan, sampai notifikasi WhatsApp ke
                                pelanggan. Semua tercatat, semua terpantau.
                            </p>

                            <div
                                className="velora-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
                                style={{ "--velora-delay": "210ms" }}
                            >
                                <Link
                                    href={route("login")}
                                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-[15px] font-medium text-white shadow-sm transition motion-safe:hover:-translate-y-px hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-white sm:w-auto"
                                >
                                    Masuk ke Dashboard
                                    <IconArrowRight size={18} />
                                </Link>
                                <a
                                    href="https://github.com/invsblmen/pos-bengkel"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-6 py-3 text-[15px] font-medium shadow-sm transition motion-safe:hover:-translate-y-px hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 sm:w-auto"
                                >
                                    <IconBrandGithub size={18} />
                                    Lihat Repository
                                </a>
                            </div>
                        </div>

                        {/* Pratinjau dashboard */}
                        <div className="relative mx-auto mt-16 max-w-5xl">
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_60px_-24px_rgba(9,9,11,0.25)] dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                                    <span className="flex-1 text-center text-xs text-slate-400 dark:text-slate-500">
                                        pos-bengkel · dashboard
                                    </span>
                                    <span className="w-12" />
                                </div>
                                <div className="grid gap-4 p-5 md:grid-cols-3">
                                    <div className="velora-border-beam rounded-xl border p-4">
                                        <div className="flex items-center justify-between text-[13px] font-medium text-slate-500 dark:text-slate-400">
                                            Pendapatan hari ini
                                            <IconWallet size={16} />
                                        </div>
                                        <div className="velora-gradient-text mt-2 text-[26px] font-semibold tracking-tight">
                                            Rp4.850.000
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                            <span className="font-semibold text-success-600 dark:text-success-400">
                                                +12,4%
                                            </span>{" "}
                                            dari kemarin
                                        </div>
                                    </div>
                                    {[
                                        ["Service order aktif", "18", "6 menunggu antrean"],
                                        ["Stok menipis", "7", "perlu pembelian ulang"],
                                    ].map(([label, value, note]) => (
                                        <div
                                            key={label}
                                            className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                                        >
                                            <div className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                                                {label}
                                            </div>
                                            <div className="mt-2 text-[26px] font-semibold tracking-tight">
                                                {value}
                                            </div>
                                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                {note}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-2 px-5 pb-5">
                                    {previewRows.map(([name, meta, status, badge], i) => (
                                        <div
                                            key={name}
                                            className="velora-rise flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3 dark:border-slate-800"
                                            style={{ "--velora-delay": `${280 + i * 60}ms` }}
                                        >
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-medium">
                                                    {name}
                                                </div>
                                                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {meta}
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${badge}`}
                                            >
                                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                                {status}
                                            </span>
                                        </div>
                                    ))}
                                    <div className="velora-rise flex items-center gap-2.5 rounded-lg border border-slate-200 px-4 py-3 text-[13px] dark:border-slate-800" style={{ "--velora-delay": "460ms" }}>
                                        <IconBrandWhatsapp size={17} className="shrink-0 text-success-600 dark:text-success-400" />
                                        <span>
                                            <b className="font-semibold">Pesanan siap</b>
                                            <span className="text-slate-500 dark:text-slate-400">
                                                {" "}· kabar WhatsApp terkirim ke pelanggan
                                            </span>
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Marquee modul */}
                <section aria-hidden="true" className="overflow-hidden border-y border-slate-200 py-4 dark:border-slate-800">
                    <div className="velora-marquee flex w-max items-center gap-10 pr-10">
                        {[...modules, ...modules].map((name, i) => (
                            <span
                                key={i}
                                className="flex items-center gap-10 whitespace-nowrap text-sm font-medium text-slate-500 dark:text-slate-400"
                            >
                                {name}
                                <span className="h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                            </span>
                        ))}
                    </div>
                </section>

                {/* Fitur */}
                <section id="fitur" className="px-6 py-24">
                    <div className="mx-auto max-w-6xl">
                        <div className="max-w-2xl">
                            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                                Dibangun mengikuti cara bengkel bekerja
                            </h2>
                            <p className="mt-4 text-lg text-slate-500 dark:text-slate-400">
                                Bukan aplikasi kasir generik yang ditempeli
                                label bengkel. Setiap modul mengikuti alur
                                nyata di lapangan, dari PKB sampai kabar
                                WhatsApp.
                            </p>
                        </div>

                        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {features.map((feature) => (
                                <article
                                    key={feature.title}
                                    className="velora-card-hover rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                                >
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                        <feature.icon size={20} />
                                    </div>
                                    <h3 className="mt-5 text-base font-semibold">
                                        {feature.title}
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                                        {feature.desc}
                                    </p>
                                    <ul className="mt-4 space-y-1.5">
                                        {feature.points.map((point) => (
                                            <li
                                                key={point}
                                                className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300"
                                            >
                                                <IconCheck
                                                    size={15}
                                                    className="shrink-0 text-success-600 dark:text-success-400"
                                                />
                                                {point}
                                            </li>
                                        ))}
                                    </ul>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Alur kerja */}
                <section id="alur" className="border-y border-slate-200 bg-white px-6 py-24 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="mx-auto max-w-6xl">
                        <div className="max-w-2xl">
                            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                                Dari pelanggan datang sampai dikabari
                            </h2>
                            <p className="mt-4 text-lg text-slate-500 dark:text-slate-400">
                                Empat langkah yang sama setiap hari, tercatat
                                tanpa kertas lepas dan tanpa tebakan.
                            </p>
                        </div>

                        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            {workflow.map((item) => (
                                <article
                                    key={item.step}
                                    className="rounded-xl border border-slate-200 p-6 dark:border-slate-800"
                                >
                                    <div className="velora-gradient-text text-sm font-semibold">
                                        {item.step}
                                    </div>
                                    <h3 className="mt-3 text-base font-semibold">
                                        {item.title}
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                                        {item.desc}
                                    </p>
                                </article>
                            ))}
                        </div>

                        <div className="mt-8 flex flex-col gap-4 rounded-xl border border-slate-200 p-6 dark:border-slate-800 md:flex-row md:items-center">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                <IconShieldLock size={20} />
                            </div>
                            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                                <b className="font-semibold text-slate-900 dark:text-slate-50">
                                    Akses per peran.
                                </b>{" "}
                                Kasir, mekanik, admin, dan kepala bengkel
                                melihat menu sesuai hak aksesnya. Setiap aksi
                                penting tercatat atas nama penggunanya.
                            </p>
                            <div className="flex shrink-0 items-center gap-2 text-sm text-slate-500 dark:text-slate-400 md:ml-auto">
                                <IconReceipt size={17} />
                                Struk termal siap cetak
                            </div>
                        </div>
                    </div>
                </section>

                {/* Teknologi */}
                <section id="teknologi" className="px-6 py-24">
                    <div className="mx-auto max-w-6xl">
                        <div className="grid items-start gap-12 lg:grid-cols-2">
                            <div>
                                <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                                    Teknologi di baliknya
                                </h2>
                                <p className="mt-4 text-lg text-slate-500 dark:text-slate-400">
                                    Laravel dan React lewat Inertia, berjalan
                                    lokal di komputer bengkel. Cepat dibuka,
                                    enak dirawat, dan datanya tetap di tangan
                                    sendiri.
                                </p>
                                <div className="mt-8 flex flex-wrap gap-2">
                                    {techStack.map((name) => (
                                        <span
                                            key={name}
                                            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                                        >
                                            {name}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                                <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                                    <span className="ml-2 text-xs text-slate-400">
                                        instalasi
                                    </span>
                                </div>
                                <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-slate-300">
                                    {`git clone https://github.com/invsblmen/pos-bengkel
cd pos-bengkel
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
npm run build`}
                                </pre>
                            </div>
                        </div>
                    </div>
                </section>

                {/* CTA */}
                <section className="px-6 pb-24">
                    <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl bg-slate-950 px-6 py-16 text-center text-white">
                        <div aria-hidden="true" className="velora-aurora-on-dark absolute inset-0" />
                        <div className="relative">
                            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                                Bengkel rapi, pelanggan tenang
                            </h2>
                            <p className="mx-auto mt-4 max-w-xl text-slate-300">
                                Masuk untuk melanjutkan operasional hari ini:
                                antrean, pengerjaan, stok, dan kas dalam satu
                                pandangan.
                            </p>
                            <Link
                                href={route("login")}
                                className="mt-8 inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-[15px] font-medium text-slate-900 shadow-sm transition motion-safe:hover:-translate-y-px hover:bg-slate-100"
                            >
                                Masuk ke Dashboard
                                <IconArrowRight size={18} />
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Footer */}
                <footer className="border-t border-slate-200 px-6 py-8 dark:border-slate-800">
                    <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
                        <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900">
                                <IconTools size={16} />
                            </span>
                            <span className="font-semibold tracking-tight">
                                pos-bengkel
                            </span>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            © {new Date().getFullYear()} Dany Ardiansyah
                            bersama Arya Dwi Putra
                        </p>
                        <a
                            href="https://github.com/invsblmen/pos-bengkel"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50"
                        >
                            <IconBrandGithub size={17} />
                            invsblmen/pos-bengkel
                        </a>
                    </div>
                </footer>
            </div>
        </>
    );
}
