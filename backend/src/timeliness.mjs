export const DEFAULT_FINE_AMOUNT_IDR = 10_000;
const wibOffsetMs = 7 * 3_600_000;
const months = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

function parseTimeRange(range) {
  if (typeof range !== 'string') return null;
  const match = /^\s*([01]?\d|2[0-3])[:.]([0-5]\d)\s*[–-]\s*([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:WIB)?\s*$/i.exec(range);
  if (!match) return null;
  return {
    start: `${match[1].padStart(2, '0')}:${match[2]}`,
    end: `${match[3].padStart(2, '0')}:${match[4]}`,
  };
}

export function resolveWibSessionTime(session, boundary) {
  const range = parseTimeRange(session.timeRange);
  const value = session[`${boundary}Time`] || range?.[boundary];
  const clock = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(String(value ?? '').trim());
  if (!clock) return null;
  const label = /\b(\d{1,2})\s+([a-z]+)\s+(\d{4})\b/i.exec(String(session.dateLabel ?? ''));
  const month = months.indexOf(label?.[2]?.toLowerCase());
  const labelled = month < 0 ? null : Date.UTC(Number(label[3]), month, Number(label[1]));
  const baseDate = toMillis(session.dateTimestamp) ?? toMillis(session.date);
  const local = baseDate === null ? null : new Date(baseDate + wibOffsetMs);
  const midnight = labelled !== null && new Date(labelled).getUTCDate() === Number(label[1]) ? labelled
    : local && Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return midnight === null ? null : midnight - wibOffsetMs + (Number(clock[1]) * 60 + Number(clock[2])) * 60_000;
}

/**
 * Mengubah nilai waktu (Firestore Timestamp, Date, number ms, atau string ISO) ke epoch ms.
 */
export function toMillis(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.getTime();
  if (value && typeof value.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (value && typeof value === 'object' && typeof value.seconds === 'number') {
    const nanos = typeof value.nanoseconds === 'number' ? value.nanoseconds : 0;
    return value.seconds * 1000 + Math.floor(nanos / 1_000_000);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Menentukan waktu mulai terjadwal (dalam ms) dari dokumen sesi.
 * Prioritas: scheduledStartAt -> opensAt -> dateTimestamp + startTime.
 */
export function resolveScheduledStartMs(session) {
  if (!session || typeof session !== 'object') return null;

  const direct = toMillis(session.scheduledStartAt) ?? toMillis(session.opensAt);
  if (direct !== null) return direct;

  return resolveWibSessionTime(session, 'start');
}

/**
 * Mengambil graceMinutes yang berlaku pada sesi (disalin saat sesi dibuka) atau fallback lab.
 */
export function resolveGraceMinutes(session, lab) {
  const raw = session?.graceMinutes !== undefined ? session.graceMinutes : lab?.graceMinutes;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

/**
 * SRS-57: Ambang tepat waktu adalah jam mulai sesi ditambah toleransi lab.
 * Bandingkan waktu check-in server dengan ambang itu. Melewati ambang berarti terlambat.
 */
export function evaluateTimeliness(checkedInAtMs, scheduledStartAtMs, graceMinutes = 0) {
  if (!Number.isFinite(checkedInAtMs)) {
    throw new Error('Waktu check-in server tidak valid.');
  }
  if (!Number.isFinite(scheduledStartAtMs)) {
    throw new Error('Jadwal mulai sesi tidak tersedia untuk menghitung keterlambatan.');
  }
  const safeGrace = typeof graceMinutes === 'number' && Number.isFinite(graceMinutes) && graceMinutes >= 0
    ? graceMinutes
    : 0;
  const deadlineMs = scheduledStartAtMs + safeGrace * 60_000;
  return {
    timeliness: checkedInAtMs <= deadlineMs ? 'on_time' : 'late',
    deadlineMs,
    lateByMs: Math.max(0, checkedInAtMs - deadlineMs),
  };
}

/**
 * Mengambil nominal denda valid (integer rupiah > 0).
 */
export function resolveFineAmountIdr(rawAmount) {
  const parsed = Number(rawAmount);
  if (Number.isInteger(parsed) && parsed > 0) return parsed;
  return DEFAULT_FINE_AMOUNT_IDR;
}

/**
 * SRS-58: Membentuk dokumen fineBills/{attendanceId} sesuai kontrak Sprint 4.
 */
export function buildFineBillRecord({ attendanceId, attendance, session, amountIdr, createdAt }) {
  const summarySource = attendance?.session ?? session ?? {};
  return {
    attendanceId,
    sessionId: attendance.sessionId,
    practitionerId: attendance.practitionerId,
    courseId: session?.courseId ?? attendance?.courseId ?? '',
    labId: attendance?.labId ?? session?.labId ?? '',
    session: {
      courseName: summarySource.courseName || 'Sesi Praktikum',
      className: summarySource.className || '',
      dateLabel: summarySource.dateLabel || '',
      timeRange: summarySource.timeRange || '',
      room: summarySource.room || '',
      assistantName: summarySource.assistantName || '',
    },
    amountIdr: resolveFineAmountIdr(amountIdr),
    status: 'unpaid',
    latestPaymentStatus: null,
    activeOrderId: null,
    paidOrderId: null,
    createdAt,
    paidAt: null,
    timeliness: 'late',
  };
}

/**
 * SRS-58 & SRS-71/72: Membentuk dokumen notificationEvents/{eventId} stabil untuk dikonsumsi backend Elza.
 */
export function buildNotificationEvent({
  eventId,
  type,
  recipientId,
  billId,
  sessionId,
  orderId,
  transition,
  title,
  body,
  createdAt,
}) {
  return {
    eventId,
    type,
    recipientId,
    ...(billId ? { billId } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(orderId ? { orderId } : {}),
    transition,
    title,
    body,
    createdAt,
  };
}
