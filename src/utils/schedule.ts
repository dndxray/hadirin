export const DAY_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const MONTH_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Rentang minggu berjalan: Senin 00:00 sampai Senin berikutnya 00:00 (waktu perangkat). */
export function getWeekRange(now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

/** Label rentang minggu, contoh: "23 Nov – 29 Nov 2026". */
export function weekRangeLabel(start: Date, end: Date) {
  const lastDay = new Date(end);
  lastDay.setDate(lastDay.getDate() - 1);
  return (
    `${start.getDate()} ${MONTH_SHORT[start.getMonth()]} – ` +
    `${lastDay.getDate()} ${MONTH_SHORT[lastDay.getMonth()]} ${lastDay.getFullYear()}`
  );
}

/** Waktu sesi dalam milidetik (dari field `date` / `dateTimestamp` Firestore), atau null. */
export function sessionMs(s: any): number | null {
  const value = s.dateTimestamp ?? s.date;
  const timestampMs = value?.toMillis?.();
  if (typeof timestampMs === 'number' && Number.isFinite(timestampMs)) return timestampMs;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;

  if (typeof value === 'string') {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dateOnly) {
      const localDate = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
      return localDate.getFullYear() === Number(dateOnly[1])
        && localDate.getMonth() === Number(dateOnly[2]) - 1
        && localDate.getDate() === Number(dateOnly[3])
        ? localDate.getTime()
        : null;
    }

    const parsedMs = Date.parse(value);
    return Number.isFinite(parsedMs) ? parsedMs : null;
  }

  return null;
}

export type CalendarPeriod = 'day' | 'week' | 'month';

export function getWibPeriodRange(period: CalendarPeriod, offset: number, now = Date.now()) {
  const wibOffset = 7 * 3_600_000;
  const local = new Date(now + wibOffset);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const midnight = (date: number, monthOffset = 0) => Date.UTC(year, month + monthOffset, date) - wibOffset;
  const monday = day - ((local.getUTCDay() + 6) % 7) + offset * 7;
  const start = period === 'month' ? midnight(1, offset) : midnight(period === 'week' ? monday : day + offset);
  const end = period === 'month' ? midnight(1, offset + 1) : midnight(period === 'week' ? monday + 7 : day + offset + 1);
  const options: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Jakarta', month: 'long', year: 'numeric' };
  const format = new Intl.DateTimeFormat('id-ID', period === 'month' ? options : { ...options, day: 'numeric' });
  const label = period === 'week' ? `${format.format(start)} – ${format.format(end - 1)}` : format.format(start);
  return { start, end, label };
}

/** Awal hari (00:00) dari sebuah waktu. */
export function dayStartMs(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export const getInitials = (name?: string) => {
  if (!name) return 'MK';
  return name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase();
};
