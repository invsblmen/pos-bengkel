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

export const getSidebarShortcutMap = (menuItems = []) => {
    const map = {};

    flattenSidebarItems(menuItems).forEach((item, index) => {
        map[item.href] = index + 1;
        map[getComparableSidebarHref(item.href)] = index + 1;
    });

    return map;
};
