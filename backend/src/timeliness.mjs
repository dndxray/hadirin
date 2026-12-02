export const DEFAULT_FINE_AMOUNT_IDR = 10_000;

function parseTimeRange(range) {
  if (typeof range !== 'string') return null;
  const match = /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*[–-]\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(range);
  if (!match) return null;
  return {
    start: `${match[1].padStart(2, '0')}:${match[2]}`,
    end: `${match[3].padStart(2, '0')}:${match[4]}`,
  };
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

  const baseDateMs = toMillis(session.dateTimestamp) ?? toMillis(session.date);
  const parsedRange = parseTimeRange(session.timeRange);
  const startClock = session.startTime || parsedRange?.start;
  if (baseDateMs !== null && typeof startClock === 'string') {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(startClock.trim());
    if (match) {
      const d = new Date(baseDateMs);
      d.setHours(Number(match[1]), Number(match[2]), 0, 0);
      return d.getTime();
    }
  }
  return null;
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
