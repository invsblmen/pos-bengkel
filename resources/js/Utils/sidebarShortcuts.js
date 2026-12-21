export const isExternalSidebarHref = (href) => {
    const value = String(href || "");

    if (!value) return false;
    if (value.startsWith("/api-docs/")) return true;
    if (/^(mailto:|tel:)/i.test(value)) return true;

    try {
        const target = new URL(value, window.location.origin);
        return target.origin !== window.location.origin;
    } catch {
        return false;
    }
};

export const getComparableSidebarHref = (href) => {
    const value = String(href || "");

    if (!value || isExternalSidebarHref(value)) return value;

    try {
        const target = new URL(value, window.location.origin);
        return `${target.pathname}${target.search}${target.hash}`;
    } catch {
        return value;
    }
};

export const flattenSidebarItems = (menuItems = []) => {
    const items = [];

    menuItems.forEach((section) => {
        (section.details || []).forEach((detail) => {
            if (detail?.permissions === true && detail.href) {
                items.push({
                    href: detail.href,
                    title: detail.title,
                    icon: detail.icon,
                    section: section.title,
                    external: isExternalSidebarHref(detail.href),
                });
            }

            (detail.subdetails || []).forEach((subdetail) => {
                if (subdetail?.permissions === true && subdetail.href) {
                    items.push({
                        href: subdetail.href,
                        title: subdetail.title,
                        icon: subdetail.icon,
                        section: section.title,
                        external: isExternalSidebarHref(subdetail.href),
                    });
                }
            });
        });
    });

    return items;
};

// Penanda aktif sidebar: href menu terpanjang yang cocok dengan path saat
// ini (persis atau awalan per segmen). Menu bersarang seperti Garansi
// (/dashboard/part-sales/warranties) di bawah Penjualan
// (/dashboard/part-sales) tidak lagi menyalakan keduanya; halaman detail
// tetap menyalakan menu induknya. Dashboard hanya aktif persis di
// /dashboard karena path itu awalan semua halaman dashboard.
export const getActiveSidebarHref = (menuItems = [], currentPath = "") => {
    let activeHref = null;

    flattenSidebarItems(menuItems).forEach((item) => {
        if (item.external) return;

        const hrefPath = getComparableSidebarHref(item.href).split(/[?#]/)[0];
        if (!hrefPath) return;

        const matches =
            hrefPath === "/dashboard"
                ? currentPath === "/dashboard"
                : currentPath === hrefPath ||
                  currentPath.startsWith(`${hrefPath}/`);

        if (matches && (!activeHref || hrefPath.length > activeHref.length)) {
            activeHref = hrefPath;
        }
    });

    return activeHref;
};

// Judul topbar per halaman: peta eksplisit untuk subhalaman SDMS yang
// tidak punya item menu sendiri, lalu item menu dengan href terpanjang
// yang cocok (pola penanda aktif sidebar di atas). Tanpa ini, halaman
// List PKB/List Pemesanan/Buat PKB berjudul "Autentikasi SDMS" karena
// item menu itu yang pertama cocok. Mengembalikan null bila tidak ada
// item menu yang cocok, supaya pemanggil memakai fallback lamanya.
const explicitPageTitles = [
    [/^\/dashboard\/sdms\/pkb\/create$/, "Buat PKB"],
    [/^\/dashboard\/sdms\/pkb\/[^/]+\/edit$/, "Edit PKB"],
    [/^\/dashboard\/sdms\/spg$/, "Penerimaan Sparepart (SPG)"],
    [/^\/dashboard\/sdms-auth$/, "Autentikasi SDMS"],
    // Menu Mutasi Stok href-nya berganti menurut permission, jadi
    // subhalaman stok/opname dipetakan eksplisit agar tidak tertangkap
    // href Sparepart (/dashboard/parts) yang lebih panjang cocoknya.
    [/^\/dashboard\/parts\/stock(\/|$)/, "Mutasi Stok"],
    [/^\/dashboard\/part-stock-opname(\/|$)/, "Mutasi Stok"],
];

export const getPageTitle = (menuItems = [], currentPath = "") => {
    const path = String(currentPath || "").split(/[?#]/)[0];

    for (const [pattern, title] of explicitPageTitles) {
        if (pattern.test(path)) return title;
    }

    const activeHref = getActiveSidebarHref(menuItems, path);
    if (!activeHref) return null;

    const item = flattenSidebarItems(menuItems).find(
        (candidate) =>
            getComparableSidebarHref(candidate.href).split(/[?#]/)[0] ===
            activeHref,
    );

    return item ? item.title : null;
};

export const getSidebarShortcutMap = (menuItems = []) => {
    const map = {};

    flattenSidebarItems(menuItems).forEach((item, index) => {
        map[item.href] = index + 1;
        map[getComparableSidebarHref(item.href)] = index + 1;
    });

    return map;
};
