import { createHash } from 'node:crypto';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_ATTEMPTS = 5;
const VALID_TYPES = new Set([
  'session_opened',
  'session_updated',
  'permission_decided',
  'fine_bill_created',
  'payment_pending',
  'payment_success',
  'payment_failed',
]);

function isExpoPushToken(value) {
  return typeof value === 'string'
    && /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$/.test(value);
}

function documentId(value) {
  return createHash('sha256').update(value).digest('hex');
}

function toMillis(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return value ? Date.parse(value) || 0 : 0;
}

function eventMessage(event) {
  if (
    !event
    || !VALID_TYPES.has(event.type)
    || typeof event.recipientId !== 'string'
    || !event.recipientId
    || typeof event.title !== 'string'
    || typeof event.body !== 'string'
  ) {
    throw new Error('Event notifikasi tidak memiliki penerima atau payload yang valid.');
  }
  return {
    to: '',
    title: event.title,
    body: event.body,
    sound: 'default',
    channelId: 'praktikum',
    data: {
      type: event.type,
      recipientId: event.recipientId,
      ...(event.sessionId ? { sessionId: event.sessionId } : {}),
      ...(event.billId ? { billId: event.billId } : {}),
    },
  };
}

async function ensureInboxDocument(db, eventId, event) {
  const inboxRef = db.collection('notifications').doc(eventId);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(inboxRef);
    if (snapshot.exists) return;
    transaction.create(inboxRef, {
      eventId,
      recipientId: event.recipientId,
      toUserId: event.recipientId,
      type: event.type,
      title: event.title,
      body: event.body,
      ...(event.sessionId ? { sessionId: event.sessionId } : {}),
      ...(event.billId ? { billId: event.billId } : {}),
      createdAt: event.createdAt ?? new Date(),
      read: false,
    });
  });
}

async function claimDelivery(db, deliveryRef, event, tokenHash, now) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(deliveryRef);
    const previous = snapshot.exists ? snapshot.data() : {};
    if (previous.status === 'accepted') return null;
    if (previous.status === 'sending' && now() - toMillis(previous.updatedAt) < 120_000) return null;
    const attempts = Number(previous.attempts || 0);
    if (attempts >= MAX_ATTEMPTS) return null;
    const nextAttempt = attempts + 1;
    transaction.set(deliveryRef, {
      eventId: event.eventId,
      recipientId: event.recipientId,
      tokenHash,
      attempts: nextAttempt,
      status: 'sending',
      updatedAt: new Date(now()),
    }, { merge: true });
    return nextAttempt;
  });
}

async function sendToToken(db, event, token, options) {
  const { fetchImpl, now } = options;
  const tokenHash = documentId(token);
  const deliveryRef = db.collection('notificationDeliveries').doc(
    documentId(`${event.eventId}:${tokenHash}`),
  );
  const attempt = await claimDelivery(db, deliveryRef, event, tokenHash, now);
  if (attempt === null) return { status: 'skipped' };

  try {
    const message = { ...eventMessage(event), to: token };
    const response = await fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    const result = await response.json();
    const ticket = result?.data;
    const accepted = response.ok && ticket?.status === 'ok';
    const errorMessage = accepted
      ? null
      : String(ticket?.message || result?.errors?.[0]?.message || `Expo Push HTTP ${response.status}`);
    await deliveryRef.set({
      status: accepted ? 'accepted' : 'failed',
      expoStatus: ticket?.status ?? 'error',
      ticketId: ticket?.id ?? null,
      error: errorMessage,
      updatedAt: new Date(now()),
      ...(accepted ? { acceptedAt: new Date(now()) } : {}),
    }, { merge: true });
    return { status: accepted ? 'accepted' : 'failed', attempts: attempt, error: errorMessage };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await deliveryRef.set({
      status: 'failed',
      error: message,
      updatedAt: new Date(now()),
    }, { merge: true });
    return { status: 'failed', attempts: attempt, error: message };
  }
}

