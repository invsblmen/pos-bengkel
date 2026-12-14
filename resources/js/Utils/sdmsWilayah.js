import axios from "axios";

// Nama wilayah SDMS hanya tersimpan sebagai GUID di customertab1;
// namanya diambil dari LOV wilayah yang sudah terbuka untuk wizard
// PKB. Dipakai saat menyimpan data lokal, bukan saat pencarian, agar
// hasil pencarian tidak makin lambat. Kegagalan apa pun mengembalikan
// alamat apa adanya, simpan lokal tidak boleh gagal karenanya.

const parseLovList = (payload) => {
    if (typeof payload === "string") {
        const text = payload.trim();
        if (text.startsWith("{") || text.startsWith("[")) {
            try {
                return parseLovList(JSON.parse(text));
            } catch {
                return [];
            }
        }
        if (text.startsWith("<")) {
            const doc = new DOMParser().parseFromString(text, "text/xml");
            return [...doc.getElementsByTagName("*")]
                .filter((el) => el.localName.startsWith("LovModelOf"))
                .map((el) => ({
                    id: [...el.children].find((c) => c.localName === "Key")?.textContent || "",
                    name: [...el.children].find((c) => c.localName === "Value")?.textContent || "",
                }))
                .filter((item) => item.id && item.name);
        }
        return [];
    }
    const list = Array.isArray(payload) ? payload : payload ? [payload] : [];
    return list
        .map((item) => ({
            id: String(item?.Key ?? item?.key ?? ""),
            name: String(item?.Value ?? item?.value ?? ""),
        }))
        .filter((item) => item.id && item.name);
};

const lovName = async (level, parentId, wantedId) => {
    if (!parentId || !wantedId) return "";
    const response = await axios.get(`/api/docs-proxy/LOV/${level}`, {
        params: { idparent: parentId },
        timeout: 10000,
    });
    const found = parseLovList(response.data).find(
        (item) => item.id.toLowerCase() === String(wantedId).toLowerCase(),
    );
    return found?.name || "";
};

/**
 * Lengkapi alamat + kota pelanggan SDMS dari GUID wilayahnya.
 * Mengembalikan { address, city } baru; field yang gagal diambil
 * dibiarkan seperti semula.
 */
export async function resolveSdmsWilayah(customer) {
    const wilayah = customer?.wilayah;
    if (!wilayah?.province && !wilayah?.city) {
        return { address: customer?.address || "", city: customer?.city || "" };
    }
    try {
        const [cityName, districtName, villageName] = await Promise.all([
            lovName("city", wilayah.province, wilayah.city),
            lovName("district", wilayah.city, wilayah.district),
            lovName("village", wilayah.district, wilayah.village),
        ]);
        const addressParts = [customer.address, villageName, districtName]
            .map((part) => String(part || "").trim())
            .filter(Boolean)
            .filter((part, index, parts) => parts.indexOf(part) === index);
        return {
            address: addressParts.join(", "),
            city: cityName || customer.city || "",
        };
    } catch {
        return { address: customer?.address || "", city: customer?.city || "" };
    }
}
