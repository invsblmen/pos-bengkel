// Centralized datetime helpers (no timezone surprises)
// Bengkel berjalan di Asia/Jakarta: string naif dari server adalah jam
// dinding Jakarta, string ber-offset adalah instant yang ditampilkan
// kembali ke Jakarta, apa pun zona waktu browser.

const JAKARTA = 'Asia/Jakarta';

function parseJakarta(s) {
  if (!s) return null;
  const str = String(s).includes('T') ? String(s) : String(s).replace(' ', 'T');
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/.test(str);
  const normalized = hasOffset ? str : `${str.length === 10 ? `${str}T00:00:00` : str}+07:00`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Accepts 'YYYY-MM-DD HH:mm[:ss]' or 'YYYY-MM-DDTHH:mm[:ss]' strings
export function toInputValue(s) {
  if (!s) return '';
  const str = s.includes('T') ? s : s.replace(' ', 'T');
  return str.slice(0, 16);
}

export function toDisplayTime(s) {
  const d = parseJakarta(s);
  if (!d) return '';
  return d.toLocaleTimeString('id-ID', {
    timeZone: JAKARTA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).replace('.', ':');
}

export function toDisplayDate(s, locale = 'id-ID') {
  const d = parseJakarta(s);
  if (!d) return '';
  return d.toLocaleDateString(locale, {
    timeZone: JAKARTA,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// "14 Des 2026" tanpa nama hari, untuk tabel padat.
export function toDisplayDateShort(s, locale = 'id-ID') {
  const d = parseJakarta(s);
  if (!d) return '';
  return d.toLocaleDateString(locale, {
    timeZone: JAKARTA,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDisplayDateLong(s, locale = 'id-ID') {
  const d = parseJakarta(s);
  if (!d) return '';
  return d.toLocaleDateString(locale, {
    timeZone: JAKARTA,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function isPast(s) {
  const d = parseJakarta(s);
  return d ? d < new Date() : false;
}

// Full date-time display in Asia/Jakarta (cetak dan antrean WhatsApp
// tidak boleh bocor UTC mengikuti zona waktu browser).
export function toDisplayDateTime(s, locale = 'id-ID') {
  const d = parseJakarta(s);
  if (!d) return '';
  return d.toLocaleString(locale, {
    timeZone: JAKARTA,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

// Local-safe YYYY-MM-DD for date inputs (no UTC/ISO shift)
export function dateToLocalDateInput(date) {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayLocalDate() {
  return dateToLocalDateInput(new Date());
}

// Get current datetime in format for datetime-local input (YYYY-MM-DDTHH:mm)
export function nowLocalDateTime() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}

// Extract date portion (yyyy-MM-dd) from ISO datetime string
// Avoids timezone shifts by simply taking first 10 chars
export function extractDateFromISO(dateString) {
  if (!dateString) return '';
  // Extract first 10 chars from ISO format (yyyy-MM-dd)
  return dateString.substring(0, 10);
}