export async function processNotificationEvent(db, eventId, options = {}) {
  const eventSnapshot = await db.collection('notificationEvents').doc(eventId).get();
  if (!eventSnapshot.exists) return { status: 'missing' };
  const event = { eventId, ...eventSnapshot.data() };
  eventMessage(event);
  if (['fine_bill_created', 'payment_pending', 'payment_success', 'payment_failed'].includes(event.type)) {
    if (typeof event.billId !== 'string' || !event.billId) {
      throw new Error(`Event ${eventId} tidak merujuk tagihan yang valid.`);
    }
    const billSnapshot = await db.collection('fineBills').doc(event.billId).get();
    if (!billSnapshot.exists || billSnapshot.data().practitionerId !== event.recipientId) {
      throw new Error(`Penerima event ${eventId} bukan pemilik tagihan.`);
    }
  }
  await ensureInboxDocument(db, eventId, event);

  const userSnapshot = await db.collection('users').doc(event.recipientId).get();
  if (!userSnapshot.exists) throw new Error(`Penerima notifikasi ${event.recipientId} tidak ditemukan.`);
  const tokens = [...new Set((userSnapshot.data().expoPushTokens ?? []).filter(isExpoPushToken))];
  if (tokens.length === 0) {
    const deliveryRef = db.collection('notificationDeliveries').doc(documentId(`${eventId}:no-token`));
    await deliveryRef.set({
      eventId,
      recipientId: event.recipientId,
      status: 'no_token',
      attempts: 0,
      updatedAt: new Date((options.now ?? Date.now)()),
    }, { merge: true });
    return { status: 'no_token', inboxCreated: true };
  }

  const results = await Promise.all(tokens.map((token) => sendToToken(db, event, token, {
    fetchImpl: options.fetchImpl ?? globalThis.fetch,
    now: options.now ?? Date.now,
  })));
  return {
    status: results.some((result) => result.status === 'failed') ? 'failed' : 'processed',
    results,
  };
}

function scheduleValues(session) {
  return [
    toMillis(session.scheduledStartAt ?? session.opensAt),
    toMillis(session.scheduledEndAt ?? session.closesAt),
    String(session.timeRange ?? ''),
  ];
}

function eventIdPart(value) {
  return String(value).replace(/[^A-Za-z0-9_-]/g, '_');
}

async function writeActivityEvent(db, event) {
  await db.collection('notificationEvents').doc(event.eventId).set(event, { merge: true });
}

async function sessionRecipients(db, session) {
  if (Array.isArray(session.participantIds) && session.participantIds.length > 0) {
    return [...new Set(session.participantIds.filter(Boolean))];
  }
  if (!session.courseId || !session.classId || !session.labId) return [];
  const assignments = await db.collection('labAssignments')
    .where('role', '==', 'praktikan')
    .where('courseId', '==', session.courseId)
    .where('classId', '==', session.classId)
    .where('labId', '==', session.labId)
    .get();
  return [...new Set(assignments.docs.map((assignment) => assignment.data().uid).filter(Boolean))];
}

async function publishSessionChange(db, before, session) {
  const opened = before.status !== 'open' && session.status === 'open';
  const oldSchedule = scheduleValues(before);
  const newSchedule = scheduleValues(session);
  const scheduleChanged = oldSchedule.some((value, index) => value !== newSchedule[index]);
  const updated = !opened && before.status === 'upcoming'
    && session.status === 'upcoming' && scheduleChanged;
  if (!opened && !updated) return;

  const recipients = await sessionRecipients(db, session);
  const start = newSchedule[0]
    ? new Date(newSchedule[0]).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
    : 'jadwal terbaru';
  for (const recipientId of recipients) {
    const eventId = opened
      ? `session_opened_${eventIdPart(session.id)}_${eventIdPart(recipientId)}`
      : `session_updated_${eventIdPart(session.id)}_${eventIdPart(recipientId)}_${eventIdPart(toMillis(session.updatedAt) || newSchedule.join('_'))}`;
    await writeActivityEvent(db, {
      eventId,
      type: opened ? 'session_opened' : 'session_updated',
      recipientId,
      sessionId: session.id,
      transition: opened ? 'open' : `schedule_${newSchedule.join('_')}`,
      title: opened ? 'Sesi Praktikum Dibuka' : 'Jadwal Praktikum Diubah',
      body: opened
        ? `Sesi ${session.courseName || 'praktikum'} telah dibuka. Silakan lakukan presensi.`
        : `Jadwal ${session.courseName || 'praktikum'} diperbarui menjadi ${start}.`,
      createdAt: session.updatedAt ?? session.openedAt ?? new Date(),
    });
  }
}

