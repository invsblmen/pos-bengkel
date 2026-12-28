// Transformasi optimistic murni untuk halaman Manajemen Notifikasi.
// Setiap fungsi menerima props Inertia saat ini dan mengembalikan props
// parsial; Inertia memutar ulang fungsi ini dari baseline saat ada aksi
// beruntun, dan mengembalikan baseline apa adanya saat permintaan gagal,
// jadi fungsi di sini tidak boleh membaca state di luar argumennya.

const dec = (value) => Math.max(0, (value || 0) - 1);

const matchesSource = (item, source) => source === 'all' || item.source === source;

function sharedAfterRead(props, id, source, now) {
    if (source === 'system') {
        return {
            notifications: {
                ...props.notifications,
                count: dec(props.notifications?.count),
                items: (props.notifications?.items || []).map((item) =>
                    String(item.id) === String(id) ? { ...item, read_at: item.read_at || now } : item
                ),
            },
        };
    }

    return {
        lowStockAlerts: {
            ...props.lowStockAlerts,
            count: dec(props.lowStockAlerts?.count),
            items: (props.lowStockAlerts?.items || []).map((item) =>
                String(item.id) === String(id) ? { ...item, is_read: true } : item
            ),
        },
    };
}

export function optimisticMarkRead(props, id, source, now = new Date().toISOString()) {
    const list = props.notificationList?.data || [];
    const target = list.find((item) => String(item.id) === String(id) && item.source === source);

    // Panel lonceng tidak punya notificationList: cukup shared props
    // (badge + baris panel) selama itemnya memang belum dibaca.
    if (!props.notificationList) {
        const sharedItems = source === 'system' ? props.notifications?.items : props.lowStockAlerts?.items;
        const sharedTarget = (sharedItems || []).find((item) => String(item.id) === String(id));
        const sharedRead = source === 'system' ? sharedTarget?.read_at : sharedTarget?.is_read;
        if (!sharedTarget || sharedRead) return {};
        return sharedAfterRead(props, id, source, now);
    }

    if (!target || target.read_at) return {};

    const hideRead = props.filters?.status === 'unread';

    return {
        notificationList: {
            ...props.notificationList,
            data: hideRead
                ? list.filter((item) => item !== target)
                : list.map((item) => (item === target ? { ...item, read_at: now } : item)),
        },
        summary: { ...props.summary, unread: dec(props.summary?.unread) },
        ...sharedAfterRead(props, id, source, now),
    };
}

export function optimisticMarkAllRead(props, source, now = new Date().toISOString()) {
    const list = props.notificationList?.data || [];
    const hideRead = props.filters?.status === 'unread';
    const systemUnread = props.notifications?.count || 0;
    const lowStockUnread = props.lowStockAlerts?.count || 0;

    const next = {};

    // Halaman Kelola punya daftar + ringkasan; panel lonceng tidak,
    // di sana cukup shared props di bawah yang berubah.
    if (props.notificationList) {
        next.notificationList = {
            ...props.notificationList,
            data: hideRead
                ? list.filter((item) => !matchesSource(item, source))
                : list.map((item) =>
                      matchesSource(item, source) && !item.read_at ? { ...item, read_at: now } : item
                  ),
        };
        next.summary = {
            ...props.summary,
            unread: source === 'all' ? 0 : source === 'system' ? lowStockUnread : systemUnread,
        };
    }

    if (source === 'all' || source === 'system') {
        next.notifications = {
            ...props.notifications,
            count: 0,
            items: (props.notifications?.items || []).map((item) => ({ ...item, read_at: item.read_at || now })),
        };
    }

    if (source === 'all' || source === 'low_stock') {
        next.lowStockAlerts = {
            ...props.lowStockAlerts,
            count: 0,
            items: (props.lowStockAlerts?.items || []).map((item) => ({ ...item, is_read: true })),
        };
    }

    return next;
}

export function optimisticDelete(props, id, source) {
    const list = props.notificationList?.data || [];
    const target = list.find((item) => String(item.id) === String(id) && item.source === source);
    if (!target) return {};

    const wasUnread = !target.read_at;

    const next = {
        notificationList: {
            ...props.notificationList,
            total: dec(props.notificationList?.total),
            data: list.filter((item) => item !== target),
        },
        summary: {
            ...props.summary,
            total: dec(props.summary?.total),
            unread: wasUnread ? dec(props.summary?.unread) : props.summary?.unread || 0,
        },
    };

    if (source === 'system') {
        next.notifications = {
            ...props.notifications,
            count: wasUnread ? dec(props.notifications?.count) : props.notifications?.count || 0,
            items: (props.notifications?.items || []).filter((item) => String(item.id) !== String(id)),
        };
    } else {
        next.lowStockAlerts = {
            ...props.lowStockAlerts,
            count: wasUnread ? dec(props.lowStockAlerts?.count) : props.lowStockAlerts?.count || 0,
            total_count: dec(props.lowStockAlerts?.total_count),
            items: (props.lowStockAlerts?.items || []).filter((item) => String(item.id) !== String(id)),
        };
    }

    return next;
}