async function publishPermissionChange(db, before, request) {
  if (before.status !== 'pending' || !['approved', 'rejected'].includes(request.status)) return;
  const recipientId = request.practitionerId;
  if (typeof recipientId !== 'string' || !recipientId) return;
  const eventId = `permission_decided_${eventIdPart(request.id)}_${request.status}_${eventIdPart(request.decidedAt?.toMillis?.() ?? request.status)}`;
  await writeActivityEvent(db, {
    eventId,
    type: 'permission_decided',
    recipientId,
    sessionId: request.sessionId,
    transition: request.status,
    title: request.status === 'approved' ? 'Izin Praktikum Disetujui' : 'Izin Praktikum Ditolak',
    body: request.status === 'approved'
      ? 'Pengajuan izin praktikum kamu telah disetujui.'
      : 'Pengajuan izin praktikum kamu belum disetujui.',
    createdAt: request.decidedAt ?? new Date(),
  });
}

export function startNotificationWorker(db, options = {}) {
  const logger = options.logger ?? console;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new Error('Runtime backend tidak menyediakan fetch untuk Expo Push.');

  let stopped = false;
  const inFlight = new Set();
  const retryTimers = new Map();
  const retryCounts = new Map();
  const scheduleRetry = (eventId, attempts) => {
    if (stopped || attempts >= MAX_ATTEMPTS || retryTimers.has(eventId)) return;
    const delay = Math.min(60_000, 1_000 * (2 ** (attempts - 1)));
    const timer = setTimeout(() => {
      retryTimers.delete(eventId);
      process(eventId);
    }, delay);
    retryTimers.set(eventId, timer);
  };
  const process = (eventId) => {
    if (stopped || inFlight.has(eventId)) return;
    inFlight.add(eventId);
    void processNotificationEvent(db, eventId, { fetchImpl })
      .then((result) => {
        if (result.status === 'failed') {
          const attempts = Math.max(1, ...result.results.filter((item) => item.status === 'failed').map((item) => item.attempts ?? 1));
          logger.error(`[Notification worker] Expo Push gagal untuk event ${eventId}.`);
          scheduleRetry(eventId, attempts);
        }
      })
      .catch((error) => {
        const attempts = (retryCounts.get(eventId) ?? 0) + 1;
        retryCounts.set(eventId, attempts);
        logger.error(`[Notification worker] Event ${eventId} gagal diproses (percobaan ${attempts}):`, error);
        scheduleRetry(eventId, attempts);
      })
      .finally(() => inFlight.delete(eventId));
  };
  const listen = (collectionName, onChange) => {
    let initialized = false;
    const previous = new Map();
    return db.collection(collectionName).onSnapshot((snapshot) => {
      if (!initialized) {
        snapshot.docs.forEach((item) => previous.set(item.id, item.data()));
        initialized = true;
        if (collectionName === 'notificationEvents') snapshot.docs.forEach((item) => process(item.id));
        return;
      }
      for (const change of snapshot.docChanges()) {
        const current = change.doc.data();
        const before = previous.get(change.doc.id);
        if (change.type === 'removed') {
          previous.delete(change.doc.id);
          continue;
        }
        previous.set(change.doc.id, current);
        if (collectionName === 'notificationEvents') process(change.doc.id);
        if (before) {
          void onChange(change.doc.id, before, { id: change.doc.id, ...current })
            .catch((error) => logger.error(`[Notification worker] Gagal membentuk event dari ${collectionName}/${change.doc.id}:`, error));
        }
      }
    }, (error) => logger.error(`[Notification worker] Listener ${collectionName} gagal:`, error));
  };

  const unsubscribers = [
    listen('notificationEvents', async () => {}),
    listen('sessions', (id, before, session) => publishSessionChange(db, before, { id, ...session })),
    listen('permissionRequests', (id, before, request) => publishPermissionChange(db, before, { id, ...request })),
  ];

  return () => {
    stopped = true;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    retryTimers.forEach(clearTimeout);
    retryTimers.clear();
  };
}
